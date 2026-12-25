/** Opinions on the decisions the coach module has no review for: a word in the auction, and skat or hand. */
import type { BidAdvice, SkatAdvice } from '../../ai/types.ts';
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

export function reviewBid(v: View, a: BidAction, advice: BidAdvice): MoveReview {
  const n = stake(v, a);
  const { limit } = advice;
  const best = advice.games.find((g) => g.limit > 0 && g.limit >= limit) ?? advice.games[0];
  const review = (verdict: Verdict, text: string): MoveReview => ({
    verdict,
    lost: 0,
    lostPoints: 0,
    text,
    reasons: [],
  });
  if (a.type === 'pass') {
    if (n > limit)
      return review(
        'best',
        limit === 0
          ? 'Nothing to bid on with this hand.'
          : `Right to stop. This hand is good for ${limit} at most.`,
      );
    const why = !best
      ? ''
      : best.win >= 2 / 3
        ? ` You would win ${gameText(best.game)} about ${pct(best.win)} of the time, and it is worth ${best.value}.`
        : ' No single game wins two times out of three yet. But with the right two cards one of them will, and you choose after you have seen them.';
    return review(best && best.win >= 0.72 ? 'mistake' : 'slip', `This hand goes up to ${limit}.${why}`);
  }
  if (n <= limit)
    return review('best', n === limit ? `Fine, and ${limit} is the end of it.` : `Fine, up to ${limit}.`);
  const steps = BIDS.filter((x) => x > limit && x <= n && x >= 18).length;
  const text =
    limit === 0
      ? `Too thin to bid on.${best ? ` The best try is ${gameText(best.game)}, and it wins about ${pct(best.win)} of the time.` : ''}`
      : `That is beyond this hand. It is good for ${limit}, and a lost game costs double.`;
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

export const VERDICT_WORD: Record<Verdict, string> = {
  best: 'Right',
  good: 'Good',
  slip: 'Slip',
  mistake: 'Mistake',
  blunder: 'Blunder',
};
