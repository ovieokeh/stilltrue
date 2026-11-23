export type ThemePreference = 'system' | 'light' | 'dark';

export const THEME_STORAGE_KEY = 'immunity-map:theme';
export const THEME_ORDER: readonly ThemePreference[] = ['system', 'light', 'dark'];

/**
 * Runs before first paint (inlined in <head>) so a saved theme never flashes.
 * "system" is the absence of data-theme, so tokens.css follows the OS.
 */
export const themeInitScript = `(function(){try{var t=localStorage.getItem(${JSON.stringify(
  THEME_STORAGE_KEY,
)});if(t==='light'||t==='dark')document.documentElement.dataset.theme=t;}catch(e){}})();`;

export function readThemePreference(): ThemePreference {
  try {
    const value = localStorage.getItem(THEME_STORAGE_KEY);
    return value === 'light' || value === 'dark' ? value : 'system';
  } catch {
    return 'system';
  }
}

export function applyThemePreference(preference: ThemePreference): void {
  const root = document.documentElement;
  if (preference === 'system') delete root.dataset.theme;
  else root.dataset.theme = preference;

  try {
    if (preference === 'system') localStorage.removeItem(THEME_STORAGE_KEY);
    else localStorage.setItem(THEME_STORAGE_KEY, preference);
  } catch {
    // Storage can be unavailable (private mode). The theme still applies for this visit.
  }
}
