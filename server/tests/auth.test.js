import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { startApp, stopApp, api, makeUser, User } from './helpers.js';
import { verifyRefreshToken } from '../src/services/token.service.js';
import { ApiError } from '../src/utils/ApiError.js';

before(startApp);
after(stopApp);

const cookieOf = (res) => res.headers.get('set-cookie')?.split(';')[0];

test('register always creates a customer, even if the request asks for admin', async () => {
  const res = await api('/auth/register', {
    method: 'POST',
    body: { name: 'Eve Attacker', email: 'eve@test.com', password: 'Passw0rd1', role: 'admin' },
  });
  assert.equal(res.status, 201);
  assert.equal(res.data.user.role, 'customer');
  assert.ok(res.data.accessToken);
  assert.ok(cookieOf(res), 'refresh cookie is set');
  assert.equal(res.data.user.password, undefined, 'password hash is never returned');
});

test('register rejects weak passwords and duplicate emails', async () => {
  const weak = await api('/auth/register', {
    method: 'POST',
    body: { name: 'Weak One', email: 'weak@test.com', password: 'short' },
  });
  assert.equal(weak.status, 400);

  await makeUser('customer', { email: 'dup@test.com' });
  const dup = await api('/auth/register', {
    method: 'POST',
    body: { name: 'Dup User', email: 'DUP@test.com', password: 'Passw0rd1' },
  });
  assert.equal(dup.status, 409);
});

test('login gives the same error for unknown email and wrong password', async () => {
  const user = await makeUser();
  const wrongPw = await api('/auth/login', { method: 'POST', body: { email: user.email, password: 'Nope1234' } });
  const unknown = await api('/auth/login', { method: 'POST', body: { email: 'ghost@test.com', password: 'Nope1234' } });
  assert.equal(wrongPw.status, 401);
  assert.equal(unknown.status, 401);
  assert.equal(wrongPw.message, unknown.message);
});

test('blocked users cannot log in', async () => {
  const user = await makeUser('customer', { status: 'blocked' });
  const res = await api('/auth/login', { method: 'POST', body: { email: user.email, password: 'Passw0rd1' } });
  assert.equal(res.status, 403);
});

test('refresh rotates the token and reuse of an old token revokes every session', async () => {
  const user = await makeUser();
  const login = await api('/auth/login', { method: 'POST', body: { email: user.email, password: 'Passw0rd1' } });
  const first = cookieOf(login);

  const rotated = await api('/auth/refresh', { method: 'POST', cookie: first });
  assert.equal(rotated.status, 200);
  const second = cookieOf(rotated);
  assert.notEqual(first, second);

  // Replaying the first (already used) token outside the grace window looks like theft.
  await new Promise((r) => setTimeout(r, 600));
  const replay = await api('/auth/refresh', { method: 'POST', cookie: first });
  assert.equal(replay.status, 401);

  // ...and the newest token no longer works either.
  const afterRevoke = await api('/auth/refresh', { method: 'POST', cookie: second });
  assert.equal(afterRevoke.status, 401);
});

test('token reuse detection revokes only compromised session family without logging out other devices (SRV-018)', async () => {
  const user = await makeUser();
  // Device A login
  const loginA = await api('/auth/login', { method: 'POST', body: { email: user.email, password: 'Passw0rd1' } });
  const firstA = cookieOf(loginA);

  // Device B login (separate device session)
  const loginB = await api('/auth/login', { method: 'POST', body: { email: user.email, password: 'Passw0rd1' } });
  const cookieB = cookieOf(loginB);

  // Rotate Device A's token
  const rotatedA = await api('/auth/refresh', { method: 'POST', cookie: firstA });
  assert.equal(rotatedA.status, 200);
  const secondA = cookieOf(rotatedA);

  // Replay old Device A token outside grace window
  await new Promise((r) => setTimeout(r, 600));
  const replayA = await api('/auth/refresh', { method: 'POST', cookie: firstA });
  assert.equal(replayA.status, 401);

  // Device A's rotated token is revoked
  const checkA = await api('/auth/refresh', { method: 'POST', cookie: secondA });
  assert.equal(checkA.status, 401);

  // Device B's session remains active and valid (no logout DoS)
  const checkB = await api('/auth/refresh', { method: 'POST', cookie: cookieB });
  assert.equal(checkB.status, 200);
  assert.ok(checkB.data.accessToken);
});

test('parallel refresh calls within grace window succeed without triggering reuse revocation', async () => {
  const user = await makeUser();
  const login = await api('/auth/login', { method: 'POST', body: { email: user.email, password: 'Passw0rd1' } });
  const cookie = cookieOf(login);

  // Both calls happen in parallel with the exact same initial refresh cookie
  const [res1, res2] = await Promise.all([
    api('/auth/refresh', { method: 'POST', cookie }),
    api('/auth/refresh', { method: 'POST', cookie }),
  ]);

  assert.equal(res1.status, 200);
  assert.equal(res2.status, 200);
  assert.ok(res1.data.accessToken);
  assert.ok(res2.data.accessToken);

  // Only the winning request writes a cookie, which must remain usable after both finish.
  const replacements = [cookieOf(res1), cookieOf(res2)].filter(Boolean);
  assert.equal(replacements.length, 1);
  const next = await api('/auth/refresh', { method: 'POST', cookie: replacements[0] });
  assert.equal(next.status, 200);
});

test('logout revokes the refresh token', async () => {
  const user = await makeUser();
  const login = await api('/auth/login', { method: 'POST', body: { email: user.email, password: 'Passw0rd1' } });
  const cookie = cookieOf(login);
  await api('/auth/logout', { method: 'POST', cookie });
  const res = await api('/auth/refresh', { method: 'POST', cookie });
  assert.equal(res.status, 401);
});

test('protected routes reject missing and tampered tokens', async () => {
  assert.equal((await api('/auth/me')).status, 401);
  assert.equal((await api('/auth/me', { token: 'not.a.token' })).status, 401);
});

test('forgot password answers the same for unknown emails, and reset works once', async () => {
  const user = await makeUser();
  const known = await api('/auth/forgot-password', { method: 'POST', body: { email: user.email } });
  const unknown = await api('/auth/forgot-password', { method: 'POST', body: { email: 'nobody@test.com' } });
  assert.equal(known.status, 200);
  assert.equal(known.message, unknown.message);

  // The raw token only exists in the email, so install a known one the same way the service does.
  const raw = crypto.randomBytes(32).toString('hex');
  await User.updateOne(
    { _id: user._id },
    {
      passwordResetToken: crypto.createHash('sha256').update(raw).digest('hex'),
      passwordResetExpires: new Date(Date.now() + 60000),
    },
  );
  const checkValid = await api(`/auth/reset-password/${raw}`);
  assert.equal(checkValid.status, 200);
  assert.equal(checkValid.data.valid, true);

  const checkInvalid = await api('/auth/reset-password/totally-invalid-token-123456');
  assert.equal(checkInvalid.status, 400);

  const reset = await api('/auth/reset-password', { method: 'POST', body: { token: raw, password: 'BrandNew123' } });
  assert.equal(reset.status, 200);

  const checkAfterReset = await api(`/auth/reset-password/${raw}`);
  assert.equal(checkAfterReset.status, 400);

  const again = await api('/auth/reset-password', { method: 'POST', body: { token: raw, password: 'Another123' } });
  assert.equal(again.status, 400);

  const login = await api('/auth/login', { method: 'POST', body: { email: user.email, password: 'BrandNew123' } });
  assert.equal(login.status, 200);
});

test('an old access token stops working after the password changes', async () => {
  const user = await makeUser();
  const login = await api('/auth/login', { method: 'POST', body: { email: user.email, password: 'Passw0rd1' } });
  const oldToken = login.data.accessToken;
  await new Promise((r) => setTimeout(r, 1100));

  const change = await api('/auth/change-password', {
    method: 'POST',
    token: oldToken,
    body: { currentPassword: 'Passw0rd1', newPassword: 'Changed1234' },
  });
  assert.equal(change.status, 200);
  assert.equal((await api('/auth/me', { token: oldToken })).status, 401);
  assert.equal((await api('/auth/me', { token: change.data.accessToken })).status, 200);
});

test('registration creates unverified account and email verification link verifies it', async () => {
  const email = 'verify-me@test.com';
  const reg = await api('/auth/register', {
    method: 'POST',
    body: { name: 'Verifiable User', email, password: 'Passw0rd1' },
  });
  assert.equal(reg.status, 201);
  assert.equal(reg.data.user.isEmailVerified, false);
  assert.equal(reg.data.user.marketingOptIn, false, 'marketingOptIn must default to false');

  const raw = crypto.randomBytes(32).toString('hex');
  await User.updateOne(
    { email },
    {
      emailVerificationToken: crypto.createHash('sha256').update(raw).digest('hex'),
      emailVerificationExpires: new Date(Date.now() + 60000),
    },
  );

  // Link prefetch (GET) does not consume token
  const checkRes = await api(`/auth/verify-email/${raw}`, { method: 'GET' });
  assert.equal(checkRes.status, 200);
  assert.equal(checkRes.data.valid, true);

  const stillUnverified = await User.findOne({ email });
  assert.equal(stillUnverified.isEmailVerified, false, 'GET must not consume verification token');

  // Actual confirmation (POST) consumes token
  const verifyRes = await api(`/auth/verify-email/${raw}`, { method: 'POST' });
  assert.equal(verifyRes.status, 200);
  assert.equal(verifyRes.data.isEmailVerified, true);

  const verifiedUser = await User.findOne({ email });
  assert.equal(verifiedUser.isEmailVerified, true);
});

test('account locks after 5 consecutive failed login attempts', async () => {
  const user = await makeUser('customer', { email: 'lockout@test.com' });

  for (let i = 0; i < 4; i++) {
    const fail = await api('/auth/login', {
      method: 'POST',
      body: { email: user.email, password: 'WrongPassword1' },
    });
    assert.equal(fail.status, 401);
  }

  // 5th failed attempt locks the account
  const fifthFail = await api('/auth/login', {
    method: 'POST',
    body: { email: user.email, password: 'WrongPassword1' },
  });
  assert.equal(fifthFail.status, 401);

  // Subsequent login attempt (even with correct password) returns generic 401 without revealing lockout
  const lockedRes = await api('/auth/login', {
    method: 'POST',
    body: { email: user.email, password: 'Passw0rd1' },
  });
  assert.equal(lockedRes.status, 401);
  assert.match(lockedRes.message, /Incorrect email or password/i);

  const lockedUser = await User.findById(user._id).select('+lockUntil +loginAttempts');
  assert.ok(lockedUser.lockUntil > new Date(), 'User must have lockUntil set in future');
  assert.equal(lockedUser.loginAttempts, 5);

  // When lockout expires, next login resets login attempts and lockUntil
  await User.updateOne({ _id: user._id }, { lockUntil: new Date(Date.now() - 1000) });
  const unlockedRes = await api('/auth/login', {
    method: 'POST',
    body: { email: user.email, password: 'Passw0rd1' },
  });
  assert.equal(unlockedRes.status, 200);

  const resetUser = await User.findById(user._id).select('+lockUntil +loginAttempts');
  assert.equal(resetUser.loginAttempts, 0);
  assert.equal(resetUser.lockUntil, null);
});

test('staff created with mustChangePassword must change password via /first-login-password', async () => {
  const staff = await makeUser('admin', { email: 'firstlogin@test.com', mustChangePassword: true });
  const loginRes = await api('/auth/login', {
    method: 'POST',
    body: { email: staff.email, password: 'Passw0rd1' },
  });
  assert.equal(loginRes.status, 200);
  assert.equal(loginRes.data.user.mustChangePassword, true);

  // Set permanent password
  const changeRes = await api('/auth/first-login-password', {
    method: 'POST',
    token: loginRes.data.accessToken,
    body: { password: 'NewPermPassword99' },
  });
  assert.equal(changeRes.status, 200);
  assert.equal(changeRes.data.user.mustChangePassword, false);

  // Logging in again with old password fails
  const oldLogin = await api('/auth/login', {
    method: 'POST',
    body: { email: staff.email, password: 'Passw0rd1' },
  });
  assert.equal(oldLogin.status, 401);

  // Logging in with new password succeeds and mustChangePassword is false
  const newLogin = await api('/auth/login', {
    method: 'POST',
    body: { email: staff.email, password: 'NewPermPassword99' },
  });
  assert.equal(newLogin.status, 200);
  assert.equal(newLogin.data.user.mustChangePassword, false);
});

test('users without mustChangePassword cannot call /first-login-password (SRV-003)', async () => {
  const user = await makeUser('customer', { email: 'regularuser@test.com', mustChangePassword: false });
  const loginRes = await api('/auth/login', {
    method: 'POST',
    body: { email: user.email, password: 'Passw0rd1' },
  });
  assert.equal(loginRes.status, 200);

  const blockedRes = await api('/auth/first-login-password', {
    method: 'POST',
    token: loginRes.data.accessToken,
    body: { password: 'HackedPassword123' },
  });
  assert.equal(blockedRes.status, 403);
});

test('rememberMe=true extends refresh token JWT exp and cookie max-age to 30 days (SRV-017)', async () => {
  const user = await makeUser();
  const loginRes = await api('/auth/login', {
    method: 'POST',
    body: { email: user.email, password: 'Passw0rd1', rememberMe: true },
  });
  assert.equal(loginRes.status, 200);

  const rawCookie = loginRes.headers.get('set-cookie');
  assert.ok(rawCookie);
  assert.match(rawCookie, /Max-Age=2592000/i, 'Cookie max-age should be 30 days (2592000s)');

  // Decode refresh token from cookie and verify expiration is 30 days
  const tokenVal = rawCookie.split(';')[0].replace(/^glome_refresh=/, '');
  const decoded = verifyRefreshToken(tokenVal);
  assert.equal(decoded.rememberMe, true);
  const lifetimeSecs = decoded.exp - decoded.iat;
  assert.equal(lifetimeSecs, 30 * 24 * 60 * 60, 'JWT lifetime should be 30 days in seconds');

  // Verify refresh preserves rememberMe
  const refreshRes = await api('/auth/refresh', {
    method: 'POST',
    cookie: rawCookie.split(';')[0],
  });
  assert.equal(refreshRes.status, 200);
  const refreshedCookie = refreshRes.headers.get('set-cookie');
  assert.match(refreshedCookie, /Max-Age=2592000/i);
  const refreshedTokenVal = refreshedCookie.split(';')[0].replace(/^glome_refresh=/, '');
  const refreshedDecoded = verifyRefreshToken(refreshedTokenVal);
  assert.equal(refreshedDecoded.rememberMe, true);
});

test('ApiError.badGateway and internal return 502 and 500 respectively (SRV-016)', () => {
  const bg = ApiError.badGateway('Cloudinary unavailable', { service: 'cloudinary' });
  assert.equal(bg.statusCode, 502);
  assert.equal(bg.message, 'Cloudinary unavailable');
  assert.deepEqual(bg.details, { service: 'cloudinary' });

  const internal = ApiError.internal('Database corrupted');
  assert.equal(internal.statusCode, 500);
  assert.equal(internal.message, 'Database corrupted');
});
