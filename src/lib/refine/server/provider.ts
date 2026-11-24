import type { z } from 'zod';
import type { ProviderId } from '../catalog';

export interface GenerateArgs<T> {
  system: string;
  prompt: string;
  model: string;
  /** The shape the output must match. */
  schema: z.ZodType<T>;
  /** Omitted for small, quick tasks. */
  effort?: 'low' | 'medium' | 'high';
  maxTokens?: number;
  /** When absent, the adapter uses the server's own credentials. */
  apiKey?: string;
}

export interface GenerateResult<T> {
  output: T;
  /** The model that actually answered (may differ after a fallback). */
  model: string;
}

/**
 * One LLM provider. An adapter must:
 * - return output matching the given schema
 * - throw RefineError (never a raw SDK error)
 */
export interface RefineProvider {
  id: ProviderId;
  /** Checks that the credentials work, without generating tokens. Resolves if they do. */
  verify(apiKey?: string): Promise<void>;
  generate<T>(args: GenerateArgs<T>): Promise<GenerateResult<T>>;
}
