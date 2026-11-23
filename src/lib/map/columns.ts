export interface ColumnSpec {
  key: string;
  label: string;
  /** Shown behind the lane's "i". */
  info: string;
  /** Starter phrase inside an empty card. */
  placeholder: string;
  /** Label for creating a card in this lane from elsewhere, e.g. "New worry". */
  newLabel: string;
}

/**
 * The five lanes, left to right.
 * The book's column 3 is split in two: worries, then the commitments they reveal.
 */
export const COLUMNS: readonly ColumnSpec[] = [
  {
    key: 'goal',
    label: 'Goal',
    info: 'One thing you want to get better at, that truly matters to you.',
    placeholder: 'I want to get better at…',
    newLabel: 'New goal',
  },
  {
    key: 'instead',
    label: 'Instead',
    info: 'What you do, or don’t do, that works against the goal. No fixing yet.',
    placeholder: 'Instead, I…',
    newLabel: 'New behavior',
  },
  {
    key: 'worries',
    label: 'Worries',
    info: 'Picture doing the opposite of what’s in Instead. What fear shows up?',
    placeholder: 'I worry that…',
    newLabel: 'New worry',
  },
  {
    key: 'commitments',
    label: 'Hidden commitments',
    info: 'Turn each worry into what you are protecting yourself from.',
    placeholder: 'I’m committed to not…',
    newLabel: 'New commitment',
  },
  {
    key: 'assumptions',
    label: 'Big assumptions',
    info: 'The belief that makes the commitment feel necessary. Treat it as testable.',
    placeholder: 'I assume that if… then…',
    newLabel: 'New assumption',
  },
];

export const LAST_COLUMN = COLUMNS.length - 1;
