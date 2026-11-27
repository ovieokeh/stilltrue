import { z } from 'zod';
import { MAX_MESSAGE } from '@/lib/feedback/email';
import { feedbackConfigured, sendFeedback } from '@/lib/feedback/server/send';

const BodySchema = z.object({
  kind: z.enum(['feedback', 'pilot']).default('feedback'),
  message: z.string().trim().max(MAX_MESSAGE),
  email: z.union([z.literal(''), z.email().max(200)]).optional(),
  context: z
    .object({
      page: z.string().max(200).optional(),
      screen: z.string().max(40).optional(),
      installed: z.boolean().optional(),
    })
    .optional(),
  /** A field people never see. Bots that fill it in get a quiet "ok" and nothing is sent. */
  website: z.string().optional(),
});

// At most a few messages per visitor per hour. In memory: it resets when the server restarts, which is fine.
const LIMIT = 5;
const WINDOW_MS = 60 * 60 * 1000;
const recent = new Map<string, number[]>();

function allow(visitor: string, now: number): boolean {
  const times = (recent.get(visitor) ?? []).filter((time) => now - time < WINDOW_MS);
  if (times.length >= LIMIT) return false;
  times.push(now);
  recent.set(visitor, times);
  if (recent.size > 5000) recent.clear();
  return true;
}

const fail = (code: string, message: string, status: number) => Response.json({ error: { code, message } }, { status });

/**
 * POST /api/feedback
 * Emails a message from the app's feedback form, or a coach pilot sign-up. The map itself is never sent.
 */
export async function POST(request: Request) {
  const body = BodySchema.safeParse(await request.json().catch(() => null));
  if (!body.success) return fail('invalid_request', 'Please check the email address.', 400);
  const { kind, message, email } = body.data;
  if (kind === 'feedback' && !message) return fail('invalid_request', 'Please write a message.', 400);
  if (kind === 'pilot' && !email) return fail('invalid_request', 'Please add your email, so we can reply.', 400);
  if (body.data.website) return Response.json({ ok: true });
  if (!feedbackConfigured()) return fail('not_configured', 'Sending isn’t set up on this server.', 503);

  // The proxy in front (Coolify's) appends the real address last; earlier entries can be made up.
  const visitor = request.headers.get('x-forwarded-for')?.split(',').at(-1)?.trim() || 'unknown';
  if (!allow(visitor, Date.now())) return fail('rate_limited', 'That’s a lot of messages. Try again in an hour.', 429);

  try {
    await sendFeedback({
      kind,
      message,
      email: email || undefined,
      context: body.data.context,
      userAgent: request.headers.get('user-agent')?.slice(0, 300) ?? undefined,
    });
    return Response.json({ ok: true });
  } catch (error) {
    console.error('[feedback] sending failed:', error);
    return fail('send_failed', 'The message couldn’t be sent.', 502);
  }
}
