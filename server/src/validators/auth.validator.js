import { z } from 'zod';
import { email, password, phone, addressBody } from './common.js';

export const registerBody = z.object({
  name: z.string().trim().min(2, 'Enter your full name').max(80),
  email,
  password,
  phone: phone.optional(),
  marketingOptIn: z.boolean().default(false),
});

export const loginBody = z.object({
  email,
  password: z.string().min(1, 'Enter your password'),
  rememberMe: z.boolean().optional().default(false),
});

// Only Firebase-issued ID tokens are exchanged for a store session.
export const firebaseBody = z.object({
  idToken: z.string().min(100).max(16384),
  rememberMe: z.boolean().optional().default(false),
});

export const forgotBody = z.object({ email });

export const resetBody = z.object({
  token: z.string().min(20),
  password,
});

export const changePasswordBody = z.object({
  currentPassword: z.string().min(1),
  newPassword: password,
});

export const profileBody = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  phone: phone.optional(),
  marketingOptIn: z.boolean().optional(),
});

export const firstLoginPasswordBody = z.object({
  password,
});

export { addressBody };
