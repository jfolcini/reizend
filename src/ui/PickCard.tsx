/** "What would you play?": tap a card of the hand and read why, or why not. */
import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import { type Card, parseCards } from '../engine/cards.ts';
import { Label } from './both.tsx';
import { Hand } from './cards.tsx';
import { Scope } from './gloss.tsx';
import { rich } from './rich.tsx';

interface Verdict {
  best?: boolean;
  fine?: boolean;
  text: string;
}

export interface PickCardProps {
  /** What the reader should decide. */
  prompt: ComponentChildren;
  hand: string;
  /** Card code → what a good player says about that choice. `best` marks the answer(s), `fine` a card that also works. */
  answers: Record<string, Verdict>;
  /** Said for any card without an entry. */
  otherwise: string;
  size?: number;
}

export function PickCard({ prompt, hand, answers, otherwise, size = 66 }: PickCardProps) {
  const cards = parseCards(hand);
  const [c, setC] = useState<Card | null>(null);
  const byCard = new Map(Object.entries(answers).map(([k, v]) => [parseCards(k)[0]!, v]));
  const a: Verdict | null = c === null ? null : (byCard.get(c) ?? { text: otherwise });
  // Ten cards in one row leave a thumb 27 pixels on a phone, so big hands lie in two.
  const half = Math.ceil(cards.length / 2);
  const rows = cards.length > 7 ? [cards.slice(0, half), cards.slice(half)] : [cards];
  return (
    <Scope class="quiz">
      <div class="q">{prompt}</div>
      <div class={`cards${rows.length > 1 ? ' two-rows' : ''}`}>
        {rows.map((row, k) => (
          <Hand
            key={k}
            cards={row}
            size={size}
            onPick={setC}
            picked={row.filter((x) => x === c)}
            align="left"
            {...(rows.length > 1
              ? { label: k === 0 ? 'your cards, first row' : 'your cards, second row' }
              : {})}
          />
        ))}
      </div>
      <div aria-live="polite">
        {a ? (
          <p class="fb">
            <b class={a.best ? '' : a.fine ? 'okay' : 'no'}>
              <Label en={a.best ? 'Yes.' : a.fine ? 'Playable.' : 'Think again.'} side />
            </b>{' '}
            {rich(a.text)}
          </p>
        ) : (
          <p class="fb cap">Tap the card you would play.</p>
        )}
      </div>
    </Scope>
  );
}
