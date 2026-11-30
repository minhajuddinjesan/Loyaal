import { config, features } from './config.js';
import { initDb } from './shared/db/index.js';
import { createApp } from './app.js';
import { seedDemo } from './seed.js';

const store = await initDb();
if (!config.isProd) await seedDemo({ onlyIfEmpty: true });

createApp().listen(config.port, () => {
  const on = (v) => (v ? 'on' : 'off (demo)');
  console.log(`\n  Loyaal API  →  http://localhost:${config.port}`);
  console.log(`  Database: ${store.kind === 'mongo' ? 'MongoDB' : 'local file server/data/db.json'}`);
  console.log(`  Stripe: ${on(features.stripe)} · Apple Wallet: ${on(features.appleWallet)} · Google Wallet: ${on(features.googleWallet)}\n`);
});

const shutdown = async () => { await store.flush(); process.exit(0); };
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
