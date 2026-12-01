// Customer-facing API: what a customer's phone talks to after scanning the QR code.
import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { db } from '../shared/db/index.js';
import { config, features } from '../config.js';
import { customerToken, readCustomer } from '../shared/sessions.js';
import { activeOffers, LANGS, tierOf } from '../shared/program.js';
import { addStamp, redeemReward, newMembership, subscriptionActive, programExpired } from '../shared/loyalty.js';
import { verifyCounterToken, tokenTier } from '../shared/qrToken.js';
import { HttpError, newId, now, str, isEmail } from '../shared/util.js';
import { logActivity, removeCustomer } from '../shared/activity.js';
import { deviceOf } from '../shared/device.js';

const r = Router();
const joinLimiter = rateLimit({ windowMs: 60 * 60_000, limit: 30, standardHeaders: true, legacyHeaders: false });

r.get('/config', (_req, res) => {
  res.json({
    priceCents: config.priceCents,
    currency: config.currency,
    trialDays: config.trialDays,
    stripe: features.stripe,
    appleWallet: features.appleWallet,
    googleWallet: features.googleWallet,
  });
});

async function merchantBySlug(slug) {
  const m = await db.merchants.findOne({ slug: String(slug) });
  if (!m) throw new HttpError(404, 'card_not_found');
  return m;
}

export const cardView = (m) => ({
  slug: m.slug,
  businessName: m.businessName,
  city: m.city,
  address: m.address,
  phone: m.phone,
  website: m.website,
  orderUrl: m.orderUrl || '',
  reviewUrl: m.reviewUrl || '',
  language: m.language,
  program: m.program,
  offers: activeOffers(m.offers).map(({ id, title, description, type, bonusStamps, badge, endsOn }) => ({ id, title, description, type, bonusStamps, badge, endsOn })),
  paused: !subscriptionActive(m),
  expired: programExpired(m.program),
});

const membershipView = (ms) => ms && ({
  id: ms._id,
  stamps: ms.stamps,
  totalStamps: ms.totalStamps,
  visits: ms.visits,
  rewardsRedeemed: ms.rewardsRedeemed,
  bigStamps: ms.bigStamps || 0,
  bigTotalStamps: ms.bigTotalStamps || 0,
  bigRewardsRedeemed: ms.bigRewardsRedeemed || 0,
  createdAt: ms.createdAt,
  lastStampAt: ms.lastStampAt,
  history: (ms.history || []).slice(0, 20),
});

async function findMembership(merchantId, customerId) {
  if (!customerId) return null;
  return db.memberships.findOne({ merchantId, customerId });
}

// Decides whether this scan may add a stamp: rotating counter code or (if allowed) the printed poster.
// Opening the card link without scanning (bookmark, wallet pass) never adds a stamp.
function scanAllowed(merchant, token, poster) {
  if (token) return verifyCounterToken(merchant.qrSecret, token) ? { ok: true } : { ok: false, reason: 'code_expired' };
  if (!poster) return { ok: false, reason: 'no_scan' };
  if (merchant.program.requireCounterCode) return { ok: false, reason: 'counter_required' };
  return { ok: true };
}

// Which card gets the stamp: the counter code carries it (signed), a poster link has ?k=big.
async function tryStamp(merchant, membership, { token, poster, tier }, customer, device) {
  const scan = scanAllowed(merchant, token, poster);
  const via = token ? 'counter' : 'poster';
  tier = tierOf(merchant.program, token ? tokenTier(token) : tier);
  if (!scan.ok) {
    if (scan.reason !== 'no_scan') await logActivity('stamp_blocked', { merchant, customer, meta: { reason: scan.reason, via, device } });
    return { membership, stamp: scan };
  }
  const result = addStamp(membership, merchant, { tier });
  if (!result.ok) {
    await logActivity('stamp_blocked', { merchant, customer, meta: { reason: result.reason, via, tier, device, ...(result.retryAt && { retryAt: result.retryAt }) } });
    return { membership, stamp: { ok: false, reason: result.reason, retryAt: result.retryAt, hours: result.hours, tier } };
  }
  await db.memberships.update(membership._id, result.membership);
  await logActivity('stamp', { merchant, customer, meta: { added: result.added, stamps: result.membership[tier === 'big' ? 'bigStamps' : 'stamps'], via, tier, device, ...(result.offer && { offer: result.offer.title }) } });
  return { membership: result.membership, stamp: { ok: true, added: result.added, tier, offer: result.offer?.title || null } };
}

// "Customer opened their card" is logged at most once per 15 minutes per customer and card.
const lastOpened = new Map();
async function logOpened(merchant, membership, req) {
  const key = `${merchant._id}:${membership.customerId}`;
  if (Date.now() - (lastOpened.get(key) || 0) < 15 * 60_000) return;
  lastOpened.set(key, Date.now());
  if (lastOpened.size > 5000) lastOpened.clear();
  const customer = await db.customers.findOne({ _id: membership.customerId });
  await logActivity('card_opened', { merchant, customer, meta: { device: deviceOf(req), scanned: req.query.scan === '1' } });
}

r.get('/cards/:slug', async (req, res, next) => {
  try {
    const merchant = await merchantBySlug(req.params.slug);
    const membership = await findMembership(merchant._id, readCustomer(req));
    if (membership) await logOpened(merchant, membership, req);
    res.json({ card: cardView(merchant), membership: membershipView(membership) });
  } catch (e) { next(e); }
});

r.get('/cards/:slug/logo', async (req, res, next) => {
  try {
    const merchant = await merchantBySlug(req.params.slug);
    const match = /^data:(image\/[a-z+]+);base64,(.+)$/.exec(merchant.program.logo || '');
    if (!match) throw new HttpError(404, 'no_logo');
    res.setHeader('Content-Type', match[1]);
    res.setHeader('Cache-Control', 'public, max-age=300');
    res.send(Buffer.from(match[2], 'base64'));
  } catch (e) { next(e); }
});

// First scan: create the customer (if new on this phone), join the card, and collect the first stamp.
r.post('/cards/:slug/join', joinLimiter, async (req, res, next) => {
  try {
    const merchant = await merchantBySlug(req.params.slug);
    const name = str(req.body.name, 60);
    const email = str(req.body.email, 120).toLowerCase();
    const phone = str(req.body.phone, 30);
    const problem = !req.body.consent ? 'consent_required' : !name ? 'name_required' : !email ? 'email_required' : !isEmail(email) ? 'email_invalid' : null;
    if (problem) {
      // Not a customer yet, so this is logged on the business only (with the first name they typed, if any)
      await logActivity('join_failed', { merchant, meta: { reason: problem, name: name || null, device: deviceOf(req) } });
      throw new HttpError(400, problem);
    }

    let customerId = readCustomer(req);
    let customer = customerId ? await db.customers.findOne({ _id: customerId }) : null;
    if (!customer) {
      customer = {
        _id: newId(), name, email, phone,
        lang: LANGS.includes(req.body.lang) ? req.body.lang : merchant.language,
        marketingOptIn: !!req.body.marketingOptIn,
        consentAt: now(), createdAt: now(),
      };
      await db.customers.insert(customer);
    } else {
      customer = await db.customers.update(customer._id, { name, ...(email && { email }), ...(phone && { phone }), ...(req.body.marketingOptIn !== undefined && { marketingOptIn: !!req.body.marketingOptIn }) });
    }
    customerId = customer._id;

    let membership = await findMembership(merchant._id, customerId);
    if (!membership) {
      membership = newMembership({ _id: newId(), merchantId: merchant._id, customerId });
      await db.memberships.insert(membership);
      await logActivity('customer_joined', { merchant, customer, meta: { email: !!customer.email, marketingOptIn: customer.marketingOptIn, device: deviceOf(req), via: req.body.token ? 'counter' : req.body.poster ? 'poster' : 'link' } });
    }
    const out = await tryStamp(merchant, membership, { token: req.body.token, poster: !!req.body.poster, tier: req.body.tier }, customer, deviceOf(req));
    res.status(201).json({ customerToken: customerToken(customerId), card: cardView(merchant), membership: membershipView(out.membership), stamp: out.stamp });
  } catch (e) { next(e); }
});

r.post('/cards/:slug/stamp', async (req, res, next) => {
  try {
    const merchant = await merchantBySlug(req.params.slug);
    const membership = await findMembership(merchant._id, readCustomer(req));
    if (!membership) throw new HttpError(404, 'not_joined');
    const customer = await db.customers.findOne({ _id: membership.customerId });
    const out = await tryStamp(merchant, membership, { token: req.body.token, poster: !!req.body.poster, tier: req.body.tier }, customer, deviceOf(req));
    res.json({ card: cardView(merchant), membership: membershipView(out.membership), stamp: out.stamp });
  } catch (e) { next(e); }
});

// Claiming a reward needs the staff PIN typed on the customer's phone, so customers can't self-redeem.
const pinFailures = new Map(); // membershipId -> { count, until }
r.post('/cards/:slug/redeem', async (req, res, next) => {
  try {
    const merchant = await merchantBySlug(req.params.slug);
    const membership = await findMembership(merchant._id, readCustomer(req));
    if (!membership) throw new HttpError(404, 'not_joined');
    const lock = pinFailures.get(membership._id);
    if (lock && lock.until > Date.now()) {
      await logActivity('reward_failed', { merchant, customer: await db.customers.findOne({ _id: membership.customerId }), meta: { reason: 'pin_locked', device: deviceOf(req) } });
      throw new HttpError(429, 'pin_locked');
    }
    if (String(req.body.pin || '') !== merchant.staffPin) {
      const count = (lock?.count || 0) + 1;
      pinFailures.set(membership._id, { count: count >= 5 ? 0 : count, until: count >= 5 ? Date.now() + 15 * 60_000 : 0 });
      await logActivity('pin_failed', { merchant, customer: await db.customers.findOne({ _id: membership.customerId }), meta: { attempt: count, locked: count >= 5, device: deviceOf(req) } });
      throw new HttpError(400, 'pin_wrong');
    }
    pinFailures.delete(membership._id);
    const result = redeemReward(membership, merchant, { tier: req.body.tier });
    if (!result.ok) {
      await logActivity('reward_failed', { merchant, customer: await db.customers.findOne({ _id: membership.customerId }), meta: { reason: result.reason, tier: req.body.tier || 'main', device: deviceOf(req) } });
      throw new HttpError(400, result.reason);
    }
    await db.memberships.update(membership._id, result.membership);
    await logActivity('reward_redeemed', { merchant, customer: await db.customers.findOne({ _id: membership.customerId }), meta: { reward: result.reward, tier: result.tier, device: deviceOf(req) } });
    res.json({ card: cardView(merchant), membership: membershipView(result.membership), reward: result.reward, tier: result.tier });
  } catch (e) { next(e); }
});

// The card page reports its own crashes here, so the business/admin can see "the page broke on this phone".
const clientLogLimiter = rateLimit({ windowMs: 10 * 60_000, max: 10, standardHeaders: true, legacyHeaders: false });
r.post('/cards/:slug/client-error', clientLogLimiter, async (req, res, next) => {
  try {
    const merchant = await db.merchants.findOne({ slug: req.params.slug });
    if (!merchant) return res.status(204).end();
    const customerId = readCustomer(req);
    const customer = customerId ? await db.customers.findOne({ _id: customerId }) : null;
    await logActivity('client_error', { merchant, customer, meta: { message: str(req.body.message, 300), where: str(req.body.where, 80), device: deviceOf(req) } });
    res.status(204).end();
  } catch (e) { next(e); }
});

// ---- The customer's own data (GDPR: view, leave a card, delete everything) ----
r.get('/me', async (req, res, next) => {
  try {
    const customerId = readCustomer(req);
    const customer = customerId && (await db.customers.findOne({ _id: customerId }));
    if (!customer) return res.json({ customer: null, cards: [] });
    const memberships = await db.memberships.find({ customerId });
    const cards = [];
    for (const ms of memberships) {
      const m = await db.merchants.findOne({ _id: ms.merchantId });
      if (m) cards.push({ card: cardView(m), membership: membershipView(ms) });
    }
    const { _id, name, email, phone, marketingOptIn, createdAt } = customer;
    res.json({ customer: { id: _id, name, email, phone, marketingOptIn, createdAt }, cards });
  } catch (e) { next(e); }
});

r.delete('/cards/:slug/me', async (req, res, next) => {
  try {
    const merchant = await merchantBySlug(req.params.slug);
    const membership = await findMembership(merchant._id, readCustomer(req));
    if (membership) {
      await db.memberships.remove(membership._id);
      await logActivity('customer_left_card', { merchant, customer: await db.customers.findOne({ _id: membership.customerId }) });
    }
    res.json({ ok: true });
  } catch (e) { next(e); }
});

r.delete('/me', async (req, res, next) => {
  try {
    const customerId = readCustomer(req);
    if (customerId) {
      const c = await db.customers.findOne({ _id: customerId });
      if (c) await logActivity('customer_deleted_data', { customer: { _id: c._id, name: c.name } });
      await db.memberships.removeMany({ customerId });
      await removeCustomer(customerId);
    }
    res.json({ ok: true });
  } catch (e) { next(e); }
});

export default r;
