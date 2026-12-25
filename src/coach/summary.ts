/** After the deal: the one or two habits worth working on. */
import type { LevelId } from '../content/levels.ts';
import { maxim } from './play.ts';
import type { MoveReview } from './types.ts';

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

/** Every decision counts once. */
export interface Counts {
  good: number;
  /** Points given away for nothing, but the game did not hang on it. */
  wasteful: number;
  slip: number;
  /** Mistakes and blunders. */
  mistake: number;
}

export interface Summary {
  /** One sentence about the deal as a whole: "6 good, 3 wasteful, 1 mistake." */
  headline: string;
  counts: Counts;
  /** At most two, most expensive first. Empty if there is nothing to complain about. */
  habits: Habit[];
}

/** Rules that belong to bidding and discarding and are not maxims of card play. */
const BEFORE: Record<string, { rule: string; level: LevelId; saying?: string }> = {
  overbid: { rule: 'Work out the value of the game before you bid, not after.', level: 'herz' },
  'choice-of-game': {
    rule: 'Compare the games before you name one: length for a suit, jacks and aces for a Grand.',
    level: 'pik',
  },
  'never-a-trump': { rule: 'Never put trumps into the skat in a suit game.', level: 'pik' },
  'keep-aces': { rule: 'Keep aces, they win tricks by themselves.', level: 'pik' },
  'save-the-ten': { rule: 'Put a ten without its ace into the skat.', level: 'pik' },
  'empty-a-suit': { rule: 'Use the discard to empty a suit.', level: 'pik' },
  'ramsch-push': {
    rule: 'Before a Ramsch, count what takes tricks: jacks, and aces and tens without a small card. With two or more look at the skat, and hand on what hurts most.',
    level: 'ramsch',
  },
};

const COST: Record<MoveReview['verdict'], number> = { best: 0, good: 0, slip: 1, mistake: 3, blunder: 6 };
const WASTE = 0.5;

const plural = (n: number, one: string): string => `${n} ${n === 1 ? one : `${one}s`}`;

/**
 * What the decisions of one deal add up to. With `opened`, the habits come only from the lessons on that list, so that
 * nobody is sent to a lesson far ahead.
 */
export function summarize(reviews: readonly MoveReview[], opened?: readonly LevelId[]): Summary {
  const score = new Map<string, { times: number; cost: number }>();
  const counts: Counts = { good: 0, wasteful: 0, slip: 0, mistake: 0 };
  for (const r of reviews) {
    if (r.wasteful) counts.wasteful++;
    else if (r.verdict === 'best' || r.verdict === 'good') counts.good++;
    else if (r.verdict === 'slip') counts.slip++;
    else counts.mistake++;
    const cost = r.wasteful ? WASTE : COST[r.verdict];
    if (!cost) continue;
    // The first broken rule is the one that mattered; a second one counts for less.
    (r.broke ?? []).slice(0, 2).forEach((id, i) => {
      const s = score.get(id) ?? { times: 0, cost: 0 };
      score.set(id, { times: s.times + 1, cost: s.cost + cost * (i === 0 ? 1 : 0.4) });
    });
  }
  const habits: Habit[] = [];
  for (const [id, s] of [...score].sort((a, b) => b[1].cost - a[1].cost)) {
    const m = maxim(id) ?? BEFORE[id];
    if (!m || (opened && !opened.includes(m.level))) continue;
    habits.push({
      id,
      rule: m.rule,
      times: s.times,
      level: m.level,
      ...(m.saying ? { saying: m.saying } : {}),
    });
    if (habits.length === 2) break;
  }
  const { good, wasteful, slip, mistake } = counts;
  const headline =
    reviews.length === 0
      ? 'Nothing to review.'
      : good === reviews.length
        ? 'No mistakes. The table has nothing to say, which is the highest praise it has.'
        : `${[
            good && `${good} good`,
            wasteful && `${wasteful} wasteful`,
            slip && plural(slip, 'slip'),
            mistake && plural(mistake, 'mistake'),
          ]
            .filter(Boolean)
            .join(', ')}.`;
  return { headline, counts, habits };
}
