import bcrypt from 'bcryptjs';
import { randomBytes } from 'node:crypto';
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
import { sendPasswordResetEmail, sendWelcomeEmail, sendVerificationEmail } from './email/email.service.js';
import { Subscriber } from '../models/Subscriber.model.js';
import { logger } from '../utils/logger.js';
import { verifyFirebaseIdentity } from './firebase.service.js';

const MAX_SESSIONS = 5; // signed-in devices per account
const MAX_FAILED_LOGIN_ATTEMPTS = 5;
const LOCKOUT_DURATION_MS = 15 * 60 * 1000; // 15 minutes lockout

// Precomputed cost-12 bcrypt hash to preserve constant response time when an email does not exist
const DUMMY_HASH = '$2b$12$5CGrBY.BBlL3VfAiDUyINuiTkHGB6XJv8UjHkyOrjM5U08J/x6rd2';

// Creates a session: access token for the response body, refresh token for the cookie.
const startSession = async (user, meta = {}, rememberMe = false) => {
  const refreshToken = signRefreshToken(user, rememberMe);
  const now = new Date();
  const sessions = (user.refreshTokens || []).filter((t) => t.expiresAt > now);
  sessions.push({
    hash: hashToken(refreshToken),
    expiresAt: refreshExpiryDate(rememberMe),
    replacesHash: meta.replacesHash,
    rotatedAt: meta.rotatedAt,
  });

  user.refreshTokens = sessions.slice(-MAX_SESSIONS);
  user.lastLoginAt = now;
  await user.save();

  return { accessToken: signAccessToken(user), refreshToken, user, rememberMe };
};

export const registerCustomer = async ({ name, email, password, phone, marketingOptIn }) => {
  const exists = await User.exists({ email });
  if (exists) throw ApiError.conflict('Unable to complete registration. If you already have an account, please sign in.');

  const rawToken = randomToken();
  const user = await User.create({
    name,
    email,
    password,
    phone,
    marketingOptIn,
    role: ROLES.CUSTOMER,
    isEmailVerified: false,
    emailVerificationToken: hashToken(rawToken),
    emailVerificationExpires: new Date(Date.now() + 24 * 60 * 60 * 1000), // 24 hours
  });

  if (marketingOptIn) {
    await Subscriber.updateOne(
      { email },
      { $setOnInsert: { email, source: 'signup' }, $set: { status: 'subscribed' } },
      { upsert: true },
    ).catch(() => {});
  }

  const verifyUrl = `${env.APP_URL.replace(/\/$/, '')}/verify-email/${rawToken}`;
  sendVerificationEmail(user, verifyUrl).catch(() => {});
  sendWelcomeEmail(user, 'WELCOME10').catch(() => {});

  const fresh = await User.findById(user._id).select('+refreshTokens');
  return startSession(fresh);
};

export const login = async ({ email, password, rememberMe = false }) => {
  const user = await User.findOne({ email }).select('+password +refreshTokens +loginAttempts +lockUntil');

  if (!user) {
    // Constant-time execution to prevent email enumeration
    await bcrypt.compare(password, DUMMY_HASH);
    throw ApiError.unauthorized('Incorrect email or password');
  }

  // Reset login attempts if lockout expired so next single failure doesn't immediately re-lock
  if (user.lockUntil && user.lockUntil <= new Date()) {
    user.loginAttempts = 0;
    user.lockUntil = null;
  }

  // If currently locked out, execute compare to keep uniform timing and return generic error
  if (user.lockUntil && user.lockUntil > new Date()) {
    await bcrypt.compare(password, user.password || DUMMY_HASH);
    throw ApiError.unauthorized('Incorrect email or password');
  }

  const isMatch = await user.comparePassword(password);
  if (!isMatch) {
    const attempts = (user.loginAttempts || 0) + 1;
    const updates = { loginAttempts: attempts };
    if (attempts >= MAX_FAILED_LOGIN_ATTEMPTS) {
      updates.lockUntil = new Date(Date.now() + LOCKOUT_DURATION_MS);
    }
    await User.updateOne({ _id: user._id }, { $set: updates });
    throw ApiError.unauthorized('Incorrect email or password');
  }

  if (user.status === USER_STATUS.BLOCKED) {
    throw ApiError.forbidden('Your account is blocked. Contact support.');
  }

  if (user.loginAttempts > 0 || user.lockUntil) {
    user.loginAttempts = 0;
    user.lockUntil = null;
  }

  if (user.role === ROLES.SUPER_ADMIN) {
    logger.warn(`[SECURITY ALERT] Super Admin session authenticated: ${user.email}`);
  }

  return startSession(user, {}, rememberMe);
};

// Do not attach a provider to an existing account based on email alone.
export const loginWithFirebase = async ({ idToken, rememberMe = false }, verify = verifyFirebaseIdentity) => {
  const identity = await verify(idToken);
  // Wait for the unique identity index before accepting concurrent sign-ins.
  await User.init();
  let user = await User.findOne({ firebaseUid: identity.uid }).select('+refreshTokens +firebaseUid');
  if (!user) {
    if (await User.exists({ email: identity.email })) {
      throw ApiError.conflict('An account already uses this email. Sign in with your password and connect the provider in your profile.');
    }
    try {
      user = await User.create({
        name: identity.name || 'Customer',
        email: identity.email,
        // A random unknown password keeps password reset available without granting a guessed login.
        password: randomBytes(32).toString('hex'),
        role: ROLES.CUSTOMER,
        isEmailVerified: true,
        firebaseUid: identity.uid,
        connectedProviders: identity.provider ? [identity.provider] : [],
      });
      sendWelcomeEmail(user, 'WELCOME10').catch(() => {});
    } catch (error) {
      if (error.code !== 11000) throw error;
      user = await User.findOne({ firebaseUid: identity.uid }).select('+refreshTokens +firebaseUid');
      if (!user) throw ApiError.conflict('An account already uses this email. Sign in with your password and connect the provider in your profile.');
    }
  } else if (identity.provider && !user.connectedProviders?.includes(identity.provider)) {
    user.connectedProviders = [...(user.connectedProviders || []), identity.provider];
  }
  if (user.role !== ROLES.CUSTOMER || user.status === USER_STATUS.BLOCKED) {
    throw ApiError.forbidden('Provider sign-in is unavailable for this account.');
  }
  return startSession(user, {}, rememberMe);
};

// Linking requires an authenticated customer and a verified identity for the same email.
export const linkFirebaseAccount = async (actor, idToken, verify = verifyFirebaseIdentity) => {
  if (actor.role !== ROLES.CUSTOMER || actor.status === USER_STATUS.BLOCKED) throw ApiError.forbidden();
  const identity = await verify(idToken);
  await User.init();
  if (identity.email !== actor.email.toLowerCase()) {
    throw ApiError.badRequest('Use a provider account with the same email as your store account.');
  }
  try {
    const update = {
      // The provider has verified the same email, so outstanding verification links are no longer needed.
      $set: { firebaseUid: identity.uid, isEmailVerified: true },
      $unset: { emailVerificationToken: '', emailVerificationExpires: '' },
    };
    if (identity.provider) {
      update.$addToSet = { connectedProviders: identity.provider };
    }
    const updated = await User.findOneAndUpdate(
      { _id: actor._id, role: ROLES.CUSTOMER, status: USER_STATUS.ACTIVE,
        $or: [{ firebaseUid: { $exists: false } }, { firebaseUid: identity.uid }] },
      update,
      { returnDocument: 'after' },
    );
    if (!updated) throw ApiError.conflict('This store account already has a different provider connected.');
    return updated;
  } catch (error) {
    if (error.code === 11000) throw ApiError.conflict('This provider is already connected to another account.');
    throw error;
  }
};

// Grace window for concurrent refresh requests (e.g. multiple tabs or bootstrapSession race)
const REFRESH_GRACE_WINDOW_MS = process.env.NODE_ENV === 'test' ? 500 : 2500;

// Each refresh rotates one device's session. A parallel tab may share the response
// window without replacing the new cookie or invalidating another device.
export const refreshSession = async (token) => {
  if (!token) throw ApiError.unauthorized('No session');
  // Measure concurrent arrivals before MongoDB latency can skew the comparison.
  const receivedAt = new Date();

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
  const now = new Date();
  const isRememberMe = Boolean(payload.rememberMe);
  const refreshToken = signRefreshToken(user, isRememberMe);
  const newHash = hashToken(refreshToken);

  // Replace one matching session atomically. A separate pull and push exposed a gap to
  // parallel tabs and could restore tokens removed by logout or a password change.
  const rotated = await User.findOneAndUpdate(
    { _id: user._id, status: USER_STATUS.ACTIVE,
      refreshTokens: { $elemMatch: { hash, expiresAt: { $gt: now } } } },
    { $set: {
      'refreshTokens.$': {
        hash: newHash,
        expiresAt: refreshExpiryDate(isRememberMe),
        replacesHash: hash,
        rotatedAt: receivedAt,
      },
      lastLoginAt: now,
    } },
    { returnDocument: 'after' },
  );

  if (rotated) {
    return { accessToken: signAccessToken(rotated), refreshToken, user: rotated, rememberMe: isRememberMe };
  }

  // Token was not found in active refreshTokens. Check if it was rotated recently within the grace window
  const fresh = await User.findById(user._id).select('+refreshTokens');
  // Re-read account state after losing the update. Only a current session can share access.
  if (!fresh || fresh.status !== USER_STATUS.ACTIVE) throw ApiError.unauthorized('No active session');
  const recentRotation = fresh.refreshTokens?.find(
    (t) =>
      t.replacesHash === hash &&
      t.rotatedAt &&
      t.expiresAt > new Date() &&
      Math.abs(receivedAt.getTime() - t.rotatedAt.getTime()) < REFRESH_GRACE_WINDOW_MS,
  );

  if (recentRotation) {
    // Concurrent refresh race: return fresh access token safely
    return {
      accessToken: signAccessToken(fresh),
      user: fresh,
    };
  }

  // Reuse detection: token reused outside grace window revokes the compromised session lineage
  const descendantHashes = new Set();
  let currentTarget = hash;
  while (currentTarget) {
    const successor = fresh?.refreshTokens?.find((t) => t.replacesHash === currentTarget);
    if (successor && !descendantHashes.has(successor.hash)) {
      descendantHashes.add(successor.hash);
      currentTarget = successor.hash;
    } else {
      break;
    }
  }

  if (descendantHashes.size > 0) {
    await User.updateOne(
      { _id: user._id },
      { $pull: { refreshTokens: { hash: { $in: Array.from(descendantHashes) } } } },
    );
  } else {
    await User.updateOne(
      { _id: user._id },
      { $pull: { refreshTokens: { hash } } },
    );
  }

  throw ApiError.unauthorized('Session expired, please log in again');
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
  const user = await User.findOne({ email }).select('+passwordResetToken +passwordResetExpires');
  // Always answer the same way, so the form cannot be used to find out who has an account.
  if (!user || user.status === USER_STATUS.BLOCKED) return;

  // Throttle: If a reset was requested in the last 5 minutes (expiry is 30 mins, so > 25 mins remaining)
  if (user.passwordResetExpires && user.passwordResetExpires.getTime() - Date.now() > 25 * 60 * 1000) {
    return;
  }

  const raw = randomToken();
  user.passwordResetToken = hashToken(raw);
  user.passwordResetExpires = new Date(Date.now() + 30 * 60 * 1000);
  await user.save({ validateBeforeSave: false });

  const baseUrl = (env.APP_URL || env.CLIENT_URL || 'https://glome.devsohail.tech')
    .split(',')[0]
    .trim()
    .replace(/\/$/, '');
  const resetUrl = `${baseUrl}/reset-password/${raw}`;
  const sendRes = await sendPasswordResetEmail(user, resetUrl);
  if (sendRes && !sendRes.ok) {
    logger.error(`[auth:forgotPassword] Failed to send reset email to ${user.email}: ${sendRes.error}`);
    user.passwordResetToken = undefined;
    user.passwordResetExpires = undefined;
    await user.save({ validateBeforeSave: false }).catch(() => {});
  }
};

export const checkResetPasswordToken = async (token) => {
  if (!token) throw ApiError.badRequest('Reset token is required');
  const user = await User.findOne({
    passwordResetToken: hashToken(token),
    passwordResetExpires: { $gt: new Date() },
  });
  if (!user) {
    throw ApiError.badRequest('This reset link is invalid or has expired');
  }
  return { valid: true };
};

export const checkVerificationToken = async (token) => {
  if (!token) throw ApiError.badRequest('Verification token is required');
  const hashed = hashToken(token);
  const user = await User.findOne({
    emailVerificationToken: hashed,
    emailVerificationExpires: { $gt: new Date() },
  });
  if (!user) {
    throw ApiError.badRequest('This verification link is invalid or has expired');
  }
  return { email: user.email, valid: true };
};

export const verifyEmail = async (token) => {
  if (!token) throw ApiError.badRequest('Verification token is required');
  const hashed = hashToken(token);
  const user = await User.findOne({
    emailVerificationToken: hashed,
    emailVerificationExpires: { $gt: new Date() },
  });

  if (!user) {
    throw ApiError.badRequest('This verification link is invalid or has expired');
  }

  user.isEmailVerified = true;
  user.emailVerificationToken = undefined;
  user.emailVerificationExpires = undefined;
  await user.save({ validateBeforeSave: false });

  return { email: user.email, isEmailVerified: true };
};

export const resetPassword = async ({ token, password }) => {
  const user = await User.findOne({
    passwordResetToken: hashToken(token),
    passwordResetExpires: { $gt: new Date() },
  }).select('+passwordResetToken +passwordResetExpires +refreshTokens +loginAttempts +lockUntil');
  if (!user) throw ApiError.badRequest('This reset link is invalid or has expired');

  user.password = password;
  user.mustChangePassword = false;
  user.loginAttempts = 0;
  user.lockUntil = null;
  user.passwordResetToken = undefined;
  user.passwordResetExpires = undefined;
  user.refreshTokens = []; // sign out everywhere
  await user.save();
  return { _id: user._id, email: user.email };
};

export const changePassword = async (userId, { currentPassword, newPassword }) => {
  const user = await User.findById(userId).select('+password +refreshTokens');
  if (!(await user.comparePassword(currentPassword))) {
    throw ApiError.badRequest('Your current password is incorrect');
  }
  user.password = newPassword;
  user.mustChangePassword = false;
  user.refreshTokens = [];
  return startSession(user); // keep this device signed in
};

export const firstLoginPassword = async (userId, { password }) => {
  const user = await User.findById(userId).select('+password +refreshTokens');
  if (!user) throw ApiError.notFound('User not found');

  if (!user.mustChangePassword) {
    throw ApiError.forbidden('First-login password setup is only permitted for accounts that require an initial password change');
  }

  user.password = password;
  user.mustChangePassword = false;
  user.refreshTokens = [];
  await user.save();

  logger.info(`[auth:firstLoginPassword] Initial password configured and mustChangePassword cleared for ${user.email} (${user._id})`);
  return startSession(user);
};
