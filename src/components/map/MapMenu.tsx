'use client';

import { useRef, useState, useSyncExternalStore } from 'react';
import { FeedbackDialog } from '@/components/feedback/FeedbackDialog';
import { DownloadIcon, HistoryIcon, InstallIcon, LinkedCardsIcon, MessageIcon, MoreIcon, SlidersIcon, UploadIcon } from '@/components/ui/icons';
import { Menu, type MenuItem } from '@/components/ui/Menu';
import {
  hasInstallPrompt,
  installPlatform,
  isInstalled,
  onInstallPromptChange,
  promptInstall,
  type InstallPlatform,
} from '@/lib/install';
import { InstallDialog } from './InstallDialog';
import { downloadMap } from '@/lib/map/download';
import { backupHint, lastBackup } from '@/lib/map/safekeeping';
import { parseMapFile } from '@/lib/map/storage';
import type { MapDoc } from '@/lib/map/types';
import { useWorkspace } from '@/lib/workspace/context';

interface MapMenuProps {
  doc: MapDoc;
  onImport: (doc: MapDoc) => void;
  onOpenAiSettings: () => void;
  /** Signing in to sync, or the account when signed in. */
  onOpenAccount: () => void;
  onClearDevice: () => void;
  signedIn: boolean;
  /** e.g. "Synced", "Needs a choice"; empty when signed out. */
  syncHint: string;
  /** Opens the map's history; absent when syncing is off (history lives on the server). */
  onOpenHistory?: () => void;
}

/**
 * Export or import the map, AI settings, sending feedback, and installing the app.
 * Export shows when the map was last backed up. Install is hidden inside the installed app.
 */
export function MapMenu({ doc, onImport, onOpenAiSettings, onOpenAccount, onClearDevice, signedIn, syncHint, onOpenHistory }: MapMenuProps) {
  const { workspace, isCurrent } = useWorkspace();
  const fileInput = useRef<HTMLInputElement>(null);
  // Read on mount and after each export; other tabs exporting is rare enough to ignore.
  const [backedUp, setBackedUp] = useState(() => lastBackup(workspace));
  const [installHelp, setInstallHelp] = useState<InstallPlatform | null>(null);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  // Re-check after the browser installs the app (the prompt is used up, display mode may change).
  const installed = useSyncExternalStore(onInstallPromptChange, isInstalled, () => true);

  const importFile = async (file: File) => {
    const imported = parseMapFile(await file.text());
    if (!isCurrent()) return;
    if (!imported) {
      window.alert('That file isn’t a StillTrue export.');
      return;
    }
    const hasWork = doc.cards.some((card) => card.text.trim()) || doc.title.trim();
    const name = imported.title.trim() || 'Untitled map';
    if (hasWork && !window.confirm(`Replace your current map with “${name}”? Export it first if you want to keep it.`)) {
      return;
    }
    onImport(imported);
  };

  const items: MenuItem[] = [
    {
      label: 'Export as JSON',
      icon: <DownloadIcon />,
      hint: backupHint(backedUp),
      onSelect: () => {
        if (!isCurrent()) return;
        downloadMap(workspace, doc);
        setBackedUp(lastBackup(workspace));
      },
    },
    { label: 'Import from JSON…', icon: <UploadIcon />, onSelect: () => fileInput.current?.click() },
    { label: 'AI settings…', icon: <SlidersIcon />, onSelect: onOpenAiSettings },
    {
      label: signedIn ? 'Account…' : 'Sign in to sync…',
      icon: <LinkedCardsIcon />,
      hint: syncHint || undefined,
      onSelect: onOpenAccount,
    },
    ...(onOpenHistory ? [{ label: 'History…', icon: <HistoryIcon />, onSelect: onOpenHistory }] : []),
    { label: 'Clear data on this device…', danger: true, onSelect: onClearDevice },
    { label: 'Send feedback…', icon: <MessageIcon />, divided: true, onSelect: () => setFeedbackOpen(true) },
  ];
  if (!installed) {
    items.push({
      label: 'Install app…',
      icon: <InstallIcon />,
      divided: true,
      onSelect: () => {
        if (hasInstallPrompt()) void promptInstall();
        else setInstallHelp(installPlatform());
      },
    });
  }

  return (
    <>
      <Menu label="Map options" icon={<MoreIcon size={18} />} items={items} />
      {installHelp ? <InstallDialog platform={installHelp} onClose={() => setInstallHelp(null)} /> : null}
      {feedbackOpen ? <FeedbackDialog onClose={() => setFeedbackOpen(false)} /> : null}
      <input
        ref={fileInput}
        type="file"
        accept="application/json,.json"
        hidden
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = '';
          if (file) void importFile(file);
        }}
      />
    </>
  );
}
