import { Router } from 'express';
import { db } from '../shared/db/index.js';
import { features } from '../config.js';
import { readCustomer } from '../shared/sessions.js';
import { buildApplePass, googleSaveUrl } from './walletPasses.js';
import { HttpError } from '../shared/util.js';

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

r.get('/:slug/apple', async (req, res, next) => {
  try {
    if (!features.appleWallet) throw new HttpError(501, 'apple_wallet_not_configured');
    const buf = await buildApplePass(await load(req));
    res.setHeader('Content-Type', 'application/vnd.apple.pkpass');
    res.setHeader('Content-Disposition', `attachment; filename="${req.params.slug}.pkpass"`);
    res.send(buf);
  } catch (e) { next(e); }
});

r.get('/:slug/google', async (req, res, next) => {
  try {
    if (!features.googleWallet) throw new HttpError(501, 'google_wallet_not_configured');
    res.redirect(googleSaveUrl(await load(req)));
  } catch (e) { next(e); }
});

export default r;
