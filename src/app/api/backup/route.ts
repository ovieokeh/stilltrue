/** Retired endpoint. Scheduled database backups live on the server's data volume. */
export function GET() {
  return new Response('Browser database downloads have been retired.', {
    status: 410,
    headers: { 'Cache-Control': 'private, no-store' },
  });
}
