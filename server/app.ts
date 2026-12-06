import express from 'express';
import cors from 'cors';
import authRoutes from './routes/auth.ts';
import donorRoutes from './routes/donors.ts';
import requestRoutes from './routes/requests.ts';
import adminRoutes from './routes/admin.ts';
import { getDb } from './db.ts';

export function createApp() {
  getDb();

  const app = express();
  app.use(cors());
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'bloodlink-bd' });
  });

  app.get('/api/config/maps', (_req, res) => {
    const apiKey =
      process.env.GOOGLE_MAPS_API_KEY ||
      process.env.VITE_GOOGLE_MAPS_API_KEY ||
      '';
    res.json({
      configured: Boolean(apiKey.trim()),
      apiKey: apiKey.trim(),
    });
  });

  app.use('/api/auth', authRoutes);
  app.use('/api/donors', donorRoutes);
  app.use('/api/requests', requestRoutes);
  app.use('/api/admin', adminRoutes);

  app.use((_req, res) => {
    res.status(404).json({ error: 'API route not found' });
  });

  return app;
}
