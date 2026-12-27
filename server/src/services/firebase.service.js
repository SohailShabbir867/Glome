import { initializeApp, getApps } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { env } from '../config/env.js';
import { ApiError } from '../utils/ApiError.js';

// Firebase's web app identifiers are intended to be public. Never expose service-account keys.
export function publicFirebaseConfig() {
  const { VITE_FIREBASE_API_KEY: apiKey, VITE_FIREBASE_AUTH_DOMAIN: authDomain,
    VITE_FIREBASE_PROJECT_ID: projectId, VITE_FIREBASE_APP_ID: appId } = env;
  const configured = Boolean(apiKey && authDomain && projectId && appId);
  const google = configured && env.FIREBASE_GOOGLE_ENABLED === 'true';
  const apple = configured && env.FIREBASE_APPLE_ENABLED === 'true';
  return {
    google,
    apple,
    config: google || apple ? { apiKey, authDomain, projectId, appId } : null,
  };
}

// Verify Firebase's signature, audience, issuer and expiry on the server.
export async function verifyFirebaseIdentity(idToken) {
  const settings = publicFirebaseConfig();
  if (!settings.config) throw ApiError.badRequest('Provider sign-in is not available right now');
  const app = getApps().find((item) => item.name === 'glome-firebase') ||
    initializeApp({ projectId: settings.config.projectId }, 'glome-firebase');
  let claims;
  try {
    claims = await getAuth(app).verifyIdToken(idToken);
  } catch {
    throw ApiError.unauthorized('Provider sign-in could not be verified. Please try again.');
  }
  return validateFirebaseClaims(claims, settings);
}

// Require a recent, verified Google or Apple sign-in for both linking and authentication.
export function validateFirebaseClaims(claims, settings, now = Date.now()) {
  const provider = claims.firebase?.sign_in_provider;
  const enabled = (provider === 'google.com' && settings.google) || (provider === 'apple.com' && settings.apple);
  const seconds = Math.floor(now / 1000);
  if (!enabled || typeof claims.uid !== 'string' || !claims.uid || claims.uid.length > 128 || claims.email_verified !== true ||
      typeof claims.email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(claims.email) ||
      claims.email.length > 254 || !Number.isInteger(claims.auth_time) ||
      claims.auth_time > seconds + 30 || claims.auth_time < seconds - 300) {
    throw ApiError.unauthorized('Provider sign-in could not be verified. Please try again.');
  }
  return {
    uid: claims.uid,
    email: claims.email.trim().toLowerCase(),
    name: String(claims.name || '').trim().slice(0, 80),
    provider: provider === 'apple.com' ? 'apple' : 'google',
  };
}
