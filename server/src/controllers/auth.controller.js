import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/apiResponse.js';
import * as authService from '../services/auth.service.js';
import { REFRESH_COOKIE, refreshCookieOptions, getRefreshCookieOptions } from '../services/token.service.js';
import { audit } from '../services/audit.service.js';
import { publicFirebaseConfig } from '../services/firebase.service.js';

// Sends the access token in the body and the refresh token in an httpOnly cookie
// (JavaScript on the page can never read it, which protects against XSS theft).
const respondWithSession = (res, { accessToken, refreshToken, user, rememberMe }, message, statusCode = 200) => {
  if (refreshToken) {
    res.cookie(REFRESH_COOKIE, refreshToken, getRefreshCookieOptions(rememberMe));
  }
  return sendSuccess(res, { statusCode, message, data: { accessToken, user } });
};

export const register = asyncHandler(async (req, res) => {
  const session = await authService.registerCustomer(req.validated.body);
  await audit(
    { user: session.user, ip: req.ip },
    { action: 'auth.register', entity: 'User', entityId: session.user?._id, summary: `New account registered: ${session.user?.email}` }
  );
  return respondWithSession(res, session, 'Account created', 201);
});

export const login = asyncHandler(async (req, res) => {
  const session = await authService.login(req.validated.body);
  await audit(
    { user: session.user, ip: req.ip },
    { action: 'auth.login', entity: 'User', entityId: session.user?._id, summary: `${session.user?.email} (${session.user?.role}) signed in` }
  );
  return respondWithSession(res, session, 'Logged in');
});

// Publish only the Firebase web configuration and explicitly enabled providers.
export const providers = asyncHandler(async (req, res) =>
  sendSuccess(res, { data: publicFirebaseConfig() }),
);

export const firebaseLogin = asyncHandler(async (req, res) => {
  const session = await authService.loginWithFirebase(req.validated.body);
  await audit({ user: session.user, ip: req.ip }, {
    action: 'auth.login', entity: 'User', entityId: session.user._id,
    summary: 'Customer signed in with a connected provider',
  });
  return respondWithSession(res, session, 'Logged in');
});

export const firebaseLink = asyncHandler(async (req, res) => {
  const user = await authService.linkFirebaseAccount(req.user, req.validated.body.idToken);
  await audit(req, { action: 'auth.link', entity: 'User', entityId: req.user._id, summary: 'Connected a sign-in provider' });
  return sendSuccess(res, { message: 'Sign-in provider connected', data: { user } });
});

export const refresh = asyncHandler(async (req, res) => {
  const session = await authService.refreshSession(req.cookies?.[REFRESH_COOKIE]);
  return respondWithSession(res, session, 'Session refreshed');
});

export const logout = asyncHandler(async (req, res) => {
  await authService.logout(req.cookies?.[REFRESH_COOKIE]);
  if (req.user) {
    await audit(req, { action: 'auth.logout', entity: 'User', entityId: req.user._id, summary: `${req.user.email} signed out` });
  }
  res.clearCookie(REFRESH_COOKIE, { ...refreshCookieOptions, maxAge: undefined });
  return sendSuccess(res, { message: 'Logged out' });
});

export const forgotPassword = asyncHandler(async (req, res) => {
  await authService.forgotPassword(req.validated.body.email);
  return sendSuccess(res, {
    message: 'If an account exists for that email, a reset link is on its way',
  });
});

export const resetPassword = asyncHandler(async (req, res) => {
  const resetUser = await authService.resetPassword(req.validated.body);
  await audit(
    { ip: req.ip },
    {
      action: 'auth.reset_password',
      entity: 'User',
      entityId: resetUser?._id,
      summary: `Password reset completed for ${resetUser?.email || 'user'}`,
    },
  );
  return sendSuccess(res, { message: 'Password updated. You can log in now' });
});

export const changePassword = asyncHandler(async (req, res) => {
  const session = await authService.changePassword(req.user._id, req.validated.body);
  await audit(req, { action: 'auth.change_password', entity: 'User', entityId: req.user._id, summary: `Password changed for ${req.user.email}` });
  return respondWithSession(res, session, 'Password updated');
});

export const firstLoginPassword = asyncHandler(async (req, res) => {
  const session = await authService.firstLoginPassword(req.user._id, req.validated.body);
  await audit(req, { action: 'auth.first_login_password', entity: 'User', entityId: req.user._id, summary: `Initial password configured for ${req.user.email}` });
  return respondWithSession(res, session, 'Password set successfully');
});

export const checkVerifyEmailToken = asyncHandler(async (req, res) => {
  const token = req.params.token || req.query?.token;
  const result = await authService.checkVerificationToken(token);
  return sendSuccess(res, { message: 'Token is valid', data: result });
});

export const verifyEmail = asyncHandler(async (req, res) => {
  const token = req.params.token || req.body?.token;
  const result = await authService.verifyEmail(token);
  return sendSuccess(res, { message: 'Email verified successfully', data: result });
});

export const checkResetPasswordToken = asyncHandler(async (req, res) => {
  const token = req.params.token || req.query?.token;
  const result = await authService.checkResetPasswordToken(token);
  return sendSuccess(res, { message: 'Reset token is valid', data: result });
});

export const me = asyncHandler(async (req, res) => sendSuccess(res, { data: { user: req.user } }));

