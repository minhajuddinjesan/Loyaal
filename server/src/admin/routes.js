// Developer / platform-owner backend: every business, customer and event on the platform.
import { Router } from 'express';
import crypto from 'node:crypto';
import rateLimit from 'express-rate-limit';
import { db } from '../shared/db/index.js';
import { config } from '../config.js';
import { requireAdmin, setAdminSession, clearAdminSession } from '../shared/sessions.js';
import { subscriptionActive } from '../shared/loyalty.js';
import { belgianDate } from '../shared/program.js';
import { logActivity, removeCustomer } from '../shared/activity.js';
import { HttpError, clampInt, now, str } from '../shared/util.js';

const r = Router();
const DAY = 86400_000;
const loginLimiter = rateLimit({ windowMs: 15 * 60_000, limit: 10, standardHeaders: true, legacyHeaders: false });
const same = (a, b) => {
  const x = crypto.createHash('sha256').update(String(a)).digest();
  const y = crypto.createHash('sha256').update(String(b)).digest();
  return crypto.timingSafeEqual(x, y);
};

r.post('/login', loginLimiter, async (req, res, next) => {
  try {
    if (!config.adminEmail || !config.adminPassword) throw new HttpError(503, 'admin_not_configured');
    const ok = same(String(req.body.email || '').toLowerCase().trim(), config.adminEmail) & same(req.body.password || '', config.adminPassword);
    if (!ok) throw new HttpError(401, 'bad_credentials');
    setAdminSession(res);
    await logActivity('admin_login', { meta: { ip: req.ip } });
    res.json({ admin: { email: config.adminEmail } });
  } catch (e) { next(e); }
});
r.post('/logout', (_req, res) => { clearAdminSession(res); res.json({ ok: true }); });

// Quiet session check: { admin: null } when not logged in
r.get('/me', (req, res) => requireAdmin(req, res, (err) => res.json({ admin: err ? null : req.admin })));
r.use(requireAdmin);

// ---------- helpers ----------
const thirtyAgo = () => new Date(Date.now() - 30 * DAY).toISOString();
const statusOf = (m) => (m.suspended ? 'suspended' : m.subscription?.status === 'trialing' && !subscriptionActive(m) ? 'trial_ended' : m.subscription?.status || 'inactive');

function membershipStats(memberships, since = thirtyAgo()) {
  let stamps30 = 0, rewards30 = 0, totalStamps = 0, totalRewards = 0, lastActivity = null;
  for (const ms of memberships) {
    totalStamps += ms.totalStamps; totalRewards += ms.rewardsRedeemed;
    const last = ms.lastStampAt || ms.createdAt;
    if (!lastActivity || last > lastActivity) lastActivity = last;
    for (const h of ms.history || []) {
      if (h.at < since) continue;
      if (h.type === 'stamp') stamps30 += h.amount; else if (h.type === 'redeem') rewards30++;
    }
  }
  return { customers: memberships.length, stamps30, rewards30, totalStamps, totalRewards, lastActivity };
}

const merchantRow = (m, memberships) => ({
  id: m._id, businessName: m.businessName, email: m.email, city: m.city, category: m.category, slug: m.slug,
  createdAt: m.createdAt, language: m.language, subscription: m.subscription, status: statusOf(m), live: subscriptionActive(m),
  suspended: !!m.suspended, demo: !!m.demo, program: { stampsRequired: m.program.stampsRequired, reward: m.program.reward, colors: m.program.colors, icon: m.program.icon },
  activeOffers: (m.offers || []).filter((o) => o.active).length,
  ...membershipStats(memberships),
});

async function byMerchant() {
  const all = await db.memberships.find({});
  const map = new Map();
  for (const ms of all) { if (!map.has(ms.merchantId)) map.set(ms.merchantId, []); map.get(ms.merchantId).push(ms); }
  return { all, map };
}

// ---------- overview ----------
r.get('/overview', async (_req, res, next) => {
  try {
    const merchants = await db.merchants.find({});
    const customers = await db.customers.count();
    const { all, map } = await byMerchant();
    const series = [];
    const idx = {};
    for (let i = 29; i >= 0; i--) {
      const d = belgianDate(new Date(Date.now() - i * DAY));
      idx[d] = series.length;
      series.push({ date: d, stamps: 0, rewards: 0, signups: 0, joins: 0 });
    }
    for (const m of merchants) { const d = belgianDate(new Date(m.createdAt)); if (d in idx) series[idx[d]].signups++; }
    for (const ms of all) {
      const j = belgianDate(new Date(ms.createdAt)); if (j in idx) series[idx[j]].joins++;
      for (const h of ms.history || []) {
        const d = belgianDate(new Date(h.at));
        if (!(d in idx)) continue;
        if (h.type === 'stamp') series[idx[d]].stamps += h.amount; else series[idx[d]].rewards++;
      }
    }
    const rows = merchants.map((m) => merchantRow(m, map.get(m._id) || []));
    const count = (s) => rows.filter((x) => x.status === s).length;
    const paying = rows.filter((x) => x.subscription?.status === 'active' && !x.subscription?.demo).length;
    const since = thirtyAgo();
    res.json({
      totals: {
        merchants: rows.length, paying, trialing: count('trialing'), trialEnded: count('trial_ended'),
        canceled: count('canceled') + count('inactive'), pastDue: count('past_due'), suspended: count('suspended'),
        mrrCents: paying * config.priceCents, customers, memberships: all.length,
        newMerchants30: merchants.filter((m) => m.createdAt >= since).length,
        stamps30: series.reduce((a, d) => a + d.stamps, 0), rewards30: series.reduce((a, d) => a + d.rewards, 0),
      },
      series,
      topMerchants: [...rows].sort((a, b) => b.stamps30 - a.stamps30).slice(0, 5),
      recentActivity: await db.activity.find({}, { sort: { at: -1 }, limit: 15 }),
    });
  } catch (e) { next(e); }
});

// ---------- businesses ----------
r.get('/merchants', async (_req, res, next) => {
  try {
    const merchants = await db.merchants.find({}, { sort: { createdAt: -1 } });
    const { map } = await byMerchant();
    res.json({ merchants: merchants.map((m) => merchantRow(m, map.get(m._id) || [])) });
  } catch (e) { next(e); }
});

async function loadMerchant(id) {
  const m = await db.merchants.findOne({ _id: id });
  if (!m) throw new HttpError(404, 'not_found');
  return m;
}

r.get('/merchants/:id', async (req, res, next) => {
  try {
    const m = await loadMerchant(req.params.id);
    const memberships = await db.memberships.find({ merchantId: m._id });
    const customers = await Promise.all(memberships.map(async (ms) => {
      const c = (await db.customers.findOne({ _id: ms.customerId })) || {};
      return { membershipId: ms._id, customerId: ms.customerId, name: c.name || '', email: c.email || '', phone: c.phone || '', marketingOptIn: !!c.marketingOptIn,
        stamps: ms.stamps, visits: ms.visits, rewardsRedeemed: ms.rewardsRedeemed, totalStamps: ms.totalStamps, createdAt: ms.createdAt, lastStampAt: ms.lastStampAt };
    }));
    customers.sort((a, b) => String(b.lastStampAt || b.createdAt).localeCompare(String(a.lastStampAt || a.createdAt)));
    const { passwordHash, qrSecret, ...profile } = m;
    res.json({
      merchant: { ...profile, status: statusOf(m), live: subscriptionActive(m) },
      stats: membershipStats(memberships),
      customers,
      activity: await db.activity.find({ merchantId: m._id }, { sort: { at: -1 }, limit: 150 }),
    });
  } catch (e) { next(e); }
});

// Support actions on a business account
r.post('/merchants/:id/action', async (req, res, next) => {
  try {
    const m = await loadMerchant(req.params.id);
    const action = String(req.body.action || '');
    let patch;
    if (action === 'extend_trial') {
      const days = clampInt(req.body.days, 1, 90, 14);
      const from = Math.max(Date.now(), new Date(m.subscription?.trialEndsAt || 0).getTime());
      patch = { subscription: { ...m.subscription, status: m.subscription?.status === 'active' ? 'active' : 'trialing', trialEndsAt: new Date(from + days * DAY).toISOString() } };
    } else if (action === 'comp') {
      patch = { subscription: { ...m.subscription, status: 'active', comp: true, demo: false, updatedAt: now() } }; // free account (friend, partner)
    } else if (action === 'uncomp') {
      patch = { subscription: { ...m.subscription, status: 'inactive', comp: false, updatedAt: now() } };
    } else if (action === 'suspend') {
      patch = { suspended: true, suspendedReason: str(req.body.reason, 200), suspendedAt: now() };
    } else if (action === 'unsuspend') {
      patch = { suspended: false, suspendedReason: '', suspendedAt: null };
    } else if (action === 'note') {
      patch = { adminNote: str(req.body.note, 2000) };
    } else {
      throw new HttpError(400, 'unknown_action');
    }
    await db.merchants.update(m._id, patch);
    await logActivity(`admin_${action}`, { merchant: m, meta: { ...(req.body.days && { days: req.body.days }), ...(req.body.reason && { reason: str(req.body.reason, 200) }) } });
    res.json({ ok: true });
  } catch (e) { next(e); }
});

r.delete('/merchants/:id', async (req, res, next) => {
  try {
    const m = await loadMerchant(req.params.id);
    if (String(req.body?.confirm || '') !== m.slug) throw new HttpError(400, 'confirm_mismatch');
    const memberships = await db.memberships.find({ merchantId: m._id });
    await db.memberships.removeMany({ merchantId: m._id });
    for (const ms of memberships) if (!(await db.memberships.count({ customerId: ms.customerId }))) await removeCustomer(ms.customerId);
    await db.merchants.remove(m._id);
    await logActivity('admin_deleted_merchant', { merchant: m, meta: { customers: memberships.length } });
    res.json({ ok: true });
  } catch (e) { next(e); }
});

// ---------- customers (all businesses) ----------
r.get('/customers', async (_req, res, next) => {
  try {
    const [customers, merchants] = await Promise.all([db.customers.find({}), db.merchants.find({})]);
    const names = new Map(merchants.map((m) => [m._id, m.businessName]));
    const { all } = await byMerchant();
    const per = new Map();
    for (const ms of all) { if (!per.has(ms.customerId)) per.set(ms.customerId, []); per.get(ms.customerId).push(ms); }
    const rows = customers.map((c) => {
      const cards = per.get(c._id) || [];
      return {
        id: c._id, name: c.name, email: c.email, phone: c.phone, lang: c.lang, marketingOptIn: !!c.marketingOptIn, createdAt: c.createdAt,
        cards: cards.map((ms) => ({ merchantId: ms.merchantId, businessName: names.get(ms.merchantId) || '?', stamps: ms.stamps })),
        visits: cards.reduce((a, ms) => a + ms.visits, 0),
        rewards: cards.reduce((a, ms) => a + ms.rewardsRedeemed, 0),
        lastVisit: cards.reduce((a, ms) => (ms.lastStampAt && ms.lastStampAt > (a || '') ? ms.lastStampAt : a), null),
      };
    });
    rows.sort((a, b) => String(b.lastVisit || b.createdAt).localeCompare(String(a.lastVisit || a.createdAt)));
    res.json({ customers: rows });
  } catch (e) { next(e); }
});

r.get('/customers/:id', async (req, res, next) => {
  try {
    const c = await db.customers.findOne({ _id: req.params.id });
    if (!c) throw new HttpError(404, 'not_found');
    const memberships = await db.memberships.find({ customerId: c._id });
    const cards = await Promise.all(memberships.map(async (ms) => {
      const m = await db.merchants.findOne({ _id: ms.merchantId });
      return { ...ms, businessName: m?.businessName || '?', stampsRequired: m?.program.stampsRequired, reward: m?.program.reward, colors: m?.program.colors };
    }));
    res.json({ customer: c, cards, activity: await db.activity.find({ customerId: c._id }, { sort: { at: -1 }, limit: 100 }) });
  } catch (e) { next(e); }
});

// ---------- activity log ----------
async function queryActivity(q) {
  const filter = {};
  if (q.type) filter.type = String(q.type);
  if (q.merchantId) filter.merchantId = String(q.merchantId);
  if (q.customerId) filter.customerId = String(q.customerId);
  const limit = clampInt(q.limit, 1, 500, 100);
  const skip = clampInt(q.skip, 0, 1e6, 0);
  const rows = await db.activity.find(filter, { sort: { at: -1 }, limit: limit + 1, skip });
  return { rows: rows.slice(0, limit), more: rows.length > limit };
}

r.get('/activity', async (req, res, next) => {
  try { const { rows, more } = await queryActivity(req.query); res.json({ activity: rows, more }); } catch (e) { next(e); }
});

r.get('/activity.csv', async (req, res, next) => {
  try {
    const { rows } = await queryActivity({ ...req.query, limit: 500 });
    const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const lines = rows.map((a) => [a.at, a.type, a.merchantName, a.customerName, JSON.stringify(a.meta)].map(esc).join(','));
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="loyaal-activity.csv"');
    res.send('﻿' + ['time,type,business,customer,details', ...lines].join('\n'));
  } catch (e) { next(e); }
});

export default r;
