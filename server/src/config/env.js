import 'dotenv/config';
import { z } from 'zod';

// Validate every environment variable once, at startup.
// If something is missing or wrong, the server refuses to start with a clear message.
const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(5000),
  CLIENT_URL: z.string().min(1, 'CLIENT_URL is required'),

  MONGO_URI: z.string().min(1, 'MONGO_URI is required'),

  JWT_ACCESS_SECRET: z.string().min(32, 'JWT_ACCESS_SECRET must be at least 32 characters'),
  JWT_REFRESH_SECRET: z.string().min(32, 'JWT_REFRESH_SECRET must be at least 32 characters'),
  JWT_ACCESS_EXPIRES: z.string().default('15m'),
  JWT_REFRESH_EXPIRES: z.string().default('7d'),

  SMTP_HOST: z.string().optional(),
  SMTP_PORT: z.coerce.number().int().positive().optional(),
  SMTP_USER: z.string().optional(),
  SMTP_PASS: z.string().optional(),
  EMAIL_FROM: z.string().optional(),

  CLOUDINARY_CLOUD_NAME: z.string().optional(),
  CLOUDINARY_API_KEY: z.string().optional(),
  CLOUDINARY_API_SECRET: z.string().optional(),

  STRIPE_SECRET_KEY: z.string().optional(),
  STRIPE_WEBHOOK_SECRET: z.string().optional(),

  // Background automations (abandoned carts, low stock, digests...). Turn off for tests / extra instances.
  CRON_ENABLED: z
    .enum(['true', 'false'])
    .default('true')
    .transform((v) => v === 'true'),
  // Public URL of the shop, used for links inside emails.
  APP_URL: z.string().url().optional(),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error('Invalid environment variables:');
  console.error(JSON.stringify(parsed.error.flatten().fieldErrors, null, 2));
  process.exit(1);
}

export const env = { ...parsed.data, APP_URL: parsed.data.APP_URL || parsed.data.CLIENT_URL.split(',')[0].trim() };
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
