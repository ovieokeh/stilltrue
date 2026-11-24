import type { ProviderId } from '../catalog';
import type { RefineOutput } from '../schema';

export interface GenerateArgs {
  system: string;
  prompt: string;
  model: string;
  /** When absent, the adapter uses the server's own credentials. */
  apiKey?: string;
}

export interface GenerateResult {
  output: RefineOutput;
  /** The model that actually answered (may differ after a fallback). */
  model: string;
}

/**
 * One LLM provider. An adapter must:
 * - return output matching RefineOutputSchema
 * - throw RefineError (never a raw SDK error)
 */
export interface RefineProvider {
  id: ProviderId;
  /** Checks that the credentials work, without generating tokens. Resolves if they do. */
  verify(apiKey?: string): Promise<void>;
  generate(args: GenerateArgs): Promise<GenerateResult>;
}
