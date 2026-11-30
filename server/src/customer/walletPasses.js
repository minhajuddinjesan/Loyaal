// Apple Wallet (.pkpass) and Google Wallet passes for a customer's loyalty card.
// Both stay switched off until the credentials in server/.env exist — see docs/WALLET.md.
import fs from 'node:fs';
import path from 'node:path';
import jwt from 'jsonwebtoken';
import { config, SERVER_ROOT } from '../config.js';

const asset = (name) => fs.readFileSync(path.join(SERVER_ROOT, 'assets', name));
const rgb = (hex) => {
  const n = parseInt(hex.slice(1), 16);
  return `rgb(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255})`;
};
const cardUrl = (merchant) => `${config.publicUrl}/c/${merchant.slug}`;

export async function buildApplePass({ merchant, membership, customer }) {
  const { PKPass } = await import('passkit-generator');
  const p = merchant.program;
  const a = config.apple;

  const logoMatch = /^data:image\/png;base64,(.+)$/.exec(p.logo || '');
  const logo = logoMatch ? Buffer.from(logoMatch[1], 'base64') : asset('pass-logo.png');

  const pass = new PKPass(
    {
      'icon.png': asset('pass-icon.png'),
      'icon@2x.png': asset('pass-icon@2x.png'),
      'logo.png': logo,
      'logo@2x.png': logo,
    },
    {
      wwdr: fs.readFileSync(a.wwdrPath),
      signerCert: fs.readFileSync(a.certPath),
      signerKey: fs.readFileSync(a.keyPath),
      signerKeyPassphrase: a.keyPassphrase || undefined,
    },
    {
      formatVersion: 1,
      serialNumber: membership._id,
      passTypeIdentifier: a.passTypeId,
      teamIdentifier: a.teamId,
      organizationName: merchant.businessName,
      description: p.name,
      logoText: merchant.businessName,
      backgroundColor: rgb(p.colors.bg),
      foregroundColor: rgb(p.colors.text),
      labelColor: rgb(p.colors.accent),
      sharingProhibited: true,
    },
  );
  pass.type = 'storeCard';
  pass.primaryFields.push({ key: 'stamps', label: 'STAMPS', value: `${membership.stamps} / ${p.stampsRequired}` });
  pass.secondaryFields.push({ key: 'reward', label: 'REWARD', value: p.reward });
  if (p.bigCard?.enabled) {
    pass.primaryFields[0].label = p.name.toUpperCase().slice(0, 24);
    pass.secondaryFields.unshift({ key: 'big', label: p.bigCard.name.toUpperCase().slice(0, 24), value: `${membership.bigStamps || 0} / ${p.bigCard.stampsRequired}` });
  }
  pass.auxiliaryFields.push({ key: 'member', label: 'MEMBER', value: customer?.name || '' });
  pass.backFields.push(
    { key: 'how', label: 'How it works', value: `Scan the QR code at ${merchant.businessName} after each visit. After ${p.stampsRequired} stamps your reward is ready.` },
    { key: 'link', label: 'Your card', value: cardUrl(merchant) },
    ...(p.terms ? [{ key: 'terms', label: 'Terms', value: p.terms }] : []),
  );
  pass.setBarcodes({ message: `${cardUrl(merchant)}?m=${membership._id}`, format: 'PKBarcodeFormatQR', messageEncoding: 'iso-8859-1' });
  return pass.getAsBuffer();
}

export function googleSaveUrl({ merchant, membership, customer }) {
  const g = config.google;
  const sa = JSON.parse(fs.readFileSync(g.serviceAccountFile, 'utf8'));
  const p = merchant.program;
  const classId = `${g.issuerId}.loyaal-${merchant.slug}`;
  const logoUri = p.logo ? `${config.publicUrl}/api/public/cards/${merchant.slug}/logo` : `${config.publicUrl}/pass-logo.png`;

  const loyaltyClass = {
    id: classId,
    issuerName: merchant.businessName,
    programName: p.name,
    programLogo: { sourceUri: { uri: logoUri }, contentDescription: { defaultValue: { language: 'en', value: merchant.businessName } } },
    hexBackgroundColor: p.colors.bg,
    reviewStatus: 'UNDER_REVIEW',
    countryCode: 'BE',
    homepageUri: { uri: cardUrl(merchant), description: 'Your card' },
  };
  const loyaltyObject = {
    id: `${g.issuerId}.${membership._id}`,
    classId,
    state: 'ACTIVE',
    accountId: membership._id,
    accountName: customer?.name || 'Member',
    loyaltyPoints: { label: 'Stamps', balance: { string: `${membership.stamps} / ${p.stampsRequired}` } },
    secondaryLoyaltyPoints: p.bigCard?.enabled
      ? { label: p.bigCard.name, balance: { string: `${membership.bigStamps || 0} / ${p.bigCard.stampsRequired}` } }
      : { label: 'Reward', balance: { string: p.reward } },
    barcode: { type: 'QR_CODE', value: `${cardUrl(merchant)}?m=${membership._id}` },
    linksModuleData: { uris: [{ uri: cardUrl(merchant), description: 'Open your card' }] },
  };
  const token = jwt.sign(
    { iss: sa.client_email, aud: 'google', typ: 'savetowallet', origins: [config.publicUrl], payload: { loyaltyClasses: [loyaltyClass], loyaltyObjects: [loyaltyObject] } },
    sa.private_key,
    { algorithm: 'RS256' },
  );
  return `https://pay.google.com/gp/v/save/${token}`;
}
