import { DEFAULT_PROVIDER, providerInfo, type ProviderId } from './catalog';

const STORAGE_KEY = 'immunity-map:ai:v1';

export interface AiSettings {
  provider: ProviderId;
  model: string;
  /** Development can use the local server's credentials when this is empty. */
  apiKey: string;
}

export function defaultAiSettings(): AiSettings {
  const info = providerInfo(DEFAULT_PROVIDER)!;
  return { provider: info.id, model: info.defaultModel, apiKey: '' };
}

/** Settings from this browser, repaired if the provider or model no longer exists. */
export function loadAiSettings(): AiSettings {
  const fallback = defaultAiSettings();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<AiSettings>;
    const info = providerInfo(parsed.provider ?? '');
    if (!info) return fallback;
    const model = info.models.some((m) => m.id === parsed.model) ? parsed.model! : info.defaultModel;
    return { provider: info.id, model, apiKey: typeof parsed.apiKey === 'string' ? parsed.apiKey : '' };
  } catch {
    return fallback;
  }
}

export function saveAiSettings(settings: AiSettings): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Storage unavailable; settings last for this visit only.
  }
}
