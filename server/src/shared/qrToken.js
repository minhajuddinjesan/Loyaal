// Rotating counter codes: the QR on the shop's tablet changes every 30s,
// so a photo of the code can't be reused at home to collect stamps.
import crypto from 'node:crypto';

export const WINDOW_SECONDS = 30;
const VALID_WINDOWS = 6; // a scanned code stays valid ~3 minutes: enough to fill in the join form, useless as a photo at home

// The card tier ('big' = bigger-order card) is signed into the code, so it can't be edited in the link.
const sign = (secret, slot, tier = '') => crypto.createHmac('sha256', secret).update(tier === 'big' ? `${slot}:big` : String(slot)).digest('base64url').slice(0, 16);

export function counterToken(secret, at = Date.now(), tier = 'main') {
  const slot = Math.floor(at / 1000 / WINDOW_SECONDS);
  const big = tier === 'big';
  return { token: `${slot}.${sign(secret, slot, big ? 'big' : '')}${big ? '.big' : ''}`, expiresInMs: (slot + 1) * WINDOW_SECONDS * 1000 - at };
}

/** Which card a counter code is for ('main' or 'big'). Only meaningful after verifyCounterToken. */
export const tokenTier = (token) => (String(token || '').split('.')[2] === 'big' ? 'big' : 'main');

export function verifyCounterToken(secret, token, at = Date.now()) {
  const [slotStr, sig, tier = ''] = String(token || '').split('.');
  const slot = Number(slotStr);
  if (!Number.isInteger(slot) || !sig) return false;
  const current = Math.floor(at / 1000 / WINDOW_SECONDS);
  if (slot > current || current - slot >= VALID_WINDOWS) return false;
  const expected = sign(secret, slot, tier);
  return expected.length === sig.length && crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(sig));
}
