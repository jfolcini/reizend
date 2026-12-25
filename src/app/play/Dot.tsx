/** How good a decision was, as a color. */
import type { MoveReview, Verdict } from '../../coach/index.ts';
import { wordFor } from './review.ts';

export const TONE: Record<Verdict, 'good' | 'soso' | 'bad'> = {
  best: 'good',
  good: 'good',
  slip: 'soso',
  mistake: 'bad',
  blunder: 'bad',
};

const colorOf = (r: MoveReview | null): string => {
  if (!r) return 'none';
  return r.wasteful ? 'waste' : TONE[r.verdict];
};

export const Dot = ({ r }: { r: MoveReview | null }) => (
  <span class={`pl-dot ${colorOf(r)}`} role="img" aria-label={r ? wordFor(r) : 'not judged'} />
);
