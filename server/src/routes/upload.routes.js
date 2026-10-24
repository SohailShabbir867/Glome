import { Router } from 'express';
import multer from 'multer';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { protect, authorize } from '../middlewares/auth.middleware.js';
import { ROLES, ADMIN_ROLES } from '../constants/roles.js';
import { ApiError } from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/apiResponse.js';

export const UPLOAD_DIR = path.resolve(import.meta.dirname, '../../uploads');
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

// The file extension comes from the verified MIME type, never from the name the user sent.
const EXT = { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp', 'image/avif': '.avif' };

const upload = multer({
  storage: multer.diskStorage({
    destination: UPLOAD_DIR,
    filename: (req, file, cb) => cb(null, `${crypto.randomUUID()}${EXT[file.mimetype]}`),
  }),
  limits: { fileSize: 5 * 1024 * 1024, files: 8 },
  fileFilter: (req, file, cb) =>
    EXT[file.mimetype] ? cb(null, true) : cb(ApiError.badRequest('Upload a JPG, PNG, WebP or AVIF image')),
});

const router = Router();

router.post(
  '/staff/uploads',
  protect,
  authorize(ADMIN_ROLES, 'products', 'inventory'),
  upload.array('images', 8),
  asyncHandler(async (req, res) => {
    if (!req.files?.length) throw ApiError.badRequest('Choose at least one image');
    const data = req.files.map((f) => ({ url: `/uploads/${f.filename}`, size: f.size }));
    return sendSuccess(res, { statusCode: 201, message: 'Uploaded', data });
  }),
);

export default router;
