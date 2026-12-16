import { Hono } from 'hono';

export const healthRouter = new Hono();

healthRouter.get('/', (c) =>
  c.json({ success: true, data: { status: 'ok', timestamp: new Date().toISOString() } })
);
