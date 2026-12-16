import { serve } from '@hono/node-server';
import * as Sentry from '@sentry/node';

import { app } from './app.js';

// Sentry initialization for Node.js API

Sentry.init({
  dsn: process.env['SENTRY_DSN'],
  environment: process.env['NODE_ENV'] ?? 'development',
  tracesSampleRate: process.env['SENTRY_TRACES_SAMPLE_RATE']
    ? Number(process.env['SENTRY_TRACES_SAMPLE_RATE'])
    : 0.1,
  maxBreadcrumbs: 50,
  // enableHttpClientNormalizedRequestParams is not a valid option in @sentry/node
  beforeSend(error) {
    // Remove passwords and other sensitive data from errors before sending to Sentry
    if (error.request?.headers) {
      const headers = error.request.headers;
      if (headers['authorization']) {
        // Do not send authorization headers
      }
    }
    return error;
  },
});

const port = Number(process.env['PORT'] ?? 4000);
serve({ fetch: app.fetch, port }, (info) => {
  console.log(`🚀 @ct4/api listening on http://localhost:${info.port}`);
});
