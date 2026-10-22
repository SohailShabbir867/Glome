import { Router } from 'express';
import mongoose from 'mongoose';
import authRoutes from './auth.routes.js';
import catalogRoutes from './catalog.routes.js';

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
router.use('/', catalogRoutes);

export default router;
