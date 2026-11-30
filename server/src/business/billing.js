// €20/month subscription. Uses Stripe when STRIPE_SECRET_KEY is set; otherwise a demo mode
// that flips the subscription on/off so you can try the whole app locally.
import express, { Router } from 'express';
import Stripe from 'stripe';
import { db } from '../shared/db/index.js';
import { config, features } from '../config.js';
import { requireMerchant, publicMerchant } from '../shared/sessions.js';
import { HttpError, now } from '../shared/util.js';
import { logActivity } from '../shared/activity.js';

const stripe = () => new Stripe(config.stripe.secretKey);
const r = Router();

const statusFromStripe = (sub) => ({
  status: ['active', 'trialing', 'past_due'].includes(sub.status) ? sub.status : sub.status === 'canceled' ? 'canceled' : 'inactive',
  stripeSubscriptionId: sub.id,
  stripeCustomerId: typeof sub.customer === 'string' ? sub.customer : sub.customer?.id,
  currentPeriodEnd: sub.current_period_end ? new Date(sub.current_period_end * 1000).toISOString() : null,
  trialEndsAt: sub.trial_end ? new Date(sub.trial_end * 1000).toISOString() : null,
  cancelAtPeriodEnd: !!sub.cancel_at_period_end,
  updatedAt: now(),
});

r.post('/checkout', requireMerchant, async (req, res, next) => {
  try {
    const m = req.merchant;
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
    // Keep whatever is left of the free trial (Stripe needs the trial end at least 48h ahead)
    const trialEnd = m.subscription?.trialEndsAt ? Math.floor(new Date(m.subscription.trialEndsAt).getTime() / 1000) : 0;
    const keepTrial = trialEnd > Date.now() / 1000 + 49 * 3600;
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
      subscription_data: { metadata: { merchantId: m._id }, ...(keepTrial && { trial_end: trialEnd }) },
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
      let sub = null;
      if (event.type === 'checkout.session.completed' && obj.subscription) sub = await stripe().subscriptions.retrieve(obj.subscription);
      if (event.type.startsWith('customer.subscription.')) sub = obj;
      if (event.type === 'invoice.payment_failed' && obj.subscription) sub = await stripe().subscriptions.retrieve(obj.subscription);
      if (sub) {
        const merchantId = sub.metadata?.merchantId || obj.client_reference_id;
        const merchant = merchantId && (await db.merchants.findOne({ _id: merchantId }));
        if (merchant) {
          const next = statusFromStripe(sub);
          await db.merchants.update(merchant._id, { subscription: { ...merchant.subscription, ...next } });
          if (merchant.subscription?.status !== next.status) await logActivity('subscription_changed', { merchant, meta: { status: next.status, from: merchant.subscription?.status || null, event: event.type } });
          if (event.type === 'invoice.payment_failed') await logActivity('payment_failed', { merchant, meta: { amount: obj.amount_due } });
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
