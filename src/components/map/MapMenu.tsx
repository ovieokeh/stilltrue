'use client';

import { useRef } from 'react';
import { DownloadIcon, MoreIcon, UploadIcon } from '@/components/ui/icons';
import { Menu } from '@/components/ui/Menu';
import { downloadMap } from '@/lib/map/download';
import { parseMapFile } from '@/lib/map/storage';
import type { MapDoc } from '@/lib/map/types';

interface MapMenuProps {
  doc: MapDoc;
  onImport: (doc: MapDoc) => void;
}

/** Export the map to a JSON file, or replace it with one. */
export function MapMenu({ doc, onImport }: MapMenuProps) {
  const fileInput = useRef<HTMLInputElement>(null);

  const importFile = async (file: File) => {
    const imported = parseMapFile(await file.text());
    if (!imported) {
      window.alert('That file isn’t an Immunity Map export.');
      return;
    }
    const hasWork = doc.cards.some((card) => card.text.trim()) || doc.title.trim();
    const name = imported.title.trim() || 'Untitled map';
    if (hasWork && !window.confirm(`Replace your current map with “${name}”? Export it first if you want to keep it.`)) {
      return;
    }
    onImport(imported);
  };

  return (
    <>
      <Menu
        label="Map options"
        icon={<MoreIcon size={18} />}
        items={[
          { label: 'Export as JSON', icon: <DownloadIcon />, onSelect: () => downloadMap(doc) },
          { label: 'Import from JSON…', icon: <UploadIcon />, onSelect: () => fileInput.current?.click() },
        ]}
      />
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
