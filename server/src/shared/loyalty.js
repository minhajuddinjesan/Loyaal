// Core rules: collecting stamps and redeeming rewards. Pure functions, easy to test.
import { activeOffers, tierOf, tierProgram } from './program.js';

// Where each card keeps its counters on a membership.
const KEYS = {
  main: { stamps: 'stamps', total: 'totalStamps', redeemed: 'rewardsRedeemed' },
  big: { stamps: 'bigStamps', total: 'bigTotalStamps', redeemed: 'bigRewardsRedeemed' },
};

const HISTORY_LIMIT = 300;

export function subscriptionActive(merchant, at = new Date()) {
  if (merchant.suspended) return false;
  const s = merchant.subscription || {};
  if (s.status === 'active') return true; // Stripe tells us via webhook when it stops being active
  if (s.status === 'trialing') return !!s.trialEndsAt && new Date(s.trialEndsAt) > at;
  if (s.status === 'past_due') return true; // Stripe retries payment for a few days; keep cards working meanwhile
  return false;
}

export function programExpired(program, at = new Date()) {
  return !!program.validUntil && program.validUntil < new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Brussels' }).format(at);
}

/** Is `at` inside the merchant's stamp hours (Belgian time)? Always true when the option is off. */
export function withinStampHours(program, at = new Date()) {
  const h = program.stampHours;
  if (!h?.enabled) return true;
  const now = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Brussels', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(at);
  return h.from < h.to ? now >= h.from && now < h.to : now >= h.from || now < h.to;
}

/** Returns { ok, membership, added, offer } or { ok:false, reason, retryAt? } */
export function addStamp(membership, merchant, { at = new Date(), viaStaff = false, tier = 'main' } = {}) {
  const program = merchant.program;
  tier = tierOf(program, tier);
  const k = KEYS[tier];
  const card = tierProgram(program, tier);
  if (!subscriptionActive(merchant, at)) return { ok: false, reason: 'paused' };
  if (programExpired(program, at)) return { ok: false, reason: 'expired' };

  if (!viaStaff && !withinStampHours(program, at)) {
    return { ok: false, reason: 'closed', hours: { from: program.stampHours.from, to: program.stampHours.to } };
  }

  if (!viaStaff && membership.lastStampAt && program.cooldownHours > 0) {
    const next = new Date(new Date(membership.lastStampAt).getTime() + program.cooldownHours * 3600_000);
    if (next > at) return { ok: false, reason: 'cooldown', retryAt: next.toISOString() };
  }

  const offers = activeOffers(merchant.offers, at);
  let added = 1;
  let offer = null;
  for (const o of offers) {
    if (o.type === 'double' && added < 2) { added = 2; offer = o; }
    if (o.type === 'bonus') { added += o.bonusStamps; offer = o; }
  }
  // Don't let stamps pile up past two full cards
  const before = membership[k.stamps] || 0;
  const cap = card.stampsRequired * 2;
  const stamps = Math.min(cap, before + added);
  added = stamps - before;

  const entry = { type: 'stamp', at: at.toISOString(), amount: added, ...(tier === 'big' && { tier }), ...(offer && { offer: offer.title }), ...(viaStaff && { staff: true }) };
  return {
    ok: true,
    added,
    offer,
    tier,
    membership: {
      ...membership,
      [k.stamps]: stamps,
      [k.total]: (membership[k.total] || 0) + added,
      visits: membership.visits + 1,
      lastStampAt: at.toISOString(),
      history: [entry, ...(membership.history || [])].slice(0, HISTORY_LIMIT),
    },
  };
}

export function redeemReward(membership, merchant, { at = new Date(), viaStaff = false, tier = 'main' } = {}) {
  tier = tierOf(merchant.program, tier);
  const k = KEYS[tier];
  const card = tierProgram(merchant.program, tier);
  const need = card.stampsRequired;
  const have = membership[k.stamps] || 0;
  if (have < need) return { ok: false, reason: 'not_enough' };
  const entry = { type: 'redeem', at: at.toISOString(), reward: card.reward, ...(tier === 'big' && { tier }), ...(viaStaff && { staff: true }) };
  return {
    ok: true,
    tier,
    reward: card.reward,
    membership: {
      ...membership,
      [k.stamps]: have - need, // the card renews; extra stamps carry over
      [k.redeemed]: (membership[k.redeemed] || 0) + 1,
      lastRedeemAt: at.toISOString(),
      history: [entry, ...(membership.history || [])].slice(0, HISTORY_LIMIT),
    },
  };
}

export function newMembership({ _id, merchantId, customerId, at = new Date() }) {
  return {
    _id, merchantId, customerId,
    stamps: 0, totalStamps: 0, visits: 0, rewardsRedeemed: 0,
    bigStamps: 0, bigTotalStamps: 0, bigRewardsRedeemed: 0,
    createdAt: at.toISOString(), lastStampAt: null, lastRedeemAt: null, history: [],
  };
}
