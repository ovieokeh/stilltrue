import { z } from 'zod';
import { MAX_MESSAGE } from '@/lib/feedback/email';
import { requestJson } from '@/lib/server/request-body';
import { allowRequests, networkBuckets } from '@/lib/server/request-quota';
import { bodyFailure } from '@/lib/sync/server/http';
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

const fail = (code: string, message: string, status: number) => Response.json({ error: { code, message } }, { status });

/**
 * POST /api/feedback
 * Emails a message from the app's feedback form, or a coach pilot sign-up. The map itself is never sent.
 */
export async function POST(request: Request) {
  let input: unknown;
  try {
    input = await requestJson(request, 8192);
  } catch (error) {
    return bodyFailure(error);
  }
  const body = BodySchema.safeParse(input);
  if (!body.success) return fail('invalid_request', 'Please check the email address.', 400);
  const { kind, message, email } = body.data;
  if (kind === 'feedback' && !message) return fail('invalid_request', 'Please write a message.', 400);
  if (kind === 'pilot' && !email) return fail('invalid_request', 'Please add your email, so we can reply.', 400);
  if (body.data.website) return Response.json({ ok: true });
  if (!feedbackConfigured()) return fail('not_configured', 'Sending isn’t set up on this server.', 503);

  if (!allowRequests(networkBuckets(request, 'feedback', 5, 30), 60 * 60_000)) {
    return fail('rate_limited', 'That’s a lot of messages. Try again in an hour.', 429);
  }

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
