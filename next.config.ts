import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  reactStrictMode: true,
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
