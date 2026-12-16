import { Hono } from 'hono';
import { describe, it, expect, beforeEach } from 'vitest';

import { healthRouter } from './health.js';

describe('Health Router', () => {
  let app: Hono;

  beforeEach(() => {
    app = new Hono();
    app.route('/health', healthRouter);
  });

  it('GET /health returns ok status', async () => {
    const req = new Request('http://localhost/health');
    const res = await app.fetch(req);
    const json = (await res.json()) as {
      success: boolean;
      data: { status: string; timestamp: string };
    };

    expect(res.status).toBe(200);
    expect(json.success).toBe(true);
    expect(json.data.status).toBe('ok');
    expect(json.data.timestamp).toBeDefined();
  });
});
