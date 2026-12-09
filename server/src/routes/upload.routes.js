import { Router } from 'express';
import multer from 'multer';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { v2 as cloudinary } from 'cloudinary';
import { protect, authorize } from '../middlewares/auth.middleware.js';
import { INVENTORY_ROLES } from '../constants/roles.js';
import { ApiError } from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/apiResponse.js';
import { env } from '../config/env.js';

export const UPLOAD_DIR = path.resolve(import.meta.dirname, '../../uploads');
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const isCloudinaryConfigured = () =>
  Boolean(
    env.CLOUDINARY_CLOUD_NAME?.trim() &&
      env.CLOUDINARY_API_KEY?.trim() &&
      env.CLOUDINARY_API_SECRET?.trim(),
  );

if (isCloudinaryConfigured()) {
  cloudinary.config({
    cloud_name: env.CLOUDINARY_CLOUD_NAME.trim(),
    api_key: env.CLOUDINARY_API_KEY.trim(),
    api_secret: env.CLOUDINARY_API_SECRET.trim(),
    secure: true,
  });
}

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
    destination: UPLOAD_DIR,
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
  authorize(INVENTORY_ROLES, 'products'),
  upload.array('images', 8),
  asyncHandler(async (req, res) => {
    if (!req.files?.length) throw ApiError.badRequest('Choose at least one image');

    const hasCloudinary = isCloudinaryConfigured();

    const data = [];
    for (const f of req.files) {
      // Validate magic bytes to guard against forged MIME types
      const verifiedMime = await verifyImageMagicBytes(f.path);
      if (!verifiedMime) {
        // Clean up uploaded files before throwing
        for (const fileToClean of req.files) {
          try { await fs.promises.unlink(fileToClean.path); } catch {}
        }
        throw ApiError.badRequest(`File content in "${f.originalname}" is not a valid JPG, PNG, WebP, or AVIF image`);
      }

      if (hasCloudinary) {
        try {
          const uploadResult = await cloudinary.uploader.upload(f.path, {
            folder: 'glome/products',
            resource_type: 'image',
          });
          try { await fs.promises.unlink(f.path); } catch {}
          data.push({
            url: uploadResult.secure_url,
            publicId: uploadResult.public_id,
            size: uploadResult.bytes || f.size,
          });
        } catch (cloudErr) {
          // Clean up all disk files to prevent orphan files on Cloudinary failure
          for (const fileToClean of req.files) {
            try { await fs.promises.unlink(fileToClean.path); } catch {}
          }
          throw ApiError.badGateway(`Failed to upload image to cloud storage: ${cloudErr.message}`);
        }
      } else {
        data.push({ url: `/uploads/${f.filename}`, size: f.size });
      }
    }

    return sendSuccess(res, { statusCode: 201, message: 'Uploaded', data });
  }),
);

export default router;
