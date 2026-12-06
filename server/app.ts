import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import authRoutes from './routes/auth.ts';
import donorRoutes from './routes/donors.ts';
import requestRoutes from './routes/requests.ts';
import adminRoutes from './routes/admin.ts';
import { getDb } from './db.ts';

export function createApp() {
  void getDb();

  const app = express();
  app.set('trust proxy', 1);

  app.use(
    helmet({
      // Allow OpenStreetMap / Google Maps tiles and Google Fonts to load cleanly
      contentSecurityPolicy: false,
      crossOriginEmbedderPolicy: false,
    })
  );

  app.use(cors());
  app.use(express.json({ limit: '1mb' }));

  const generalApiLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 300,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many requests, please try again later.' },
  });

  const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 30,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many authentication attempts. Please try again in 15 minutes.' },
  });

  const requestSubmitLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 20,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many blood requests submitted. Please wait before submitting another.' },
  });

  app.use('/api', generalApiLimiter);
  app.use('/api/auth/login', authLimiter);
  app.use('/api/auth/register-donor', authLimiter);
  app.use('/api/auth/register-patient', authLimiter);

  app.use('/api/requests', (req, res, next) => {
    if (req.method === 'POST') {
      requestSubmitLimiter(req, res, next);
      return;
    }
    next();
  });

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
