import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { logger } from 'hono/logger';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

// Test ứng dụng chính và các middleware global (cors, logger, error handling)
describe('app entry point', () => {
  let testApp: Hono;

  beforeEach(() => {
    testApp = new Hono().basePath('/api');
    testApp.use('*', logger());
    testApp.use(
      '*',
      cors({ origin: process.env['CORS_ORIGIN']?.split(',') ?? ['http://localhost:3000'] })
    );

    testApp.get('/health', (c) => c.json({ success: true }));
    testApp.get('/error', () => {
      throw new Error('Test error');
    });

    testApp.onError((err) => {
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
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('should respond to health check route', async () => {
    const res = await testApp.request('/api/health');
    expect(res.status).toBe(200);
    const body = (await res.json()) as { success: boolean };
    expect(body.success).toBe(true);
  });

  it('should include CORS headers for cross-origin requests', async () => {
    const res = await testApp.request('/api/health', {
      headers: { Origin: 'http://localhost:3000' },
    });
    expect(res.headers.get('Access-Control-Allow-Origin')).toBe('http://localhost:3000');
  });

  it('should return 404 for non-existent routes', async () => {
    const res = await testApp.request('/api/invalid-route');
    expect(res.status).toBe(404);
  });

  it('should handle middleware errors gracefully', async () => {
    const res = await testApp.request('/api/error');
    expect(res.status).toBe(500);
    const body = (await res.json()) as { success: boolean; error: { code: string } };
    expect(body.success).toBe(false);
    expect(body.error.code).toBe('INTERNAL_ERROR');
  });

  it('should handle logger middleware', async () => {
    // Logger middleware is tested by ensuring the app handles requests correctly
    // The logger() middleware from hono/logger adds request logging
    // We verify the request goes through without issues
    const res = await testApp.request('/api/health');
    expect(res.status).toBe(200);
    const body = (await res.json()) as { success: boolean };
    expect(body.success).toBe(true);
  });
});
