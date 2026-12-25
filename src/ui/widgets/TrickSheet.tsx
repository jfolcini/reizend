/** Finished tricks at a glance: one row per player, one column per trick. Used to reason about what is gone. */
import { useContext } from 'preact/hooks';
import { SEAT_NAME } from '../../content/labels.ts';
import { type Card, RANK_LABEL, RANK_LABEL_DE, rankOf, type Seat, suitOf } from '../../engine/index.ts';
import { Both, Label } from '../both.tsx';
import { GermanLetters, useCardName } from '../cards.tsx';
import { glossed } from '../gloss.tsx';
import { SUIT_PATH } from '../suit-shapes.ts';
import { Role } from '../TrickTable.tsx';

export interface PlayedTrick {
  leader: Seat;
  /** In the order played. */
  cards: readonly Card[];
}

/** A card as a small white tag: rank and suit, nothing else. */
export function Tag({ c, on, off }: { c: Card; on?: boolean; off?: boolean }) {
  const nameOf = useCardName();
  const letters = useContext(GermanLetters) ? RANK_LABEL_DE : RANK_LABEL;
  return (
    <span
      class={`ov-tag on-card s${suitOf(c)}${on ? ' on' : ''}${off ? ' off' : ''}`}
      role="img"
      aria-label={nameOf(c)}
    >
      <b aria-hidden="true">{letters[rankOf(c)]}</b>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d={SUIT_PATH[suitOf(c)]} />
      </svg>
    </span>
  );
}

export const Tags = ({
  cards,
  mark = [],
  label,
}: {
  cards: readonly Card[];
  mark?: readonly Card[];
  label: string;
}) =>
  glossed(
    <span class="ov-tags" role="group" aria-label={label}>
      {cards.map((c) => (
        <Tag key={c} c={c} on={mark.includes(c)} off={mark.length > 0 && !mark.includes(c)} />
      ))}
    </span>,
  );

/** Cards in `mark` stay bright, the others step back. */
export function TrickSheet({
  tricks,
  declarer,
  mark = [],
}: {
  tricks: readonly PlayedTrick[];
  declarer: Seat;
  mark?: readonly Card[];
}) {
  return glossed(
    <div class="ov-sheet">
      <table class="num">
        <caption class="vh">The tricks so far</caption>
        <thead>
          <tr>
            <th scope="col">
              <span class="vh">Player</span>
            </th>
            {tricks.map((t, i) => (
              <th scope="col" key={t.cards[0]}>
                <span class="vh">Trick </span>
                {i + 1}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {([1, 2, 0] as Seat[]).map((s) => (
            <tr key={s}>
              <th scope="row">
                <Label en={SEAT_NAME[s]} side />
                <Role seat={s} declarer={declarer} />
              </th>
              {tricks.map((t) => {
                const c = t.cards[(s - t.leader + 3) % 3]!;
                return (
                  <td key={c} class={t.leader === s ? 'led' : undefined}>
                    <Tag c={c} on={mark.includes(c)} off={mark.length > 0 && !mark.includes(c)} />
                    {t.leader === s && <span class="vh">, led</span>}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      <p class="ov-key">
        <i aria-hidden="true" /> <Both en="led to the trick" de="hat ausgespielt" side />
      </p>
    </div>,
  );
}
