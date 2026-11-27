import { mapReducer, type MapAction } from './reducer';
import type { MapDoc } from './types';

/** Describes one undoable step. `reviewId` links the step to a Refine suggestion. */
export interface HistoryMeta {
  label: string;
  reviewId?: string;
}

/** A document snapshot, and the step that led away from it. */
interface Entry {
  doc: MapDoc;
  meta: HistoryMeta;
}

export interface HistoryState {
  past: Entry[];
  present: MapDoc;
  future: Entry[];
  /** Consecutive actions with the same group merge into one step (e.g. typing in one card). */
  group: string | null;
}

export type HistoryAction =
  | { type: 'apply'; action: MapAction; meta?: HistoryMeta }
  | { type: 'undo' }
  | { type: 'redo' }
  /** A new document with no history (initial load, import). */
  | { type: 'reset'; doc: MapDoc };

const LIMIT = 100;

const LABELS: Record<MapAction['type'], string> = {
  replace: 'replace map',
  setTitle: 'rename map',
  setCoachNotes: 'coaching notes',
  addCard: 'add card',
  setText: 'edit card',
  removeCard: 'delete card',
  reorder: 'move card',
  addLink: 'connect cards',
  removeLink: 'remove connection',
  batch: 'change map',
  startTest: 'start test',
  addTestEvent: 'log entry',
  updateTest: 'record result',
  removeTestEvent: 'remove entry',
  endTest: 'stop testing',
};

function groupKey(action: MapAction): string | null {
  if (action.type === 'setText') return `text:${action.id}`;
  if (action.type === 'setTitle') return 'title';
  if (action.type === 'setCoachNotes') return 'coach';
  return null;
}

export function initialHistory(doc: MapDoc): HistoryState {
  return { past: [], present: doc, future: [], group: null };
}

export function historyReducer(state: HistoryState, action: HistoryAction): HistoryState {
  switch (action.type) {
    case 'reset':
      return initialHistory(action.doc);

    case 'undo': {
      const entry = state.past.at(-1);
      if (!entry) return state;
      return {
        past: state.past.slice(0, -1),
        present: entry.doc,
        future: [...state.future, { doc: state.present, meta: entry.meta }],
        group: null,
      };
    }

    case 'redo': {
      const entry = state.future.at(-1);
      if (!entry) return state;
      return {
        past: [...state.past, { doc: state.present, meta: entry.meta }],
        present: entry.doc,
        future: state.future.slice(0, -1),
        group: null,
      };
    }

    case 'apply': {
      const next = mapReducer(state.present, action.action);
      if (next === state.present) return state;
      const key = groupKey(action.action);
      if (key && key === state.group && state.past.length > 0) {
        return { ...state, present: next, future: [] };
      }
      const meta = action.meta ?? { label: LABELS[action.action.type] };
      return {
        past: [...state.past, { doc: state.present, meta }].slice(-LIMIT),
        present: next,
        future: [],
        group: key,
      };
    }
  }
}
