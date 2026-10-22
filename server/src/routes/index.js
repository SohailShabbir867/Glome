import { Router } from 'express';
import mongoose from 'mongoose';
import authRoutes from './auth.routes.js';
import catalogRoutes from './catalog.routes.js';
import orderRoutes from './order.routes.js';
import accountRoutes from './account.routes.js';
import communityRoutes from './community.routes.js';
import analyticsRoutes from './analytics.routes.js';
import marketingRoutes from './marketing.routes.js';
import uploadRoutes from './upload.routes.js';
import exportRoutes from './export.routes.js';

const router = Router();

router.get('/health', (req, res) => {
  res.json({
    success: true,
    message: 'Glome API is running',
    uptime: Math.round(process.uptime()),
    database: mongoose.connection.readyState === 1 ? 'connected' : 'disconnected',
  });
});

router.use('/auth', authRoutes);
router.use('/account', accountRoutes);
router.use('/', catalogRoutes);
router.use('/', exportRoutes);
router.use('/', orderRoutes);
router.use('/', communityRoutes);
router.use('/', analyticsRoutes);
router.use('/', uploadRoutes);
router.use('/staff/marketing', marketingRoutes);

export default router;
