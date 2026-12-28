import dotenv from 'dotenv';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { z } from 'zod';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Search and load from candidate .env locations (preferring server/.env over repo root .env for local execution)
const candidateEnvPaths = Array.from(
  new Set([
    path.resolve(process.cwd(), 'server', '.env'),
    path.resolve(__dirname, '../../.env'),
    path.resolve(process.cwd(), '.env'),
    path.resolve(process.cwd(), '..', '.env'),
    path.resolve(__dirname, '../../../.env'),
  ]),
);

for (const envPath of candidateEnvPaths) {
  if (fs.existsSync(envPath)) {
    dotenv.config({ path: envPath });
  }
}
dotenv.config();

// Auto-fill fallback aliases if set under alternative names
if (!process.env.MONGO_URI) {
  if (process.env.MONGODB_URI) {
    process.env.MONGO_URI = process.env.MONGODB_URI;
  } else if (process.env.MONGO_URL) {
    process.env.MONGO_URI = process.env.MONGO_URL;
  } else if (process.env.MONGO_APP_USER && process.env.MONGO_APP_PASSWORD) {
    const user = process.env.MONGO_APP_USER;
    const hostPort = process.env.MONGO_HOST_PORT || '27019';
    process.env.MONGO_URI = `mongodb://${user}:${process.env.MONGO_APP_PASSWORD}@127.0.0.1:${hostPort}/glome?authSource=glome`;
  } else if (process.env.MONGO_ROOT_PASSWORD) {
    const user = process.env.MONGO_ROOT_USER || 'glome_admin';
    const hostPort = process.env.MONGO_HOST_PORT || '27019';
    process.env.MONGO_URI = `mongodb://${user}:${process.env.MONGO_ROOT_PASSWORD}@127.0.0.1:${hostPort}/glome?authSource=admin`;
  } else if (process.env.NODE_ENV !== 'production') {
    process.env.MONGO_URI = 'mongodb://127.0.0.1:27017/glome';
  } else {
    process.env.MONGO_URI = 'mongodb://127.0.0.1:27019/glome';
  }
}

if (!process.env.CLIENT_URL) {
  if (process.env.APP_URL) {
    process.env.CLIENT_URL = process.env.APP_URL;
  } else if (process.env.NODE_ENV === 'production') {
    process.env.CLIENT_URL = 'https://glome.devsohail.tech';
  } else {
    process.env.CLIENT_URL = 'http://localhost:5717,http://localhost:5173';
  }
}

// Ensure APP_URL is strictly a single URL (never a comma-separated list of origins)
process.env.APP_URL = (process.env.APP_URL || process.env.CLIENT_URL || 'https://glome.devsohail.tech')
  .split(',')[0]
  .trim()
  .replace(/\/$/, '');

// Validate every environment variable once, at startup.
// If something is missing or wrong, the server refuses to start with a clear message.
export const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('production'),
    PORT: z.coerce.number().int().positive().default(5000),
    CLIENT_URL: z.string().min(1, 'CLIENT_URL is required').default('https://glome.devsohail.tech'),

    MONGO_URI: z.string().min(1, 'MONGO_URI is required').default('mongodb://127.0.0.1:27019/glome'),

    JWT_ACCESS_SECRET: z.string().min(32, 'JWT_ACCESS_SECRET must be at least 32 characters'),
    JWT_REFRESH_SECRET: z.string().min(32, 'JWT_REFRESH_SECRET must be at least 32 characters'),
    JWT_ACCESS_EXPIRES: z.string().default('15m'),
    JWT_REFRESH_EXPIRES: z.string().default('7d'),

    SMTP_HOST: z.string().optional(),
    SMTP_PORT: z.preprocess(
      (v) => (v === '' || v === null || v === undefined ? undefined : v),
      z.coerce.number().int().positive().optional(),
    ),
    SMTP_USER: z.string().optional(),
    SMTP_PASS: z.string().optional(),
    EMAIL_FROM: z.string().optional(),

    CLOUDINARY_CLOUD_NAME: z.string().optional(),
    CLOUDINARY_API_KEY: z.string().optional(),
    CLOUDINARY_API_SECRET: z.string().optional(),

    // Firebase web configuration is public. Provider switches stay off until configured.
    VITE_FIREBASE_API_KEY: z.string().optional(),
    VITE_FIREBASE_AUTH_DOMAIN: z.string().optional(),
    VITE_FIREBASE_PROJECT_ID: z.string().optional(),
    VITE_FIREBASE_APP_ID: z.string().optional(),
    FIREBASE_GOOGLE_ENABLED: z.enum(['true', 'false']).default('false'),
    FIREBASE_APPLE_ENABLED: z.enum(['true', 'false']).default('false'),

    // Explicit opt-in prevents test credentials from enabling checkout on a production site.
    STRIPE_MODE: z.enum(['off', 'test', 'live']).default('off'),
    STRIPE_SECRET_KEY: z.string().optional(),
    STRIPE_WEBHOOK_SECRET: z.string().optional(),

    // Gemini AI Shopping Guide + Vector Embedding RAG
    GEMINI_API_KEY: z.string().optional(),
    GEMINI_CHAT_MODEL: z.string().default('gemini-3.5-flash-lite'),
    GEMINI_FALLBACK_CHAT_MODEL: z.string().default('gemini-3.1-flash-lite'),
    GEMINI_EMBEDDING_MODEL: z.string().default('gemini-embedding-001'),
    GEMINI_EMBEDDING_DIMS: z.coerce.number().int().min(128).max(3072).default(768),

    // Background automations (abandoned carts, low stock, digests...). Turn off for tests / extra instances.
    CRON_ENABLED: z
      .enum(['true', 'false'])
      .default('true')
      .transform((v) => v === 'true'),
    // Explicit reverse-proxy hop count for Express `trust proxy` (e.g. 1 behind Nginx, 2 behind Cloudflare + Nginx).
    TRUST_PROXY_HOPS: z.preprocess(
      (v) => (v === '' || v === null || v === undefined ? undefined : v),
      z.coerce.number().int().min(0).max(5).optional(),
    ),
    // Public URL of the shop, used for links inside emails.
    APP_URL: z.string().url().default('https://glome.devsohail.tech'),
  })
  .superRefine((data, ctx) => {
    // In production, validate mandatory SMTP configuration unless explicitly bypassed for staging (INF-015)
    if (data.NODE_ENV === 'production' && process.env.ALLOW_SIMULATED_EMAIL !== 'true') {
      if (!data.SMTP_HOST || !data.SMTP_USER || !data.SMTP_PASS) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Production requires valid SMTP credentials (SMTP_HOST, SMTP_USER, SMTP_PASS) in .env (INF-015)',
          path: ['SMTP_HOST'],
        });
      }
    }
  });

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error('Invalid environment variables:');
  console.error(JSON.stringify(parsed.error.flatten().fieldErrors, null, 2));
  process.exit(1);
}

export const env = {
  ...parsed.data,
  TRUST_PROXY_HOPS: parsed.data.TRUST_PROXY_HOPS ?? (parsed.data.NODE_ENV === 'production' ? 1 : 0),
  APP_URL: parsed.data.APP_URL || parsed.data.CLIENT_URL.split(',')[0].trim(),
};
export const isProduction = env.NODE_ENV === 'production';

export const allowedClientOrigins = Array.from(
  new Set(
    isProduction
      ? env.CLIENT_URL.split(',').map((s) => s.trim()).filter(Boolean)
      : [
          ...env.CLIENT_URL.split(',').map((s) => s.trim()).filter(Boolean),
          'http://localhost:5717',
          'http://localhost:5173',
          'http://localhost:3000',
          'http://127.0.0.1:5717',
          'http://127.0.0.1:5173',
          'http://127.0.0.1:3000',
        ],
  ),
);

if (isProduction) {
  if (/change-me|glome_prod_access_secret|glome_prod_refresh_secret|glome_production_access|glome_production_refresh|super_secure/i.test(`${env.JWT_ACCESS_SECRET}${env.JWT_REFRESH_SECRET}`)) {
    console.error('Refusing to start in production with example or default JWT secrets.');
    process.exit(1);
  }

  if (!parsed.data.APP_URL) {
    console.error('APP_URL is required in production mode.');
    process.exit(1);
  }

  if (!env.SMTP_HOST || !env.SMTP_USER || !env.SMTP_PASS) {
    console.warn('WARNING: SMTP configuration (SMTP_HOST, SMTP_USER, SMTP_PASS) is not set. Outgoing emails will run in simulated mode.');
  }
}
