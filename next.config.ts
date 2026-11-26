import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // Self-contained server build for the Docker image (see Dockerfile).
  output: 'standalone',
  // Lets phones and tablets on the same wifi load the dev server (npm run dev:lan).
  // Dev only; has no effect on a production build. Update it if the Mac's address changes.
  allowedDevOrigins: ['192.168.1.143', '127.0.0.1', 'localhost'],
};

export default nextConfig;
