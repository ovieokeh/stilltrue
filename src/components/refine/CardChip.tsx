import { TargetIcon } from '@/components/ui/icons';
import { COLUMNS } from '@/lib/map/columns';
import type { MapCard } from '@/lib/map/types';
import styles from './CardChip.module.css';

interface CardChipProps {
  card: MapCard | undefined;
  /** Text instead of the card's own (e.g. "Show on map"). */
  label?: string;
  onShow: (id: string) => void;
}

/** A clickable reference to a card. Shows it on the map. */
export function CardChip({ card, label, onShow }: CardChipProps) {
  if (!card) {
    return (
      <span className={styles.chip} data-missing>
        <span className={styles.text}>{label ?? 'Removed card'}</span>
      </span>
    );
  }
  const text = label ?? (card.text.trim() || COLUMNS[card.col].placeholder);
  return (
    <button
      type="button"
      className={styles.chip}
      title={`Show on map: ${card.text.trim() || COLUMNS[card.col].label}`}
      onClick={() => onShow(card.id)}
    >
      <TargetIcon size={12} className={styles.icon} />
      <span className={styles.text}>{text}</span>
    </button>
  );
}
