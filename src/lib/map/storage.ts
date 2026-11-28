import { cleanRuns } from '../test/validate';
import { readWorkspaceMap, writeWorkspaceItem, type Workspace } from '../workspace/storage';
import { COLUMNS } from './columns';
import type { MapCard, MapDoc, MapLink } from './types';

const FILE_FORMAT = 'immunity-map';
/** Coaching notes stay short: a few sentences an assistant reads before every conversation. */
export const MAX_COACH_NOTES = 1000;

export const hasMapContent = (doc: MapDoc) =>
  !!doc.title.trim() || !!doc.coach?.notes.trim() || doc.cards.some((card) => card.text.trim()) || !!doc.tests?.length;

const isCard = (card: unknown): card is MapCard => {
  const c = card as Partial<MapCard> | null;
  return (
    !!c &&
    typeof c.id === 'string' &&
    Number.isInteger(c.col) &&
    (c.col as number) >= 0 &&
    (c.col as number) < COLUMNS.length &&
    typeof c.ord === 'number' &&
    typeof c.text === 'string'
  );
};

const isLink = (link: unknown): link is MapLink => {
  const l = link as Partial<MapLink> | null;
  return !!l && typeof l.id === 'string' && typeof l.from === 'string' && typeof l.to === 'string';
};

export function isMapDoc(value: unknown): value is MapDoc {
  if (!value || typeof value !== 'object') return false;
  const doc = value as Partial<MapDoc>;
  return (
    doc.version === 1 &&
    typeof doc.title === 'string' &&
    Array.isArray(doc.cards) &&
    Array.isArray(doc.links) &&
    doc.cards.every(isCard) &&
    doc.links.every(isLink)
  );
}

/** Keeps only the fields the app uses, and drops links to missing cards. */
export function cleanMap(doc: MapDoc): MapDoc {
  const cards = doc.cards.map(({ id, col, ord, text }) => ({ id, col, ord, text }));
  const ids = new Set(cards.map((card) => card.id));
  const links = doc.links
    .filter((link) => ids.has(link.from) && ids.has(link.to))
    .map(({ id, from, to }) => ({ id, from, to }));
  const tests = cleanRuns(doc.tests, ids);
  const notes = typeof doc.coach?.notes === 'string' ? doc.coach.notes.trim().slice(0, MAX_COACH_NOTES) : '';
  return { version: 1, title: doc.title, cards, links, ...(tests.length ? { tests } : {}), ...(notes ? { coach: { notes } } : {}) };
}

export interface MapCheckpoint {
  version: number;
  hash: string;
  at: string;
}

interface BrowserMap {
  doc: MapDoc;
  checkpoint: MapCheckpoint | null;
}

/** The map and the server version this copy was based on. Older maps have no checkpoint. */
export function loadMap(workspace: Workspace): BrowserMap | null {
  try {
    const raw = readWorkspaceMap(workspace);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (isMapDoc(parsed)) return { doc: cleanMap(parsed), checkpoint: null };
    const saved = parsed as Partial<BrowserMap> | null;
    if (!saved || !isMapDoc(saved.doc)) return null;
    const checkpoint = saved.checkpoint;
    return {
      doc: cleanMap(saved.doc),
      checkpoint: checkpoint && Number.isSafeInteger(checkpoint.version) && checkpoint.version >= 0 &&
        typeof checkpoint.hash === 'string' && typeof checkpoint.at === 'string' ? checkpoint : null,
    };
  } catch {
    return null;
  }
}

export function saveMap(workspace: Workspace, doc: MapDoc, checkpoint: MapCheckpoint | null = null): void {
  writeWorkspaceItem(workspace, 'map', JSON.stringify({ doc, checkpoint }));
}

/** A map as the text of an export file. */
export function serializeMap(doc: MapDoc): string {
  return JSON.stringify({ format: FILE_FORMAT, exportedAt: new Date().toISOString(), ...cleanMap(doc) }, null, 2);
}

/** The map in an export file, or null if the text isn't one. */
export function parseMapFile(text: string): MapDoc | null {
  try {
    const parsed: unknown = JSON.parse(text);
    return isMapDoc(parsed) ? cleanMap(parsed) : null;
  } catch {
    return null;
  }
}

/** A file name from the map title, e.g. "Delegation" → "delegation.json". */
export function mapFileName(doc: MapDoc): string {
  const slug = doc.title
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  return `${slug || 'stilltrue'}.json`;
}
