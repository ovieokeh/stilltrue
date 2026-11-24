import type { MapDoc } from './types';

export type MapAction =
  | { type: 'replace'; doc: MapDoc }
  | { type: 'setTitle'; title: string }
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

export function mapReducer(doc: MapDoc, action: MapAction): MapDoc {
  switch (action.type) {
    case 'replace':
      return action.doc;

    case 'setTitle':
      return { ...doc, title: action.title };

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
