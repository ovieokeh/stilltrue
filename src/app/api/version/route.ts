/** GET /api/version: the build this server runs, so open apps can tell a newer one is out. */
export const dynamic = 'force-dynamic';

export function GET() {
  return Response.json({ build: process.env.STILLTRUE_BUILD ?? '' }, { headers: { 'Cache-Control': 'no-store' } });
}
