import { providerInfo, type ProviderId } from '../catalog';
import { RefineError } from '../errors';
import { toReviews } from '../normalize';
import { describeMap, REFINE_SYSTEM_PROMPT } from '../prompt';
import type { RefineRequest, RefineResult } from '../types';
import { anthropicProvider } from './anthropic';
import type { RefineProvider } from './provider';

const PROVIDERS: Record<ProviderId, RefineProvider> = {
  anthropic: anthropicProvider,
};

function adapterFor(provider: string) {
  const info = providerInfo(provider);
  const adapter = info ? PROVIDERS[info.id] : undefined;
  if (!info || !adapter) throw new RefineError('invalid_request', `Unknown provider “${provider}”.`);
  return { info, adapter };
}

/** Checks a provider's credentials without generating tokens. Throws RefineError. */
export async function verifyCredentials(provider: string, apiKey?: string): Promise<void> {
  await adapterFor(provider).adapter.verify(apiKey?.trim() || undefined);
}

/** Reviews a map with the requested provider. Throws RefineError. */
export async function runRefine({ provider, model, apiKey, doc }: RefineRequest): Promise<RefineResult> {
  const { info, adapter } = adapterFor(provider);
  if (!info.models.some((option) => option.id === model)) {
    throw new RefineError('invalid_request', `Unknown model “${model}” for ${info.label}.`);
  }

  const { text, shortToId } = describeMap(doc);
  const { output, model: answeredBy } = await adapter.generate({
    system: REFINE_SYSTEM_PROMPT,
    prompt: `Review this map.\n\n${text}`,
    model,
    apiKey: apiKey?.trim() || undefined,
  });

  const { reviews, stats } = toReviews(output, doc, shortToId);
  if (stats.kept < stats.received || stats.unknownCards || stats.droppedChanges) {
    // Counts only; never the map's content.
    console.warn('[refine] normalized model output:', stats);
  }

  return {
    summary: output.summary.trim(),
    reviews,
    provider,
    model: answeredBy,
    createdAt: new Date().toISOString(),
  };
}
