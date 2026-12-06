import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import { createApp } from './app.ts';
import { getDb } from './db.ts';

const port = Number(process.env.PORT) || 4000;

async function start() {
  await getDb();
  const app = createApp();

  const distDir = path.resolve(process.cwd(), 'dist');
  if (process.env.NODE_ENV === 'production' && fs.existsSync(distDir)) {
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(port, () => {
    console.log(`BloodLink API running on http://localhost:${port}`);
  });
}

start().catch((err) => {
  console.error('Failed to start BloodLink server:', err);
  process.exit(1);
});
