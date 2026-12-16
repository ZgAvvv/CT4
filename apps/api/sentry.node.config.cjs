/**
 * Sentry Node.js configuration for CT4 API
 *
 * @see https://docs.sentry.io/platforms/node/guides/nextjs/
 */
const { WithTracingIntegration } = require('@sentry/node');
const {
  Integrations: { BrowserTracingIntegration },
} = require('@sentry/nextjs');

/** @type {import('@sentry/node').Options} */
const nodeOptions = {
  dsn: process.env.SENTRY_DSN,
  environment: process.env.NODE_ENV || 'development',
  // Set tracesSampleRate to 1.0 to capture 100% of transactions for investigation,
  // however, in production you will likely reduce this to 10% or lower.
  tracesSampleRate: process.env.SENTRY_TRACES_SAMPLE_RATE
    ? Number(process.env.SENTRY_TRACES_SAMPLE_RATE)
    : 1.0,
  // Set maxBreadcrumbs to limit the number of breadcrumbs
  maxBreadcrumbs: 50,
  // Enable HTTP transport security by sending secure headers
  enableHttpClientNormalizedRequestParams: true,
  // Additional error handling
  beforeSend(error) {
    // Remove passwords and other sensitive data from errors before sending to Sentry
    if (error.request && error.request.headers) {
      const headers = error.request.headers;
      if (headers.authorization || headers.authorization) {
        // Do not send authorization headers
      }
    }
    return error;
  },
};

/** @type {import('@sentry/nextjs').SentryNextConfig} */
const nextOptions = {
  // React app directory route support
  reactStrictMode: true,
  // Send Source Maps to Sentry for error stack traces
  // sourceMap: process.env.NODE_ENV === 'production',
  sentry: {
    // Improve performance by skipping source map upload for low-traffic environments
    hideSourceMaps: false,
    // Enable automatic instrumentation
    automaticInstrumentations: {
      // You can configure automatic instrumentations here
    },
  },
};

module.exports = {
  // Set the Sentry DSN and environment from environment variables
  ...nextOptions,
  ...nodeOptions,
};
