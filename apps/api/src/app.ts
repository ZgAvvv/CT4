import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { logger } from 'hono/logger';

import { authRoutes } from './routes/auth.js';
import { healthRouter } from './routes/health.js';
import { orchestrateRouter } from './routes/orchestrate.js';
import { userRoutes } from './routes/users.js';

export const app = new Hono().basePath('/api');

app.use('*', logger());
app.use('*', cors({ origin: process.env['CORS_ORIGIN']?.split(',') ?? ['http://localhost:3000'] }));

app.route('/health', healthRouter);
app.route('/auth', authRoutes);
app.route('/users', userRoutes);
app.route('/orchestrate', orchestrateRouter);

app.onError((err) => {
  console.error(err);
  return new Response(
    JSON.stringify({
      success: false,
      error: { code: 'INTERNAL_ERROR', message: 'Internal error' },
    }),
    {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    }
  );
});

export type AppType = typeof app;
