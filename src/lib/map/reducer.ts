import type { TestEntry, TestEvent, TestRun } from '../test/types';
import type { MapDoc } from './types';

export type TestAction =
  | { type: 'startTest'; run: TestRun }
  | { type: 'addTestEvent'; runId: string; event: TestEvent }
  | { type: 'updateTest'; runId: string; testId: string; patch: Partial<Pick<TestEntry, 'result' | 'skipped'>> }
  | { type: 'removeTestEvent'; runId: string; eventId: string }
  | { type: 'endTest'; runId: string; at: string };

export type MapAction =
  | TestAction
  | { type: 'replace'; doc: MapDoc }
  | { type: 'setTitle'; title: string }
  /** How they want assistants to coach them. Empty clears it. */
  | { type: 'setCoachNotes'; notes: string }
  | { type: 'addCard'; id: string; col: number; text?: string; link?: { id: string; from: string } }
  | { type: 'setText'; id: string; text: string }
  | { type: 'removeCard'; id: string }
  | { type: 'reorder'; col: number; ids: string[] }
  | { type: 'addLink'; id: string; from: string; to: string }
  | { type: 'removeLink'; id: string }
  /** Several changes as one step (one undo). */
  | { type: 'batch'; actions: MapAction[] };

/** A link may only go one lane to the right, and only once. */
export function canLink(doc: MapDoc, from: string, to: string): boolean {
  const a = doc.cards.find((card) => card.id === from);
  const b = doc.cards.find((card) => card.id === to);
  if (!a || !b || b.col !== a.col + 1) return false;
  return !doc.links.some((link) => link.from === from && link.to === to);
}

function updateRun(doc: MapDoc, runId: string, change: (run: TestRun) => TestRun): MapDoc {
  if (!doc.tests?.some((run) => run.id === runId)) return doc;
  return { ...doc, tests: doc.tests.map((run) => (run.id === runId ? change(run) : run)) };
}

export function mapReducer(doc: MapDoc, action: MapAction): MapDoc {
  switch (action.type) {
    case 'startTest':
      // Other assumptions keep testing. An assumption already under test isn't started twice.
      if (doc.tests?.some((run) => !run.endedAt && run.cardId === action.run.cardId)) return doc;
      return { ...doc, tests: [...(doc.tests ?? []), action.run] };

    case 'addTestEvent':
      return updateRun(doc, action.runId, (run) => ({ ...run, events: [...run.events, action.event] }));

    case 'updateTest':
      return updateRun(doc, action.runId, (run) => ({
        ...run,
        events: run.events.map((event) =>
          event.id === action.testId && event.type === 'test' ? { ...event, ...action.patch } : event,
        ),
      }));

    case 'removeTestEvent':
      return updateRun(doc, action.runId, (run) => ({
        ...run,
        events: run.events.filter((event) => event.id !== action.eventId),
      }));

    case 'endTest':
      return updateRun(doc, action.runId, (run) => ({ ...run, endedAt: action.at }));

    case 'replace':
      return action.doc;

    case 'setTitle':
      return { ...doc, title: action.title };

    case 'setCoachNotes': {
      const notes = action.notes.trim();
      if (notes === (doc.coach?.notes ?? '')) return doc;
      const { coach: _old, ...rest } = doc;
      return notes ? { ...rest, coach: { notes } } : rest;
    }

    case 'addCard': {
      const ords = doc.cards.filter((card) => card.col === action.col).map((card) => card.ord);
      const card = { id: action.id, col: action.col, ord: ords.length ? Math.max(...ords) + 1 : 0, text: action.text ?? '' };
      const links = action.link
        ? [...doc.links, { id: action.link.id, from: action.link.from, to: action.id }]
        : doc.links;
      return { ...doc, cards: [...doc.cards, card], links };
    }

    case 'setText':
      return {
        ...doc,
        cards: doc.cards.map((card) => (card.id === action.id ? { ...card, text: action.text } : card)),
      };

    case 'removeCard':
      return {
        ...doc,
        cards: doc.cards.filter((card) => card.id !== action.id),
        links: doc.links.filter((link) => link.from !== action.id && link.to !== action.id),
      };

    case 'reorder': {
      const order = new Map(action.ids.map((id, index) => [id, index]));
      return {
        ...doc,
        cards: doc.cards.map((card) =>
          card.col === action.col && order.has(card.id) ? { ...card, ord: order.get(card.id)! } : card,
        ),
      };
    }

    case 'addLink':
      if (!canLink(doc, action.from, action.to)) return doc;
      return { ...doc, links: [...doc.links, { id: action.id, from: action.from, to: action.to }] };

    case 'removeLink':
      return { ...doc, links: doc.links.filter((link) => link.id !== action.id) };

    case 'batch':
      return action.actions.reduce(mapReducer, doc);
  }
}
