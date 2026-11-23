import { mapFileName, serializeMap } from './storage';
import type { MapDoc } from './types';

/** Saves the map to the user's computer as a JSON file. Browser only. */
export function downloadMap(doc: MapDoc): void {
  const blob = new Blob([serializeMap(doc)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = mapFileName(doc);
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 0);
}
