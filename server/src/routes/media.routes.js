import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { asyncHandler } from '../utils/asyncHandler.js';
import { CatalogMedia } from '../services/media.service.js';

const router = Router();
// Static image requests have their own budget so a product grid cannot exhaust the order API allowance.
router.get('/:filename', rateLimit({ windowMs: 60000, limit: 600, standardHeaders: 'draft-7', legacyHeaders: false }),
  asyncHandler(async (req, res) => {
    const match = /^([a-f0-9]{64})\.webp$/.exec(req.params.filename);
    if (!match) return res.sendStatus(404);
    const image = await CatalogMedia.findById(match[1]).select('body');
    if (!image) return res.sendStatus(404);
    // Browser decoders decompress WebP directly. No Base64 expansion or runtime re-encoding.
    res.set({ 'Content-Type': 'image/webp', 'Cache-Control': 'public, max-age=31536000, immutable', ETag: '"' + match[1] + '"' });
    return res.send(image.body);
  }),
);

export default router;
