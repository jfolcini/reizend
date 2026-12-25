/** Is this a game? Decide first, then watch the club count being made on the cards themselves. */
import type { CSSProperties } from 'preact';
import { useState } from 'preact/hooks';
import {
  type Card,
  type Game,
  isJack,
  isTrump,
  parseCards,
  R9,
  R10,
  RA,
  RJ,
  RK,
  RQ,
  rankOf,
  SUIT_NAME,
  type Suit,
  sortHand,
  suitOf,
} from '../../engine/index.ts';
import { Both, Label, Nth } from '../both.tsx';
import { Hand, SuitIcon } from '../cards.tsx';
import { useFocusOn } from '../focus.ts';
import { glossed } from '../gloss.tsx';
import { rich } from '../rich.tsx';

/** 8.5 -> "8½" */
export const half = (n: number): string => `${Math.floor(n) || (n % 1 ? '' : '0')}${n % 1 ? '½' : ''}`;

export interface CountStep {
  text: string;
  points: number;
  cards: Card[];
}

/**
 * The club count, line by line with the cards behind it, and what every single card is worth. The total is the one
 * of `countSuitGame`; a test compares the two on thousands of hands.
 */
export function countOnCards(
  hand: readonly Card[],
  game: Game,
  forehand: boolean,
): { steps: CountStep[]; perCard: Map<Card, number>; total: number } {
  const perCard = new Map<Card, number>();
  const add = (c: Card, p: number): void => void perCard.set(c, (perCard.get(c) ?? 0) + p);
  const steps: CountStep[] = [];
  const trumps = hand.filter((c) => isTrump(c, game));
  for (const c of trumps) add(c, 1);
  steps.push({ text: `${trumps.length} trumps, one each`, points: trumps.length, cards: trumps });

  const big = trumps.filter((c) => !isJack(c) && (rankOf(c) === RA || rankOf(c) === R10));
  for (const c of big) add(c, 1);
  if (big.length)
    steps.push({
      text:
        big.length === 2
          ? 'Ace and ten of trumps count double'
          : `The ${rankOf(big[0]!) === RA ? 'ace' : 'ten'} of trumps counts double`,
      points: big.length,
      cards: big,
    });

  // Going down from ♣J, every jack the others hold costs you one of yours to force it out.
  let debt = 0;
  const sure: Card[] = [];
  for (let s = 3; s >= 0; s--) {
    const j = s * 8 + RJ;
    if (!hand.includes(j)) debt++;
    else if (debt > 0) debt--;
    else sure.push(j);
  }
  for (const c of sure) add(c, 1);
  if (sure.length)
    steps.push({
      text: `${sure.length} jack trick${sure.length > 1 ? 's' : ''} nobody can take from you`,
      points: sure.length,
      cards: sure,
    });

  const outside: Card[] = [];
  let side = 0;
  for (let s = 0; s < 4; s++) {
    if (s === game) continue;
    const cards = hand.filter((c) => suitOf(c) === s && !isJack(c));
    const get = (r: number): Card | undefined => cards.find((c) => rankOf(c) === r);
    const [a, t, k, q] = [get(RA), get(R10), get(RK), get(RQ)];
    const give = (c: Card | undefined, p: number): void => {
      if (c === undefined) return;
      add(c, p);
      outside.push(c);
      side += p;
    };
    if (a !== undefined) {
      give(a, 1);
      give(t, 1);
      if (t !== undefined) give(k, 0.5);
    } else if (t !== undefined) {
      give(t, 0.5);
      give(k, 0.5);
    } else if (q !== undefined && cards.some((c) => rankOf(c) <= R9)) give(k, 0.5);
  }
  if (side > 0) steps.push({ text: 'Strength outside the trump suit', points: side, cards: outside });
  if (forehand) steps.push({ text: 'You are forehand and lead', points: 0.5, cards: [] });
  return { steps, perCard, total: steps.reduce((n, s) => n + s.points, 0) };
}

/** A hand with the worth of every card written under it. */
export function CountedHand({
  hand,
  game,
  forehand,
  only,
  size = 'clamp(58px, 17vw, 84px)',
  show = true,
}: {
  hand: readonly Card[];
  game: Game;
  forehand: boolean;
  /** Light up just these cards. */
  only?: readonly Card[] | undefined;
  size?: string;
  show?: boolean;
}) {
  const cards = sortHand(hand, game);
  const { perCard } = countOnCards(hand, game, forehand);
  return glossed(
    <div>
      <Hand cards={cards} size={size} align="left" dim={only ? cards.filter((c) => !only.includes(c)) : []} />
      <div
        class={`hand flat left tags num${show ? '' : ' hidden'}`}
        style={{ '--n': cards.length, '--cw': size } as CSSProperties}
        aria-hidden="true"
      >
        {cards.map((c) => {
          const p = perCard.get(c) ?? 0;
          return (
            <span key={c} class={p === 0 ? 'zero' : ''}>
              {p === 0 ? '·' : half(p)}
            </span>
          );
        })}
      </div>
    </div>,
  );
}

/** Where a total lies between "pass" and "think about a hand game". */
export const CountScale = ({ total }: { total: number }) => {
  const at = (x: number): string => `${(Math.min(12, Math.max(3, x)) - 3) * (100 / 9)}%`;
  return (
    <div class="scale num" role="img" aria-label={`The count is ${half(total)}; the mark is at 8½`}>
      <span class="scale-zone pass" style={{ left: 0, right: `calc(100% - ${at(7.5)})` }}>
        pass
      </span>
      <span class="scale-zone maybe" style={{ left: at(7.5), right: `calc(100% - ${at(8.5)})` }} />
      <span class="scale-zone play" style={{ left: at(8.5), right: 0 }}>
        play
      </span>
      <span class="scale-mark" style={{ left: at(8.5) }}>
        8½
      </span>
      <span class="scale-at" style={{ left: at(total) }}>
        {half(total)}
      </span>
    </div>
  );
};

export interface JudgeHand {
  cards: string;
  game: Suit;
  forehand: boolean;
  /** Would a club player bid it? */
  play: boolean;
  /** Said after the decision, in the tiny markup. */
  verdict: string;
}

export function HandJudge({ hands }: { hands: readonly JudgeHand[] }) {
  const [i, setI] = useState(0);
  const [said, setSaid] = useState<boolean | null>(null);
  const [line, setLine] = useState<number | null>(null);
  const h = hands[i]!;
  const cards = parseCards(h.cards);
  const { steps, total } = countOnCards(cards, h.game, h.forehand);
  const done = said !== null;
  const head = useFocusOn<HTMLParagraphElement>(i, true, true);
  const onward = useFocusOn<HTMLButtonElement>(`${i}/${done}`, done);
  return glossed(
    <div class="table judge">
      <p class="judge-head" ref={head} tabIndex={-1}>
        <span>{h.forehand ? 'You are forehand.' : 'You are not on lead.'}</span>
        <span class="num">
          <Nth what="Hand" n={i + 1} of={hands.length} />
        </span>
      </p>
      <CountedHand
        hand={cards}
        game={h.game}
        forehand={h.forehand}
        show={done}
        only={done && line !== null ? steps[line]?.cards : undefined}
      />
      {!done ? (
        <div class="judge-ask">
          <p>
            <strong>Would you play this alone?</strong> You have seen nothing but these ten cards.
          </p>
          <div class="judge-say">
            <button type="button" class="btn primary" onClick={() => setSaid(true)}>
              <Label en="Play" />
            </button>
            <button type="button" class="btn" onClick={() => setSaid(false)}>
              <Both en="Pass" de="Passen" />
            </button>
          </div>
        </div>
      ) : (
        <div class="judge-count" aria-live="polite">
          <p class="cap">
            The small numbers are the count that this page teaches, here for <SuitIcon suit={h.game} plain />{' '}
            {SUIT_NAME[h.game]}. Tap a line to see its cards.
          </p>
          <ul>
            {steps.map((s, k) => (
              <li key={s.text}>
                <button
                  type="button"
                  aria-pressed={line === k}
                  disabled={s.cards.length === 0}
                  onClick={() => setLine(line === k ? null : k)}
                >
                  <span>{s.text}</span>
                  <b class="num">{half(s.points)}</b>
                </button>
              </li>
            ))}
          </ul>
          <CountScale total={total} />
          <p>
            <strong>{said === h.play ? 'Same here.' : h.play ? 'Too careful.' : 'Better not.'}</strong>{' '}
            {rich(h.verdict)}
          </p>
          <button
            type="button"
            class="btn primary"
            ref={onward}
            onClick={() => {
              setI((i + 1) % hands.length);
              setSaid(null);
              setLine(null);
            }}
          >
            <Label en={i + 1 < hands.length ? 'Next hand' : 'From the start'} />
          </button>
        </div>
      )}
    </div>,
  );
}
