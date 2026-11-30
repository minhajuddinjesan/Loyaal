// The loyalty program a merchant designs: rules + how the card looks.
import { clampInt, str, isHex, newId } from './util.js';

export const ICONS = ['coffee', 'pizza', 'utensils', 'croissant', 'icecream', 'scissors', 'star', 'heart', 'beer', 'sparkles', 'shopping', 'dumbbell'];
export const LAYOUTS = ['classic', 'bold', 'minimal'];
export const PATTERNS = ['none', 'dots', 'waves', 'grid'];
export const OFFER_TYPES = ['double', 'bonus', 'promo', 'student'];
export const LANGS = ['nl', 'fr', 'en'];

export function defaultProgram(businessName = 'My business') {
  return {
    name: `${businessName} loyalty card`,
    stampsRequired: 5,
    reward: 'A free coffee',
    rewardDetails: '',
    icon: 'coffee',
    layout: 'classic',
    pattern: 'dots',
    colors: { bg: '#1f2a44', accent: '#ffb547', text: '#ffffff' },
    logo: '',
    welcome: 'Thanks for visiting! Collect stamps and enjoy a reward on us.',
    terms: '',
    cooldownHours: 4,
    // Optional window (Belgian time) when scanning gives a stamp, e.g. opening hours. 'to' before 'from' = open past midnight.
    stampHours: { enabled: false, from: '11:00', to: '22:00' },
    requireCounterCode: false,
    validUntil: '',
  };
}

const MAX_LOGO = 300_000; // ~220 KB image as data URL

export function sanitizeProgram(input = {}, current = defaultProgram()) {
  const p = { ...current };
  if ('name' in input) p.name = str(input.name, 60) || current.name;
  if ('stampsRequired' in input) p.stampsRequired = clampInt(input.stampsRequired, 2, 20, current.stampsRequired);
  if ('reward' in input) p.reward = str(input.reward, 80) || current.reward;
  if ('rewardDetails' in input) p.rewardDetails = str(input.rewardDetails, 300);
  if ('icon' in input && ICONS.includes(input.icon)) p.icon = input.icon;
  if ('layout' in input && LAYOUTS.includes(input.layout)) p.layout = input.layout;
  if ('pattern' in input && PATTERNS.includes(input.pattern)) p.pattern = input.pattern;
  if (input.colors) {
    p.colors = { ...current.colors };
    for (const k of ['bg', 'accent', 'text']) if (isHex(input.colors[k])) p.colors[k] = input.colors[k].toLowerCase();
  }
  if ('logo' in input) {
    const logo = String(input.logo || '');
    p.logo = logo === '' || (/^data:image\/(png|jpeg|webp|svg\+xml);base64,/.test(logo) && logo.length <= MAX_LOGO) ? logo : current.logo;
  }
  if ('welcome' in input) p.welcome = str(input.welcome, 200);
  if ('terms' in input) p.terms = str(input.terms, 600);
  if ('cooldownHours' in input) p.cooldownHours = clampInt(input.cooldownHours, 0, 168, current.cooldownHours);
  if (input.stampHours) {
    const cur = current.stampHours || defaultProgram().stampHours;
    const hhmm = (v, fb) => (/^([01]\d|2[0-3]):[0-5]\d$/.test(v || '') ? v : fb);
    p.stampHours = { enabled: !!input.stampHours.enabled, from: hhmm(input.stampHours.from, cur.from), to: hhmm(input.stampHours.to, cur.to) };
    if (p.stampHours.from === p.stampHours.to) p.stampHours.enabled = false;
  }
  if ('requireCounterCode' in input) p.requireCounterCode = !!input.requireCounterCode;
  if ('validUntil' in input) p.validUntil = /^\d{4}-\d{2}-\d{2}$/.test(input.validUntil || '') ? input.validUntil : '';
  return p;
}

export function sanitizeOffer(input = {}, existing = {}) {
  const type = OFFER_TYPES.includes(input.type) ? input.type : existing.type || 'double';
  const date = (v, fb) => (/^\d{4}-\d{2}-\d{2}$/.test(v || '') ? v : fb);
  const offer = {
    id: existing.id || newId(),
    title: str(input.title ?? existing.title, 60) || 'Special offer',
    description: str(input.description ?? existing.description, 240),
    type,
    bonusStamps: type === 'bonus' ? clampInt(input.bonusStamps ?? existing.bonusStamps, 1, 10, 1) : 0,
    // Big highlight on a student offer, e.g. "-15%" or "1+1". Staff check the student card at the counter.
    badge: type === 'student' ? str(input.badge ?? existing.badge, 12) : '',
    startsOn: date(input.startsOn, existing.startsOn || new Date().toISOString().slice(0, 10)),
    endsOn: date(input.endsOn, existing.endsOn || ''),
    active: 'active' in input ? !!input.active : existing.active ?? true,
    createdAt: existing.createdAt || new Date().toISOString(),
  };
  if (offer.endsOn && offer.endsOn < offer.startsOn) offer.endsOn = offer.startsOn;
  return offer;
}

/** Offers that apply right now (dates are inclusive, Belgian local date). */
export function activeOffers(offers = [], at = new Date()) {
  const today = belgianDate(at);
  return offers.filter((o) => o.active && o.startsOn <= today && (!o.endsOn || o.endsOn >= today));
}

export function belgianDate(at = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Brussels' }).format(at); // YYYY-MM-DD
}
