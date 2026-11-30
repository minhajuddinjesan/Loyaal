import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
export const SERVER_ROOT = path.resolve(here, '..');
const resolve = (p) => (p ? path.resolve(SERVER_ROOT, p) : '');
const exists = (p) => !!p && fs.existsSync(p);

const env = process.env;
const isProd = env.NODE_ENV === 'production';

if (isProd && (!env.JWT_SECRET || env.JWT_SECRET === 'change-me')) {
  throw new Error('Set JWT_SECRET in server/.env before running in production.');
}

export const config = {
  isProd,
  port: Number(env.PORT || 4000),
  publicUrl: (env.PUBLIC_URL || 'http://localhost:5173').replace(/\/$/, ''),
  jwtSecret: env.JWT_SECRET && env.JWT_SECRET !== 'change-me' ? env.JWT_SECRET : 'dev-only-secret-do-not-use-in-production',
  mongoUri: env.MONGODB_URI || '',
  mongoDb: env.MONGODB_DB || 'loyaal',
  dataFile: path.join(SERVER_ROOT, 'data', 'db.json'),
  trialDays: Number(env.TRIAL_DAYS ?? 14),
  // Developer / platform-owner backend at /admin (its own login, separate from business accounts).
  // Outside production a default login works so you can try it: admin@loyaal.be / admin1234
  adminEmail: (env.ADMIN_EMAIL || (isProd ? '' : 'admin@loyaal.be')).toLowerCase().trim(),
  adminPassword: env.ADMIN_PASSWORD || (isProd ? '' : 'admin1234'),
  priceCents: 2000,
  currency: 'eur',
  stripe: {
    secretKey: env.STRIPE_SECRET_KEY || '',
    webhookSecret: env.STRIPE_WEBHOOK_SECRET || '',
    priceId: env.STRIPE_PRICE_ID || '',
    automaticTax: env.STRIPE_AUTOMATIC_TAX === 'true',
  },
  apple: {
    passTypeId: env.APPLE_PASS_TYPE_ID || '',
    teamId: env.APPLE_TEAM_ID || '',
    certPath: resolve(env.APPLE_CERT_PATH || './certs/signerCert.pem'),
    keyPath: resolve(env.APPLE_KEY_PATH || './certs/signerKey.pem'),
    keyPassphrase: env.APPLE_KEY_PASSPHRASE || '',
    wwdrPath: resolve(env.APPLE_WWDR_PATH || './certs/wwdr.pem'),
  },
  google: {
    issuerId: env.GOOGLE_WALLET_ISSUER_ID || '',
    serviceAccountFile: resolve(env.GOOGLE_SERVICE_ACCOUNT_FILE || './certs/google-service-account.json'),
  },
};

export const features = {
  get stripe() { return !!config.stripe.secretKey; },
  get appleWallet() {
    const a = config.apple;
    return !!(a.passTypeId && a.teamId && exists(a.certPath) && exists(a.keyPath) && exists(a.wwdrPath));
  },
  get googleWallet() {
    return !!(config.google.issuerId && exists(config.google.serviceAccountFile));
  },
};
