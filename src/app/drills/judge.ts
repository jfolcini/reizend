/**
 * The computer player as a judge. One instance serves all exercises. If it fails, the rule-of-thumb player
 * answers instead, so a question never hangs.
 */
import { estimateWinAfterDiscard } from '../../ai/handEval.ts';
import { createAi } from '../../ai/index.ts';
import { SimpleAi } from '../../ai/simple.ts';
import type { Ai, BidAdvice, DeclareAdvice, GameEstimate, KontraAdvice, PlayAdvice } from '../../ai/types.ts';
import {
  explainPlay,
  type MoveReview,
  reviewDeclare,
  reviewPlay,
  settle,
  type Verdict,
} from '../../coach/index.ts';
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
import { alsoFine, type CardOpinion } from './opinion.ts';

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

export const playAdvice = (v: View): Promise<PlayAdvice> =>
  ask(async (ai) => settle(v, await ai.play(v, 'master')));
export const bidAdvice = (v: View): Promise<BidAdvice> => ask((ai) => ai.bid(v, 'master'));
export const kontraAdvice = (v: View): Promise<KontraAdvice> => ask((ai) => ai.kontra(v, 'master'));

const OUTCOME: Record<Verdict, Outcome> = {
  best: 'right',
  good: 'right',
  slip: 'close',
  mistake: 'wrong',
  blunder: 'wrong',
};
export const outcomeOf = (v: Verdict): Outcome => OUTCOME[v];

/** Little verdicts the coach likes to begin with. In an exercise the verdict is already on the screen. */
const OPENERS =
  /^(Exactly( that)?|That is the card|Right|Yes|Good( enough)?|Fine|Nothing wrong with that|Not quite|Almost|There was a better card|Not the moment for that|No, think again|That one was expensive|That hurts)\. (?=\S)/;
/** The better choice, which the verdict names as well. */
const BETTER = /(Better was \S+\.|Better: put [^.]+ away\.|(?<=\. )\S+ was better\.) ?/;
const reason = (r: MoveReview): string => {
  const text = r.text.replace(OPENERS, '');
  return text.replace(BETTER, '').trim() || text;
};

/** With fewer layouts than this the chances are too rough to be shown, or to call a close decision a mistake. */
const ENOUGH = 20;
/** The price of a card as the coach puts it. In an exercise it is told in the numbers that stand on the cards. */
const PRICE =
  / ?(On average that costs you about \d+ points|It makes it more likely that you are the one who pays)\./;

/** What every card is behind the best one, in deals out of 100. Empty if nothing hangs on the choice, or if too little was counted. */
function behindBest({ options, samples }: PlayAdvice, best: Card): Map<Card, number> {
  if (samples < ENOUGH || stakes({ options, samples }) < 0.015) return new Map();
  const top = options.find((o) => o.card === best)!.win;
  // A card that did a little better by luck is not behind.
  return new Map(options.map((o) => [o.card, Math.max(0, Math.round(100 * (top - o.win)))]));
}

/** The coach on a card in a Ramsch, backed by what the computer player has just counted. */
export function opinionInRamsch(v: View, chosen: Card, advice: PlayAdvice): CardOpinion {
  const review = reviewPlay(v, chosen, advice);
  const note = explainPlay(v, advice);
  const best = advice.options[0]!.card;
  const behind = behindBest(advice, best);
  const n = behind.get(chosen) ?? 0;
  const rough = advice.samples > 0 && advice.samples < ENOUGH;
  const verdict = outcomeOf(review.verdict);
  const outcome = verdict === 'wrong' && rough && review.lost < 0.2 ? 'close' : verdict;
  const text = reason(review);
  return {
    outcome,
    text:
      outcome === 'right' || n === 0
        ? text
        : `${text.replace(PRICE, '')} After ${cardText(chosen)} you have to pay in about ${n} more of 100 deals.`,
    best,
    behind,
    thinking:
      outcome === 'right' && review.verdict !== 'best'
        ? [alsoFine(chosen, best, n), ...note.thinking]
        : note.thinking,
    saying: review.saying ?? note.saying ?? null,
  };
}

/** How much hangs on the choice: best against worst card, as win chance. */
export function stakes(advice: PlayAdvice): number {
  const wins = advice.options.map((o) => o.win);
  return Math.max(...wins) - Math.min(...wins);
}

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

/** The price as the coach puts it. "That" could be either pair, the one he has just praised or the one that was chosen. */
const COST = / ?That costs about (\d+) wins in 100\.$/;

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
  const said = reason(review);
  const price = COST.exec(said)?.[1];
  let why = said.replace(COST, '');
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
    why = news?.text ?? pointsAway(discard, best, review.lost);
  }
  return { outcome, best, text: price ? `${why} Your pair costs about ${price} wins in 100.` : why };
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
