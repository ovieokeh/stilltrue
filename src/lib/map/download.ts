import { markBackedUp } from './safekeeping';
import { mapFileName, serializeMap } from './storage';
import type { MapDoc } from './types';
import type { Workspace } from '../workspace/storage';

/** Saves text to the user's computer as a file. Browser only. */
export function downloadText(fileName: string, text: string, type: string): void {
  const blob = new Blob([text], { type });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 0);
}

/** Saves the map to the user's computer as a JSON file, and remembers it as the latest backup. */
export function downloadMap(workspace: Workspace, doc: MapDoc): void {
  downloadText(mapFileName(doc), serializeMap(doc), 'application/json');
  markBackedUp(workspace);
}
