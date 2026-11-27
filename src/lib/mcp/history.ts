import type { HistoryEntry } from '../sync/server/store';
import type { ToolDef } from './tools';

/** Seeing and undoing changes. Every change is a version, and restoring one is a change too. */
export const HISTORY_TOOLS: ToolDef[] = [
  {
    name: 'get_history',
    title: 'See the map’s history',
    description: 'Recent versions of the map, newest first: when, who (them in the app, or an assistant) and what changed.',
    inputSchema: {
      type: 'object',
      properties: { limit: { type: 'integer', minimum: 1, maximum: 50, description: 'How many versions (default 15).' } },
      additionalProperties: false,
    },
  },
  {
    name: 'restore_version',
    title: 'Restore a version',
    description:
      'Put the map back to an earlier version from get_history. Nothing is lost: the restore is saved as a new version. ' +
      'Only when they ask, after saying what will change.',
    inputSchema: {
      type: 'object',
      properties: { version: { type: 'integer', minimum: 1, description: 'The version number, e.g. 12.' } },
      required: ['version'],
      additionalProperties: false,
    },
  },
];

const WHO = { app: 'them, in the app', assistant: 'an assistant', restore: 'a restore' } as const;

export function historyText(entries: HistoryEntry[], limit: number): string {
  if (!entries.length) return 'No history yet. It starts with the next change.';
  const recent = entries.slice(-limit).reverse();
  const lines = recent.map((entry) => {
    const when = entry.at.slice(0, 16).replace('T', ' ');
    const shown = entry.summary.slice(0, 4).map((line) => `  - ${line}`);
    if (entry.summary.length > 4) shown.push(`  - and ${entry.summary.length - 4} more`);
    return `#${entry.seq} · ${when} UTC · by ${WHO[entry.source]}\n${shown.join('\n')}`;
  });
  const older = entries.length - recent.length;
  return lines.join('\n') + (older > 0 ? `\n(${older} older versions)` : '');
}
