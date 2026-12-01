# Payments and wallet passes — setup guide

The app works without any of this (demo mode). Do these steps when you're ready to launch.
After changing `server/.env`, restart the server; the console shows which parts are **on**.

---

## 1. Stripe — the €20/month subscription (charged automatically every month)

Each business saves a payment method once (card, **Bancontact** or **SEPA direct debit**). Stripe then
charges €20 **automatically every month** and pays the money out to **your** bank account. Stripe also
sends the invoices, retries failed payments, and lets businesses update their card or cancel themselves.

### What to put in `server\.env`

| Setting | Where to find it |
|---|---|
| `STRIPE_SECRET_KEY=sk_test_…` | Stripe Dashboard → **Developers → API keys** → *Secret key* (start with **test mode**, switch to the `sk_live_…` key at launch) |
| `STRIPE_PRICE_ID=price_…` | **Product catalogue → + Add product**: name "Loyaal", price **€20.00**, **Recurring**, **Monthly** → open the price and copy its ID. (Optional: if empty, the app makes the €20/month price itself, but a product of your own looks nicer on invoices.) |
| `STRIPE_WEBHOOK_SECRET=whsec_…` | **Developers → Webhooks → + Add endpoint** (see below) → *Signing secret* |
| `STRIPE_AUTOMATIC_TAX=true` | Only after turning on **Stripe Tax** for Belgium (adds 21% VAT on top of €20) |
| `PUBLIC_URL=https://your-domain` | Your website address, so Stripe can send businesses back to the dashboard after paying |

Restart the server after editing `.env`. The console then says `Stripe: on`.

### One-time settings in the Stripe Dashboard

1. Create an account at https://dashboard.stripe.com and **activate** it with your company details (KBO number, IBAN where payouts go).
2. **Settings → Payments → Payment methods**: turn on **Cards**, **Bancontact** and **SEPA Direct Debit**. (Bancontact payments are saved as SEPA direct debit for the next months — Stripe does this automatically.)
3. **Webhook** — Developers → Webhooks → Add endpoint:
   - URL: `https://YOUR-DOMAIN/api/billing/webhook`
   - Events: `checkout.session.completed`, `customer.subscription.created`, `customer.subscription.updated`, `customer.subscription.deleted`, `invoice.paid`, `invoice.payment_failed`
   - Copy the *Signing secret* into `STRIPE_WEBHOOK_SECRET`.
   - **Testing on your PC:** install the Stripe CLI and run `stripe listen --forward-to localhost:4000/api/billing/webhook`. It prints a `whsec_…` secret to use while testing.
4. **Settings → Billing → Customer portal**: click *Activate*, and allow **update payment method**, **view invoices** and **cancel subscription**.
5. **Settings → Billing → Subscriptions and emails → Manage failed payments**: turn on **Smart Retries**, and choose what happens after all retries fail: *cancel the subscription* (recommended) or *mark as unpaid*. Either way the business's cards pause automatically.
6. **Settings → Billing → Subscriptions and emails → Customer emails**: turn on emails for failed payments and expiring cards, so businesses fix their card themselves.

### How it behaves

- New businesses get `TRIAL_DAYS` free (default **1 day**). Right after signing up they are sent to *Subscription* to add their payment method.
- When they click **Subscribe**, Stripe Checkout saves their payment method. If trial time is left, they keep it: the first €20 is charged automatically when the trial ends (after 1 day by default), then every month.
- Payment succeeded → account stays active (shown in the developer admin as *Payment received*).
- Payment failed → status *Payment problem*: the cards keep working while Stripe retries, and the business sees a red banner with an "Update payment" button.
- All retries failed, or the business cancelled → the card shows "temporarily paused" to customers. Stamps and customers are kept, and everything works again as soon as they pay.
- A business can never end up with two subscriptions: once subscribed, the button opens the Stripe portal instead.

Test card: `4242 4242 4242 4242`, any future date, any CVC. Card that fails: `4000 0000 0000 0341`.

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
