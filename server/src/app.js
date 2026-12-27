import express from 'express';
import crypto from 'node:crypto';
import cors from 'cors';
import helmet from 'helmet';
import hpp from 'hpp';
import compression from 'compression';
import cookieParser from 'cookie-parser';
import morgan from 'morgan';
import rateLimit from 'express-rate-limit';

import { env, isProduction, allowedClientOrigins } from './config/env.js';
import routes from './routes/index.js';
import { verifyStripeEvent, handleStripeEvent } from './services/stripe.service.js';
import { asyncHandler } from './utils/asyncHandler.js';
import mediaRoutes from './routes/media.routes.js';
import { UPLOAD_DIR } from './routes/upload.routes.js';
import { notFound, errorHandler } from './middlewares/error.middleware.js';

const app = express();

// Assign or forward a unique request ID for distributed tracing and log correlation
app.use((req, res, next) => {
  const rawId = req.headers['x-request-id'];
  const isValid = typeof rawId === 'string' && /^[A-Za-z0-9_-]{8,64}$/.test(rawId);
  const reqId = isValid ? rawId : crypto.randomUUID();
  req.id = reqId;
  res.setHeader('X-Request-Id', reqId);
  next();
});

// Needed when running behind Nginx / a cloud proxy so rate limiting sees the real IP.
if (isProduction) app.set('trust proxy', 1);

// Top-level container / load-balancer health probe (before rate limits)
app.get('/health', (req, res) => {
  res.json({
    success: true,
    message: 'Glome API is running',
  });
});

// Images are loaded by the shop from another origin in development, so allow cross-origin reads.
app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
app.use(
  cors({
    origin: (origin, callback) => {
      // allow requests with no origin (like mobile apps, curl, or same-origin server-side calls)
      if (!origin) return callback(null, true);
      if (allowedClientOrigins.includes(origin)) {
        return callback(null, true);
      }
      return callback(null, false);
    },
    credentials: true, // allows the refresh-token cookie
  }),
);
app.use(compression());
// Serve immutable catalogue photos before parsing JSON and applying the business API budget.
app.use(['/api/v1/media', '/v1/media'], mediaRoutes);
// Stripe requires the exact signed bytes. Do not parse JSON before verification.
app.post('/api/v1/stripe/webhook', express.raw({ type: 'application/json', limit: '256kb' }), asyncHandler(async (req, res) => {
  const event = verifyStripeEvent(req.body, req.headers['stripe-signature']);
  await handleStripeEvent(event);
  res.sendStatus(200);
}));
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));
app.use(cookieParser());
app.use(hpp());

if (env.NODE_ENV !== 'test') {
  morgan.token('url', (req) => {
    const url = req.originalUrl || req.url;
    return url
      .replace(/(\/(?:verify-email|reset-password|newsletter\/confirm|newsletter\/unsubscribe)\/)[a-zA-Z0-9_\-]+/gi, '$1[REDACTED]')
      .replace(/([?&](?:token|confirmToken|resetToken)=)[^&]+/gi, '$1[REDACTED]');
  });
  if (isProduction) {
    morgan.token('req-id', (req) => req.id || '-');
    app.use(
      morgan(
        '[:date[iso]] :req-id :remote-addr ":method :url HTTP/:http-version" :status :res[content-length] - :response-time ms',
      ),
    );
  } else {
    app.use(morgan('dev'));
  }
}

const globalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: env.NODE_ENV === 'test' ? 10000 : 500,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { success: false, message: 'Too many requests, please try again later' },
});

app.use(['/api', '/v1'], globalLimiter);

app.use('/uploads', express.static(UPLOAD_DIR, { maxAge: '30d', immutable: true }));
app.use('/api/v1', routes);
app.use('/v1', routes);

app.use(notFound);
app.use(errorHandler);

export default app;
