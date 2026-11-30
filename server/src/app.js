import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import { config, SERVER_ROOT } from './config.js';
import authRoutes from './business/auth.js';
import merchantRoutes from './business/dashboard.js';
import publicRoutes from './customer/cards.js';
import billingRoutes, { webhook } from './business/billing.js';
import walletRoutes from './customer/wallet.js';
import adminRoutes from './admin/routes.js';

export function createApp() {
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use(helmet({ contentSecurityPolicy: false, crossOriginEmbedderPolicy: false }));

  app.post('/api/billing/webhook', ...webhook); // needs the raw body, so before express.json
  app.use(express.json({ limit: '1mb' }));
  app.use(cookieParser());

  app.get('/api/health', (_req, res) => res.json({ ok: true }));
  app.use('/api/auth', authRoutes);
  app.use('/api/merchant', merchantRoutes);
  app.use('/api/public', publicRoutes);
  app.use('/api/billing', billingRoutes);
  app.use('/api/wallet', walletRoutes);
  app.use('/api/admin', adminRoutes);
  app.use('/api', (_req, res) => res.status(404).json({ error: 'not_found' }));

  // In production the server also serves the built React app
  const dist = path.resolve(SERVER_ROOT, '..', 'client', 'dist');
  if (fs.existsSync(dist)) {
    app.use(express.static(dist, { index: false, maxAge: '1h' }));
    app.get('*', (_req, res) => res.sendFile(path.join(dist, 'index.html')));
  }

  // eslint-disable-next-line no-unused-vars
  app.use((err, _req, res, _next) => {
    const status = err.status || (err.type === 'entity.too.large' ? 413 : 500);
    if (status >= 500) console.error(err);
    res.status(status).json({ error: err.code || (status === 413 ? 'too_large' : 'server_error'), ...(!config.isProd && status >= 500 && { detail: err.message }) });
  });
  return app;
}
