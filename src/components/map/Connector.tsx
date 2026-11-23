import type { CSSProperties } from 'react';
import styles from './Connector.module.css';

export type ConnectorTone = 'default' | 'lit' | 'dim' | 'selected';

/**
 * full   both ends visible
 * stub   one end is in a hidden lane: a dashed line to the rail
 * hidden both ends hidden: kept (invisible) so it can animate back in
 */
export type ConnectorVariant = 'full' | 'stub' | 'hidden';

interface ConnectorProps {
  d: string;
  tone: ConnectorTone;
  variant: ConnectorVariant;
  /** Ease the curve to its new shape. Off while one end is being dragged. */
  animated: boolean;
  onSelect: () => void;
}

/**
 * One curve between two cards, plus a wider invisible stroke that is easy to click.
 * The path is also set as the CSS `d` property so browsers that support it can animate it.
 */
export function Connector({ d, tone, variant, animated, onSelect }: ConnectorProps) {
  const shape = { d: `path("${d}")` } as CSSProperties;
  return (
    <g
      className={styles.connector}
      data-tone={tone}
      data-variant={variant}
      data-animated={animated || undefined}
    >
      <path className={styles.line} d={d} style={shape} />
      <path className={styles.hit} d={d} style={shape} onClick={onSelect} />
    </g>
  );
}

/** The live wire while a connector is being drawn. */
export function Wire({ d, snapped }: { d: string; snapped: boolean }) {
  return <path className={styles.wire} data-snapped={snapped || undefined} d={d} />;
}
