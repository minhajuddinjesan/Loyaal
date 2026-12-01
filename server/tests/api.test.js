// End-to-end through the HTTP API with an isolated file database.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import { createFileStore } from '../src/shared/db/fileStore.js';
import { initDb, db } from '../src/shared/db/index.js';
import { createApp } from '../src/app.js';
import { counterToken } from '../src/shared/qrToken.js';
import { subscriptionActive } from '../src/shared/loyalty.js';

let base, server, cookie = '';
const call = async (method, url, body, headers = {}) => {
  const res = await fetch(base + url, {
    method, headers: { 'content-type': 'application/json', cookie, ...headers },
    body: body ? JSON.stringify(body) : undefined, redirect: 'manual',
  });
  const set = res.headers.get('set-cookie');
  if (set) cookie = set.split(';')[0];
  const type = res.headers.get('content-type') || '';
  return { status: res.status, body: type.includes('json') ? await res.json() : await res.text() };
};

before(async () => {
  await initDb(await createFileStore(path.join(os.tmpdir(), `loyaal-test-${Date.now()}.json`)));
  server = createApp().listen(0);
  base = `http://127.0.0.1:${server.address().port}`;
});

after(() => server.close());

test('merchant signs up, customer collects stamps and claims reward', async () => {
  let r = await call('POST', '/api/auth/signup', { businessName: 'Frituur Test', email: 'f@test.be', password: 'longpassword', acceptTerms: true });
  assert.equal(r.status, 201);
  const slug = r.body.merchant.slug;
  assert.equal(slug, 'frituur-test');
  assert.equal(r.body.merchant.passwordHash, undefined);
  assert.equal(r.body.merchant.subscription.status, 'trialing');

  r = await call('PUT', '/api/merchant/program', { stampsRequired: 2, reward: 'Free fries', cooldownHours: 0, requireCounterCode: true });
  assert.equal(r.body.merchant.program.reward, 'Free fries');
  const pin = r.body.merchant.staffPin;
  const merchantCookie = cookie; cookie = '';

  // Poster scan without a counter code is refused when the merchant requires the rotating code
  r = await call('POST', `/api/public/cards/${slug}/join`, { name: 'Ana', consent: true, poster: true });
  assert.equal(r.body.error, 'email_required');
  r = await call('POST', `/api/public/cards/${slug}/join`, { name: 'Ana', email: 'ana@example.com', consent: true, poster: true });
  assert.equal(r.status, 201);
  assert.equal(r.body.stamp.reason, 'counter_required');
  const ct = { 'x-customer-token': r.body.customerToken };

  // Just opening the link (no scan) never stamps
  r = await call('POST', `/api/public/cards/${slug}/stamp`, {}, ct);
  assert.equal(r.body.stamp.reason, 'no_scan');

  const m = await db.merchants.findOne({ slug });
  r = await call('POST', `/api/public/cards/${slug}/stamp`, { token: counterToken(m.qrSecret).token }, ct);
  assert.equal(r.body.stamp.ok, true);
  r = await call('POST', `/api/public/cards/${slug}/stamp`, { token: '1.bad' }, ct);
  assert.equal(r.body.stamp.reason, 'code_expired');
  r = await call('POST', `/api/public/cards/${slug}/stamp`, { token: counterToken(m.qrSecret).token }, ct);
  assert.equal(r.body.membership.stamps, 2);

  r = await call('POST', `/api/public/cards/${slug}/redeem`, { pin: '0000' === pin ? '1111' : '0000' }, ct);
  assert.equal(r.body.error, 'pin_wrong');
  r = await call('POST', `/api/public/cards/${slug}/redeem`, { pin }, ct);
  assert.equal(r.body.membership.stamps, 0);
  assert.equal(r.body.membership.rewardsRedeemed, 1);

  cookie = merchantCookie;
  r = await call('GET', '/api/merchant/customers');
  assert.equal(r.body.customers.length, 1);
  assert.equal(r.body.customers[0].name, 'Ana');
  assert.equal(r.body.customers[0].visits, 2);
  r = await call('GET', '/api/merchant/stats');
  assert.equal(r.body.customers, 1);
  assert.equal(r.body.rewards30, 1);

  // Customer deletes their data
  cookie = '';
  await call('DELETE', '/api/public/me', null, ct);
  cookie = merchantCookie;
  r = await call('GET', '/api/merchant/customers');
  assert.equal(r.body.customers.length, 0);
});

test('demo billing turns the subscription on and off', async () => {
  let r = await call('POST', '/api/billing/checkout');
  assert.equal(r.body.demo, true);
  assert.equal(r.body.merchant.subscription.status, 'active');
  r = await call('POST', '/api/billing/portal');
  assert.equal(r.body.merchant.subscription.status, 'canceled');
  const slug = r.body.merchant.slug;
  cookie = '';
  r = await call('GET', `/api/public/cards/${slug}`);
  assert.equal(r.body.card.paused, true);
});

test('wallet endpoints explain when not configured', async () => {
  const r = await call('GET', '/api/wallet/frituur-test/apple');
  assert.equal(r.status, 501);
  assert.equal(r.body.error, 'apple_wallet_not_configured');
});

test('merchant routes need a login', async () => {
  cookie = '';
  assert.equal((await call('GET', '/api/merchant/customers')).status, 401);
});

test('developer admin: own login, sees businesses, customers and activity, can suspend', async () => {
  cookie = '';
  assert.equal((await call('GET', '/api/admin/overview')).status, 401);
  assert.equal((await call('POST', '/api/admin/login', { email: 'admin@loyaal.be', password: 'wrong' })).status, 401);
  // a business login must not open the admin area
  await call('POST', '/api/auth/login', { email: 'f@test.be', password: 'longpassword' });
  assert.equal((await call('GET', '/api/admin/overview')).status, 401);
  cookie = '';
  let r = await call('POST', '/api/admin/login', { email: 'admin@loyaal.be', password: 'admin1234' });
  assert.equal(r.status, 200);
  r = await call('GET', '/api/admin/overview');
  assert.equal(r.body.totals.merchants, 1);
  r = await call('GET', '/api/admin/merchants');
  const id = r.body.merchants[0].id;
  r = await call('GET', `/api/admin/merchants/${id}`);
  assert.equal(r.body.merchant.passwordHash, undefined);
  assert.ok(r.body.activity.some((a) => a.type === 'merchant_signup'));
  r = await call('GET', '/api/admin/activity?type=stamp');
  assert.ok(r.body.activity.length >= 2);
  assert.ok(r.body.activity.every((a) => a.type === 'stamp'));
  await call('POST', `/api/admin/merchants/${id}/action`, { action: 'suspend', reason: 'test' });
  const adminCookie = cookie; cookie = '';
  r = await call('POST', '/api/auth/login', { email: 'f@test.be', password: 'longpassword' });
  assert.equal(r.body.error, 'account_suspended');
  cookie = adminCookie;
  await call('POST', `/api/admin/merchants/${id}/action`, { action: 'unsuspend' });
  r = await call('GET', '/api/admin/activity?type=admin_suspend');
  assert.equal(r.body.activity.length, 1);
});

test('order link, Google review link and student offer reach the customer card', async () => {
  cookie = '';
  let r = await call('POST', '/api/auth/signup', { businessName: 'Taco Test', email: 'tacos@test.be', password: 'longpassword', acceptTerms: true });
  const slug = r.body.merchant.slug;

  r = await call('PUT', '/api/merchant/profile', { orderUrl: 'javascript:alert(1)' });
  assert.equal(r.status, 400);
  assert.equal(r.body.error, 'invalid_url');

  r = await call('PUT', '/api/merchant/profile', { orderUrl: 'www.antwerpfrenchtacos.be', reviewUrl: 'ChIJN1t_tDeuEmsRUsoyG83frY4' });
  assert.equal(r.status, 200);
  assert.equal(r.body.merchant.orderUrl, 'https://www.antwerpfrenchtacos.be/');
  assert.equal(r.body.merchant.reviewUrl, 'https://search.google.com/local/writereview?placeid=ChIJN1t_tDeuEmsRUsoyG83frY4');

  r = await call('POST', '/api/merchant/offers', { title: 'Student deal', type: 'student', badge: '-15%', description: 'Show your student card' });
  assert.equal(r.body.merchant.offers[0].type, 'student');
  assert.equal(r.body.merchant.offers[0].badge, '-15%');

  cookie = '';
  r = await call('GET', `/api/public/cards/${slug}`);
  assert.equal(r.body.card.orderUrl, 'https://www.antwerpfrenchtacos.be/');
  assert.ok(r.body.card.reviewUrl.includes('placeid='));
  assert.equal(r.body.card.offers[0].badge, '-15%');
});

test('two cards: small and big orders each collect on their own card', async () => {
  cookie = '';
  let r = await call('POST', '/api/auth/signup', { businessName: 'Two Cards', email: 'two@test.be', password: 'longpassword', acceptTerms: true });
  const slug = r.body.merchant.slug;
  r = await call('PUT', '/api/merchant/program', { stampsRequired: 10, cooldownHours: 0, bigCard: { enabled: true, name: 'Big eaters', stampsRequired: 2, reward: 'Free menu', minAmount: 20 } });
  assert.equal(r.body.merchant.program.bigCard.name, 'Big eaters');
  const pin = r.body.merchant.staffPin;
  r = await call('GET', '/api/merchant/counter-token');
  assert.ok(r.body.big.token.endsWith('.big'));
  const merchantCookie = cookie; cookie = '';
  const m = await db.merchants.findOne({ slug });

  // Small order: the normal counter code -> main card
  r = await call('POST', `/api/public/cards/${slug}/join`, { name: 'Bo', email: 'bo@example.com', consent: true, token: counterToken(m.qrSecret).token });
  const ct = { 'x-customer-token': r.body.customerToken };
  assert.equal(r.body.stamp.tier, 'main');
  assert.deepEqual([r.body.membership.stamps, r.body.membership.bigStamps], [1, 0]);

  // Big order: the big counter code -> big card, twice -> reward ready
  for (let i = 0; i < 2; i++) r = await call('POST', `/api/public/cards/${slug}/stamp`, { token: counterToken(m.qrSecret, Date.now(), 'big').token }, ct);
  assert.equal(r.body.stamp.tier, 'big');
  assert.deepEqual([r.body.membership.stamps, r.body.membership.bigStamps], [1, 2]);

  // A main code edited to say "big" is refused
  const forged = `${counterToken(m.qrSecret).token}.big`;
  r = await call('POST', `/api/public/cards/${slug}/stamp`, { token: forged }, ct);
  assert.equal(r.body.stamp.reason, 'code_expired');

  // Poster for big orders
  r = await call('POST', `/api/public/cards/${slug}/stamp`, { poster: true, tier: 'big' }, ct);
  assert.equal(r.body.membership.bigStamps, 3);

  r = await call('POST', `/api/public/cards/${slug}/redeem`, { pin, tier: 'big' }, ct);
  assert.equal(r.body.reward, 'Free menu');
  assert.deepEqual([r.body.membership.stamps, r.body.membership.bigStamps, r.body.membership.bigRewardsRedeemed], [1, 1, 1]);
  r = await call('POST', `/api/public/cards/${slug}/redeem`, { pin }, ct);
  assert.equal(r.body.error, 'not_enough'); // main card has only 1 of 10

  // Staff can stamp either card from the dashboard
  cookie = merchantCookie;
  const ms = await db.memberships.findOne({ merchantId: m._id });
  r = await call('POST', `/api/merchant/customers/${ms._id}/stamp`, { tier: 'big' });
  assert.equal(r.body.membership.bigStamps, 2);
});

test('Stripe webhook keeps the monthly subscription in sync (trial, paid, failed, cancelled)', async () => {
  const { config } = await import('../src/config.js');
  const { default: Stripe } = await import('stripe');
  const saved = { ...config.stripe };
  config.stripe.secretKey = 'sk_test_dummy';
  config.stripe.webhookSecret = 'whsec_test_secret';
  try {
    cookie = '';
    let r = await call('POST', '/api/auth/signup', { businessName: 'Stripe Shop', email: 'stripe@test.be', password: 'longpassword', acceptTerms: true });
    const id = (await db.merchants.findOne({ email: 'stripe@test.be' }))._id;
    const send = (type, object) => {
      const payload = JSON.stringify({ id: `evt_${type}`, object: 'event', type, data: { object } });
      const header = Stripe.webhooks.generateTestHeaderString({ payload, secret: config.stripe.webhookSecret });
      return fetch(`${base}/api/billing/webhook`, { method: 'POST', headers: { 'content-type': 'application/json', 'stripe-signature': header }, body: payload });
    };
    const sub = (status, extra = {}) => ({ id: 'sub_1', object: 'subscription', customer: 'cus_1', status, metadata: { merchantId: id }, cancel_at_period_end: false,
      items: { data: [{ current_period_end: 1893456000 }] }, trial_end: null, ...extra });

    // A forged call without a valid signature is refused
    r = await fetch(`${base}/api/billing/webhook`, { method: 'POST', headers: { 'content-type': 'application/json', 'stripe-signature': 't=1,v1=bad' }, body: '{}' });
    assert.equal(r.status, 400);

    // Checkout done during the trial: card saved, first charge at trial end
    assert.equal((await send('customer.subscription.created', sub('trialing', { trial_end: 1893000000 }))).status, 200);
    let m = await db.merchants.findOne({ _id: id });
    assert.equal(m.subscription.status, 'trialing');
    assert.equal(m.subscription.stripeSubscriptionId, 'sub_1');
    assert.equal(m.subscription.stripeCustomerId, 'cus_1');
    assert.equal(m.subscription.currentPeriodEnd, new Date(1893456000 * 1000).toISOString()); // period read from the item

    // Monthly charge succeeded -> active; failed -> past_due (cards keep working while Stripe retries)
    await send('customer.subscription.updated', sub('active'));
    assert.equal((await db.merchants.findOne({ _id: id })).subscription.status, 'active');
    await send('customer.subscription.updated', sub('past_due'));
    m = await db.merchants.findOne({ _id: id });
    assert.equal(m.subscription.status, 'past_due');
    assert.equal(subscriptionActive(m), true);

    // Stripe gave up on retries / business cancelled -> paused
    await send('customer.subscription.updated', sub('unpaid'));
    assert.equal(subscriptionActive(await db.merchants.findOne({ _id: id })), false);
    await send('customer.subscription.deleted', sub('canceled'));
    m = await db.merchants.findOne({ _id: id });
    assert.equal(m.subscription.status, 'canceled');
    assert.equal(subscriptionActive(m), false);
  } finally {
    Object.assign(config.stripe, saved);
  }
});

test('customer activity: the business sees what a customer did and what went wrong', async () => {
  cookie = '';
  let r = await call('POST', '/api/auth/signup', { businessName: 'Log Shop', email: 'log@test.be', password: 'longpassword', acceptTerms: true });
  const slug = r.body.merchant.slug;
  await call('PUT', '/api/merchant/program', { cooldownHours: 4 });
  const merchantCookie = cookie; cookie = '';
  const iphone = { 'user-agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1' };

  r = await call('POST', `/api/public/cards/${slug}/join`, { name: 'Lea', consent: true, poster: true }, iphone); // forgot email
  assert.equal(r.status, 400);
  r = await call('POST', `/api/public/cards/${slug}/join`, { name: 'Lea', email: 'lea@example.com', consent: true, poster: true }, iphone);
  const ct = { ...iphone, 'x-customer-token': r.body.customerToken };
  await call('POST', `/api/public/cards/${slug}/stamp`, { poster: true }, ct); // cooldown
  await call('POST', `/api/public/cards/${slug}/redeem`, { pin: '0000' }, ct); // wrong PIN
  await call('GET', `/api/public/cards/${slug}`, null, ct);
  await call('POST', `/api/public/cards/${slug}/client-error`, { message: 'TypeError: x is undefined', where: 'card' }, ct);

  cookie = merchantCookie;
  const ms = await db.memberships.findOne({ customerId: (await db.customers.findOne({ email: 'lea@example.com' }))._id });
  r = await call('GET', `/api/merchant/customers/${ms._id}/activity`);
  const types = r.body.activity.map((a) => a.type);
  for (const t of ['customer_joined', 'stamp', 'stamp_blocked', 'pin_failed', 'card_opened', 'client_error']) assert.ok(types.includes(t), t);
  assert.equal(r.body.activity.find((a) => a.type === 'stamp_blocked').meta.reason, 'cooldown');
  assert.equal(r.body.activity.find((a) => a.type === 'customer_joined').meta.device, 'iPhone · Safari');

  r = await call('GET', '/api/merchant/activity?problems=1');
  const problems = r.body.activity.map((a) => a.type);
  assert.ok(problems.includes('join_failed') && problems.includes('pin_failed') && problems.includes('stamp_blocked'));
  assert.ok(!problems.includes('stamp'));
  assert.equal(r.body.activity.find((a) => a.type === 'join_failed').meta.reason, 'email_required');
  // Only this business's events
  assert.ok(r.body.activity.every((a) => a.customerName === null || a.customerName === 'Lea'));
});
