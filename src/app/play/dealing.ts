/** Shuffles until the cards fit the wish of the learner. */
import { SimpleAi } from '../../ai/index.ts';
import { type GameState, type HouseRules, newGame, type Seat, viewOf } from '../../engine/index.ts';
import type { Regular } from './people.ts';
import { passedOut, type Wish } from './state.ts';

export interface Dealer {
  random: () => number;
  /** How high somebody would really go with these cards: the coach for the learner, the regulars for themselves. */
  mine: (g: GameState) => Promise<number>;
  theirs: (g: GameState, seat: Regular) => Promise<number>;
  /** The cards on the table are not the ones that were asked about: start afresh. */
  forget: () => void;
  /** Is anybody still waiting for this deal? */
  live: () => boolean;
}

/** After this many milliseconds a deal that fits by rule of thumb is good enough. */
const LONG_ENOUGH = 5000;
const TRIES = 400;

export const newSeed = (random: () => number): number => 1 + Math.floor(random() * 99_999);

/** Whoever wishes for a Ramsch gets one, whatever happens at this table when everybody passes. */
export const rulesFor = (wish: Wish, rules: HouseRules, pub: HouseRules): HouseRules =>
  wish === 'ramsch' && rules.ramsch === 'off'
    ? { ...rules, ramsch: pub.ramsch === 'off' ? 'plain' : pub.ramsch }
    : rules;

/** Do these limits (the learner's first) make the deal that was wished for? */
function fits(wish: Wish, [mine, ...theirs]: readonly [number, number, number]): boolean {
  const top = Math.max(...theirs);
  if (wish === 'alone') return mine >= 18 && mine > top;
  if (wish === 'defend') return top >= 18 && mine < top;
  if (wish === 'ramsch') return mine < 18 && top < 18;
  return true;
}

/** The start of the next deal: the first word of the auction, or the first card of a Ramsch. */
export async function deal(wish: Wish, dealer: Seat, rules: HouseRules, d: Dealer): Promise<GameState> {
  const start = (seed: number): GameState => {
    const g = newGame(seed, dealer, undefined, rules);
    return wish === 'ramsch' ? passedOut(g) : g;
  };
  if (wish === 'any') return start(newSeed(d.random));
  const simple = new SimpleAi();
  const guess = async (g: GameState, s: Seat): Promise<number> => (await simple.bid(viewOf(g, s))).limit;
  const until = Date.now() + LONG_ENOUGH;
  let candidate = 0;
  for (let i = 0; i < TRIES && d.live(); i++) {
    const seed = newSeed(d.random);
    const g = newGame(seed, dealer, undefined, rules);
    if (!fits(wish, [await guess(g, 0), await guess(g, 1), await guess(g, 2)])) continue;
    candidate = seed;
    if (Date.now() > until) break;
    d.forget();
    try {
      if (fits(wish, [await d.mine(g), await d.theirs(g, 1), await d.theirs(g, 2)])) return start(seed);
    } catch {
      break;
    }
  }
  d.forget();
  return start(candidate || newSeed(d.random));
}
