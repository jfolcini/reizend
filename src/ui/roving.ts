/** A hand of cards is one stop for the Tab key; inside it the arrow keys go from card to card. */
import type { TargetedKeyboardEvent } from 'preact';
import { useState } from 'preact/hooks';

const STEP: Readonly<Record<string, number>> = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };

/** Moves the focus among the buttons of the group that this button stands in. */
function onKeyDown(e: TargetedKeyboardEvent<HTMLElement>): void {
  const group = e.currentTarget.closest('[role="group"]');
  if (!group) return;
  const buttons = [...group.querySelectorAll<HTMLElement>('button:not(:disabled)')];
  const step = STEP[e.key];
  let to: number;
  if (e.key === 'Home') to = 0;
  else if (e.key === 'End') to = buttons.length - 1;
  else if (step === undefined) return;
  // At the end of the row it goes on at the beginning.
  else to = (buttons.indexOf(e.currentTarget) + step) % buttons.length;
  buttons.at(to)?.focus();
  e.preventDefault();
}

export interface Stop {
  tabIndex: number;
  onFocus: () => void;
  onKeyDown: typeof onKeyDown;
}

/**
 * What the button of an item needs for this. `first` picks the item where Tab arrives, as long as the learner has been
 * nowhere yet.
 */
export function useRoving<T>(
  items: readonly T[],
  first: (item: T) => boolean = () => true,
): (item: T) => Stop {
  const [last, setLast] = useState<T | null>(null);
  const stop = last !== null && items.includes(last) ? last : (items.find(first) ?? items[0]);
  return (item) => ({ tabIndex: item === stop ? 0 : -1, onFocus: () => setLast(item), onKeyDown });
}
