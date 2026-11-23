'use client';

import { useCallback, useEffect, useRef } from 'react';
import type { MapCard } from '@/lib/map/types';

/**
 * Tracks each card's textarea so cards can be focused by id.
 * A newly added card has no textarea yet, so `requestFocus` defers
 * until the next render that includes it.
 */
export function useCardFocus(cards: readonly MapCard[]) {
  const textareas = useRef(new Map<string, HTMLTextAreaElement>());
  const pending = useRef<string | null>(null);

  const focusCard = useCallback((id: string) => {
    const element = textareas.current.get(id);
    if (!element) return false;
    element.focus();
    const end = element.value.length;
    element.setSelectionRange(end, end);
    return true;
  }, []);

  const registerTextarea = useCallback((id: string, element: HTMLTextAreaElement | null) => {
    if (element) textareas.current.set(id, element);
    else textareas.current.delete(id);
  }, []);

  const requestFocus = useCallback((id: string) => {
    pending.current = id;
  }, []);

  useEffect(() => {
    const id = pending.current;
    if (id && focusCard(id)) pending.current = null;
  }, [cards, focusCard]);

  return { registerTextarea, focusCard, requestFocus };
}
