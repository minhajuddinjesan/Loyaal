// Rotating counter codes: the QR on the shop's tablet changes every 30s,
// so a photo of the code can't be reused at home to collect stamps.
import crypto from 'node:crypto';

export const WINDOW_SECONDS = 30;
const VALID_WINDOWS = 6; // a scanned code stays valid ~3 minutes: enough to fill in the join form, useless as a photo at home

const sign = (secret, slot) => crypto.createHmac('sha256', secret).update(String(slot)).digest('base64url').slice(0, 16);

export function counterToken(secret, at = Date.now()) {
  const slot = Math.floor(at / 1000 / WINDOW_SECONDS);
  return { token: `${slot}.${sign(secret, slot)}`, expiresInMs: (slot + 1) * WINDOW_SECONDS * 1000 - at };
}

export function verifyCounterToken(secret, token, at = Date.now()) {
  const [slotStr, sig] = String(token || '').split('.');
  const slot = Number(slotStr);
  if (!Number.isInteger(slot) || !sig) return false;
  const current = Math.floor(at / 1000 / WINDOW_SECONDS);
  if (slot > current || current - slot >= VALID_WINDOWS) return false;
  const expected = sign(secret, slot);
  return expected.length === sig.length && crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(sig));
}
