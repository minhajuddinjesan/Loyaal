import crypto from 'node:crypto';

export const newId = () => crypto.randomBytes(12).toString('hex');
export const now = () => new Date().toISOString();

export class HttpError extends Error {
  constructor(status, code, message) {
    super(message || code);
    this.status = status;
    this.code = code;
  }
}

export const slugify = (s) =>
  String(s || '')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
    .slice(0, 40) || 'shop';

export const clampInt = (v, min, max, fallback) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
};

export const str = (v, max = 200) => String(v ?? '').trim().slice(0, max);
export const isEmail = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(v || ''));
/** A web link a business puts on its card. Returns '' for empty, null for invalid. */
export function webUrl(v, max = 400) {
  let s = String(v ?? '').trim();
  if (!s) return '';
  if (!/^[a-z][a-z0-9+.-]*:/i.test(s)) s = `https://${s}`;
  try {
    const u = new URL(s);
    if (!['http:', 'https:'].includes(u.protocol) || !u.hostname.includes('.')) return null;
    return u.href.length <= max ? u.href : null;
  } catch { return null; }
}

/** Google review link: a full link (g.page/r/…/review, maps link…) or just a Google Place ID. */
export function reviewUrl(v) {
  const s = String(v ?? '').trim();
  if (/^ChIJ[\w-]{10,}$/.test(s)) return `https://search.google.com/local/writereview?placeid=${s}`;
  return webUrl(s);
}

export const isHex = (v) => /^#[0-9a-f]{6}$/i.test(String(v || ''));
