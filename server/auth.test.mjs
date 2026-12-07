import test from 'node:test';
import assert from 'node:assert/strict';
import {
  LastAdminError,
  SESSION_COOKIE,
  assertNotLastActiveAdmin,
  clearSessionCookie,
  getJwtSecret,
  hashPassword,
  isActiveUser,
  normalizeEmail,
  publicUser,
  sessionCookieOptions,
  setSessionCookie,
  signSessionToken,
  validateLoginInput,
  validatePassword,
  validateSignupInput,
  verifyPassword,
  verifySessionToken
} from './auth.mjs';

const SECRET = 'test-secret-that-is-at-least-32-bytes-long!!';

test('validatePassword enforces the 8-72 character boundary', () => {
  assert.equal(validatePassword('short').ok, false);
  assert.equal(validatePassword('1234567').ok, false);
  assert.equal(validatePassword('12345678').ok, true);
  assert.equal(validatePassword('x'.repeat(72)).ok, true);
  assert.equal(validatePassword('x'.repeat(73)).ok, false);
  // Multibyte characters count toward bcrypt's 72-byte limit.
  assert.equal(validatePassword('é'.repeat(40)).ok, false);
  assert.equal(validatePassword('é'.repeat(30)).ok, true);
});

test('validateSignupInput normalizes email and rejects bad roles', () => {
  const withoutName = validateSignupInput({
    email: '  JANE@Example.COM ',
    password: 'correct horse battery',
    role: 'supplier'
  });
  assert.equal(withoutName.ok, true);
  assert.equal(withoutName.fullName, null);
  assert.equal(withoutName.email, 'jane@example.com');

  const ok = validateSignupInput({
    fullName: '  Jane   Doe ',
    email: '  JANE@Example.COM ',
    password: 'correct horse battery',
    role: 'supplier'
  });
  assert.equal(ok.ok, true);
  assert.equal(ok.email, 'jane@example.com');
  assert.equal(ok.fullName, 'Jane Doe');

  assert.equal(validateSignupInput({ fullName: 'A', email: 'a@b.co', password: 'longenough1', role: 'supplier' }).ok, false);
  assert.equal(validateSignupInput({ fullName: 'Jane Doe', email: 'not-an-email', password: 'longenough1', role: 'supplier' }).ok, false);
  assert.equal(validateSignupInput({ fullName: 'Jane Doe', email: 'j@d.co', password: 'longenough1', role: 'admin' }).ok, false);
  assert.equal(validateSignupInput({ fullName: 'Jane Doe', email: 'j@d.co', password: 'x'.repeat(73), role: 'medical_shop' }).ok, false);
});

test('validateLoginInput returns a generic credential error shape', () => {
  assert.equal(validateLoginInput({ email: '', password: '' }).ok, false);
  const ok = validateLoginInput({ email: ' User@Example.com ', password: 'pw' });
  assert.equal(ok.ok, true);
  assert.equal(ok.email, 'user@example.com');
});

test('bcrypt hash/verify roundtrip and rejects wrong passwords', async () => {
  const hash = await hashPassword('sup3r-secret-password');
  assert.match(hash, /^\$2[aby]\$12\$/);
  assert.equal(hash.includes('sup3r-secret-password'), false);
  assert.equal(await verifyPassword('sup3r-secret-password', hash), true);
  assert.equal(await verifyPassword('wrong-password', hash), false);
  assert.equal(await verifyPassword('anything', ''), false);
});

test('JWT sign/verify roundtrip with HS256 only', async () => {
  const token = await signSessionToken({ userId: 'user-123', role: 'admin' }, SECRET);
  const payload = await verifySessionToken(token, SECRET);
  assert.equal(payload.userId, 'user-123');
  assert.equal(payload.role, 'admin');

  // Wrong secret and tampered payloads are rejected.
  assert.equal(await verifySessionToken(token, 'a-different-secret-that-is-32-bytes!!'), null);
  assert.equal(await verifySessionToken(token + 'x', SECRET), null);
  assert.equal(await verifySessionToken('not-a-jwt', SECRET), null);
  assert.equal(await verifySessionToken('', SECRET), null);

  // alg=none confusion tokens are rejected by the algorithm allowlist.
  const noneToken = 'eyJhbGciOiJub25lIiwidHlwIjoiSldUIn0.eyJ1c2VySWQiOiJ1Iiwicm9sZSI6ImFkbWluIn0.';
  assert.equal(await verifySessionToken(noneToken, SECRET), null);
});

test('session cookie options are HttpOnly, lax, root-pathed, secure in production', () => {
  const dev = sessionCookieOptions({ NODE_ENV: 'development' });
  assert.equal(dev.httpOnly, true);
  assert.equal(dev.sameSite, 'lax');
  assert.equal(dev.path, '/');
  assert.equal(dev.secure, false);
  const prod = sessionCookieOptions({ NODE_ENV: 'production' });
  assert.equal(prod.secure, true);
});

test('setSessionCookie/clearSessionCookie emit expected Set-Cookie headers', () => {
  const res = { cookieCalls: [], clearCalls: [], cookie(...args) { this.cookieCalls.push(args); }, clearCookie(...args) { this.clearCalls.push(args); } };
  setSessionCookie(res, 'tok', { NODE_ENV: 'test' });
  assert.equal(res.cookieCalls[0][0], SESSION_COOKIE);
  assert.equal(res.cookieCalls[0][1], 'tok');
  assert.equal(res.cookieCalls[0][2].httpOnly, true);
  clearSessionCookie(res, { NODE_ENV: 'test' });
  assert.equal(res.clearCalls[0][0], SESSION_COOKIE);
});

test('publicUser strips password_hash and session_version', () => {
  const safe = publicUser({
    id: 'u1', email: 'a@b.co', role: 'supplier', status: 'approved',
    password_hash: 'SECRET', passwordHash: 'SECRET2', session_version: 3, fullName: 'A'
  });
  assert.equal(safe.password_hash, undefined);
  assert.equal(safe.passwordHash, undefined);
  assert.equal(safe.session_version, undefined);
  assert.equal(safe.email, 'a@b.co');
  assert.equal(publicUser(null), null);
});

test('isActiveUser blocks suspended/rejected/deactivated accounts only', () => {
  assert.equal(isActiveUser({ status: 'pending', isActive: true }), true);
  assert.equal(isActiveUser({ status: 'approved', isActive: true }), true);
  assert.equal(isActiveUser({ status: 'suspended', isActive: true }), false);
  assert.equal(isActiveUser({ status: 'rejected', isActive: true }), false);
  assert.equal(isActiveUser({ status: 'approved', isActive: false }), false);
  assert.equal(isActiveUser(null), false);
});

test('last-admin lockout blocks removing the final active admin', async () => {
  const countZero = async () => 0;
  const countTwo = async () => 2;
  await assert.rejects(
    assertNotLastActiveAdmin(countZero, 'admin-1', 'admin'),
    (error) => error instanceof LastAdminError && error.code === 'last_admin_lockout'
  );
  await assertNotLastActiveAdmin(countTwo, 'admin-1', 'admin');
  // Non-admin targets are never blocked.
  await assertNotLastActiveAdmin(countZero, 'user-1', 'supplier');
});

test('getJwtSecret prefers JWT_SECRET and falls back to SESSION_SECRET', () => {
  assert.equal(getJwtSecret({ JWT_SECRET: 'j'.repeat(32), SESSION_SECRET: 's'.repeat(32) }), 'j'.repeat(32));
  assert.equal(getJwtSecret({ SESSION_SECRET: 's'.repeat(32) }), 's'.repeat(32));
  assert.equal(getJwtSecret({ JWT_SECRET: 'short', SESSION_SECRET: 's'.repeat(32) }), 's'.repeat(32));
  assert.equal(getJwtSecret({}), null);
});

test('normalizeEmail lowercases and trims', () => {
  assert.equal(normalizeEmail('  Foo@Bar.COM '), 'foo@bar.com');
  assert.equal(normalizeEmail(42), '');
});
