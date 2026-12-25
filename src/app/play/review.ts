/** Opinions on the decisions the coach module has no review for: a word in the auction, and skat or hand. */
import type { BidAdvice, SkatAdvice } from '../../ai/types.ts';
import { type BidPlan, bidPlan, covers, reviewKontra, tooCheapWithSkat } from '../../coach/index.ts';
import type { MoveReview, Verdict } from '../../coach/types.ts';
import {
  type Action,
  BIDS,
  type BidAction,
  cap,
  GAME_NAME,
  type Game,
  type GameState,
  GRAND,
  NULL,
  type View,
  viewOf,
} from '../../engine/index.ts';
import { NAMES } from './people.ts';
import { type Deal, type Move, replayLog } from './state.ts';
import { pct } from './words.ts';

/** The number that this word is about: the one to say, or the one to say yes to. */
export function stake(v: View, a: BidAction): number {
  if (a.type === 'bid') return a.value;
  const b = v.bidding;
  if (b.stage === 'fore-alone') return 18;
  if (b.turn === b.listener) return b.value;
  return BIDS.find((x) => x > b.value) ?? b.value;
}

const verdictOf = (verdict: Verdict, words: string): MoveReview => ({
  verdict,
  lost: 0,
  lostPoints: 0,
  text: words,
  reasons: [],
});

/** "clubs", "a Grand" */
const aGame = (g: Game): string => (g < GRAND ? GAME_NAME[g]! : g === NULL ? 'a Null' : 'a Grand');

/** What the hand is good for: "24", or "48, and from the hand for 72". */
const goodFor = (covered: number, plan: BidPlan | null): string =>
  plan?.further?.how === 'hand' ? `${covered}, and from the hand for ${plan.further.value}` : `${covered}`;

/** What stands between the number that the cards cover and a higher one. */
function step({ covers: far, more, further }: BidPlan): string {
  if (further?.how === 'hand')
    return `Beyond that ${aGame(further.game)} would have to be played from the hand, worth ${further.value}.`;
  if (further?.how === 'open') return 'Beyond that you would have to play with open cards.';
  return `Beyond ${far} you would bet on ${more ? aGame(more.game) : 'two cards you have not seen'}.`;
}

/** What is known about the number in question. */
interface Stake {
  n: number;
  limit: number;
  plan: BidPlan | null;
  /** As far as the cards themselves carry. */
  covered: number;
}

function reviewPass({ n, limit, plan, covered }: Stake): MoveReview {
  if (limit === 0) return verdictOf('best', 'Nothing to bid on with this hand.');
  if (n > limit) return verdictOf('best', `Right to stop. This hand is good for ${goodFor(covered, plan)}.`);
  if (!plan || plan.thin) return verdictOf('good', 'Fine. No game here pays by itself, so little was lost.');
  const { best, byHand } = plan;
  if (byHand)
    return verdictOf(
      'good',
      `Careful, and fine. ${covers(best.game, byHand.withSkat)} with the skat. From the hand it would have been ${best.value}, and that wins about ${pct(best.win)} of the time.`,
    );
  if (n > covered)
    return verdictOf('good', `Careful, and fine. ${covers(best.game, covered)}. ${step(plan)}`);
  const what = best.game < GRAND ? `${cap(GAME_NAME[best.game]!)} are` : `${cap(aGame(best.game))} is`;
  return verdictOf(
    best.win >= 0.72 ? 'mistake' : 'slip',
    `This hand is worth a bid, up to ${covered}. ${what} worth ${best.value} and would win about ${pct(best.win)} of the time.`,
  );
}

function reviewWord({ n, limit, plan, covered }: Stake): MoveReview {
  if (n <= limit && plan?.thin)
    return verdictOf(
      'good',
      n <= 18
        ? 'Fine, for a look at two more cards.'
        : 'Daring. No game here pays by itself, the skat has to help.',
    );
  if (n <= covered && plan?.byHand)
    return verdictOf(
      'best',
      `Fine, if you leave the skat alone. With it ${covers(plan.best.game, plan.byHand.withSkat, false)} and no more.`,
    );
  if (n <= covered)
    return verdictOf(
      'best',
      n === covered ? `Fine, and ${covered} is the end of it.` : `Fine, up to ${covered}.`,
    );
  if (n <= limit && plan)
    return verdictOf('good', `Daring. ${covers(plan.best.game, covered)}. ${step(plan)}`);
  const steps = BIDS.filter((x) => x > limit && x <= n && x >= 18).length;
  const best = plan?.best;
  return verdictOf(
    limit === 0 || steps > 2 ? 'mistake' : 'slip',
    limit > 0
      ? `That is beyond this hand. It is good for ${goodFor(covered, plan)}, and a lost game costs double.`
      : `Too thin to bid on.${best ? ` The best try is ${aGame(best.game)}, and it wins about ${pct(best.win)} of the time.` : ''}`,
  );
}

/**
 * Judged by the same plan that the coach explains: the safest game that carries the number, and what it covers. Between
 * that and the computer's own limit lies the bet on the skat, on open cards or on a hand game. Taking it is fine, and so
 * is leaving it.
 */
export function reviewBid(v: View, a: BidAction, advice: BidAdvice): MoveReview {
  const n = stake(v, a);
  const { limit } = advice;
  const plan = bidPlan(v, advice, n);
  const x: Stake = { n, limit, plan, covered: plan ? Math.min(limit, plan.covers) : 0 };
  return a.type === 'pass' ? reviewPass(x) : reviewWord(x);
}

/** The sentence for somebody who should have done the other thing. */
function wrongAboutSkat(v: View, { pickup, hand }: SkatAdvice): string {
  if (pickup || !hand)
    return 'The two cards in the skat would have helped more than the extra step for hand.';
  return (
    tooCheapWithSkat(v, hand) ??
    `This hand was strong enough to leave the skat alone: it wins about ${pct(hand.win)} of the time as it is, and by hand it is worth ${hand.value}.`
  );
}

export function reviewSkat(v: View, a: Action, advice: SkatAdvice): MoveReview {
  const picked = a.type === 'pickup';
  const gap = advice.hand ? Math.abs(advice.pickupExpected - advice.hand.expected) : 0;
  if (picked !== advice.pickup)
    return verdictOf(gap < 4 ? 'good' : gap < 15 ? 'slip' : 'mistake', wrongAboutSkat(v, advice));
  return verdictOf(
    'best',
    picked
      ? 'Take the two cards. Almost every game is played that way.'
      : 'Strong enough to play from the hand.',
  );
}

export const isBad = (r: MoveReview | null | undefined): boolean =>
  r?.verdict === 'mistake' || r?.verdict === 'blunder';

/** The coach's word on a Kontra or a Re that the learner did not say, if it would have paid. */
export function missedChance({ base, log, chance }: Deal, g: GameState): MoveReview | null {
  if (!chance || log.length <= chance.at || (g.kontra && (g.kontra.by === 0 || g.kontra.re))) return null;
  const before = replayLog(base, log.slice(0, chance.at));
  const review = reviewKontra(viewOf(before, 0), false, chance.data, NAMES);
  return review.verdict === 'best' || review.verdict === 'good' ? null : review;
}

/** The learner has let a good Kontra or Re pass with this card. That is said at once, and before anything about the card. */
export function lateWord(d: Deal, g: GameState, m: Move): MoveReview | null {
  if (d.moves.find((x) => x.action.type === 'play') !== m) return null;
  const missed = missedChance(d, g);
  const word = g.declarer === 0 ? 'Re' : 'Kontra';
  return (
    missed && {
      ...missed,
      text: `This hand was worth a *${word}*. With your first card the chance is gone.`,
    }
  );
}

const DECISION: Partial<Record<Action['type'], string>> = {
  bid: 'The bidding',
  hold: 'The bidding',
  pass: 'Passing',
  pickup: 'Taking the skat',
  declare: 'What you announced',
  push: 'What you handed on',
  shove: 'Handing it on unseen',
  kontra: 'The *Kontra*',
  re: 'The *Re*',
};
/** The mistake that no card shows, in one sentence for the result: it is often the dearest of all. */
export function mistakeInWords(d: Deal, g: GameState): string {
  const wrong = d.moves.find((m) => DECISION[m.action.type] && isBad(m.review));
  if (wrong) return `${DECISION[wrong.action.type]} was a mistake.`;
  return missedChance(d, g) ? `You could have said *${g.declarer === 0 ? 'Re' : 'Kontra'}*.` : '';
}
/** Good, not so good, bad: what the learner's cards add up to. */
export function tally(reviews: readonly (MoveReview | null)[]): Record<Verdict, number> {
  const n: Record<Verdict, number> = { best: 0, good: 0, slip: 0, mistake: 0, blunder: 0 };
  for (const r of reviews) if (r) n[r.verdict]++;
  return n;
}

/** Points given away for nothing get a word and a mark of their own: they are no mistake, but nothing to be proud of. */
export const wordFor = (r: MoveReview): string => (r.wasteful ? 'Wasteful' : VERDICT_WORD[r.verdict]);
export const wordForDe = (r: MoveReview): string => (r.wasteful ? 'verschenkt' : VERDICT_DE[r.verdict]);

const VERDICT_WORD: Record<Verdict, string> = {
  best: 'Right',
  good: 'Good',
  slip: 'Slip',
  mistake: 'Mistake',
  blunder: 'Blunder',
};
const VERDICT_DE: Record<Verdict, string> = {
  best: 'richtig',
  good: 'gut',
  slip: 'ungenau',
  mistake: 'Fehler',
  blunder: 'grober Fehler',
};
