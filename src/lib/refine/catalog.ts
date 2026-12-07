/**
 * Providers and models the Refine feature can use.
 * Safe to import in the browser: no SDKs here, only labels and ids.
 * Server implementations live in ./server.
 */

export type ProviderId = 'anthropic';

export interface ModelOption {
  id: string;
  label: string;
  note: string;
}

export interface ProviderInfo {
  id: ProviderId;
  label: string;
  keyLabel: string;
  keyPlaceholder: string;
  /** Environment variable the local server falls back to when no key is entered. */
  envVar: string;
  models: readonly ModelOption[];
  defaultModel: string;
  /** Used for small, quick help (test ideas, drafts, checks), whatever the chosen review model. */
  fastModel: string;
}

export const PROVIDERS: readonly ProviderInfo[] = [
  {
    id: 'anthropic',
    label: 'Anthropic (Claude)',
    keyLabel: 'Anthropic API key',
    keyPlaceholder: 'sk-ant-…',
    envVar: 'ANTHROPIC_API_KEY',
    models: [
      { id: 'claude-opus-5-5', label: 'Claude Opus 5.5', note: 'Most thoughtful' },
      { id: 'claude-sonnet-5-5', label: 'Claude Sonnet 5.5', note: 'Faster' },
      { id: 'claude-haiku-5-5', label: 'Claude Haiku 5.5', note: 'Fastest, cheapest' },
    ],
    defaultModel: 'claude-opus-5-5',
    fastModel: 'claude-haiku-5-5',
  },
];

export const DEFAULT_PROVIDER: ProviderId = 'anthropic';

export function providerInfo(id: string): ProviderInfo | undefined {
  return PROVIDERS.find((provider) => provider.id === id);
}

export function modelLabel(providerId: string, modelId: string): string {
  return providerInfo(providerId)?.models.find((model) => model.id === modelId)?.label ?? modelId;
}
