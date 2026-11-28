import { DEFAULT_PROVIDER, providerInfo, type ProviderId } from './catalog';
import { readWorkspaceItem, writeWorkspaceItem, type Workspace } from '../workspace/storage';

export interface AiSettings {
  provider: ProviderId;
  model: string;
  /** Empty means "use the local server's own credentials". */
  apiKey: string;
}

export function defaultAiSettings(): AiSettings {
  const info = providerInfo(DEFAULT_PROVIDER)!;
  return { provider: info.id, model: info.defaultModel, apiKey: '' };
}

/** Settings from this browser, repaired if the provider or model no longer exists. */
export function loadAiSettings(workspace: Workspace): AiSettings {
  const fallback = defaultAiSettings();
  try {
    const raw = readWorkspaceItem(workspace, 'ai');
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

export function saveAiSettings(workspace: Workspace, settings: AiSettings): void {
  writeWorkspaceItem(workspace, 'ai', JSON.stringify(settings));
}
