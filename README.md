# Loyaal — digital loyalty cards for Belgian businesses

A subscription website (€20/month) where any business in Belgium creates its own digital stamp card.
Customers scan a QR code after each visit, collect stamps on their phone, and get the reward the
business chose. After the reward is claimed, the card starts over.

**Stack:** React 18 + Vite (client) · Node.js + Express (server) · MongoDB *or* a built-in file database ·
Stripe (subscriptions, Bancontact) · Apple Wallet + Google Wallet passes · Dutch, French and English.

---

## Run it on your computer (Windows)

You need **Node.js 20 or newer** → https://nodejs.org (take the "LTS" version).

Open **PowerShell** in this folder (`D:\All IT business\Loyalty card web`) and run:

```powershell
npm.cmd install        # first time only, takes a minute
npm.cmd run dev        # starts the website + the API together
```

Then open **http://localhost:5173**.

- **Demo login:** `demo@loyaal.be` / `demo1234` (or click "Try the demo account" on the login page).
  The demo café ("Café Mokka") comes with sample customers so the dashboard isn't empty.
  Sample data only exists in your local database — it's never created in production.
- **Developer admin:** open **http://localhost:5173/admin** and log in with `admin@loyaal.be` / `admin1234` (local only — see below).
- **Start fresh:** stop the server, delete the `server\data` folder, start again.
- **Reset only the demo:** `npm.cmd run seed`
- **Tests:** `npm.cmd test`

> Why `npm.cmd` and not `npm`? Windows PowerShell sometimes blocks `npm` scripts. `npm.cmd` always works.
> In the normal Command Prompt (cmd) plain `npm` is fine.

No database setup is needed: data is saved in `server\data\db.json`. Use MongoDB for production (see below).

### Try the customer side with your real phone

1. Find your PC's IP address: run `ipconfig` and look for **IPv4 Address** (e.g. `192.168.1.23`).
2. On the PC, open the dashboard at `http://192.168.1.23:5173` (not `localhost`), so QR codes contain an address your phone can reach. Allow Node.js through the Windows firewall if asked.
3. Go to **QR codes → Open counter screen** and scan the code with your phone (same Wi-Fi).
4. Join the card, collect the stamp, and when the card is full tap **Claim reward**: the staff PIN is shown on the QR codes page (demo: `1234`).

---

## What's inside

**Public website** — landing page with 3D cards, how it works, features, pricing (€20/month), FAQ, privacy and terms templates. NL / FR / EN switch everywhere.

**Merchant dashboard**
- *Overview* — customers, active customers, stamps and rewards (30 days), stamps-per-day chart, recent customers, setup checklist.
- *Card designer* — stamps needed (2–20), reward + details, welcome message, terms, logo upload, 3 layouts, colour palettes, 12 stamp icons, background pattern, live phone preview. Optional **second card for bigger orders** (e.g. card 1: 10 stamps for orders under €20, card 2: 5 stamps for €20 or more) — each business names both cards and sets the amount.
- *Rules* — minimum time between stamps (anti-abuse), optional stamp hours (e.g. only 11:00–22:00), "only accept the rotating counter code", end date for the program.
- *Offers* — time-limited promotions: double stamps, bonus stamps, an announcement or an animated student offer, with start/end dates, pause/resume.
- *Customers* — searchable list (visits, card progress, rewards, last visit), filters (reward ready / not seen in 30 days), detail drawer with full history, add a stamp or give a reward manually, delete a customer, CSV export.
- *Activity* — everything customers did on the card (joined, scanned, stamps, rewards, wallet) with their phone/browser, plus a "only problems" filter: refused scans and why, wrong PINs, failed sign-ups, page errors on their phone. Also per customer in the customer drawer.
- *QR codes* — counter screen (QR that changes every 30 s, for a tablet at the till) and a printable poster in the card's colours. With two cards, both show two QR codes (one per order size) and each scan stamps the matching card. Staff PIN management.
- *Subscription* — Stripe Checkout + customer portal (invoices, cancel). Demo mode without Stripe.
- *Settings* — business details, "Order online" link and Google review link for the customer card, VAT number, password, download all data, delete account.

**Developer admin backend** (`/admin`, its own login, separate from business accounts)
- *Overview* — number of businesses, paying / trial / trial ended / cancelled, monthly revenue, customers, stamps and rewards across the platform, stamps-per-day chart, most active businesses, live activity feed.
- *Businesses* — every account with status, customers, stamps and rewards (30 days), last activity; filter and sort.
- *Business detail* — their card and rules, staff PIN, owner contact, all their customers, their full activity, their offers. Support actions: extend trial, give a free account, suspend / reactivate (owner can't log in, stamps pause), delete, private admin note.
- *Customers* — every customer across all businesses, which cards they have, visits, rewards, marketing consent; click for their full history.
- *Activity log* — every event: signups, logins, card edits, offers, new customers, stamps (counter / poster / staff), refused scans and wrong PINs (fraud signals), rewards, subscription changes, deletions and admin actions. Filter by type or business, export CSV.

Set `ADMIN_EMAIL` and `ADMIN_PASSWORD` in `server/.env` before going live: in production the admin area stays switched off until both are set. When a customer deletes their data, their name is also removed from the activity log (GDPR).

**Customer side** (no app, no password)
- Scan → card opens in the merchant's colours → first name + consent → first stamp with animation.
- Progress, active offers, visit history, "Add to Apple Wallet / Google Wallet".
- Full card → "Claim reward" → staff types the PIN on the customer's phone → reward logged, card renews (extra stamps carry over).
- "My cards" page with all cards on that phone; customers can remove a card or delete all their data.

**Anti-fraud:** rotating counter code (a photo is useless after ~3 min), cooldown between stamps, staff PIN for rewards (locked for 15 min after 5 wrong tries), opening the link without scanning never gives a stamp.

**GDPR:** explicit consent checkbox + separate marketing opt-in, customers can delete their own data, merchants can export/delete, only essential storage (no tracking cookies, so no cookie banner needed). The privacy policy and terms pages are **templates**: fill in the yellow fields and have them checked by a lawyer before launch.

---

## Going live — what you need to provide

Copy `server\.env.example` to `server\.env` and fill it in. Everything below is optional for testing.

| What | Needed for | Cost | Details |
|---|---|---|---|
| A long random `JWT_SECRET` | Logins (required in production) | free | command is in `.env.example` |
| `ADMIN_EMAIL` + `ADMIN_PASSWORD` | Your developer admin login at `/admin` | free | pick a strong password |
| MongoDB Atlas (EU region) → `MONGODB_URI` | Production database | free tier | atlas.mongodb.com |
| Stripe account → `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` | €20/month subscriptions | 1.5% + €0.25 per card payment (EU) | see [docs/PAYMENTS-AND-WALLET.md](docs/PAYMENTS-AND-WALLET.md) |
| Apple Developer Program → pass certificate | Apple Wallet button | €99 / year | see docs |
| Google Wallet issuer + service account | Google Wallet button | free | see docs |
| Your domain + hosting → `PUBLIC_URL` | Real QR codes, Stripe and Wallet redirects | — | e.g. loyaal.be on Render / Railway / a VPS |

Until a key is filled in, that part runs in **demo mode**: "Subscribe" activates instantly without charging, and the wallet buttons tell customers the card is saved on their phone.

### Production build

```powershell
npm.cmd run build      # builds the React site into client\dist
npm.cmd start          # one server on port 4000 serves the site + API
```

Set `NODE_ENV=production`, `PUBLIC_URL=https://your-domain`, `JWT_SECRET` and `MONGODB_URI` on the host.

---

## Project layout

Each part of the product has its own folder, in both the website and the server:
**admin** (developer backend), **business** (merchant side), **customer** (card on the phone),
plus **shared** code used by all of them.

```
client/src/
  admin/               developer admin backend (/admin)
  business/            sign-up/login, counter screen
  business/dashboard/  merchant dashboard pages (designer, offers, customers, QR, billing…)
  customer/            card page customers see after scanning + "My cards"
  website/             public landing page, privacy & terms
  shared/components/   LoyaltyCard (the card design), UI pieces, logo
  shared/i18n/         nl.js · fr.js · en.js  ← all texts, edit here
  shared/lib/          API client, session, colour palettes
  shared/styles/       base styles + card styles
server/src/
  admin/               developer admin API
  business/            merchant login, dashboard API, billing (Stripe)
  customer/            card/stamp API, Apple & Google Wallet
  shared/              sessions, loyalty rules, card program, rotating QR codes, activity log
  shared/db/           file database + MongoDB (same API)
server/tests/          rule tests + full API flow test
docs/                  payments & wallet setup
```

The product name "Loyaal" is set in `client/src/shared/components/Brand.jsx` (plus the page title in `client/index.html`) — change it there if you pick another name.
