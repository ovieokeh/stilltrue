import type { NextConfig } from 'next';

/**
 * One ID per build, baked into both the app and the server, so an open app can tell
 * a newer version has been deployed (see /api/version and UpdateBanner).
 */
const BUILD_ID = new Date().toISOString().replace(/\D/g, '').slice(0, 14);

const nextConfig: NextConfig = {
  reactStrictMode: true,
  env: { STILLTRUE_BUILD: BUILD_ID },
  // Self-contained server build for the Docker image (see Dockerfile).
  output: 'standalone',
  // Lets phones and tablets on the same wifi load the dev server (npm run dev:lan).
  // Dev only; has no effect on a production build. Update it if the Mac's address changes.
  allowedDevOrigins: ['192.168.1.143', '127.0.0.1', 'localhost'],
  // Browsers must always fetch the latest service worker, or a deploy can't replace it.
  async headers() {
    return [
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
