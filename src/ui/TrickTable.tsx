/** The middle of the table seen from your chair: left player, right player, you at the bottom. */
import type { ComponentChildren, CSSProperties, JSX } from 'preact';
import { type LabelText, SEAT_NAME } from '../content/labels.ts';
import type { Card, Seat } from '../engine/index.ts';
import { Label } from './both.tsx';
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

/** A player, and under the name what they are in this game or about to do: "Left", "declarer". */
export const Player = ({
  seat,
  tags = [],
}: {
  seat: Seat;
  /** Words from the common list, or a <Both> of their own. */
  tags?: readonly (LabelText | JSX.Element | false)[];
}) => (
  <>
    <Label en={SEAT_NAME[seat]} side />
    {tags.map(
      (tag, i) =>
        tag && (
          <span key={i} class="tt-tag">
            {typeof tag === 'string' ? <Label en={tag} side /> : tag}
          </span>
        ),
    )}
  </>
);

/** What a player is for you: the declarer, or your partner against one. */
export const roleOf = (seat: Seat, declarer: Seat | null): 'declarer' | 'partner' | false =>
  seat === declarer ? 'declarer' : seat !== 0 && declarer !== null && declarer !== 0 && 'partner';

/** The role in small print, for the heads of tables. */
export const Role = ({ seat, declarer }: { seat: Seat; declarer: Seat | null }) => {
  const role = roleOf(seat, declarer);
  return role ? (
    <small>
      <Label en={role} />
    </small>
  ) : null;
};

/** Something for each of the three seats. */
export const perSeat = <T,>(make: (seat: Seat) => T): [T, T, T] => [make(0), make(1), make(2)];

export function TrickTable({
  cards,
  names = perSeat((seat) => <Player seat={seat} />),
  notes,
  leader,
  winner,
  size = 78,
}: TrickTableProps) {
  const slot = (s: Seat, area: string) => (
    <div class={`tt-${area}`}>
      <p class="tt-name">
        {names[s]}
        {leader === s && (
          <span class="tt-tag">
            <Label en={s === 0 ? 'lead' : 'leads'} side />
          </span>
        )}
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
