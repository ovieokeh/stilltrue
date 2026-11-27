import { cleanRuns } from '../test/validate';
import { COLUMNS } from './columns';
import type { MapCard, MapDoc, MapLink } from './types';

const STORAGE_KEY = 'immunity-map:map:v1';
const FILE_FORMAT = 'immunity-map';
/** Coaching notes stay short: a few sentences an assistant reads before every conversation. */
export const MAX_COACH_NOTES = 1000;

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

/** The saved map, or null if there is none or it can't be read. */
export function loadMap(): MapDoc | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    return isMapDoc(parsed) ? cleanMap(parsed) : null;
  } catch {
    return null;
  }
}

export function saveMap(doc: MapDoc): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(doc));
  } catch {
    // Storage full or unavailable. The map still works for this visit.
  }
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
