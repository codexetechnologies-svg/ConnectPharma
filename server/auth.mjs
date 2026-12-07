// Password + JWT authentication primitives for the Connect Pharma API.
// Stateless HS256 JWTs are carried in an HttpOnly cookie; passwords are hashed
// with bcrypt (cost 12). All functions here are dependency-injected friendly so
// they can be unit-tested without a database or network.

import bcrypt from 'bcryptjs';
import { SignJWT, jwtVerify } from 'jose';

export const SESSION_COOKIE = 'cp_session';
export const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 days
export const BCRYPT_COST = 12;
// bcrypt silently truncates inputs beyond 72 bytes; enforce the boundary so a
// password's effective entropy is never ambiguous.
export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_LENGTH = 72;

// Account roles mirror the account_role Postgres enum. There is no generic
// "user" role in this B2B marketplace: public sign-up is limited to business
// roles, and admin accounts are provisioned out-of-band.
export const SIGNUP_ROLES = Object.freeze(['supplier', 'medical_shop']);
export const ALL_ROLES = Object.freeze(['supplier', 'medical_shop', 'admin']);

export class LastAdminError extends Error {
  constructor(message = 'The last active admin account cannot be removed or demoted.') {
    super(message);
    this.name = 'LastAdminError';
    this.code = 'last_admin_lockout';
  }
}

export function normalizeEmail(value) {
  return typeof value === 'string' ? value.trim().toLowerCase() : '';
}

// Returns { ok: true } or { ok: false, error } describing the first problem.
export function validatePassword(password) {
  if (typeof password !== 'string' || password.length < PASSWORD_MIN_LENGTH) {
    return { ok: false, error: `Password must be at least ${PASSWORD_MIN_LENGTH} characters.` };
  }
  if (password.length > PASSWORD_MAX_LENGTH || Buffer.byteLength(password, 'utf8') > 72) {
    return { ok: false, error: `Password must be ${PASSWORD_MAX_LENGTH} characters or fewer.` };
  }
  return { ok: true };
}

export function validateSignupInput({ fullName, email, password, role }) {
  const hasName = fullName !== undefined && fullName !== null;
  const name = typeof fullName === 'string' ? fullName.trim().replace(/\s+/g, ' ') : null;
  const normalizedEmail = normalizeEmail(email);
  const passwordCheck = validatePassword(password);
  if (hasName && (typeof fullName !== 'string' || name.length < 2 || name.length > 120)) {
    return { ok: false, error: 'Full name must be 2–120 characters.' };
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail) || normalizedEmail.length > 320) {
    return { ok: false, error: 'Enter a valid email address.' };
  }
  if (!SIGNUP_ROLES.includes(role)) {
    return { ok: false, error: 'Choose a business account type: supplier or medical shop.' };
  }
  if (!passwordCheck.ok) return passwordCheck;
  return { ok: true, fullName: name, email: normalizedEmail, role };
}

export function validateLoginInput({ email, password }) {
  const normalizedEmail = normalizeEmail(email);
  if (!normalizedEmail || typeof password !== 'string' || !password) {
    return { ok: false, error: 'Invalid email or password' };
  }
  return { ok: true, email: normalizedEmail, password };
}

export function hashPassword(password) {
  return bcrypt.hash(password, BCRYPT_COST);
}

export function verifyPassword(password, hash) {
  return bcrypt.compare(password, hash || '');
}

// JWT secret resolution: JWT_SECRET preferred, SESSION_SECRET accepted as a
// fallback so existing deployments keep working. Returns null when neither is
// set — callers must fail closed in that case.
export function getJwtSecret(env = process.env) {
  for (const candidate of [env.JWT_SECRET, env.SESSION_SECRET]) {
    if (typeof candidate === 'string' && candidate.length >= 32) return candidate;
  }
  return null;
}

export async function signSessionToken({ userId, role }, secret) {
  return new SignJWT({ userId, role })
    .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
    .setIssuedAt()
    .setExpirationTime(`${SESSION_TTL_SECONDS}s`)
    .sign(new TextEncoder().encode(secret));
}

// Returns the payload on success, null on any verification failure. The
// algorithm allowlist prevents alg-confusion attacks (e.g. alg=none).
export async function verifySessionToken(token, secret) {
  if (typeof token !== 'string' || !token || !secret) return null;
  try {
    const { payload } = await jwtVerify(token, new TextEncoder().encode(secret), {
      algorithms: ['HS256']
    });
    if (typeof payload.userId !== 'string' || !ALL_ROLES.includes(payload.role)) return null;
    return payload;
  } catch {
    return null;
  }
}

export function sessionCookieOptions(env = process.env) {
  return {
    httpOnly: true,
    secure: env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: SESSION_TTL_SECONDS * 1000
  };
}

export function setSessionCookie(res, token, env = process.env) {
  res.cookie(SESSION_COOKIE, token, sessionCookieOptions(env));
}

export function clearSessionCookie(res, env = process.env) {
  res.clearCookie(SESSION_COOKIE, { ...sessionCookieOptions(env), maxAge: 0 });
}

// Never leak password_hash (or any future credential column) to clients.
export function publicUser(user) {
  if (!user) return null;
  const safe = { ...user };
  delete safe.password_hash;
  delete safe.passwordHash;
  delete safe.session_version;
  return safe;
}

// A user may hold a session while pending approval (needed for onboarding),
// but suspended/rejected accounts and explicitly deactivated rows are cut off.
export function isActiveUser(user) {
  if (!user) return false;
  if (user.is_active === false || user.isActive === false) return false;
  return !['suspended', 'rejected'].includes(user.status);
}

// Last-admin lockout: throws LastAdminError when demoting/deactivating/
// deleting `targetRole === 'admin'` would leave zero other active admins.
// `countOtherActiveAdmins` is injected so this stays unit-testable.
export async function assertNotLastActiveAdmin(countOtherActiveAdmins, targetUserId, targetRole) {
  if (targetRole !== 'admin') return;
  const others = await countOtherActiveAdmins(targetUserId);
  if (others === 0) throw new LastAdminError();
}
