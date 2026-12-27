import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { validate } from '../middlewares/validate.middleware.js';
import { protect } from '../middlewares/auth.middleware.js';
import * as ctrl from '../controllers/auth.controller.js';
import * as v from '../validators/auth.validator.js';

const router = Router();

// Brute-force protection for the endpoints attackers like to hammer.
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: process.env.NODE_ENV === 'test' ? 1000 : 20,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { success: false, message: 'Too many attempts, please try again in a few minutes' },
});

const refreshLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: process.env.NODE_ENV === 'test' ? 1000 : 60,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { success: false, message: 'Too many refresh requests, please try again later' },
});

router.post('/register', authLimiter, validate({ body: v.registerBody }), ctrl.register);
router.post('/login', authLimiter, validate({ body: v.loginBody }), ctrl.login);
router.get('/providers', ctrl.providers);
router.post('/firebase', authLimiter, validate({ body: v.firebaseBody }), ctrl.firebaseLogin);
router.post('/firebase/link', authLimiter, protect, validate({ body: v.firebaseBody }), ctrl.firebaseLink);
router.post('/refresh', refreshLimiter, ctrl.refresh);
router.post('/logout', ctrl.logout);
router.get('/verify-email/:token', ctrl.checkVerifyEmailToken);
router.post('/verify-email/:token', ctrl.verifyEmail);
router.post('/verify-email', ctrl.verifyEmail);
router.post('/forgot-password', authLimiter, validate({ body: v.forgotBody }), ctrl.forgotPassword);
router.get('/reset-password/:token', ctrl.checkResetPasswordToken);
router.post('/reset-password', authLimiter, validate({ body: v.resetBody }), ctrl.resetPassword);
router.post(
  '/change-password',
  protect,
  validate({ body: v.changePasswordBody }),
  ctrl.changePassword,
);
router.post(
  '/first-login-password',
  protect,
  validate({ body: v.firstLoginPasswordBody }),
  ctrl.firstLoginPassword,
);
router.get('/me', protect, ctrl.me);

export default router;
