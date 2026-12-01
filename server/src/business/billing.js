// €20/month subscription. Uses Stripe when STRIPE_SECRET_KEY is set; otherwise a demo mode
// that flips the subscription on/off so you can try the whole app locally.
//
// How the money flows: Checkout saves the business's payment method (card, Bancontact or SEPA)
// on a Stripe subscription. Stripe then charges it automatically every month (after any trial
// days left) and pays out to the platform owner's Stripe account. Stripe tells us what happened
// through the webhook below, which keeps the account active, flags a failed payment, or pauses
// the account when Stripe gives up on retries or the business cancels.
import express, { Router } from 'express';
import Stripe from 'stripe';
import { db } from '../shared/db/index.js';
import { config, features } from '../config.js';
import { requireMerchant, publicMerchant } from '../shared/sessions.js';
import { HttpError, now } from '../shared/util.js';
import { logActivity } from '../shared/activity.js';

const stripe = () => new Stripe(config.stripe.secretKey);
const r = Router();

const isoFromUnix = (s) => (s ? new Date(s * 1000).toISOString() : null);
const idOf = (v) => (typeof v === 'string' ? v : v?.id || null);

/** Stripe subscription -> what we store on the merchant. Exported for tests. */
export const statusFromStripe = (sub) => ({
  status: ['active', 'trialing', 'past_due'].includes(sub.status) ? sub.status : sub.status === 'canceled' ? 'canceled' : 'inactive',
  stripeSubscriptionId: sub.id,
  stripeCustomerId: idOf(sub.customer),
  // Newer Stripe API versions keep the period on the subscription item instead of the subscription
  currentPeriodEnd: isoFromUnix(sub.current_period_end ?? sub.items?.data?.[0]?.current_period_end),
  trialEndsAt: sub.trial_end ? new Date(sub.trial_end * 1000).toISOString() : null,
  cancelAtPeriodEnd: !!sub.cancel_at_period_end,
  updatedAt: now(),
});

// A business that already has a running Stripe subscription (paying, in its trial, or with a
// failed payment) must not get a second one: send it to the billing portal instead.
const hasStripeSub = (m) => !!m.subscription?.stripeSubscriptionId && ['active', 'trialing', 'past_due'].includes(m.subscription.status);

async function saveFromStripe(merchant, sub, eventType) {
  const next = statusFromStripe(sub);
  const updated = await db.merchants.update(merchant._id, { subscription: { ...merchant.subscription, ...next } });
  if (merchant.subscription?.status !== next.status) {
    await logActivity('subscription_changed', { merchant, meta: { status: next.status, from: merchant.subscription?.status || null, event: eventType } });
  }
  return updated;
}

r.post('/checkout', requireMerchant, async (req, res, next) => {
  try {
    const m = req.merchant;
    if (features.stripe && hasStripeSub(m)) {
      const portal = await stripe().billingPortal.sessions.create({ customer: m.subscription.stripeCustomerId, return_url: `${config.publicUrl}/dashboard/billing` });
      return res.json({ url: portal.url });
    }
    if (!features.stripe) {
      const subscription = {
        status: 'active', demo: true,
        currentPeriodEnd: new Date(Date.now() + 30 * 86400_000).toISOString(),
        updatedAt: now(),
      };
      const updated = await db.merchants.update(m._id, { subscription });
      await logActivity('subscription_changed', { merchant: m, meta: { status: 'active', demo: true } });
      return res.json({ demo: true, merchant: publicMerchant(updated) });
    }
    const s = stripe();
    let customerId = m.subscription?.stripeCustomerId;
    if (!customerId) {
      const customer = await s.customers.create({
        email: m.email, name: m.businessName,
        preferred_locales: [m.language],
        address: { country: 'BE', city: m.city || undefined },
        metadata: { merchantId: m._id },
      });
      customerId = customer.id;
      await db.merchants.update(m._id, { subscription: { ...m.subscription, stripeCustomerId: customerId } });
    }
    const lineItem = config.stripe.priceId
      ? { price: config.stripe.priceId, quantity: 1 }
      : { quantity: 1, price_data: { currency: 'eur', unit_amount: config.priceCents, recurring: { interval: 'month' }, product_data: { name: 'Loyaal — loyalty cards (monthly)' } } };
    // Keep whatever is left of the free trial, so the first €20 is charged automatically when it ends.
    // Stripe accepts an exact trial_end only 48h+ ahead; for a shorter trial (the 1-day default) use whole days.
    const trialEnd = m.subscription?.status === 'trialing' && m.subscription?.trialEndsAt ? Math.floor(new Date(m.subscription.trialEndsAt).getTime() / 1000) : 0;
    const left = trialEnd - Date.now() / 1000;
    const trial = left > 49 * 3600 ? { trial_end: trialEnd } : left > 0 ? { trial_period_days: Math.max(1, Math.round(left / 86400)) } : {};
    const session = await s.checkout.sessions.create({
      mode: 'subscription',
      customer: customerId,
      line_items: [lineItem],
      locale: m.language,
      client_reference_id: m._id,
      allow_promotion_codes: true,
      tax_id_collection: { enabled: true },
      customer_update: { address: 'auto', name: 'auto' },
      ...(config.stripe.automaticTax && { automatic_tax: { enabled: true } }),
      // Always save a payment method, even when trial days are left, so the first €20 is charged automatically
      payment_method_collection: 'always',
      subscription_data: { metadata: { merchantId: m._id }, ...trial },
      success_url: `${config.publicUrl}/dashboard/billing?checkout=success`,
      cancel_url: `${config.publicUrl}/dashboard/billing?checkout=cancelled`,
    });
    res.json({ url: session.url });
  } catch (e) { next(e); }
});

r.post('/portal', requireMerchant, async (req, res, next) => {
  try {
    const m = req.merchant;
    if (!features.stripe) {
      // Demo: "cancel" the demo subscription so you can see what customers see when a card is paused
      const updated = await db.merchants.update(m._id, { subscription: { status: 'canceled', demo: true, updatedAt: now() } });
      await logActivity('subscription_changed', { merchant: m, meta: { status: 'canceled', demo: true } });
      return res.json({ demo: true, merchant: publicMerchant(updated) });
    }
    if (!m.subscription?.stripeCustomerId) throw new HttpError(400, 'no_subscription');
    const session = await stripe().billingPortal.sessions.create({
      customer: m.subscription.stripeCustomerId,
      return_url: `${config.publicUrl}/dashboard/billing`,
    });
    res.json({ url: session.url });
  } catch (e) { next(e); }
});

// Called when the business comes back from Checkout: read the subscription straight from Stripe,
// so the dashboard is right even if the webhook hasn't arrived yet (or isn't set up locally).
r.post('/sync', requireMerchant, async (req, res, next) => {
  try {
    const m = req.merchant;
    if (!features.stripe || !m.subscription?.stripeCustomerId) return res.json({ merchant: publicMerchant(m) });
    const list = await stripe().subscriptions.list({ customer: m.subscription.stripeCustomerId, status: 'all', limit: 5 });
    const sub = list.data.find((s) => ['active', 'trialing', 'past_due'].includes(s.status)) || list.data[0];
    const updated = sub ? await saveFromStripe(m, sub, 'sync') : m;
    res.json({ merchant: publicMerchant(updated) });
  } catch (e) { next(e); }
});

// Which subscription an invoice belongs to (the field moved in newer Stripe API versions).
const invoiceSubscription = (inv) => idOf(inv.subscription) || idOf(inv.parent?.subscription_details?.subscription);

async function merchantFor(sub, obj) {
  const merchantId = sub.metadata?.merchantId || obj.client_reference_id;
  if (merchantId) {
    const m = await db.merchants.findOne({ _id: merchantId });
    if (m) return m;
  }
  const customerId = idOf(sub.customer);
  const all = customerId ? await db.merchants.find({}) : [];
  return all.find((m) => m.subscription?.stripeCustomerId === customerId) || null;
}

// Stripe calls this when payments succeed/fail. Mounted with a raw body in app.js.
export const webhook = [
  express.raw({ type: 'application/json' }),
  async (req, res) => {
    if (!features.stripe || !config.stripe.webhookSecret) return res.status(400).send('Stripe webhook not configured');
    let event;
    try {
      event = stripe().webhooks.constructEvent(req.body, req.get('stripe-signature'), config.stripe.webhookSecret);
    } catch (e) {
      return res.status(400).send(`Webhook signature failed: ${e.message}`);
    }
    try {
      const obj = event.data.object;
      const type = event.type;
      let sub = null;
      if (type === 'checkout.session.completed' && obj.subscription) sub = await stripe().subscriptions.retrieve(idOf(obj.subscription));
      if (type.startsWith('customer.subscription.')) sub = obj;
      const isInvoice = ['invoice.paid', 'invoice.payment_failed'].includes(type);
      if (isInvoice && invoiceSubscription(obj)) sub = await stripe().subscriptions.retrieve(invoiceSubscription(obj));
      if (sub) {
        const merchant = await merchantFor(sub, obj);
        if (merchant) {
          await saveFromStripe(merchant, sub, type);
          if (type === 'invoice.payment_failed') await logActivity('payment_failed', { merchant, meta: { amount: obj.amount_due, attempt: obj.attempt_count } });
          if (type === 'invoice.paid' && obj.amount_paid > 0) await logActivity('payment_succeeded', { merchant, meta: { amount: obj.amount_paid, invoice: obj.number || obj.id } });
        }
      }
      res.json({ received: true });
    } catch (e) {
      console.error('Stripe webhook error', e);
      res.status(500).send('error');
    }
  },
];

export default r;
