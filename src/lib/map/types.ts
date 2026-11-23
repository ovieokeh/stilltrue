export interface MapCard {
  id: string;
  /** Lane index, 0–4. See COLUMNS. */
  col: number;
  /** Sort order within the lane. */
  ord: number;
  text: string;
}

/** A connector from a card to a card in the next lane. */
export interface MapLink {
  id: string;
  from: string;
  to: string;
}

export interface MapDoc {
  version: 1;
  title: string;
  cards: MapCard[];
  links: MapLink[];
}

export interface Point {
  x: number;
  y: number;
}
