import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import Anthropic from '@anthropic-ai/sdk';
import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod';
import { RefineError } from '../errors';
import type { GenerateArgs, GenerateResult, RefineProvider } from './provider';

/** Models with a server-side fallback when a safety classifier declines a request. */
const FALLBACK_MODELS = new Set(['claude-opus-5-5', 'claude-sonnet-5-5']);

/**
 * Whether the SDK could find credentials on its own: an env var, an `ant auth login`
 * profile, or workload identity federation. Checked up front because the SDK reports
 * missing credentials with a plain Error.
 */
function hasServerCredentials(): boolean {
  const env = process.env;
  return Boolean(
    env.ANTHROPIC_API_KEY ||
      env.ANTHROPIC_AUTH_TOKEN ||
      env.ANTHROPIC_PROFILE ||
      env.ANTHROPIC_FEDERATION_RULE_ID ||
      existsSync(join(homedir(), '.config', 'anthropic')),
  );
}

function toRefineError(error: unknown): RefineError {
  if (error instanceof RefineError) return error;
  if (error instanceof Anthropic.AuthenticationError) {
    // Anthropic returns the same 401 for invalid, expired, and revoked keys.
    return new RefineError('auth', 'Anthropic rejected the API key. It may be mistyped, expired, or revoked.');
  }
  if (error instanceof Anthropic.PermissionDeniedError) {
    return new RefineError(
      'forbidden',
      'This key works, but its organization or workspace can’t use this model. Check your Anthropic Console.',
    );
  }
  if (error instanceof Anthropic.RateLimitError) {
    return new RefineError('rate_limit', 'Anthropic is rate-limiting requests. Try again in a minute.');
  }
  if (error instanceof Anthropic.InternalServerError) {
    return new RefineError(
      'overloaded',
      error.status === 529
        ? 'Anthropic is busy right now. Try again in a moment.'
        : 'Anthropic is having trouble right now. Try again in a moment.',
    );
  }
  if (error instanceof Anthropic.BadRequestError) {
    return new RefineError('provider', `Anthropic couldn't process the request: ${error.message}`);
  }
  if (error instanceof Anthropic.APIConnectionError) {
    return new RefineError('network', 'Couldn’t reach Anthropic. Check your connection.');
  }
  if (error instanceof Anthropic.APIError) {
    return new RefineError('provider', `Anthropic returned an error (${error.status ?? 'unknown'}).`);
  }
  return new RefineError('provider', 'Something went wrong while reviewing the map.');
}

function createClient(apiKey?: string): Anthropic {
  if (process.env.NODE_ENV === 'production') {
    if (!apiKey) throw new RefineError('no_credentials', 'Add your Anthropic API key in AI settings.');

    // The SDK merges environment-supplied headers after its generated credentials.
    return new Anthropic({
      apiKey,
      defaultHeaders: [['authorization', `Bearer ${apiKey}`], ['x-api-key', null]],
    });
  }
  if (apiKey) return new Anthropic({ apiKey });
  if (hasServerCredentials()) return new Anthropic();
  throw new RefineError('no_credentials', 'No Anthropic API key found. Add one in AI settings.');
}

export const anthropicProvider: RefineProvider = {
  id: 'anthropic',

  async verify(apiKey?: string): Promise<void> {
    try {
      // Listing models checks the key without generating (or paying for) any tokens.
      await createClient(apiKey).models.list({ limit: 1 });
    } catch (error) {
      throw toRefineError(error);
    }
  },

  async generate<T>({ system, prompt, model, schema, effort, maxTokens = 16000, apiKey }: GenerateArgs<T>): Promise<GenerateResult<T>> {
    try {
      const client = createClient(apiKey);
      const fallback = FALLBACK_MODELS.has(model);

      const response = await client.beta.messages.parse({
        model,
        max_tokens: maxTokens,
        ...(fallback ? { betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' as const } : {}),
        output_config: { ...(effort ? { effort } : {}), format: betaZodOutputFormat(schema) },
        system,
        messages: [{ role: 'user', content: prompt }],
      });

      if (response.stop_reason === 'refusal') {
        throw new RefineError('refused', 'The model declined this request.');
      }
      if (response.stop_reason === 'max_tokens' || !response.parsed_output) {
        throw new RefineError('incomplete', 'The answer came back incomplete. Try again.');
      }
      return { output: response.parsed_output as T, model: response.model };
    } catch (error) {
      throw toRefineError(error);
    }
  },
};
