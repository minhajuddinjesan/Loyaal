import { Router } from 'express';
import bcrypt from 'bcryptjs';
import crypto from 'node:crypto';
import rateLimit from 'express-rate-limit';
import { db } from '../shared/db/index.js';
import { config } from '../config.js';
import { setSession, clearSession, requireMerchant, publicMerchant } from '../shared/sessions.js';
import { defaultProgram, LANGS } from '../shared/program.js';
import { HttpError, newId, now, slugify, str, isEmail } from '../shared/util.js';
import { logActivity } from '../shared/activity.js';

const r = Router();
const limiter = rateLimit({ windowMs: 15 * 60_000, limit: 20, standardHeaders: true, legacyHeaders: false });

export async function uniqueSlug(name) {
  const base = slugify(name);
  let slug = base;
  for (let i = 2; await db.merchants.findOne({ slug }); i++) slug = `${base}-${i}`;
  return slug;
}

export async function createMerchant({ businessName, email, password, city = '', category = 'restaurant', language = 'nl' }) {
  const at = new Date();
  const merchant = {
    _id: newId(),
    email,
    passwordHash: await bcrypt.hash(password, 10),
    businessName,
    slug: await uniqueSlug(businessName),
    city, category,
    language: LANGS.includes(language) ? language : 'nl',
    address: '', phone: '', website: '', vatNumber: '', orderUrl: '', reviewUrl: '',
    createdAt: at.toISOString(),
    staffPin: String(crypto.randomInt(1000, 10000)),
    qrSecret: crypto.randomBytes(32).toString('hex'),
    program: defaultProgram(businessName),
    offers: [],
    subscription: config.trialDays > 0
      ? { status: 'trialing', trialEndsAt: new Date(at.getTime() + config.trialDays * 86400_000).toISOString() }
      : { status: 'inactive' },
  };
  await db.merchants.insert(merchant);
  return merchant;
}

r.post('/signup', limiter, async (req, res, next) => {
  try {
    const businessName = str(req.body.businessName, 60);
    const email = str(req.body.email, 120).toLowerCase();
    const password = String(req.body.password || '');
    if (!businessName) throw new HttpError(400, 'business_required');
    if (!isEmail(email)) throw new HttpError(400, 'email_invalid');
    if (password.length < 8) throw new HttpError(400, 'password_short');
    if (!req.body.acceptTerms) throw new HttpError(400, 'terms_required');
    if (await db.merchants.findOne({ email })) throw new HttpError(409, 'email_taken');
    const merchant = await createMerchant({
      businessName, email, password,
      city: str(req.body.city, 60),
      category: str(req.body.category, 30) || 'restaurant',
      language: req.body.language,
    });
    setSession(res, merchant);
    await logActivity('merchant_signup', { merchant, meta: { email, city: merchant.city, category: merchant.category } });
    res.status(201).json({ merchant: publicMerchant(merchant) });
  } catch (e) { next(e); }
});

r.post('/login', limiter, async (req, res, next) => {
  try {
    const email = str(req.body.email, 120).toLowerCase();
    const merchant = await db.merchants.findOne({ email });
    const ok = merchant && (await bcrypt.compare(String(req.body.password || ''), merchant.passwordHash));
    if (!ok) throw new HttpError(401, 'bad_credentials');
    if (merchant.suspended) throw new HttpError(403, 'account_suspended');
    setSession(res, merchant);
    await logActivity('merchant_login', { merchant });
    res.json({ merchant: publicMerchant(merchant) });
  } catch (e) { next(e); }
});

r.post('/logout', (_req, res) => { clearSession(res); res.json({ ok: true }); });

// Returns { merchant: null } when logged out (instead of a 401) so the site can check quietly
r.get('/me', (req, res, next) => {
  if (!req.cookies?.loyaal_session) return res.json({ merchant: null });
  requireMerchant(req, res, (err) => (err ? res.json({ merchant: null }) : res.json({ merchant: publicMerchant(req.merchant) })));
});

r.put('/password', requireMerchant, async (req, res, next) => {
  try {
    const { current, next: nextPw } = req.body;
    if (!(await bcrypt.compare(String(current || ''), req.merchant.passwordHash))) throw new HttpError(400, 'bad_credentials');
    if (String(nextPw || '').length < 8) throw new HttpError(400, 'password_short');
    await db.merchants.update(req.merchant._id, { passwordHash: await bcrypt.hash(String(nextPw), 10), updatedAt: now() });
    await logActivity('password_changed', { merchant: req.merchant });
    res.json({ ok: true });
  } catch (e) { next(e); }
});

export default r;
