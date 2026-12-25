/**
 * The computer player as a judge. One instance serves all exercises. If it fails, the rule-of-thumb player
 * answers instead, so a question never hangs.
 */
import { estimateWinAfterDiscard } from '../../ai/handEval.ts';
import { createAi } from '../../ai/index.ts';
import { SimpleAi } from '../../ai/simple.ts';
import type { Ai, DeclareAdvice, GameEstimate } from '../../ai/types.ts';
import { type MoveReview, reviewDeclare, type Verdict } from '../../coach/index.ts';
import {
  type Card,
  cardText,
  contract,
  type Game,
  gameValue,
  isFull,
  nextSeat,
  sumPoints,
  type View,
} from '../../engine/index.ts';
import type { Outcome } from './climb.ts';
import { list } from './gen/common.ts';

let shared: Ai | null = null;
const plain = new SimpleAi();

async function ask<T>(f: (ai: Ai) => Promise<T>): Promise<T> {
  try {
    shared ??= createAi();
    return await f(shared);
  } catch {
    return f(plain);
  }
}

const OUTCOME: Record<Verdict, Outcome> = {
  best: 'right',
  good: 'right',
  slip: 'close',
  mistake: 'wrong',
  blunder: 'wrong',
};
export const outcomeOf = (v: Verdict): Outcome => OUTCOME[v];

/** The verdict is already on the screen, and so is the better card: only the reason, and what it cost. */
const reason = ({ parts, text }: MoveReview): string =>
  [parts?.why, parts?.price].filter(Boolean).join(' ') || text;

export type Pair = [Card, Card];

/** Every way to put two of twelve cards away, by the quick estimate. */
export function quickDiscards(v: View, game: Game): GameEstimate[] {
  const c = contract(game);
  const value = gameValue(v.hand, c).value;
  const forehand = v.seat === nextSeat(v.dealer);
  const out: GameEstimate[] = [];
  v.hand.forEach((a, i) => {
    for (const b of v.hand.slice(i + 1)) {
      const discard: Pair = [a, b];
      const ten = v.hand.filter((x) => x !== a && x !== b);
      const win = estimateWinAfterDiscard(ten, discard, game, forehand);
      out.push({ contract: c, discard, value, win, expected: value * (3 * win - 2) });
    }
  });
  return out.sort((x, y) => y.win - x.win);
}

/** Best discards for a given game, best first: what the computer player has examined, or the quick estimate. */
export async function discardAdvice(v: View, game: Game): Promise<DeclareAdvice> {
  const { options } = await ask((ai) => ai.declare(v, 'master'));
  const mine = options.filter((o) => o.contract.game === game && !o.contract.ouvert && o.discard);
  return { options: mine.length ? mine : quickDiscards(v, game).slice(0, 12) };
}

export function opinionOnDiscard(
  v: View,
  game: Game,
  discard: Pair,
  advice: DeclareAdvice,
): { outcome: Outcome; text: string; best: Pair } {
  const chosen = { contract: contract(game), discard };
  const review = reviewDeclare(v, chosen, advice);
  const outcome = outcomeOf(review.verdict);
  const top = advice.options[0]!;
  const best = top.discard!;
  let text = reason(review);
  if (outcome !== 'right' && !review.broke?.length) {
    // Nothing was wrong with the choice as such: say what the other pair has over it, not what both have.
    const mine = reviewDeclare(v, chosen, { options: [{ ...top, discard }] }).reasons;
    const gaveFull = discard.some((c) => isFull(c) && !best.includes(c));
    const news = review.reasons.find(
      (r) =>
        r.id !== 'points-in-the-skat' &&
        (r.id !== 'keep-aces' || gaveFull) &&
        !mine.some((m) => m.id === r.id),
    );
    text = [news?.text ?? pointsAway(discard, best, review.lost), review.parts?.price]
      .filter(Boolean)
      .join(' ');
  }
  return { outcome, best, text };
}

/** Two pairs that do the same job differ in the points they bring home. If much was lost, that is not the reason. */
function pointsAway(mine: Pair, best: Pair, lost: number): string {
  const [x, y] = [sumPoints(best), sumPoints(mine)];
  if (x > y && (x - y >= 7 || lost < 0.06))
    return `${list(best.map((c) => cardText(c)))} bring ${x} points into the skat, your pair only ${y}.`;
  return lost < 0.04
    ? 'Your pair does the same job. The other one just wins a little more often.'
    : 'No rule of thumb separates these two pairs. The other one simply won more often when the computer played them out.';
}
