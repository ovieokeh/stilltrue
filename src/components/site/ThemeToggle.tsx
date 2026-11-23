'use client';

import { useEffect, useState } from 'react';
import { IconButton } from '@/components/ui/IconButton';
import { MoonIcon, SunIcon, SystemIcon } from '@/components/ui/icons';
import {
  applyThemePreference,
  readThemePreference,
  THEME_ORDER,
  type ThemePreference,
} from '@/lib/theme';

const LABEL: Record<ThemePreference, string> = {
  system: 'System theme',
  light: 'Light theme',
  dark: 'Dark theme',
};

const ICON = { system: SystemIcon, light: SunIcon, dark: MoonIcon } as const;

/** Cycles system → light → dark. The icon shows the current choice. */
export function ThemeToggle() {
  const [preference, setPreference] = useState<ThemePreference>('system');

  useEffect(() => {
    setPreference(readThemePreference());
  }, []);

  const next = THEME_ORDER[(THEME_ORDER.indexOf(preference) + 1) % THEME_ORDER.length];
  const Icon = ICON[preference];

  return (
    <IconButton
      size="lg"
      label={`${LABEL[preference]}. Switch to ${LABEL[next].toLowerCase()}`}
      onClick={() => {
        applyThemePreference(next);
        setPreference(next);
      }}
    >
      <Icon size={18} />
    </IconButton>
  );
}
