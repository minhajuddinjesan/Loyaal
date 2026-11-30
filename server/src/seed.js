// Local demo data so the dashboards aren't empty the first time you open them.
// Business login: demo@loyaal.be / demo1234 · Developer admin: admin@loyaal.be / admin1234
// Only seeded outside production.
import { fileURLToPath } from 'node:url';
import { db, initDb } from './shared/db/index.js';
import { createMerchant } from './business/auth.js';
import { newMembership, addStamp, redeemReward } from './shared/loyalty.js';
import { logActivity } from './shared/activity.js';
import { newId } from './shared/util.js';

export const DEMO = { email: 'demo@loyaal.be', password: 'demo1234' };
const DAY = 86400_000;

const FIRST = ['Lotte', 'Sem', 'Noor', 'Arthur', 'Elise', 'Lucas', 'Camille', 'Jules', 'Fien', 'Mehdi', 'Ines', 'Victor', 'Yasmine', 'Louis', 'Amélie', 'Bram', 'Sara', 'Hugo', 'Zoë', 'Adam', 'Marie', 'Rayan', 'Emma', 'Milan', 'Lina', 'Noah', 'Chloé', 'Elias'];

let seed = 7; // deterministic random so the demo looks the same every time
const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const isoDay = (offset) => new Date(Date.now() + offset * DAY).toISOString().slice(0, 10);

const SHOPS = [
  {
    email: DEMO.email, businessName: 'Café Mokka', city: 'Antwerpen', category: 'cafe', language: 'en', customers: 22, ageDays: 45,
    subscription: () => ({ status: 'trialing', trialEndsAt: new Date(Date.now() + 14 * DAY).toISOString() }),
    program: { name: 'Mokka Coffee Club', reward: 'Free cappuccino', rewardDetails: 'Any size, any milk. One reward per visit.', stampsRequired: 8, colors: { bg: '#3b2318', accent: '#f3b562', text: '#fff7ee' }, icon: 'coffee', layout: 'classic', pattern: 'dots', welcome: 'Welkom! Every coffee earns a stamp — the 8th one is on us.', cooldownHours: 2,
      bigCard: { enabled: true, name: 'Lunch Club', stampsRequired: 5, reward: 'Free lunch menu', rewardDetails: 'Any sandwich + drink.', minAmount: 20 } },
    offers: () => [{ id: newId(), title: 'Double stamp weekend', description: 'Every visit counts twice until Sunday.', type: 'double', bonusStamps: 0, startsOn: isoDay(0), endsOn: isoDay(10), active: true, createdAt: new Date().toISOString() },
      { id: newId(), title: 'Student deal', description: 'Show your student card at the counter for 15% off every drink.', type: 'student', bonusStamps: 0, badge: '-15%', startsOn: isoDay(0), endsOn: '', active: true, createdAt: new Date().toISOString() }],
    links: { orderUrl: 'https://www.antwerpfrenchtacos.be/', reviewUrl: 'https://search.google.com/local/writereview?placeid=ChIJdemo-loyaal-cafe-mokka' },
  },
  {
    email: 'pizzeria@demo.loyaal.be', businessName: 'Pizzeria Sole', city: 'Gent', category: 'restaurant', language: 'nl', customers: 9, ageDays: 20,
    subscription: () => ({ status: 'active', demo: true, currentPeriodEnd: new Date(Date.now() + 20 * DAY).toISOString() }),
    program: { name: 'Pizza Passport', reward: 'Gratis margherita', stampsRequired: 5, colors: { bg: '#ff5c39', accent: '#fff1c1', text: '#ffffff' }, icon: 'pizza', layout: 'bold', pattern: 'waves', welcome: 'Elke pizza = 1 stempel.', cooldownHours: 4 },
    offers: () => [],
  },
  {
    email: 'studio@demo.loyaal.be', businessName: 'Studio Lou', city: 'Liège', category: 'hair', language: 'fr', customers: 4, ageDays: 60,
    subscription: () => ({ status: 'canceled', demo: true }),
    program: { name: 'Carte beauté', reward: '50% sur un soin', stampsRequired: 10, colors: { bg: '#f6efe6', accent: '#d2492a', text: '#2a1d16' }, icon: 'scissors', layout: 'minimal', pattern: 'grid', welcome: 'Merci de votre visite !', cooldownHours: 24 },
    offers: () => [],
  },
];

async function seedShop(shop) {
  const old = await db.merchants.findOne({ email: shop.email });
  if (old) {
    await db.memberships.removeMany({ merchantId: old._id });
    await db.activity.removeMany({ merchantId: old._id });
    await db.merchants.remove(old._id);
  }
  const merchant = await createMerchant({ businessName: shop.businessName, email: shop.email, password: DEMO.password, city: shop.city, category: shop.category, language: shop.language });
  const createdAt = new Date(Date.now() - shop.ageDays * DAY);
  merchant.program = { ...merchant.program, ...shop.program };
  merchant.offers = [];
  merchant.subscription = { status: 'trialing', trialEndsAt: new Date(Date.now() + 365 * DAY).toISOString() }; // so history can be generated
  await logActivity('merchant_signup', { merchant, at: createdAt, meta: { email: shop.email, city: shop.city, category: shop.category } });
  await logActivity('card_updated', { merchant, at: new Date(createdAt.getTime() + 3600_000), meta: { changed: ['reward', 'colors', 'icon'], reward: shop.program.reward } });

  for (let i = 0; i < shop.customers; i++) {
    const first = FIRST[(i * 7 + shop.ageDays) % FIRST.length];
    const customer = {
      _id: newId(), name: `${first} ${String.fromCharCode(65 + Math.floor(rand() * 26))}.`,
      email: rand() > 0.3 ? `${first.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()}${i}@example.com` : '',
      phone: '', lang: ['nl', 'fr', 'en'][i % 3], marketingOptIn: rand() > 0.5,
      consentAt: new Date().toISOString(), createdAt: new Date().toISOString(), demo: true,
    };
    const joined = new Date(Date.now() - Math.floor(rand() * (shop.ageDays - 2) + 1) * DAY);
    customer.createdAt = customer.consentAt = joined.toISOString();
    await db.customers.insert(customer);
    let ms = newMembership({ _id: newId(), merchantId: merchant._id, customerId: customer._id, at: joined });
    await logActivity('customer_joined', { merchant, customer, at: joined, meta: { email: !!customer.email, marketingOptIn: customer.marketingOptIn } });
    let t = joined.getTime();
    const loyalty = rand();
    while (t < Date.now()) {
      const tier = merchant.program.bigCard?.enabled && rand() > 0.65 ? 'big' : 'main';
      const res = addStamp(ms, merchant, { at: new Date(t), tier });
      if (res.ok) {
        ms = res.membership;
        await logActivity('stamp', { merchant, customer, at: new Date(t), meta: { added: res.added, stamps: ms[tier === 'big' ? 'bigStamps' : 'stamps'], tier, via: rand() > 0.4 ? 'counter' : 'poster' } });
      }
      const need = tier === 'big' ? merchant.program.bigCard.stampsRequired : merchant.program.stampsRequired;
      if (ms[tier === 'big' ? 'bigStamps' : 'stamps'] >= need && rand() > 0.3) {
        const red = redeemReward(ms, merchant, { at: new Date(t + 3600_000), tier });
        if (red.ok) {
          ms = red.membership;
          await logActivity('reward_redeemed', { merchant, customer, at: new Date(t + 3600_000), meta: { reward: red.reward, tier } });
        }
      }
      if (rand() > 0.93) await logActivity('stamp_blocked', { merchant, customer, at: new Date(t + 600_000), meta: { reason: 'cooldown', via: 'poster' } });
      t += (loyalty > 0.6 ? 1 + rand() * 3 : 3 + rand() * 9) * DAY;
    }
    await db.memberships.insert(ms);
  }
  await db.merchants.update(merchant._id, {
    program: merchant.program, offers: shop.offers(), staffPin: '1234', demo: true, ...shop.links, createdAt: createdAt.toISOString(), subscription: shop.subscription(),
  });
  return merchant;
}

export async function seedDemo({ onlyIfEmpty = false } = {}) {
  if (onlyIfEmpty && (await db.merchants.count())) return;
  for (const shop of SHOPS) await seedShop(shop);
  await db.store.flush();
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  await initDb();
  await seedDemo();
  console.log(`Demo data ready. Business login: ${DEMO.email} / ${DEMO.password} · Admin: /admin with admin@loyaal.be / admin1234`);
  process.exit(0);
}
