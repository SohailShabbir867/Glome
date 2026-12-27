import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startApp, stopApp, api, makeUser, User } from './helpers.js';
import { validateFirebaseClaims, verifyFirebaseIdentity } from '../src/services/firebase.service.js';
import { linkFirebaseAccount, loginWithFirebase } from '../src/services/auth.service.js';
import { env } from '../src/config/env.js';

before(startApp);
after(stopApp);

const configured = { google: true, apple: false };
const now = Math.floor(Date.now() / 1000);
const claims = { uid: 'google-user-1', email: 'social@example.test', email_verified: true,
  name: 'Social Shopper', auth_time: now, firebase: { sign_in_provider: 'google.com' } };
const verified = async () => ({ uid: claims.uid, email: claims.email, name: claims.name, provider: 'google' });

test('provider claims require a recent verified email and an enabled provider', () => {
  const valid = validateFirebaseClaims(claims, configured, now * 1000);
  assert.equal(valid.uid, claims.uid);
  assert.equal(valid.provider, 'google');
  const appleValid = validateFirebaseClaims(
    { ...claims, firebase: { sign_in_provider: 'apple.com' } },
    { google: false, apple: true },
    now * 1000,
  );
  assert.equal(appleValid.provider, 'apple');
  for (const invalid of [
    { ...claims, email_verified: false },
    { ...claims, auth_time: now - 301 },
    { ...claims, auth_time: now + 31 },
    { ...claims, firebase: { sign_in_provider: 'apple.com' } },
    { ...claims, firebase: { sign_in_provider: 'password' } },
    { ...claims, email: 'not-an-email' },
  ]) assert.throws(() => validateFirebaseClaims(invalid, configured, now * 1000), /could not be verified/);
});

test('social login creates only a customer and keeps its identity out of the response', async () => {
  const first = await loginWithFirebase({ idToken: 'unused' }, verified);
  const second = await loginWithFirebase({ idToken: 'unused' }, verified);
  assert.equal(String(first.user._id), String(second.user._id));
  assert.equal(first.user.role, 'customer');
  assert.equal(first.user.isEmailVerified, true);
  assert.deepEqual(first.user.connectedProviders, ['google']);
  assert.equal(first.user.toJSON().firebaseUid, undefined);
  assert.equal(await User.countDocuments({ email: claims.email }), 1);
});

test('an existing email is not linked without a signed-in customer', async () => {
  const owner = await makeUser('customer', { email: 'existing@example.test' });
  const other = await makeUser('customer');
  const identity = async () => ({ uid: 'google-existing', email: owner.email, name: owner.name, provider: 'google' });
  await assert.rejects(loginWithFirebase({ idToken: 'unused' }, identity), /already uses this email/);
  await assert.rejects(linkFirebaseAccount(other, 'unused', identity), /same email/);
  const linked = await linkFirebaseAccount(owner, 'unused', identity);
  assert.equal(linked.isEmailVerified, true);
  assert.deepEqual(linked.connectedProviders, ['google']);
  const session = await loginWithFirebase({ idToken: 'unused' }, identity);
  assert.equal(String(session.user._id), String(owner._id));
});

test('staff and blocked customers cannot use a connected provider', async () => {
  const staff = await makeUser('admin');
  const staffIdentity = async () => ({ uid: 'staff-provider', email: staff.email });
  await assert.rejects(linkFirebaseAccount(staff, 'unused', staffIdentity), /permission/i);
  const customer = await makeUser('customer');
  const identity = async () => ({ uid: 'blocked-provider', email: customer.email });
  await linkFirebaseAccount(customer, 'unused', identity);
  await User.updateOne({ _id: customer._id }, { $set: { status: 'blocked' } });
  await assert.rejects(loginWithFirebase({ idToken: 'unused' }, identity), /unavailable/i);
});

test('a provider cannot be linked to two customer accounts', async () => {
  const first = await makeUser('customer');
  const second = await makeUser('customer');
  await linkFirebaseAccount(first, 'unused', async () => ({ uid: 'shared-provider', email: first.email }));
  await assert.rejects(
    linkFirebaseAccount(second, 'unused', async () => ({ uid: 'shared-provider', email: second.email })),
    /already connected/,
  );
});

test('unconfigured or forged token exchanges fail without creating an account', async () => {
  const providers = await api('/auth/providers');
  assert.equal(providers.status, 200);
  assert.equal(providers.data.config, null);
  assert.equal(providers.data.google, false);
  const result = await api('/auth/firebase', { method: 'POST', body: { idToken: 'x'.repeat(100) } });
  assert.equal(result.status, 400);
});

test('a forged token is rejected even when Google is enabled', async () => {
  const saved = { ...env };
  try {
    Object.assign(env, { VITE_FIREBASE_API_KEY: 'test-key', VITE_FIREBASE_AUTH_DOMAIN: 'example.firebaseapp.com',
      VITE_FIREBASE_PROJECT_ID: 'example-project', VITE_FIREBASE_APP_ID: 'test-app',
      FIREBASE_GOOGLE_ENABLED: 'true' });
    await assert.rejects(verifyFirebaseIdentity('x'.repeat(100)), /could not be verified/);
  } finally {
    Object.assign(env, saved);
  }
});
