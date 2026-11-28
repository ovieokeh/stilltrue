import type { NextConfig } from 'next';

/**
 * One ID per build, baked into both the app and the server, so an open app can tell
 * a newer version has been deployed (see /api/version and UpdateBanner).
 */
const BUILD_ID = new Date().toISOString().replace(/\D/g, '').slice(0, 14);
const privateRoutes = ['/api/:path*', '/connect/:path*', '/nudges/off'];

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
