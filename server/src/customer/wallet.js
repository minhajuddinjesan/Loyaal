import { Router } from 'express';
import { db } from '../shared/db/index.js';
import { features } from '../config.js';
import { readCustomer } from '../shared/sessions.js';
import { buildApplePass, googleSaveUrl } from './walletPasses.js';
import { HttpError } from '../shared/util.js';
import { logActivity } from '../shared/activity.js';
import { deviceOf } from '../shared/device.js';

const r = Router();

async function load(req) {
  const merchant = await db.merchants.findOne({ slug: req.params.slug });
  if (!merchant) throw new HttpError(404, 'card_not_found');
  const customerId = readCustomer(req);
  const membership = customerId && (await db.memberships.findOne({ merchantId: merchant._id, customerId }));
  if (!membership) throw new HttpError(404, 'not_joined');
  const customer = await db.customers.findOne({ _id: customerId });
  return { merchant, membership, customer };
}

// Logged for the business: did the customer manage to add the card to their wallet?
async function logWallet(req, kind, ok, reason) {
  try {
    const merchant = await db.merchants.findOne({ slug: req.params.slug });
    const customerId = readCustomer(req);
    const customer = customerId ? await db.customers.findOne({ _id: customerId }) : null;
    if (merchant) await logActivity(ok ? 'wallet_added' : 'wallet_failed', { merchant, customer, meta: { wallet: kind, device: deviceOf(req), ...(reason && { reason }) } });
  } catch { /* logging never breaks the download */ }
}

r.get('/:slug/apple', async (req, res, next) => {
  try {
    if (!features.appleWallet) throw new HttpError(501, 'apple_wallet_not_configured');
    const buf = await buildApplePass(await load(req));
    await logWallet(req, 'apple', true);
    res.setHeader('Content-Type', 'application/vnd.apple.pkpass');
    res.setHeader('Content-Disposition', `attachment; filename="${req.params.slug}.pkpass"`);
    res.send(buf);
  } catch (e) { await logWallet(req, 'apple', false, e.code || 'error'); next(e); }
});

r.get('/:slug/google', async (req, res, next) => {
  try {
    if (!features.googleWallet) throw new HttpError(501, 'google_wallet_not_configured');
    const url = googleSaveUrl(await load(req));
    await logWallet(req, 'google', true);
    res.redirect(url);
  } catch (e) { await logWallet(req, 'google', false, e.code || 'error'); next(e); }
});

export default r;
