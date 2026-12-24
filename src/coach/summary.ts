/** After the deal: the one or two habits worth working on. */
import type { LevelId } from '../lessons/levels.ts';
import { maxim } from './play.ts';
import type { MoveReview } from './types.ts';
import { cap, num } from './words.ts';

export interface Habit {
  /** Id of the maxim. */
  id: string;
  /** The rule, as a sentence. */
  rule: string;
  /** How often it was missed in these reviews. */
  times: number;
  /** The lesson that teaches it. */
  level: LevelId;
  saying?: string;
}

export interface Summary {
  /** One sentence about the deal as a whole. */
  headline: string;
  /** At most two, most expensive first. Empty if there is nothing to complain about. */
  habits: Habit[];
}

/** Rules that belong to bidding and discarding and are not maxims of card play. */
const BEFORE: Record<string, { rule: string; level: LevelId; saying?: string }> = {
  overbid: { rule: 'Work out the value of the game before you bid, not after.', level: 'herz' },
  'choice-of-game': { rule: 'Play the suit in which you are longest.', level: 'pik' },
  'never-a-trump': { rule: 'Never put trumps into the skat in a suit game.', level: 'pik' },
  'keep-aces': { rule: 'Keep aces, they win tricks by themselves.', level: 'pik' },
  'save-the-ten': { rule: 'Put a ten without its ace into the skat.', level: 'pik' },
  'empty-a-suit': { rule: 'Use the discard to empty a suit.', level: 'pik' },
};

const COST: Record<MoveReview['verdict'], number> = { best: 0, good: 0, slip: 1, mistake: 3, blunder: 6 };

export function summarize(reviews: readonly MoveReview[]): Summary {
  const score = new Map<string, { times: number; cost: number }>();
  let wrong = 0;
  for (const r of reviews) {
    if (!COST[r.verdict]) continue;
    wrong++;
    // The first broken rule is the one that mattered; a second one counts for less.
    (r.broke ?? []).slice(0, 2).forEach((id, i) => {
      const s = score.get(id) ?? { times: 0, cost: 0 };
      score.set(id, { times: s.times + 1, cost: s.cost + COST[r.verdict] * (i === 0 ? 1 : 0.4) });
    });
  }
  const habits: Habit[] = [];
  for (const [id, s] of [...score].sort((a, b) => b[1].cost - a[1].cost)) {
    const m = maxim(id) ?? BEFORE[id];
    if (!m) continue;
    habits.push({
      id,
      rule: m.rule,
      times: s.times,
      level: m.level,
      ...(m.saying ? { saying: m.saying } : {}),
    });
    if (habits.length === 2) break;
  }
  const n = reviews.length;
  const headline =
    n === 0
      ? 'Nothing to review.'
      : wrong === 0
        ? 'No mistakes. The table has nothing to say, which is the highest praise it has.'
        : n === 1
          ? 'One decision, and there was a better one.'
          : `${n === wrong ? 'None' : cap(num(n - wrong))} of ${num(n)} decisions ${n - wrong === 1 ? 'was' : 'were'} right.`;
  return { headline, habits };
}
