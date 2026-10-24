import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import hpp from 'hpp';
import compression from 'compression';
import cookieParser from 'cookie-parser';
import morgan from 'morgan';
import rateLimit from 'express-rate-limit';

import { env, isProduction, allowedClientOrigins } from './config/env.js';
import routes from './routes/index.js';
import { UPLOAD_DIR } from './routes/upload.routes.js';
import { notFound, errorHandler } from './middlewares/error.middleware.js';

const app = express();

// Needed when running behind Nginx / a cloud proxy so rate limiting sees the real IP.
if (isProduction) app.set('trust proxy', 1);

// Top-level container / load-balancer health probe (before rate limits)
app.get('/health', (req, res) => {
  res.json({
    status: 'ok',
    uptime: Math.round(process.uptime()),
    timestamp: new Date().toISOString(),
  });
});

// Images are loaded by the shop from another origin in development, so allow cross-origin reads.
app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
app.use(
  cors({
    origin: allowedClientOrigins,
    credentials: true, // allows the refresh-token cookie
  }),
);
app.use(compression());
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));
app.use(cookieParser());
app.use(hpp());

if (!isProduction && env.NODE_ENV !== 'test') app.use(morgan('dev'));

app.use(
  '/api',
  rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 500,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { success: false, message: 'Too many requests, please try again later' },
  }),
);

app.use('/uploads', express.static(UPLOAD_DIR, { maxAge: '30d', immutable: true }));
app.use('/api/v1', routes);

app.use(notFound);
app.use(errorHandler);

export default app;
