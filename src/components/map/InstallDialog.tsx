'use client';

import { Dialog, dialogStyles as ds } from '@/components/ui/Dialog';
import { InstallIcon } from '@/components/ui/icons';
import type { InstallPlatform } from '@/lib/install';
import styles from './InstallDialog.module.css';

const STEPS: Record<InstallPlatform, { subtitle: string; steps: string[] }> = {
  ios: {
    subtitle: 'Add StillTrue to your home screen. It opens full screen, like an app.',
    steps: ['Tap the Share button in the toolbar.', 'Scroll down and tap “Add to Home Screen”.', 'Tap “Add”.'],
  },
  'mac-safari': {
    subtitle: 'Add StillTrue to your Dock. It opens in its own window, like an app.',
    steps: ['In the menu bar, choose File.', 'Choose “Add to Dock…”.', 'Click “Add”.'],
  },
  chromium: {
    subtitle: 'Install StillTrue. It opens in its own window, like an app.',
    steps: [
      'Click the install icon at the right end of the address bar.',
      'Or open the browser menu (⋮), then “Cast, save, and share” → “Install page as app…”.',
      'If you don’t see either, StillTrue may already be installed. Check your apps.',
    ],
  },
  firefox: {
    subtitle: 'Firefox on desktop can’t install web apps.',
    steps: ['Open this page in Chrome, Edge, or Safari and choose Install app there.', 'On Android, Firefox can: open its menu and tap “Install”.'],
  },
};

interface InstallDialogProps {
  platform: InstallPlatform;
  onClose: () => void;
}

/** Install steps for browsers that don't offer an install prompt (Safari, Firefox). */
export function InstallDialog({ platform, onClose }: InstallDialogProps) {
  const { subtitle, steps } = STEPS[platform];
  return (
    <Dialog
      title="Install StillTrue"
      subtitle={subtitle}
      icon={<InstallIcon size={18} />}
      onSubmit={onClose}
      onClose={onClose}
      footer={
        <>
          <span className={ds.grow} />
          <button type="submit" className={ds.primary}>
            Got it
          </button>
        </>
      }
    >
      <ol className={styles.steps}>
        {steps.map((step) => (
          <li key={step}>{step}</li>
        ))}
      </ol>
    </Dialog>
  );
}
