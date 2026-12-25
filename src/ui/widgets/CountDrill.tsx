/** Tricks go by at your own pace; afterwards you say what you kept: trumps out, your points, the fulls still against you. */
import { useState } from 'preact/hooks';
import {
  type Card,
  cardText,
  type Game,
  isFull,
  isTrump,
  legalCards,
  parseCards,
  pointsOf,
  type Seat,
  sortHand,
  sumPoints,
  trickPoints,
  winningIndex,
} from '../../engine/index.ts';
import { Both, Label, Nth } from '../both.tsx';
import { Hand, PlayingCard } from '../cards.tsx';
import { useFocusOn } from '../focus.ts';
import { glossed } from '../gloss.tsx';
import { rich } from '../rich.tsx';
import { TrickTable } from '../TrickTable.tsx';
import { TrumpChip } from './Spot.tsx';

export interface Tape {
  game: Game;
  /** Your ten cards after discarding; you are the declarer. */
  hand: string;
  skat: string;
  /** Who leads to the first trick. */
  leader: Seat;
  /** Three cards per trick, in the order played. */
  tricks: string[];
}

export interface TapeFacts {
  tricks: { leader: Seat; cards: Card[]; winner: Seat; points: number }[];
  rest: Card[];
  trumpsOut: number;
  /** Running total: the skat, then every trick you won. */
  blocks: number[];
  points: number;
  /** Aces and tens the other two still hold. */
  fulls: Card[];
}

export function tapeFacts(t: Tape): TapeFacts {
  let rest = parseCards(t.hand);
  const skat = parseCards(t.skat);
  const own = [...rest, ...skat];
  let leader = t.leader;
  const blocks = [sumPoints(skat)];
  const theirs: Card[] = [];
  const tricks = t.tricks.map((text) => {
    const cards = parseCards(text);
    cards.forEach((c, i) => {
      if ((leader + i) % 3 !== 0) theirs.push(c);
      else {
        if (!rest.includes(c) || !legalCards(rest, cards.slice(0, i), t.game).includes(c))
          throw new Error(`${cardText(c)} cannot be played here`);
        rest = rest.filter((x) => x !== c);
      }
    });
    const winner = ((leader + winningIndex(cards, t.game)) % 3) as Seat;
    const points = trickPoints(cards);
    if (winner === 0) blocks.push(points);
    const out = { leader, cards, winner, points };
    leader = winner;
    return out;
  });
  const trumpsOut =
    11 - own.filter((c) => isTrump(c, t.game)).length - theirs.filter((c) => isTrump(c, t.game)).length;
  const fulls = [30, 22, 14, 6, 29, 21, 13, 5].filter(
    (c) => isFull(c) && !own.includes(c) && !theirs.includes(c),
  );
  return { tricks, rest, trumpsOut, blocks, points: blocks.reduce((a, b) => a + b, 0), fulls };
}

/** Four plausible answers: the right one, the count without the skat, and two slips of the tongue. */
export function pointChoices(f: TapeFacts): number[] {
  const set = new Set([f.points, f.points - f.blocks[0]!, f.points + 4, f.points - 3]);
  for (let d = 7; set.size < 4; d += 3) set.add(f.points + d);
  return [...set].sort((a, b) => a - b);
}
const trumpChoices = (n: number): number[] => (n === 0 ? [0, 1, 2, 3] : [n - 1, n, n + 1, n + 2]);

const ALL_FULLS: readonly Card[] = parseCards('CA SA HA DA C10 S10 H10 D10');

export function CountDrill({ tapes }: { tapes: readonly Tape[] }) {
  const [k, setK] = useState(0);
  const [i, setI] = useState(0);
  const [trumps, setTrumps] = useState<number | null>(null);
  const [points, setPoints] = useState<number | null>(null);
  const [fulls, setFulls] = useState<Card[]>([]);
  const [done, setDone] = useState(false);
  const tape = tapes[k]!;
  const f = tapeFacts(tape);
  const n = f.tricks.length;
  const asking = i >= n;
  const trick = asking ? null : f.tricks[i]!;
  const cards: [Card | null, Card | null, Card | null] = [null, null, null];
  trick?.cards.forEach((c, j) => {
    cards[(trick.leader + j) % 3] = c;
  });
  const played = f.tricks.slice(0, i + 1).flatMap((t) => t.cards);
  const hand = parseCards(tape.hand).filter((c) => !played.includes(c));
  const right = {
    trumps: trumps === f.trumpsOut,
    points: points === f.points,
    fulls: fulls.length === f.fulls.length && fulls.every((c) => f.fulls.includes(c)),
  };
  const restart = (next: number): void => {
    setK(next);
    setI(0);
    setTrumps(null);
    setPoints(null);
    setFulls([]);
    setDone(false);
  };
  const lost = f.tricks.filter((t) => t.winner !== 0).length;
  const ask = useFocusOn<HTMLParagraphElement>(`${k}/${asking}`, asking);
  const onward = useFocusOn<HTMLButtonElement>(done, done);
  const step = useFocusOn<HTMLButtonElement>(k, true, true);
  return glossed(
    <div class="table count-drill">
      <p class="gs-info num">
        <TrumpChip game={tape.game} />
        <Nth what="Round" n={k + 1} of={tapes.length} side />
      </p>
      <div class="count-own">
        <div>
          <p class="cap">Your hand, you play alone</p>
          <Hand cards={sortHand(hand, tape.game)} size={52} align="left" />
        </div>
        <div class="count-skat">
          <p class="cap">Skat</p>
          <span>
            {parseCards(tape.skat).map((c) => (
              <PlayingCard key={c} c={c} />
            ))}
          </span>
        </div>
      </div>
      {trick ? (
        <>
          <TrickTable
            cards={cards}
            leader={trick.leader}
            winner={trick.winner}
            size="clamp(60px, 17vw, 78px)"
          />
          <div class="count-nav" aria-live="polite">
            <p class="num">
              <Nth what="Trick" n={i + 1} of={n} />
            </p>
            <button type="button" class="btn primary" ref={step} onClick={() => setI(i + 1)}>
              {i + 1 < n ? <Label en="Next trick" /> : <Both en="Turn it over" de="Umdrehen" />}
            </button>
          </div>
        </>
      ) : (
        <div class="count-ask">
          <p id="cq1" ref={ask} tabIndex={-1}>
            <strong>Trumps the other two still hold?</strong>
          </p>
          <Choices
            id="cq1"
            of={trumpChoices(f.trumpsOut)}
            value={trumps}
            set={setTrumps}
            done={done}
            right={f.trumpsOut}
          />
          <p id="cq2">
            <strong>Your points, skat included?</strong>
          </p>
          <Choices
            id="cq2"
            of={pointChoices(f)}
            value={points}
            set={setPoints}
            done={done}
            right={f.points}
          />
          <p id="cq3">
            <strong>Which aces and tens are still against you?</strong>
          </p>
          <div class="count-fulls" role="group" aria-labelledby="cq3">
            {ALL_FULLS.map((c) => (
              <button
                type="button"
                key={c}
                class={done && f.fulls.includes(c) ? 'is' : ''}
                aria-pressed={fulls.includes(c)}
                disabled={done}
                onClick={() => setFulls(fulls.includes(c) ? fulls.filter((x) => x !== c) : [...fulls, c])}
              >
                {rich(cardText(c))}
              </button>
            ))}
          </div>
          <div aria-live="polite">
            {done ? (
              <>
                <p>
                  <strong>
                    <Label en={right.trumps && right.points && right.fulls ? 'Right.' : 'Not quite.'} side />
                  </strong>{' '}
                  {f.trumpsOut === 0
                    ? 'no trumps out'
                    : `${f.trumpsOut} trump${f.trumpsOut === 1 ? '' : 's'} out`}
                  . Points: {f.blocks.join(' + ')} = <strong>{f.points}</strong>, the skat first
                  {lost > 0 ? ', the lost tricks not counted' : ''}. Still against you:{' '}
                  {f.fulls.length
                    ? rich(f.fulls.map((c) => cardText(c)).join(' '))
                    : 'none, what is left is yours'}
                  .
                </p>
                <button
                  type="button"
                  class="btn primary"
                  ref={onward}
                  onClick={() => restart((k + 1) % tapes.length)}
                >
                  <Label en={k + 1 < tapes.length ? 'Next round' : 'From the start'} />
                </button>
              </>
            ) : (
              <button
                type="button"
                class="btn primary"
                disabled={trumps === null || points === null}
                onClick={() => setDone(true)}
              >
                <Label en="Check" />
              </button>
            )}
          </div>
        </div>
      )}
    </div>,
  );
}

function Choices(p: {
  id: string;
  of: number[];
  value: number | null;
  set: (n: number) => void;
  done: boolean;
  right: number;
}) {
  return glossed(
    <div class="seg num" role="group" aria-labelledby={p.id}>
      {p.of.map((n) => (
        <button
          type="button"
          key={n}
          class={p.done && n === p.right ? 'is' : ''}
          aria-pressed={p.value === n}
          disabled={p.done}
          onClick={() => p.set(n)}
        >
          {n}
        </button>
      ))}
    </div>,
  );
}

/** Sum of a few cards, for captions. */
export const worth = (text: string): number => parseCards(text).reduce((n, c) => n + pointsOf(c), 0);
