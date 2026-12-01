import { Router } from 'express';
import crypto from 'node:crypto';
import { db } from '../shared/db/index.js';
import { requireMerchant, publicMerchant, clearSession } from '../shared/sessions.js';
import { sanitizeProgram, sanitizeOffer, LANGS, belgianDate, hasBigCard } from '../shared/program.js';
import { addStamp, redeemReward } from '../shared/loyalty.js';
import { counterToken } from '../shared/qrToken.js';
import { HttpError, now, str, webUrl, reviewUrl } from '../shared/util.js';
import { logActivity, removeCustomer } from '../shared/activity.js';

const r = Router();
r.use(requireMerchant);

const save = async (req, patch) => {
  const updated = await db.merchants.update(req.merchant._id, { ...patch, updatedAt: now() });
  req.merchant = updated;
  return publicMerchant(updated);
};

// ---- Card design & rules ----
r.put('/program', async (req, res, next) => {
  try {
    const before = req.merchant.program;
    const program = sanitizeProgram(req.body, before);
    const changed = Object.keys(program).filter((k) => JSON.stringify(program[k]) !== JSON.stringify(before[k]));
    const out = await save(req, { program });
    if (changed.length) await logActivity('card_updated', { merchant: req.merchant, meta: { changed, stampsRequired: program.stampsRequired, reward: program.reward } });
    res.json({ merchant: out });
  } catch (e) { next(e); }
});

r.put('/profile', async (req, res, next) => {
  try {
    const patch = {};
    for (const [k, max] of [['businessName', 60], ['city', 60], ['category', 30], ['address', 160], ['phone', 30], ['website', 120], ['vatNumber', 30]]) {
      if (k in req.body) patch[k] = str(req.body[k], max);
    }
    if (patch.businessName === '') delete patch.businessName;
    for (const [k, parse] of [['orderUrl', webUrl], ['reviewUrl', reviewUrl]]) {
      if (!(k in req.body)) continue;
      const url = parse(req.body[k]);
      if (url === null) throw new HttpError(400, 'invalid_url');
      patch[k] = url;
    }
    if (LANGS.includes(req.body.language)) patch.language = req.body.language;
    const out = await save(req, patch);
    await logActivity('profile_updated', { merchant: req.merchant, meta: { fields: Object.keys(patch) } });
    res.json({ merchant: out });
  } catch (e) { next(e); }
});

r.put('/staff-pin', async (req, res, next) => {
  try {
    const pin = String(req.body.pin || '');
    if (!/^\d{4,6}$/.test(pin)) throw new HttpError(400, 'pin_invalid');
    const out = await save(req, { staffPin: pin });
    await logActivity('staff_pin_changed', { merchant: req.merchant });
    res.json({ merchant: out });
  } catch (e) { next(e); }
});

// ---- Time-limited offers ----
r.post('/offers', async (req, res, next) => {
  try {
    if ((req.merchant.offers || []).length >= 20) throw new HttpError(400, 'too_many_offers');
    const offer = sanitizeOffer(req.body);
    const offers = [offer, ...(req.merchant.offers || [])];
    const out = await save(req, { offers });
    await logActivity('offer_created', { merchant: req.merchant, meta: { title: offer.title, type: offer.type, startsOn: offer.startsOn, endsOn: offer.endsOn } });
    res.status(201).json({ merchant: out });
  } catch (e) { next(e); }
});
r.put('/offers/:id', async (req, res, next) => {
  try {
    const offers = (req.merchant.offers || []).map((o) => (o.id === req.params.id ? sanitizeOffer(req.body, o) : o));
    const out = await save(req, { offers });
    const o = offers.find((x) => x.id === req.params.id);
    if (o) await logActivity('offer_updated', { merchant: req.merchant, meta: { title: o.title, active: o.active } });
    res.json({ merchant: out });
  } catch (e) { next(e); }
});
r.delete('/offers/:id', async (req, res, next) => {
  try {
    const gone = (req.merchant.offers || []).find((o) => o.id === req.params.id);
    const offers = (req.merchant.offers || []).filter((o) => o.id !== req.params.id);
    const out = await save(req, { offers });
    if (gone) await logActivity('offer_deleted', { merchant: req.merchant, meta: { title: gone.title } });
    res.json({ merchant: out });
  } catch (e) { next(e); }
});

// ---- Customers ----
async function loadCustomers(merchantId) {
  const memberships = await db.memberships.find({ merchantId });
  const rows = await Promise.all(memberships.map(async (m) => {
    const c = (await db.customers.findOne({ _id: m.customerId })) || {};
    const { history, ...rest } = m;
    return { ...rest, name: c.name || '', email: c.email || '', phone: c.phone || '', marketingOptIn: !!c.marketingOptIn };
  }));
  return rows.sort((a, b) => String(b.lastStampAt || b.createdAt).localeCompare(String(a.lastStampAt || a.createdAt)));
}

async function ownMembership(req) {
  const m = await db.memberships.findOne({ _id: req.params.id });
  if (!m || m.merchantId !== req.merchant._id) throw new HttpError(404, 'not_found');
  return m;
}

r.get('/customers', async (req, res, next) => {
  try { res.json({ customers: await loadCustomers(req.merchant._id) }); } catch (e) { next(e); }
});

r.get('/customers.csv', async (req, res, next) => {
  try {
    const rows = await loadCustomers(req.merchant._id);
    const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const head = ['name', 'email', 'phone', 'stamps', 'big_card_stamps', 'visits', 'rewards_redeemed', 'joined', 'last_visit', 'marketing_opt_in'];
    const lines = rows.map((r) => [r.name, r.email, r.phone, r.stamps, r.bigStamps || 0, r.visits, r.rewardsRedeemed, r.createdAt, r.lastStampAt, r.marketingOptIn].map(esc).join(','));
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${req.merchant.slug}-customers.csv"`);
    res.send('﻿' + [head.join(','), ...lines].join('\n'));
  } catch (e) { next(e); }
});

r.get('/customers/:id', async (req, res, next) => {
  try {
    const m = await ownMembership(req);
    const c = (await db.customers.findOne({ _id: m.customerId })) || {};
    res.json({ customer: { ...m, name: c.name || '', email: c.email || '', phone: c.phone || '', marketingOptIn: !!c.marketingOptIn } });
  } catch (e) { next(e); }
});

// Everything a customer did on this business's card (newest first) — for "what happened?" support questions.
r.get('/customers/:id/activity', async (req, res, next) => {
  try {
    const m = await ownMembership(req);
    const activity = await db.activity.find({ merchantId: req.merchant._id, customerId: m.customerId }, { sort: { at: -1 }, limit: 200 });
    res.json({ activity: activity.map(stripActivity) });
  } catch (e) { next(e); }
});

r.post('/customers/:id/stamp', async (req, res, next) => {
  try {
    const result = addStamp(await ownMembership(req), req.merchant, { viaStaff: true, tier: req.body?.tier });
    if (!result.ok) throw new HttpError(400, result.reason);
    await db.memberships.update(result.membership._id, result.membership);
    await logActivity('stamp', { merchant: req.merchant, customer: await db.customers.findOne({ _id: result.membership.customerId }), meta: { added: result.added, stamps: result.membership[result.tier === 'big' ? 'bigStamps' : 'stamps'], tier: result.tier, staff: true } });
    res.json({ membership: result.membership, added: result.added });
  } catch (e) { next(e); }
});

r.post('/customers/:id/redeem', async (req, res, next) => {
  try {
    const result = redeemReward(await ownMembership(req), req.merchant, { viaStaff: true, tier: req.body?.tier });
    if (!result.ok) throw new HttpError(400, result.reason);
    await db.memberships.update(result.membership._id, result.membership);
    await logActivity('reward_redeemed', { merchant: req.merchant, customer: await db.customers.findOne({ _id: result.membership.customerId }), meta: { reward: result.reward, tier: result.tier, staff: true } });
    res.json({ membership: result.membership });
  } catch (e) { next(e); }
});

r.delete('/customers/:id', async (req, res, next) => {
  try {
    const m = await ownMembership(req);
    const c = await db.customers.findOne({ _id: m.customerId });
    await db.memberships.remove(m._id);
    await logActivity('customer_removed_by_merchant', { merchant: req.merchant, customer: c });
    // If that person has no other cards left, remove their personal data entirely (GDPR)
    if (!(await db.memberships.count({ customerId: m.customerId }))) await removeCustomer(m.customerId);
    res.json({ ok: true });
  } catch (e) { next(e); }
});

// ---- Dashboard numbers ----
r.get('/stats', async (req, res, next) => {
  try {
    const memberships = await db.memberships.find({ merchantId: req.merchant._id });
    const days = 30;
    const today = new Date();
    const series = [];
    const index = {};
    for (let i = days - 1; i >= 0; i--) {
      const d = belgianDate(new Date(today.getTime() - i * 86400_000));
      index[d] = series.length;
      series.push({ date: d, stamps: 0, rewards: 0, newCustomers: 0 });
    }
    let stamps30 = 0, rewards30 = 0, rewardsReady = 0, totalRewards = 0, totalVisits = 0;
    for (const m of memberships) {
      totalRewards += m.rewardsRedeemed;
      totalVisits += m.visits;
      if (m.stamps >= req.merchant.program.stampsRequired) rewardsReady++;
      if (hasBigCard(req.merchant.program) && (m.bigStamps || 0) >= req.merchant.program.bigCard.stampsRequired) rewardsReady++;
      const joined = belgianDate(new Date(m.createdAt));
      if (joined in index) series[index[joined]].newCustomers++;
      for (const h of m.history || []) {
        const d = belgianDate(new Date(h.at));
        if (!(d in index)) continue;
        if (h.type === 'stamp') { series[index[d]].stamps += h.amount; stamps30 += h.amount; }
        if (h.type === 'redeem') { series[index[d]].rewards++; rewards30++; }
      }
    }
    const thirtyAgo = new Date(today.getTime() - days * 86400_000).toISOString();
    res.json({
      customers: memberships.length,
      newCustomers30: memberships.filter((m) => m.createdAt >= thirtyAgo).length,
      activeCustomers30: memberships.filter((m) => m.lastStampAt && m.lastStampAt >= thirtyAgo).length,
      stamps30, rewards30, rewardsReady, totalRewards, totalVisits,
      series,
    });
  } catch (e) { next(e); }
});

// ---- QR codes ----
// Customer-side events for the whole business. ?problems=1 keeps only things that went wrong.
const CUSTOMER_EVENTS = ['customer_joined', 'join_failed', 'card_opened', 'stamp', 'stamp_blocked', 'reward_redeemed', 'reward_failed', 'pin_failed',
  'wallet_added', 'wallet_failed', 'client_error', 'customer_left_card', 'customer_removed_by_merchant'];
export const PROBLEM_EVENTS = ['join_failed', 'stamp_blocked', 'reward_failed', 'pin_failed', 'wallet_failed', 'client_error'];
const stripActivity = ({ _id, at, type, customerId, customerName, meta }) => ({ _id, at, type, customerId, customerName, meta });

r.get('/activity', async (req, res, next) => {
  try {
    const types = req.query.problems === '1' ? PROBLEM_EVENTS : CUSTOMER_EVENTS;
    const limit = Math.min(200, Math.max(1, Number(req.query.limit) || 100));
    const skip = Math.max(0, Number(req.query.skip) || 0);
    const rows = await db.activity.find({ merchantId: req.merchant._id, type: { $in: types } }, { sort: { at: -1 }, limit: limit + 1, skip });
    res.json({ activity: rows.slice(0, limit).map(stripActivity), more: rows.length > limit });
  } catch (e) { next(e); }
});

r.get('/counter-token', (req, res) => {
  const out = { ...counterToken(req.merchant.qrSecret), slug: req.merchant.slug };
  if (hasBigCard(req.merchant.program)) out.big = counterToken(req.merchant.qrSecret, Date.now(), 'big');
  res.json(out);
});

r.post('/rotate-qr-secret', async (req, res, next) => {
  try { res.json({ merchant: await save(req, { qrSecret: crypto.randomBytes(32).toString('hex') }) }); } catch (e) { next(e); }
});

// ---- GDPR: export & delete everything ----
r.get('/export', async (req, res, next) => {
  try {
    const customers = await loadCustomers(req.merchant._id);
    res.setHeader('Content-Disposition', `attachment; filename="${req.merchant.slug}-export.json"`);
    res.json({ exportedAt: now(), merchant: publicMerchant(req.merchant), customers });
  } catch (e) { next(e); }
});

r.delete('/account', async (req, res, next) => {
  try {
    if (String(req.body?.confirm || '') !== req.merchant.slug) throw new HttpError(400, 'confirm_mismatch');
    const memberships = await db.memberships.find({ merchantId: req.merchant._id });
    await db.memberships.removeMany({ merchantId: req.merchant._id });
    for (const m of memberships) {
      if (!(await db.memberships.count({ customerId: m.customerId }))) await removeCustomer(m.customerId);
    }
    await db.merchants.remove(req.merchant._id);
    await logActivity('merchant_deleted_account', { merchant: req.merchant, meta: { customers: memberships.length } });
    clearSession(res);
    res.json({ ok: true });
  } catch (e) { next(e); }
});

export default r;
