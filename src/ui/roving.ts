/** A hand of cards is one stop for the Tab key; inside it the arrow keys go from card to card. */
import type { TargetedKeyboardEvent } from 'preact';
import { useState } from 'preact/hooks';

const STEP: Readonly<Record<string, number>> = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };

/** Moves the focus among the buttons of a group. */
function onKeyDown(e: TargetedKeyboardEvent<HTMLElement>): void {
  const buttons = [...e.currentTarget.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')];
  const at = buttons.indexOf(document.activeElement as HTMLButtonElement);
  const step = STEP[e.key];
  const to = e.key === 'Home' ? 0 : e.key === 'End' ? buttons.length - 1 : step && at >= 0 ? at + step : null;
  if (to === null) return;
  // At the end of the row it goes on at the beginning.
  buttons.at(to % buttons.length)?.focus();
  e.preventDefault();
}

export interface Roving<T> {
  onKeyDown: typeof onKeyDown;
  /** For each button. */
  props: (item: T) => { tabIndex: number; onFocus: () => void };
}

/** `first` picks the item where Tab arrives, as long as the learner has been nowhere yet. */
export function useRoving<T>(items: readonly T[], first: (item: T) => boolean = () => true): Roving<T> {
  const [last, setLast] = useState<T | null>(null);
  const stop = last !== null && items.includes(last) ? last : (items.find(first) ?? items[0]);
  return {
    onKeyDown,
    props: (item) => ({ tabIndex: item === stop ? 0 : -1, onFocus: () => setLast(item) }),
  };
}
