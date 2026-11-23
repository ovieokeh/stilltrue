import { cx } from '@/lib/cx';
import styles from './MapPreview.module.css';

/*
 * A wordless sketch of a map: five lanes, a few cards, and one traced chain.
 * Built from data so the shape stays consistent with the real board.
 */

const STEP = 210;
const CARD_W = 160;
const CARD_H = 56;
const TOP = 40;
const ROW = 70;
const CURVE = 25;

const ROWS_PER_LANE = [1, 2, 3, 2, 2];
const HEADER_WIDTHS = [44, 56, 50, 72, 64];
const LINE_WIDTHS: Array<[number, number]> = [
  [104, 64],
  [112, 58],
  [96, 76],
  [108, 70],
  [116, 52],
  [100, 80],
  [110, 66],
  [98, 84],
  [114, 60],
  [106, 72],
];

/** The traced chain, as "lane-row". */
const TRACED = new Set(['0-0', '1-1', '2-2', '3-1', '4-1']);

/** [fromLane, fromRow, toLane, toRow] */
const LINKS: Array<[number, number, number, number]> = [
  [0, 0, 1, 0],
  [1, 0, 2, 0],
  [1, 1, 2, 1],
  [2, 0, 3, 0],
  [2, 1, 3, 0],
  [3, 0, 4, 0],
  [0, 0, 1, 1],
  [1, 1, 2, 2],
  [2, 2, 3, 1],
  [3, 1, 4, 1],
];

const cardX = (lane: number) => lane * STEP;
const cardY = (row: number) => TOP + row * ROW;

function linkPath([fl, fr, tl, tr]: [number, number, number, number]) {
  const x1 = cardX(fl) + CARD_W;
  const y1 = cardY(fr) + CARD_H / 2;
  const x2 = cardX(tl);
  const y2 = cardY(tr) + CARD_H / 2;
  return `M${x1} ${y1} C${x1 + CURVE} ${y1}, ${x2 - CURVE} ${y2}, ${x2} ${y2}`;
}

const cards = ROWS_PER_LANE.flatMap((rows, lane) =>
  Array.from({ length: rows }, (_, row) => ({ lane, row, traced: TRACED.has(`${lane}-${row}`) })),
);

const links = LINKS.map((link) => ({
  d: linkPath(link),
  traced: TRACED.has(`${link[0]}-${link[1]}`) && TRACED.has(`${link[2]}-${link[3]}`),
}));

let plain = 0;
let traced = 0;
const linksWithDelay = links.map((link) => ({
  ...link,
  delay: link.traced ? 950 + traced++ * 250 : 250 + plain++ * 100,
}));

export function MapPreview() {
  return (
    <svg viewBox="-12 -4 1024 300" className={styles.preview} aria-hidden="true" focusable="false">
      {ROWS_PER_LANE.map((_, lane) => (
        <g key={`lane-${lane}`}>
          <rect className={styles.lane} x={cardX(lane) - 10} y={0} width={CARD_W + 20} height={290} rx={12} />
          <rect className={styles.bar} x={cardX(lane) + 4} y={14} width={HEADER_WIDTHS[lane]} height={6} rx={3} />
        </g>
      ))}

      {linksWithDelay.map((link, i) => (
        <path
          key={`link-${i}`}
          className={cx(styles.wire, link.traced && styles.traced, styles.draw)}
          pathLength={1}
          style={{ animationDelay: `${link.delay}ms` }}
          d={link.d}
        />
      ))}

      {cards.map(({ lane, row, traced: isTraced }, i) => {
        const x = cardX(lane);
        const y = cardY(row);
        const [w1, w2] = LINE_WIDTHS[i % LINE_WIDTHS.length];
        return (
          <g key={`card-${lane}-${row}`}>
            <rect className={cx(styles.card, isTraced && styles.cardTraced)} x={x} y={y} width={CARD_W} height={CARD_H} rx={6} />
            <rect className={styles.line} x={x + 14} y={y + 18} width={w1} height={5} rx={2.5} />
            <rect className={styles.line} x={x + 14} y={y + 31} width={w2} height={5} rx={2.5} />
          </g>
        );
      })}
    </svg>
  );
}
