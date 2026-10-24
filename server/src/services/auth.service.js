import { User } from '../models/User.model.js';
import { ROLES, USER_STATUS } from '../constants/roles.js';
import { ApiError } from '../utils/ApiError.js';
import { env } from '../config/env.js';
import {
  hashToken,
  randomToken,
  refreshExpiryDate,
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken,
} from './token.service.js';
import { sendPasswordResetEmail, sendWelcomeEmail } from './email/email.service.js';
import { Subscriber } from '../models/Subscriber.model.js';

const MAX_SESSIONS = 5; // signed-in devices per account

// Creates a session: access token for the response body, refresh token for the cookie.
const startSession = async (user) => {
  const refreshToken = signRefreshToken(user);
  const now = new Date();
  const sessions = (user.refreshTokens || []).filter((t) => t.expiresAt > now);
  sessions.push({ hash: hashToken(refreshToken), expiresAt: refreshExpiryDate() });

  user.refreshTokens = sessions.slice(-MAX_SESSIONS);
  user.lastLoginAt = now;
  await user.save();

  return { accessToken: signAccessToken(user), refreshToken, user };
};

export const registerCustomer = async ({ name, email, password, phone, marketingOptIn }) => {
  const exists = await User.exists({ email });
  if (exists) throw ApiError.conflict('An account with this email already exists');

  // The role is ALWAYS customer here. Staff accounts are created by the owner.
  const user = await User.create({
    name,
    email,
    password,
    phone,
    marketingOptIn,
    role: ROLES.CUSTOMER,
    isEmailVerified: true,
  });

  if (marketingOptIn) {
    await Subscriber.updateOne(
      { email },
      { $setOnInsert: { email, source: 'signup' }, $set: { status: 'subscribed' } },
      { upsert: true },
    ).catch(() => {});
  }

  sendWelcomeEmail(user, 'WELCOME10').catch(() => {});

  const fresh = await User.findById(user._id).select('+refreshTokens');
  return startSession(fresh);
};

export const login = async ({ email, password }) => {
  const user = await User.findOne({ email }).select('+password +refreshTokens');
  // Same message for "no such user" and "wrong password" so emails cannot be probed.
  if (!user || !(await user.comparePassword(password))) {
    throw ApiError.unauthorized('Incorrect email or password');
  }
  if (user.status === USER_STATUS.BLOCKED) {
    throw ApiError.forbidden('Your account is blocked. Contact support.');
  }
  return startSession(user);
};

// Refresh-token rotation: every refresh replaces the old token.
// A token that is valid but unknown means it was already used, which suggests theft,
// so every session of that account is revoked.
export const refreshSession = async (token) => {
  if (!token) throw ApiError.unauthorized('No session');

  let payload;
  try {
    payload = verifyRefreshToken(token);
  } catch {
    throw ApiError.unauthorized('Session expired, please log in again');
  }

  const user = await User.findById(payload.sub).select('+refreshTokens');
  if (!user) throw ApiError.unauthorized('Session expired, please log in again');
  if (user.status === USER_STATUS.BLOCKED) throw ApiError.forbidden('Your account is blocked');

  const hash = hashToken(token);
  const known = user.refreshTokens?.some((t) => t.hash === hash);
  if (!known) {
    user.refreshTokens = [];
    await user.save();
    throw ApiError.unauthorized('Session expired, please log in again');
  }

  user.refreshTokens = user.refreshTokens.filter((t) => t.hash !== hash);
  return startSession(user);
};

export const logout = async (token) => {
  if (!token) return;
  try {
    const payload = verifyRefreshToken(token);
    await User.updateOne(
      { _id: payload.sub },
      { $pull: { refreshTokens: { hash: hashToken(token) } } },
    );
  } catch {
    // An invalid token means there is nothing to revoke.
  }
};

export const forgotPassword = async (email) => {
  const user = await User.findOne({ email });
  // Always answer the same way, so the form cannot be used to find out who has an account.
  if (!user || user.status === USER_STATUS.BLOCKED) return;

  const raw = randomToken();
  user.passwordResetToken = hashToken(raw);
  user.passwordResetExpires = new Date(Date.now() + 30 * 60 * 1000);
  await user.save({ validateBeforeSave: false });

  const resetUrl = `${env.APP_URL.replace(/\/$/, '')}/reset-password/${raw}`;
  await sendPasswordResetEmail(user, resetUrl);
};

export const resetPassword = async ({ token, password }) => {
  const user = await User.findOne({
    passwordResetToken: hashToken(token),
    passwordResetExpires: { $gt: new Date() },
  }).select('+passwordResetToken +passwordResetExpires +refreshTokens');
  if (!user) throw ApiError.badRequest('This reset link is invalid or has expired');

  user.password = password;
  user.passwordResetToken = undefined;
  user.passwordResetExpires = undefined;
  user.refreshTokens = []; // sign out everywhere
  await user.save();
};

export const changePassword = async (userId, { currentPassword, newPassword }) => {
  const user = await User.findById(userId).select('+password +refreshTokens');
  if (!(await user.comparePassword(currentPassword))) {
    throw ApiError.badRequest('Your current password is incorrect');
  }
  user.password = newPassword;
  user.refreshTokens = [];
  await user.save();
  return startSession(user); // keep this device signed in
};
