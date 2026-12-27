import mongoose from 'mongoose';
import sharp from 'sharp';
import { createHash } from 'node:crypto';
import { ApiError } from '../utils/ApiError.js';

// Keep binary data out of product queries. Each immutable WebP has one cacheable URL.
const mediaSchema = new mongoose.Schema({
  _id: String,
  body: { type: Buffer, required: true },
  width: Number,
  height: Number,
  source: String,
}, { timestamps: true, versionKey: false });

export const CatalogMedia = mongoose.model('CatalogMedia', mediaSchema);

// Decode once, respect camera rotation, discard location metadata and reject oversized inputs.
export async function encodeImage(input) {
  try {
    const image = sharp(input, { limitInputPixels: 36000000, failOn: 'error' });
    const meta = await image.metadata();
    if (!['jpeg', 'png', 'webp', 'heif'].includes(meta.format) || (meta.pages || 1) > 1) throw new Error();
    const { data, info } = await image.rotate()
      .resize({ width: 1600, height: 1800, fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 89, effort: 5 }).toBuffer({ resolveWithObject: true });
    if (!info.width || data.length > 6 * 1024 * 1024) throw new Error();
    return { data, width: info.width, height: info.height };
  } catch {
    throw ApiError.badRequest('Upload a readable JPEG, PNG, WebP or AVIF image up to 36 megapixels.');
  }
}

// A separate small rendition avoids sending full gallery files to mobile grids.
export async function storeImage(input, source = 'staff upload') {
  const { data, width, height } = await encodeImage(input);
  async function save(body, w, h) {
    const id = createHash('sha256').update(body).digest('hex');
    await CatalogMedia.updateOne({ _id: id }, { $setOnInsert: { body, width: w, height: h, source } }, { upsert: true });
    return '/api/v1/media/' + id + '.webp';
  }
  const url = await save(data, width, height);
  let thumbnail = url;
  if (Math.max(width, height) > 660) {
    const small = await sharp(data).resize(600, 660, { fit: 'inside' }).webp({ quality: 84 }).toBuffer({ resolveWithObject: true });
    thumbnail = await save(small.data, small.info.width, small.info.height);
  }
  return { url, thumbnail, size: data.length };
}

// Product and order snapshots should agree on the photo for the selected colour.
export function photoFor(images, color) {
  return images.find((image) => image.color === color)?.url || images.find((image) => !image.color)?.url || images[0]?.url;
}
