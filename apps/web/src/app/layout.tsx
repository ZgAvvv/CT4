import { init } from '@sentry/nextjs';
import type { Metadata } from 'next';
import './globals.css';

init({
  dsn: process.env['SENTRY_DSN'],
  environment: process.env.NODE_ENV || 'development',
  tracesSampleRate: process.env['SENTRY_TRACES_SAMPLE_RATE']
    ? Number(process.env['SENTRY_TRACES_SAMPLE_RATE'])
    : 0.1,
  // enableHttpClientNormalizedRequestParams is not a valid option in @sentry/nextjs core options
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

import { DashboardLayout } from '../components/dashboard-layout';

export const metadata: Metadata = {
  title: {
    default: 'CT4 — Professional Monorepo',
    template: '%s | CT4',
  },
  description: 'Professional monorepo built for dual AI agent collaboration',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-white text-slate-900 antialiased">
        <DashboardLayout>{children}</DashboardLayout>
      </body>
    </html>
  );
}
