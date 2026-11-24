import { CheckIcon } from '@/components/ui/icons';
import { cx } from '@/lib/cx';
import { COLUMNS } from '@/lib/map/columns';
import type { MapCard } from '@/lib/map/types';
import type { Review, ReviewKind } from '@/lib/refine/types';
import { CardChip } from './CardChip';
import styles from './ReviewItem.module.css';

const KIND_LABEL: Record<ReviewKind, string> = {
  sharpen: 'Sharpen',
  deepen: 'Go deeper',
  split: 'Split',
  reframe: 'Reframe',
  connect: 'Connect',
  add: 'Add',
};

/** "Just now", "5 min ago", "2 h ago", or a date. */
function timeAgo(iso: string | undefined): string {
  if (!iso) return '';
  const minutes = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (minutes < 1) return 'Just now';
  if (minutes < 60) return `${minutes} min ago`;
  if (minutes < 24 * 60) return `${Math.round(minutes / 60)} h ago`;
  return new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export const hasChange = (review: Review) => !!(review.rewrite || review.link || review.newCard);

interface ReviewItemProps {
  review: Review;
  cardsById: ReadonlyMap<string, MapCard>;
  /** Scrolled to from a card badge. */
  highlighted: boolean;
  /** Its change is currently drawn on the map. */
  previewing: boolean;
  onShowCard: (id: string) => void;
  onApply: (review: Review) => void;
  onDismiss: (id: string) => void;
  onRestore: (id: string) => void;
}

/** One suggestion. Open ones offer Apply/Dismiss; applied and dismissed ones are kept for reference. */
export function ReviewItem({
  review,
  cardsById,
  highlighted,
  previewing,
  onShowCard,
  onApply,
  onDismiss,
  onRestore,
}: ReviewItemProps) {
  const card = review.cardId ? cardsById.get(review.cardId) : undefined;
  const isOpen = review.status === 'open';

  const proposals = (
    <>
      {review.rewrite ? (
        <blockquote className={cx(styles.proposal, !isOpen && styles.done)}>
          <span className={styles.proposalLabel}>{isOpen ? 'Rewrite' : 'Rewrote'}</span>
          {review.rewrite}
        </blockquote>
      ) : null}

      {review.link ? (
        <div className={cx(styles.proposal, !isOpen && styles.done)}>
          <span className={styles.proposalLabel}>{isOpen ? 'Connect' : 'Connected'}</span>
          <div className={styles.pair}>
            <CardChip card={cardsById.get(review.link.from)} onShow={onShowCard} />
            <span className={styles.arrow} aria-label="to">
              ↓
            </span>
            <CardChip card={cardsById.get(review.link.to)} onShow={onShowCard} />
          </div>
        </div>
      ) : null}

      {review.newCard ? (
        <blockquote className={cx(styles.proposal, !isOpen && styles.done)}>
          <span className={styles.proposalLabel}>
            {isOpen ? 'Add to' : 'Added to'} {COLUMNS[review.newCard.col].label}
          </span>
          {review.newCard.text}
        </blockquote>
      ) : null}
    </>
  );

  if (!isOpen) {
    const applied = review.status === 'applied';
    return (
      <article className={styles.item}>
        <div className={styles.meta}>
          <span className={cx(styles.state, !applied && styles.stateDismissed)}>
            {applied ? <CheckIcon size={11} /> : null}
            {applied ? 'Applied' : 'Dismissed'}
          </span>
          <span className={styles.kindText}>{KIND_LABEL[review.kind]}</span>
        </div>
        {applied ? proposals : null}
        <p className={cx(styles.issue, styles.muted)}>{review.issue}</p>
        <div className={styles.foot}>
          <span>{timeAgo(review.resolvedAt)}</span>
          {applied ? (
            card ? (
              <CardChip card={card} label="Show on map" onShow={onShowCard} />
            ) : null
          ) : (
            <button type="button" className={styles.dismiss} onClick={() => onRestore(review.id)}>
              Restore
            </button>
          )}
        </div>
      </article>
    );
  }

  return (
    <article
      className={cx(styles.item, highlighted && styles.highlighted, previewing && styles.previewing)}
      data-review-id={review.id}
      data-review-card={review.cardId ?? undefined}
    >
      <div className={styles.meta}>
        <span className={styles.kind}>{KIND_LABEL[review.kind]}</span>
        {card ? <CardChip card={card} onShow={onShowCard} /> : null}
      </div>

      <p className={styles.issue}>{review.issue}</p>
      {proposals}

      <div className={styles.actions}>
        {hasChange(review) ? (
          <button type="button" className={styles.apply} onClick={() => onApply(review)}>
            Apply
          </button>
        ) : null}
        <button type="button" className={styles.dismiss} onClick={() => onDismiss(review.id)}>
          {hasChange(review) ? 'Dismiss' : 'Got it'}
        </button>
      </div>
    </article>
  );
}
