import type { IncomingMessage, ServerResponse } from 'node:http';
import { createApp } from '../server/app.ts';
import { getDb } from '../server/db.ts';

const app = createApp();

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  await getDb();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return app(req as any, res as any);
}
