/** Opinions on the decisions the coach module has no review for: a word in the auction, and skat or hand. */
import type { BidAdvice, SkatAdvice } from '../../ai/types.ts';
import { bidPlan } from '../../coach/index.ts';
import type { MoveReview, Verdict } from '../../coach/types.ts';
import {
  type Action,
  BIDS,
  type BidAction,
  GAME_NAME,
  type Game,
  NULL,
  SUIT_SYMBOL,
  type View,
} from '../../engine/index.ts';
import { pct } from './words.ts';

/** "♣ clubs", "Grand", "Null" */
const gameText = (g: Game): string =>
  g < 4 ? `${SUIT_SYMBOL[g]} ${GAME_NAME[g]}` : g === NULL ? 'Null' : 'Grand';

/** The number that this word is about: the one to say, or the one to say yes to. */
export function stake(v: View, a: BidAction): number {
  if (a.type === 'bid') return a.value;
  const b = v.bidding;
  if (b.stage === 'fore-alone') return 18;
  if (b.turn === b.listener) return b.value;
  return BIDS.find((x) => x > b.value) ?? b.value;
}

/**
 * Judged by the same plan that the coach explains: the safest game that carries the number, and what it covers. Between
 * that and the computer's own limit lies the bet on the skat. Taking it is fine, and so is leaving it.
 */
export function reviewBid(v: View, a: BidAction, advice: BidAdvice): MoveReview {
  const n = stake(v, a);
  const { limit } = advice;
  const plan = bidPlan(v, advice, n);
  const best = plan?.best;
  const game = best ? gameText(best.game) : '';
  const covers = plan ? Math.min(limit, plan.covers) : 0;
  const beyond = plan?.more ? `on ${gameText(plan.more.game)}` : 'on two cards you have not seen';
  const review = (verdict: Verdict, words: string): MoveReview => ({
    verdict,
    lost: 0,
    lostPoints: 0,
    text: words,
    reasons: [],
  });
  if (a.type === 'pass') {
    if (limit === 0) return review('best', 'Nothing to bid on with this hand.');
    if (n > limit) return review('best', `Right to stop. This hand is good for ${covers} at most.`);
    if (plan?.thin) return review('good', 'Fine. No game here pays by itself, so little was lost.');
    if (n > covers)
      return review(
        'good',
        `Careful, and fine. ${game} covers ${covers}, beyond that you would bet ${beyond}.`,
      );
    const why = best
      ? ` ${game} would win about ${pct(best.win)} of the time, and it is worth ${best.value}.`
      : '';
    return review(
      best && best.win >= 0.72 ? 'mistake' : 'slip',
      `This hand is worth a bid, up to ${covers}.${why}`,
    );
  }
  if (n <= limit && plan?.thin)
    return review(
      'good',
      n <= 18
        ? 'Fine, for a look at two more cards.'
        : 'Daring. No game here pays by itself, the skat has to help.',
    );
  if (n <= covers)
    return review('best', n === covers ? `Fine, and ${covers} is the end of it.` : `Fine, up to ${covers}.`);
  if (n <= limit)
    return review('good', `Daring. ${game} covers ${covers}, beyond that you are betting ${beyond}.`);
  const steps = BIDS.filter((x) => x > limit && x <= n && x >= 18).length;
  const text =
    limit === 0
      ? `Too thin to bid on.${best ? ` The best try is ${game}, and it wins about ${pct(best.win)} of the time.` : ''}`
      : `That is beyond this hand. It is good for ${covers}, and a lost game costs double.`;
  return review(limit === 0 || steps > 2 ? 'mistake' : 'slip', text);
}

export function reviewSkat(_v: View, a: Action, advice: SkatAdvice): MoveReview {
  const picked = a.type === 'pickup';
  const same = picked === advice.pickup;
  const gap = advice.hand ? Math.abs(advice.pickupExpected - advice.hand.expected) : 0;
  return {
    verdict: same ? 'best' : gap < 4 ? 'good' : gap < 15 ? 'slip' : 'mistake',
    lost: 0,
    lostPoints: 0,
    text: same
      ? picked
        ? 'Take the two cards. Almost every game is played that way.'
        : 'Strong enough to play from the hand.'
      : advice.pickup
        ? 'The two cards in the skat would have helped more than the extra step for hand.'
        : 'This one was strong enough to leave the skat alone and take the extra step for hand.',
    reasons: [],
  };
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

export const VERDICT_WORD: Record<Verdict, string> = {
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
