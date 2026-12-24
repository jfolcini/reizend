/**
 * Tricks that go by one after another, at the pace of the learner, seen from their chair. Afterwards the cards are
 * turned over and the question comes. "Show again" starts from the beginning, as often as you like.
 */
import '../../ui/table.css';
import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import { type Card, type Game, type Seat, sortHand, type Trick } from '../../engine/index.ts';
import { Hand } from '../../ui/cards.tsx';
import { TrickTable } from '../../ui/TrickTable.tsx';
import { gameWord } from './gen/common.ts';
import { bySeat } from './gen/sim.ts';

export interface Reel {
  /** Index of the trick on the table, or null once they are turned over. */
  at: number | null;
  watching: boolean;
  forward: () => void;
  again: () => void;
  /** Label of the button that moves on. */
  label: string;
}

export function useReel(tricks: readonly Trick[]): Reel {
  const [at, setAt] = useState(0);
  const n = tricks.length;
  return {
    at: at < n ? at : null,
    watching: at < n,
    forward: () => setAt(Math.min(n, at + 1)),
    again: () => setAt(0),
    label: at < n - 1 ? 'Next trick' : 'Turn over, ask me',
  };
}

/** One trick on the table. The cards fall in the order they were played. */
export function ReelTable({
  tricks,
  reel,
  hand,
  game,
  declarer,
  extra,
}: {
  tricks: readonly Trick[];
  reel: Reel;
  /** Your cards before the first trick; what you have played disappears from the hand. */
  hand: readonly Card[];
  game: Game;
  declarer: Seat;
  /** Shown beside the hand, e.g. the skat. */
  extra?: ComponentChildren;
}) {
  const upTo = reel.at === null ? tricks.length : reel.at + 1;
  const gone = new Set(tricks.slice(0, upTo).flatMap((t) => t.cards));
  const left = sortHand(
    hand.filter((c) => !gone.has(c)),
    game,
  );
  const t = reel.at === null ? null : tricks[reel.at]!;
  type Three = [ComponentChildren, ComponentChildren, ComponentChildren];
  const notes: Three = [null, null, null];
  if (t) notes[t.winner] = t.winner === 0 ? 'take it' : 'takes it';
  const plays = gameWord(game);
  // The table says "leads" for the others. For yourself the words are different.
  const mine = [declarer === 0 && `play ${plays}`, t?.leader === 0 && 'lead'].filter(Boolean).join(', ');
  const other = (s: Seat, name: string): ComponentChildren => (
    <>
      {name}
      {s === declarer && <span class="tt-decl">plays {plays}</span>}
    </>
  );
  const who: Three = [
    <>
      You
      {mine && <span class="tt-decl">{mine}</span>}
    </>,
    other(1, 'Left'),
    other(2, 'Right'),
  ];
  return (
    <div class="d-reel">
      {t ? (
        <div key={reel.at} class={`d-fall lead-${t.leader}`}>
          <TrickTable
            cards={bySeat(t.leader, t.cards)}
            names={who}
            leader={t.leader === 0 ? null : t.leader}
            notes={notes}
            size="var(--reel)"
          />
        </div>
      ) : (
        <div class="d-pile">
          <Hand
            cards={tricks.map(() => null)}
            size="var(--reel)"
            label={`${tricks.length} tricks, face down`}
          />
        </div>
      )}
      <div class="d-mine">
        <p class="cap">{reel.at === null ? 'Your hand now' : 'Your hand'}</p>
        <Hand cards={left} size="var(--mine)" label="your cards" />
      </div>
      {extra}
    </div>
  );
}
