/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  transpilePackages: ['@ct4/shared', '@ct4/ui'],
  experimental: {
    optimizePackageImports: ['@ct4/ui'],
  },
  images: {
    remotePatterns: [{ protocol: 'https', hostname: '**' }],
  },
  // Sentry Node.js configuration for error tracking and performance monitoring
  sentry: {
    // DSN will be injected from environment variable SENTRY_DSN
    // Environment will be set from NODE_ENV
    // Set tracesSampleRate to 1.0 to capture 100% of transactions for investigation
    // but reduce to 0.1 in production for lower cost
    tunnelName: 'ct4-web-tunnel',
    routeFilename: 'sentry.route.json',
  },
};

export default nextConfig;
