'use client';

import { useRef, useState } from 'react';
import { DownloadIcon, MoreIcon, SlidersIcon, UploadIcon } from '@/components/ui/icons';
import { Menu, type MenuItem } from '@/components/ui/Menu';
import { downloadMap } from '@/lib/map/download';
import { backupHint, lastBackup } from '@/lib/map/safekeeping';
import { parseMapFile } from '@/lib/map/storage';
import type { MapDoc } from '@/lib/map/types';

interface MapMenuProps {
  doc: MapDoc;
  onImport: (doc: MapDoc) => void;
  onOpenAiSettings: () => void;
}

/** Export or import the map, and AI settings. Export shows when the map was last backed up. */
export function MapMenu({ doc, onImport, onOpenAiSettings }: MapMenuProps) {
  const fileInput = useRef<HTMLInputElement>(null);
  // Read on mount and after each export; other tabs exporting is rare enough to ignore.
  const [backedUp, setBackedUp] = useState(lastBackup);

  const importFile = async (file: File) => {
    const imported = parseMapFile(await file.text());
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
        downloadMap(doc);
        setBackedUp(lastBackup());
      },
    },
    { label: 'Import from JSON…', icon: <UploadIcon />, onSelect: () => fileInput.current?.click() },
    { label: 'AI settings…', icon: <SlidersIcon />, onSelect: onOpenAiSettings },
  ];

  return (
    <>
      <Menu label="Map options" icon={<MoreIcon size={18} />} items={items} />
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
