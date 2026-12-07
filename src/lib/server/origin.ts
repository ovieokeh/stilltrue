export function siteOrigin(): string {
  const configured = process.env.BETTER_AUTH_URL;
  if (!configured && process.env.NODE_ENV === 'production') throw new Error('BETTER_AUTH_URL is required.');
  const url = new URL(configured || 'http://localhost:3000');
  if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password) {
    throw new Error('BETTER_AUTH_URL must be the public HTTP(S) origin.');
  }
  const loopback = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
  if (process.env.NODE_ENV === 'production' && url.protocol !== 'https:' && !loopback) {
    throw new Error('BETTER_AUTH_URL must use HTTPS.');
  }
  return url.origin;
}
