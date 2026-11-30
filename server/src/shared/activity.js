// Platform-wide activity log, shown in the developer admin backend.
import { db } from './db/index.js';
import { newId } from './util.js';

const MAX_ROWS = 20000; // the file database keeps the newest 20k events

export async function logActivity(type, { merchant, customer, meta, at } = {}) {
  try {
    await db.activity.insert({
      _id: newId(),
      at: (at || new Date()).toISOString(),
      type,
      merchantId: merchant?._id || null,
      merchantName: merchant?.businessName || null,
      customerId: customer?._id || null,
      customerName: customer?.name || null,
      meta: meta || {},
    });
    if (db.store.kind === 'file' && Math.random() < 0.02) await db.store.trim?.('activity', MAX_ROWS);
  } catch (e) {
    console.error('activity log failed', e.message); // never break the request because of logging
  }
}

/** GDPR: when a customer's data is deleted, strip their name from past events too. */
export async function anonymizeCustomer(customerId) {
  const rows = await db.activity.find({ customerId });
  for (const a of rows) await db.activity.update(a._id, { customerId: null, customerName: '(deleted customer)' });
}

export async function removeCustomer(customerId) {
  await db.customers.remove(customerId);
  await anonymizeCustomer(customerId);
}
