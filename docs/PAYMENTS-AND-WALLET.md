# Payments and wallet passes — setup guide

The app works without any of this (demo mode). Do these steps when you're ready to launch.
After changing `server/.env`, restart the server; the console shows which parts are **on**.

---

## 1. Stripe — the €20/month subscription

Stripe handles cards, **Bancontact** and **SEPA direct debit**, sends invoices and lets merchants cancel themselves.

1. Create an account at https://dashboard.stripe.com and activate it with your company details (KBO number, IBAN).
2. **Developers → API keys** → copy the *Secret key* into `STRIPE_SECRET_KEY`.
   Start with the **test** key (`sk_test_…`): test card `4242 4242 4242 4242`, any future date, any CVC.
3. **Settings → Payment methods**: turn on Bancontact and SEPA Direct Debit.
4. **Webhooks** (Developers → Webhooks → Add endpoint):
   - URL: `https://YOUR-DOMAIN/api/billing/webhook`
   - Events: `checkout.session.completed`, `customer.subscription.created`, `customer.subscription.updated`, `customer.subscription.deleted`, `invoice.payment_failed`
   - Copy the *Signing secret* (`whsec_…`) into `STRIPE_WEBHOOK_SECRET`.
   - Testing on your PC: install the Stripe CLI and run `stripe listen --forward-to localhost:4000/api/billing/webhook`; it prints the `whsec_…` to use.
5. **Settings → Billing → Customer portal**: enable it (lets merchants update their card, download invoices, cancel).
6. Optional: create a Product "Loyaal" with a €20/month Price and put its id (`price_…`) in `STRIPE_PRICE_ID`. Otherwise the app creates the €20 price automatically.
7. VAT: €20 is shown *excluding* 21% VAT. Turn on **Stripe Tax** for Belgium and set `STRIPE_AUTOMATIC_TAX=true` to add VAT on top. Merchants can enter their VAT number at checkout (reverse charge for other EU countries is handled by Stripe Tax).

How it behaves:
- New merchants get `TRIAL_DAYS` free (default 14). If they subscribe during the trial, the remaining trial days are kept.
- When the trial ends or the subscription is cancelled/unpaid, the card shows "temporarily paused" to customers. Stamps and customers are kept; everything works again as soon as they pay.
- A failed payment ("past due") keeps cards working while Stripe retries.

---

## 2. Apple Wallet (iPhone)

Needs an **Apple Developer Program** membership (€99/year) — https://developer.apple.com/programs/. Enrol as an organisation (needs a D-U-N-S number, free) or as an individual.

1. **Certificates, Identifiers & Profiles → Identifiers → +** → *Pass Type IDs* → e.g. `pass.be.loyaal.card`. Put it in `APPLE_PASS_TYPE_ID`.
2. Your **Team ID** (top right of the developer account, 10 characters) → `APPLE_TEAM_ID`.
3. Select the Pass Type ID → **Create Certificate**. Apple asks for a CSR file:
   ```
   openssl req -new -newkey rsa:2048 -nodes -keyout signerKey.pem -out request.csr -subj "/CN=Loyaal/C=BE"
   ```
   Upload `request.csr`, download `pass.cer`, then convert it:
   ```
   openssl x509 -inform der -in pass.cer -out signerCert.pem
   ```
4. Download Apple's **WWDR G4** intermediate certificate from https://www.apple.com/certificateauthority/ and convert:
   ```
   openssl x509 -inform der -in AppleWWDRCAG4.cer -out wwdr.pem
   ```
5. Put `signerCert.pem`, `signerKey.pem`, `wwdr.pem` in `server/certs/` (this folder is git-ignored — never share these files). If your key has a password, set `APPLE_KEY_PASSPHRASE`.

(Git for Windows includes `openssl`: open "Git Bash" to run these commands.)

Merchant logos are used on the pass when they are PNG; otherwise the Loyaal logo is shown.

---

## 3. Google Wallet (Android)

Free.

1. Sign up as an issuer at https://pay.google.com/business/console → **Google Wallet API**. Copy the **Issuer ID** (a long number) into `GOOGLE_WALLET_ISSUER_ID`.
2. In https://console.cloud.google.com: create a project → enable **Google Wallet API** → **IAM → Service accounts → Create** → **Keys → Add key → JSON**. Save the file as `server/certs/google-service-account.json`.
3. Back in the Wallet console → **Users** → invite the service account's email address as *Developer*.
4. Passes work right away for your own test accounts. Before real customers can save cards, request **publishing access** in the Wallet console (Google reviews it, usually a few days).

Google loads the card logo from your website, so this only works once the site runs on a public `https://` address (`PUBLIC_URL`).

---

## Known limit (next step)

Wallet passes show the stamp count **at the moment they were added**. The card page in the browser is always live.
Making the passes update by themselves after each stamp needs two more pieces:
- Apple: a pass web service + push notifications through APNs (`webServiceURL` / `authenticationToken` in the pass).
- Google: a call to the Wallet REST API (`loyaltyobject.patch`) after each stamp.
Both can be added to `server/src/customer/walletPasses.js` once the accounts above exist.
