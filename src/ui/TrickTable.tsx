/** The middle of the table seen from your chair: left player, right player, you at the bottom. */
import type { ComponentChildren, CSSProperties } from 'preact';
import type { Card, Seat } from '../engine/index.ts';
import { PlayingCard } from './cards.tsx';

export interface TrickTableProps {
  /** Card played by each seat (0 = you, 1 = left, 2 = right); null = not played yet. */
  cards: readonly [Card | null, Card | null, Card | null];
  names?: readonly [ComponentChildren, ComponentChildren, ComponentChildren];
  /** Small line under a name: "leads", "declarer", a spoken bid … */
  notes?: readonly [ComponentChildren, ComponentChildren, ComponentChildren];
  leader?: Seat | null;
  winner?: Seat | null;
  size?: number | string;
}

export function TrickTable({
  cards,
  names = ['You', 'Left', 'Right'],
  notes,
  leader,
  winner,
  size = 78,
}: TrickTableProps) {
  const slot = (s: Seat, area: string) => (
    <div class={`tt-${area}`}>
      <p class="tt-name">
        {names[s]}
        {leader === s && <span class="tt-lead">{s === 0 ? 'on lead' : 'leads'}</span>}
      </p>
      {notes?.[s] ? <p class="tt-note">{notes[s]}</p> : null}
    </div>
  );
  const placed = (s: Seat, area: string) => (
    <div class={`tt-c${area}`}>
      {cards[s] === null ? (
        <span class="tt-empty" />
      ) : (
        <PlayingCard
          c={cards[s]}
          win={winner === s}
          dim={winner !== null && winner !== undefined && winner !== s}
        />
      )}
    </div>
  );
  return (
    <div class="tt" style={{ '--cw': typeof size === 'number' ? `${size}px` : size } as CSSProperties}>
      {slot(1, 'left')}
      {slot(2, 'right')}
      <div class="tt-mid">
        {placed(1, 'left')}
        {placed(2, 'right')}
        {placed(0, 'you')}
      </div>
      {slot(0, 'you')}
    </div>
  );
}
