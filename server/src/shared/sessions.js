import jwt from 'jsonwebtoken';
import { config } from '../config.js';
import { db } from './db/index.js';
import { HttpError } from './util.js';

const COOKIE = 'loyaal_session';
const cookieOpts = { httpOnly: true, sameSite: 'lax', secure: config.isProd, maxAge: 30 * 24 * 3600_000, path: '/' };

export function setSession(res, merchant) {
  const token = jwt.sign({ sub: merchant._id, kind: 'merchant' }, config.jwtSecret, { expiresIn: '30d' });
  res.cookie(COOKIE, token, cookieOpts);
}
export const clearSession = (res) => res.clearCookie(COOKIE, { ...cookieOpts, maxAge: undefined });

export async function requireMerchant(req, _res, next) {
  try {
    const token = req.cookies?.[COOKIE];
    if (!token) throw new HttpError(401, 'unauthenticated');
    let payload;
    try { payload = jwt.verify(token, config.jwtSecret); } catch { throw new HttpError(401, 'unauthenticated'); }
    if (payload.kind !== 'merchant') throw new HttpError(401, 'unauthenticated');
    const merchant = await db.merchants.findOne({ _id: payload.sub });
    if (!merchant) throw new HttpError(401, 'unauthenticated');
    if (merchant.suspended) throw new HttpError(403, 'account_suspended');
    req.merchant = merchant;
    next();
  } catch (e) { next(e); }
}

// ---- Platform admin (developer backend), separate cookie and login ----
const ADMIN_COOKIE = 'loyaal_admin';
const adminCookieOpts = { ...cookieOpts, maxAge: 12 * 3600_000 };

export function setAdminSession(res) {
  res.cookie(ADMIN_COOKIE, jwt.sign({ sub: config.adminEmail, kind: 'admin' }, config.jwtSecret, { expiresIn: '12h' }), adminCookieOpts);
}
export const clearAdminSession = (res) => res.clearCookie(ADMIN_COOKIE, { ...adminCookieOpts, maxAge: undefined });

export function requireAdmin(req, _res, next) {
  try {
    const p = jwt.verify(req.cookies?.[ADMIN_COOKIE] || '', config.jwtSecret);
    if (p.kind !== 'admin' || !config.adminEmail || p.sub !== config.adminEmail) throw new Error();
    req.admin = { email: p.sub };
    next();
  } catch { next(new HttpError(401, 'admin_unauthenticated')); }
}

// Customers have no password: their phone keeps a signed token (localStorage).
export const customerToken = (customerId) => jwt.sign({ sub: customerId, kind: 'customer' }, config.jwtSecret);

export function readCustomer(req) {
  const raw = req.get('x-customer-token') || req.query.ct;
  if (!raw) return null;
  try {
    const p = jwt.verify(String(raw), config.jwtSecret);
    return p.kind === 'customer' ? p.sub : null;
  } catch { return null; }
}

export const publicMerchant = (m) => {
  const { passwordHash, qrSecret, ...rest } = m;
  return rest;
};
