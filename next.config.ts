import type { NextConfig } from 'next';

/**
 * One ID per build, baked into both the app and the server, so an open app can tell
 * a newer version has been deployed (see /api/version and UpdateBanner).
 */
const BUILD_ID = new Date().toISOString().replace(/\D/g, '').slice(0, 14);
const privateRoutes = ['/api/:path*', '/connect/:path*', '/nudges/off'];
// Only this site's own scripts, styles and images; no framing, plugins or off-site form posts.
const csp = [
  "default-src 'self'",
  // Next's static and offline pages include inline bootstrap scripts. Production does not use eval.
  "script-src 'self' 'unsafe-inline'" + (process.env.NODE_ENV === 'development' ? " 'unsafe-eval'" : ''),
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join('; ');

const nextConfig: NextConfig = {
  reactStrictMode: true,
  env: { STILLTRUE_BUILD: BUILD_ID },
  // Self-contained server build for the Docker image (see Dockerfile).
  output: 'standalone',
  // Runtime data is mounted or created after the build.
  outputFileTracingExcludes: { '/*': ['./data/**/*', './backups/**/*', './exports/**/*'] },
  // Lets phones and tablets on the same wifi load the dev server (npm run dev:lan).
  // Dev only; has no effect on a production build. Update it if the Mac's address changes.
  allowedDevOrigins: ['192.168.1.143', '127.0.0.1', 'localhost'],
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'Content-Security-Policy', value: csp },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'no-referrer' },
        ],
      },
      ...privateRoutes.map((source) => ({
        source,
        headers: [{ key: 'Cache-Control', value: 'private, no-store' }],
      })),
      // Browsers must always fetch the latest worker so it can replace old caches.
      {
        source: '/sw.js',
        headers: [
          { key: 'Cache-Control', value: 'no-cache, no-store, must-revalidate' },
          { key: 'Content-Type', value: 'application/javascript; charset=utf-8' },
        ],
      },
    ];
  },
};

export default nextConfig;
