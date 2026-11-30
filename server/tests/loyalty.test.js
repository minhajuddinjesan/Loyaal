import test from 'node:test';
import assert from 'node:assert/strict';
import { addStamp, redeemReward, newMembership, subscriptionActive } from '../src/shared/loyalty.js';
import { defaultProgram, sanitizeProgram, sanitizeOffer, activeOffers, belgianDate } from '../src/shared/program.js';
import { counterToken, verifyCounterToken } from '../src/shared/qrToken.js';

const merchant = (over = {}) => ({
  program: { ...defaultProgram('Test'), stampsRequired: 5, cooldownHours: 4 },
  offers: [],
  subscription: { status: 'active' },
  ...over,
});
const fresh = () => newMembership({ _id: 'm1', merchantId: 'x', customerId: 'c' });

test('a scan adds one stamp and counts a visit', () => {
  const r = addStamp(fresh(), merchant());
  assert.equal(r.ok, true);
  assert.equal(r.membership.stamps, 1);
  assert.equal(r.membership.visits, 1);
  assert.equal(r.membership.history[0].type, 'stamp');
});

test('cooldown blocks a second scan too soon, staff can override', () => {
  const at = new Date('2026-06-01T10:00:00Z');
  const first = addStamp(fresh(), merchant(), { at }).membership;
  const again = addStamp(first, merchant(), { at: new Date(at.getTime() + 3600_000) });
  assert.equal(again.ok, false);
  assert.equal(again.reason, 'cooldown');
  assert.equal(addStamp(first, merchant(), { at: new Date(at.getTime() + 3600_000), viaStaff: true }).ok, true);
  assert.equal(addStamp(first, merchant(), { at: new Date(at.getTime() + 5 * 3600_000) }).ok, true);
});

test('after 5 visits the reward is redeemable and the card renews', () => {
  let m = fresh();
  const m0 = merchant({ program: { ...merchant().program, cooldownHours: 0 } });
  for (let i = 0; i < 4; i++) m = addStamp(m, m0).membership;
  assert.equal(redeemReward(m, m0).ok, false);
  m = addStamp(m, m0).membership;
  const r = redeemReward(m, m0);
  assert.equal(r.ok, true);
  assert.equal(r.membership.stamps, 0);
  assert.equal(r.membership.rewardsRedeemed, 1);
  assert.equal(r.membership.totalStamps, 5);
});

test('double-stamp offer only applies inside its dates', () => {
  const today = belgianDate();
  const offer = sanitizeOffer({ title: 'Double', type: 'double', startsOn: today, endsOn: today });
  const m = merchant({ offers: [offer] });
  assert.equal(addStamp(fresh(), m).added, 2);
  const past = sanitizeOffer({ title: 'Old', type: 'double', startsOn: '2020-01-01', endsOn: '2020-01-31' });
  assert.equal(activeOffers([past]).length, 0);
  assert.equal(addStamp(fresh(), merchant({ offers: [past] })).added, 1);
});

test('paused subscription or expired program stops stamps', () => {
  assert.equal(addStamp(fresh(), merchant({ subscription: { status: 'canceled' } })).reason, 'paused');
  assert.equal(subscriptionActive({ subscription: { status: 'trialing', trialEndsAt: '2000-01-01' } }), false);
  const m = merchant({ program: { ...merchant().program, validUntil: '2000-01-01' } });
  assert.equal(addStamp(fresh(), m).reason, 'expired');
});

test('program input is cleaned', () => {
  const p = sanitizeProgram({ stampsRequired: 999, colors: { bg: 'red', accent: '#ABCDEF' }, icon: 'nope', logo: 'javascript:alert(1)' });
  assert.equal(p.stampsRequired, 20);
  assert.equal(p.colors.bg, defaultProgram().colors.bg);
  assert.equal(p.colors.accent, '#abcdef');
  assert.equal(p.icon, 'coffee');
  assert.equal(p.logo, '');
});

test('rotating counter codes expire', () => {
  const secret = 'abc';
  const t = Date.now();
  const { token } = counterToken(secret, t);
  assert.equal(verifyCounterToken(secret, token, t), true);
  assert.equal(verifyCounterToken(secret, token, t + 30_000), true);
  assert.equal(verifyCounterToken(secret, token, t + 240_000), false);
  assert.equal(verifyCounterToken('other', token, t), false);
  assert.equal(verifyCounterToken(secret, 'garbage', t), false);
});

test('stamp hours: scans outside the set hours give no stamp, staff still can', async () => {
  const { withinStampHours } = await import('../src/shared/loyalty.js');
  const program = sanitizeProgram({ stampHours: { enabled: true, from: '11:00', to: '22:00' } });
  const merchant = { program, offers: [], subscription: { status: 'active' } };
  // 30 Nov is winter time in Belgium: UTC+1
  assert.equal(withinStampHours(program, new Date('2026-11-30T09:59:00Z')), false); // 10:59
  assert.equal(withinStampHours(program, new Date('2026-11-30T10:00:00Z')), true); // 11:00
  assert.equal(withinStampHours(program, new Date('2026-11-30T21:00:00Z')), false); // 22:00
  const night = sanitizeProgram({ stampHours: { enabled: true, from: '18:00', to: '02:00' } });
  assert.equal(withinStampHours(night, new Date('2026-11-30T23:30:00Z')), true); // 00:30
  assert.equal(withinStampHours(night, new Date('2026-11-30T12:00:00Z')), false); // 13:00
  const m = newMembership({ merchantId: 'm', customerId: 'c' });
  const early = new Date('2026-11-30T07:00:00Z');
  const r = addStamp(m, merchant, { at: early });
  assert.equal(r.reason, 'closed');
  assert.deepEqual(r.hours, { from: '11:00', to: '22:00' });
  assert.equal(addStamp(m, merchant, { at: early, viaStaff: true }).ok, true);
  assert.equal(withinStampHours(sanitizeProgram({}), early), true); // off by default
});
