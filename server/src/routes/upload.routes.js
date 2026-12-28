import { Router } from 'express';
import multer from 'multer';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { storeImage } from '../services/media.service.js';
import { protect, authorize } from '../middlewares/auth.middleware.js';
import { INVENTORY_ROLES, PERMISSIONS } from '../constants/roles.js';
import { ApiError } from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/apiResponse.js';

export const UPLOAD_DIR = path.resolve(import.meta.dirname, '../../uploads');
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

// Existing Cloudinary and disk URLs remain valid. New photos use shared MongoDB storage.
export const verifyImageMagicBytes = async (filePath) => {
  const fd = await fs.promises.open(filePath, 'r');
  const buffer = Buffer.alloc(16);
  const { bytesRead } = await fd.read(buffer, 0, 16, 0);
  await fd.close();
  if (bytesRead < 4) return null;

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return 'image/jpeg';
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return 'image/png';
  }
  // WebP: RIFF....WEBP
  if (
    bytesRead >= 12 &&
    buffer[0] === 0x52 &&
    buffer[1] === 0x49 &&
    buffer[2] === 0x46 &&
    buffer[3] === 0x46 &&
    buffer[8] === 0x57 &&
    buffer[9] === 0x45 &&
    buffer[10] === 0x42 &&
    buffer[11] === 0x50
  ) {
    return 'image/webp';
  }
  // AVIF: ftyp at offset 4
  if (bytesRead >= 12) {
    const ftyp = buffer.toString('ascii', 4, 8);
    if (ftyp === 'ftyp') {
      const brand = buffer.toString('ascii', 8, 12);
      if (brand === 'avif' || brand === 'avis' || brand === 'mif1') return 'image/avif';
    }
  }
  return null;
};

// The file extension comes from the verified MIME type, never from the name the user sent.
const EXT = { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp', 'image/avif': '.avif' };

const upload = multer({
  storage: multer.diskStorage({
    // Originals must never be available in the public legacy uploads directory.
    destination: os.tmpdir(),
    filename: (req, file, cb) => cb(null, `${crypto.randomUUID()}${EXT[file.mimetype] || '.bin'}`),
  }),
  limits: { fileSize: 5 * 1024 * 1024, files: 8 },
  fileFilter: (req, file, cb) =>
    EXT[file.mimetype] ? cb(null, true) : cb(ApiError.badRequest('Upload a JPG, PNG, WebP or AVIF image')),
});

const router = Router();

router.post(
  '/staff/uploads',
  protect,
  authorize(INVENTORY_ROLES, 'products', PERMISSIONS.PRODUCTS_MANAGE),
  upload.array('images', 8),
  asyncHandler(async (req, res) => {
    if (!req.files?.length) throw ApiError.badRequest('Choose at least one image');

    const data = [];
    try {
      for (const file of req.files) {
        if (!(await verifyImageMagicBytes(file.path))) throw ApiError.badRequest('Invalid image type');
        data.push(await storeImage(file.path));
      }
      return sendSuccess(res, { statusCode: 201, message: 'Uploaded', data });
    } finally {
      // Always remove originals, including earlier files in a rejected multipart request.
      await Promise.allSettled(req.files.map((file) => fs.promises.unlink(file.path)));
    }
  }),
);

export default router;
