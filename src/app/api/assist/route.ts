import { z } from 'zod';
import { requestJson } from '@/lib/server/request-body';
import { isMapDoc } from '@/lib/map/storage';
import type { MapDoc } from '@/lib/map/types';
import { providerInfo } from '@/lib/refine/catalog';
import { RefineError } from '@/lib/refine/errors';
import { adapterFor } from '@/lib/refine/server/run';
import { ASSIST_SCHEMAS, ASSIST_SYSTEM_PROMPT, assistPrompt, describeContext } from '@/lib/test/assist';
import { cleanRuns } from '@/lib/test/validate';
import { checkBoundAccount } from '@/lib/sync/server/http';

const text = z.string().max(4000).optional();

const BodySchema = z.object({
  provider: z.string(),
  apiKey: z.string().optional(),
  task: z.enum(['ideas', 'predict', 'check', 'question']),
  doc: z.unknown(),
  cardId: z.string(),
  input: z.object({ action: text, expect: text, happened: text, learned: text }).default({}),
});

/**
 * POST /api/assist
 * Small AI help for testing an assumption, on the provider's fast model.
 * Like /api/refine, the key is used for this one request and never stored or logged.
 */
export async function POST(request: Request) {
  const denied = await checkBoundAccount(request);
  if (denied) return denied;
  try {
    const body = BodySchema.safeParse(await requestJson(request, 1024 * 1024).catch(() => null));
    if (!body.success || !isMapDoc(body.data.doc)) throw new RefineError('invalid_request', 'The request was malformed.');
    const { provider, apiKey, task, cardId, input } = body.data;
    const info = providerInfo(provider);
    if (!info) throw new RefineError('invalid_request', `Unknown provider “${provider}”.`);

    const raw = body.data.doc as MapDoc;
    const doc: MapDoc = { ...raw, tests: cleanRuns(raw.tests, new Set(raw.cards.map((c) => c.id))) };
    const context = describeContext(doc, cardId);
    if (!context) throw new RefineError('invalid_request', 'That big assumption isn’t on the map.');

    const { output } = await adapterFor(provider).adapter.generate({
      system: ASSIST_SYSTEM_PROMPT,
      prompt: assistPrompt(task, context, input),
      model: info.fastModel,
      schema: ASSIST_SCHEMAS[task] as z.ZodType<unknown>,
      effort: 'low',
      maxTokens: 2000,
      apiKey: apiKey?.trim() || undefined,
    });
    return Response.json(output);
  } catch (error) {
    if (!(error instanceof RefineError)) console.error('[assist] unexpected error:', error);
    const failure = error instanceof RefineError ? error : new RefineError('provider', 'Help isn’t available right now.');
    return Response.json({ error: failure.toJSON() }, { status: failure.status });
  }
}
