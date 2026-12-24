import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { validate } from '../middlewares/validate.middleware.js';
import { optionalAuth, protect, authorize } from '../middlewares/auth.middleware.js';
import { OWNER_ROLES } from '../constants/roles.js';
import { assistantChatBody } from '../validators/assistant.validator.js';
import * as ctrl from '../controllers/assistant.controller.js';

const router = Router();

const assistantLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: process.env.NODE_ENV === 'test' ? 1000 : 40,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { success: false, message: 'Too many AI guide requests. Please wait a moment and try again.' },
});

// Public guest-friendly endpoints (works with or without sign-in)
router.get('/status', ctrl.status);
router.post('/chat', assistantLimiter, optionalAuth, validate({ body: assistantChatBody }), ctrl.chat);

// Owner/Admin manual RAG reindex trigger
router.post('/reindex', protect, authorize(OWNER_ROLES), ctrl.reindex);

export default router;
