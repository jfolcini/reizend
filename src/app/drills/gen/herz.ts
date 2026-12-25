/** Level 2: matadors, values, the numbers of the auction and how high a hand may go. */

import { countGrand, countSuitGame } from '../../../ai/handcount.ts';
import {
  BASE_VALUE,
  BIDS,
  type Card,
  type Contract,
  cardText,
  contract,
  DECK,
  type Game,
  GRAND,
  gameValue,
  germanNumber,
  isJack,
  isTrump,
  type Matadors,
  matadors,
  NULL,
  nullValue,
  SUIT_NAME,
  sortHand,
  spokenBid,
  trumpOrder,
  type Value,
} from '../../../engine/index.ts';
import { cap, chance, int, list, mixed, numberChoices, pick, type Random, stream } from './common.ts';

const texts = (cs: readonly Card[]): string[] => cs.map((c) => cardText(c));

/** A hand the way most people hold it before a game is named: jacks first, then suit by suit. */
export const freshHand = (hand: readonly Card[]): Card[] => sortHand(hand, GRAND);

// ------------------------------------------------------------------------------------------------- matadors

export interface MatadorQuestion extends Matadors {
  game: Game;
  hand: Card[];
}

const RUNS: readonly (readonly number[])[] = [
  [1, 1, 2],
  [1, 2, 2, 3, 3, 4],
  [3, 4, 4, 5, 5, 6],
];
/** The most the answer buttons offer. */
export const MAX_RUN = 6;

/** Would anybody want to play this? Keeps the club count at a level where people start to think about it. */
const playable = (hand: readonly Card[], game: Game): boolean =>
  game === GRAND ? countGrand(hand, false).total >= 5 : countSuitGame(hand, game, false).total >= 7;

/** Ten cards with exactly this run of top trumps, and enough trumps to play the game at all. */
function handWithRun(r: Random, game: Game, m: Matadors): Card[] {
  const order = trumpOrder(game);
  const top = order.slice(0, m.count);
  const next = order.slice(m.count, m.count + 1);
  const must = m.with ? top : next;
  const never = m.with ? next : top;
  const rest = DECK.filter((c) => !must.includes(c) && !never.includes(c));
  const least = game === GRAND ? 0 : Math.min(5, order.length - never.length);
  for (;;) {
    const hand = [...must, ...mixed(r, rest).slice(0, 10 - must.length)];
    const trumps = hand.filter((c) => isTrump(c, game)).length;
    if (trumps >= least && trumps <= 8) return hand;
  }
}

export function matadorQuestion(seed: number, step: number): MatadorQuestion {
  const r = stream('matadors', seed);
  const game: Game = step === 2 && chance(r, 0.3) ? GRAND : (int(r, 0, 3) as Game);
  const m: Matadors = { with: chance(r, 0.5), count: pick(r, RUNS[Math.min(step, 3) - 1]!) };
  const hand = handWithRun(r, game, m);
  // At first the trumps lie side by side. Later the hand is sorted the way you hold it during the auction.
  return { ...m, game, hand: step <= 1 ? sortHand(hand, game) : freshHand(hand) };
}

export function whyMatadors(q: MatadorQuestion): string {
  const order = trumpOrder(q.game);
  const run = order.slice(0, q.count);
  const next = order[q.count];
  if (next === undefined)
    return `${q.with ? 'All four jacks' : 'Not one jack'}, and in Grand there are no other trumps to go on with.`;
  // Four jacks are said faster than ♣J ♠J ♥J ♦J.
  const names = q.count >= 4 ? list(['all four jacks', ...texts(run.slice(4))]) : list(texts(run));
  if (q.with) return `You hold ${names}. ${cardText(next)} is missing, so the count stops there.`;
  return `${cap(names)} ${q.count === 1 ? 'is' : 'are'} missing. ${cardText(next)} is your highest trump, so the count stops there.`;
}

// ----------------------------------------------------------------------------------------------- game value

export interface ValueQuestion {
  /** The ten cards you play with and the two in the skat. Both count for the matadors. */
  hand: Card[];
  skat: Card[];
  contract: Contract;
  /** Your card points at the end, the skat included. */
  points: number;
  schwarz: boolean;
  won: boolean;
  value: Value;
  /** What goes on the sheet: the value, or minus twice the value. */
  answer: number;
  options: number[];
}

/** Three steps in a row, the right one anywhere among them. The smallest possible multiplier is 2. */
function multipliers(r: Random, m: number): number[] {
  const first = Math.max(2, m - int(r, 0, 2));
  return [first, first + 1, first + 2];
}

/** Two families of three: the right base value and a wrong one, or the won and the lost game. */
function valueChoices(r: Random, base: number, m: number, sheet: boolean): number[] {
  const row = multipliers(r, m);
  if (sheet) return row.flatMap((x) => [base * x, -2 * base * x]).sort((a, b) => a - b);
  // Neighboring suits are the likely mix-up; for Grand any suit will do.
  for (const other of mixed(
    r,
    BASE_VALUE.filter((b) => b !== base && b < 24),
  )) {
    const all = new Set(row.flatMap((x) => [base * x, other * x]));
    if (all.size === 6) return [...all].sort((a, b) => a - b);
  }
  return row.map((x) => base * x);
}

/** How the deal went. */
interface Course {
  hand: boolean;
  ouvert: boolean;
  lost: boolean;
  schneider: boolean;
  schwarz: boolean;
  schneiderAnnounced: boolean;
}

function courseOf(r: Random, step: number, nul: boolean): Course {
  const hand = step >= 2 && chance(r, 0.4);
  const ouvert = nul && chance(r, 0.4);
  const lost = step >= 3 && chance(r, 0.35);
  const schneider = !nul && !lost && step >= 2 && chance(r, 0.4);
  const schwarz = schneider && step >= 3 && chance(r, 0.25);
  const schneiderAnnounced =
    !nul && hand && step >= 3 && (schneider ? chance(r, 0.5) : lost && chance(r, 0.2));
  return { hand, ouvert, lost, schneider, schwarz, schneiderAnnounced };
}

/** Card points that fit the course of a suit game or a Grand. */
function pointsFor(r: Random, { schwarz, schneider, lost, schneiderAnnounced }: Course): number {
  if (schwarz) return 120;
  if (schneider) return int(r, 90, 109);
  // Announced Schneider needs 90, so 70 can be a loss too.
  if (lost) return int(r, 40, schneiderAnnounced ? 88 : 60);
  return int(r, 61, 88);
}

export function valueQuestion(seed: number, step: number): ValueQuestion {
  const r = stream('game-value', seed);
  const nul = step >= 3 && chance(r, 0.12);
  const game: Game = nul ? NULL : step >= 2 && chance(r, 0.25) ? GRAND : (int(r, 0, 3) as Game);
  const m: Matadors = {
    with: chance(r, 0.55),
    count: pick(r, step <= 1 ? [1, 1, 2, 2, 3] : [1, 1, 2, 2, 3, 4]),
  };
  const ten = nul ? mixed(r, DECK).slice(0, 10) : handWithRun(r, game, m);
  const others = mixed(
    r,
    DECK.filter((c) => !ten.includes(c)),
  );
  // The run was made for ten cards; the skat may lengthen or shorten it, as it does at the table.
  const skat = (step <= 1 ? others.filter((c) => !isTrump(c, game)) : others).slice(0, 2);
  const course = courseOf(r, step, nul);
  const { hand, ouvert, schneiderAnnounced, schneider, schwarz } = course;
  const played = contract(game, { hand, ouvert, schneiderAnnounced });
  const won = !course.lost;
  const points = nul ? 0 : pointsFor(r, course);
  const value = gameValue([...ten, ...skat], played, { schneider, schwarz });
  const onSheet = (x: number): number => (won ? x : -2 * x);
  return {
    hand: sortHand(ten, game),
    skat: sortHand(skat, game),
    contract: played,
    points,
    schwarz,
    won,
    value,
    answer: onSheet(value.value),
    options: nul
      ? [23, 35, 46, 59].map(onSheet).sort((a, b) => a - b)
      : valueChoices(r, value.base, value.multiplier, step >= 3),
  };
}

const EN: Record<string, string> = {
  game: 'the game',
  hand: 'from the hand',
  Schneider: 'Schneider',
  'Schneider announced': 'Schneider announced',
  Schwarz: 'Schwarz',
  'Schwarz announced': 'Schwarz announced',
  open: 'open cards',
};
/** The count line by line, for the bill on the beer mat: [text, running number]. */
export function billOf(q: Pick<ValueQuestion, 'value' | 'hand' | 'skat' | 'contract'>): [string, number][] {
  const { game } = q.contract;
  const m = matadors([...q.hand, ...q.skat], game);
  const run = trumpOrder(game).slice(0, m.count);
  const names = m.count > 4 ? 'all jacks and more' : texts(run).join(' ');
  return q.value.steps.map((s, i) => [
    i === 0 ? (m.with ? `${s.label}: ${names}` : `${s.label}: no ${names}`) : (EN[s.label] ?? s.label),
    s.total,
  ]);
}

// ------------------------------------------------------------------------------------- the spoken numbers

/** What is worth exactly this number. */
export interface Worth {
  game: Game;
  /** Matadors with or without; 0 for Null. */
  run: number;
  hand: boolean;
  ouvert: boolean;
}

/** Every game a bid can stand for, counted without Hand and Schneider, dearest base value first. */
export function gamesWorth(value: number): Worth[] {
  const out: Worth[] = [];
  for (const hand of [false, true])
    for (const ouvert of [false, true])
      if (nullValue(hand, ouvert) === value) out.push({ game: NULL, run: 0, hand, ouvert });
  for (const game of [4, 3, 2, 1, 0] as Game[]) {
    const run = value / BASE_VALUE[game]! - 1;
    if (Number.isInteger(run) && run >= 1 && run <= (game === GRAND ? 4 : 11))
      out.push({ game, run, hand: false, ouvert: false });
  }
  return out;
}

const NULL_NAME = (w: Worth): string =>
  w.hand
    ? w.ouvert
      ? 'Null, open and from the hand'
      : 'Null from the hand'
    : w.ouvert
      ? 'Null with open cards'
      : 'Null';

/** "27 is 3 × 9: diamonds with or without 2." */
export function whatIsBehind(value: number): string {
  const games = gamesWorth(value);
  const suits = games.filter((w) => w.game !== NULL);
  const nulls = games.filter((w) => w.game === NULL);
  const one = (w: Worth): string =>
    `${w.run + 1} × ${BASE_VALUE[w.game]}, ${w.game === GRAND ? 'Grand' : SUIT_NAME[w.game]} with or without ${w.run}`;
  if (nulls.length) return `${value} is the fixed price of ${NULL_NAME(nulls[0]!)}.`;
  return `${value} is ${suits.map(one).join(', or ')}.`;
}

export interface NumberQuestion {
  value: number;
  /** What you hear. */
  word: string;
  /** The number before it, when the short word alone could mean several. */
  after: number | null;
  options: number[];
  /** Games that are worth exactly this much, if the question goes on to that. */
  behind: Game[] | null;
}

const LADDER: readonly (readonly number[])[] = [
  BIDS.filter((b) => b <= 36),
  BIDS.filter((b) => b <= 48),
  BIDS.filter((b) => b <= 60),
];

const swapped = (n: number): number => (n % 10) * 10 + Math.floor(n / 10);

export function numberQuestion(seed: number, step: number): NumberQuestion {
  const r = stream('spoken-bids', seed);
  const ladder = LADDER[Math.min(step, 3) - 1]!;
  // On the last step mostly the upper half, where the short words repeat.
  const value = pick(r, step >= 3 && chance(r, 0.7) ? ladder.filter((b) => b >= 36) : ladder);
  const short = chance(r, 0.6);
  const word = short ? spokenBid(value) : germanNumber(value);
  const twins = BIDS.filter((b) => b !== value && b <= 72 && spokenBid(b) === word);
  // The next number is always the next step up, so the one before it settles which "vier" is meant.
  const ambiguous = short && twins.length > 0;
  const i = BIDS.indexOf(value);
  const after = ambiguous && step >= 2 ? BIDS[i - 1]! : null;
  const wide = BIDS.filter((b) => b <= 72);
  const likely = [swapped(value), ...(after === null ? [] : twins)];
  const options = numberChoices(value, r, {
    likely,
    only: after === null ? wide.filter((b) => !twins.includes(b) || b === value) : wide,
    max: 72,
  });
  const behind = step >= 2 ? [...new Set(gamesWorth(value).map((w) => w.game))] : null;
  return { value, word, after, options, behind };
}

// ------------------------------------------------------------------------------------------------- how high

export interface HowHighQuestion {
  hand: Card[];
  contract: Contract;
  /** The highest number these ten cards cover. */
  limit: Value;
  /** Turned over after the auction. */
  skat: Card[] | null;
  /** Value once the skat counts; the same as `limit` without a skat. */
  now: Value;
  answer: number;
  options: number[];
}

/** Step 1: plain games. Step 2: Grand, hand games, Null. Step 3: the skat comes and changes the count. */
export function howHighQuestion(seed: number, step: number): HowHighQuestion {
  const r = stream('how-high', seed);
  const turned = step >= 3 && chance(r, 0.8);
  if (step >= 2 && !turned && chance(r, 0.15)) {
    const c = contract(NULL, { hand: chance(r, 0.5), ouvert: chance(r, 0.4) });
    const v = gameValue([], c);
    // Four values, and two of the neighbors people confuse them with.
    const options = [23, 35, 46, 59, ...mixed(r, [24, 36, 48, 60]).slice(0, 2)].sort((a, b) => a - b);
    return { hand: nullHand(r), contract: c, limit: v, skat: null, now: v, answer: v.value, options };
  }
  for (;;) {
    const game: Game = step >= 2 && chance(r, 0.25) ? GRAND : (int(r, 0, 3) as Game);
    const m: Matadors = {
      with: chance(r, turned ? 0.35 : 0.5),
      count: pick(r, turned ? [1, 2, 2, 3, 3] : [1, 1, 2, 2, 3, 4]),
    };
    const ten = handWithRun(r, game, m);
    if (!playable(ten, game)) continue;
    const c = contract(game, { hand: step === 2 && chance(r, 0.35) });
    const limit = gameValue(ten, c);
    let skat: Card[] | null = null;
    if (turned) {
      const rest = mixed(
        r,
        DECK.filter((x) => !ten.includes(x)),
      );
      // Mostly a jack turns up; that is the lesson. Sometimes nothing happens.
      const jack = rest.find(isJack);
      skat = jack !== undefined && chance(r, 0.8) ? [jack, rest.find((x) => x !== jack)!] : rest.slice(0, 2);
    }
    const now = skat ? gameValue([...ten, ...skat], c) : limit;
    return {
      hand: step <= 1 ? sortHand(ten, game) : freshHand(ten),
      contract: c,
      limit,
      skat: skat && freshHand(skat),
      now,
      answer: now.value,
      options: valueChoices(r, now.base, now.multiplier, false),
    };
  }
}

/** Ten cards with which Null is a thought: low, without long high suits. */
function nullHand(r: Random): Card[] {
  for (;;) {
    const hand = mixed(r, DECK).slice(0, 10);
    const low = hand.filter((c) => (c & 7) <= 2).length;
    const high = hand.filter((c) => (c & 7) === 6 || (c & 7) === 4).length;
    if (low >= 6 && high <= 1) return sortHand(hand, NULL);
  }
}

/** How often the game gets cheaper once two unseen cards are added: all 231 possible skats, counted. */
export function shrinkChance(ten: readonly Card[], c: Contract): number {
  const rest = DECK.filter((x) => !ten.includes(x));
  const limit = gameValue(ten, c).value;
  let shrunk = 0;
  let all = 0;
  for (let i = 0; i < rest.length; i++)
    for (let j = i + 1; j < rest.length; j++) {
      all++;
      if (gameValue([...ten, rest[i]!, rest[j]!], c).value < limit) shrunk++;
    }
  return shrunk / all;
}

const lower = (s: string): string => s.charAt(0).toLowerCase() + s.slice(1);

/** "Without 2, game 3, times 10" */
export function countText(v: Value, c: Contract): string {
  if (c.game === NULL) return v.steps[0]!.label;
  const [first, ...rest] = v.steps;
  const parts = [cap(first!.label), ...rest.map((s) => `${lower(s.label)} ${s.total}`)];
  return `${parts.join(', ')}, times ${v.base}`;
}

export function whyHowHigh(q: HowHighQuestion): string {
  const { limit, now, contract: c } = q;
  if (c.game === NULL)
    return `Null has fixed values: 23, from the hand 35, open 46, open from the hand 59. So **${limit.value}** is the end here.`;
  if (!q.skat) {
    const m = matadors(q.hand, c.game);
    const base = `${countText(limit, c)}: **${limit.value}**.`;
    if (m.with) return `${base} The skat can only add to that.`;
    const above = texts(trumpOrder(c.game).slice(0, m.count));
    // Without 1 is safe: if the jack of clubs turns up, the run starts there and is at least two long.
    if (m.count === 1)
      return `${base} Safe: if ${above[0]} lies in the skat, you play with 2 or more instead.`;
    const often = Math.round(100 * shrinkChance(q.hand, c));
    const one = m.count === 2 ? `${above[0]} or ${above[1]}` : m.count === 3 ? 'a higher jack' : 'a jack';
    return `${base} But in about ${often} of 100 deals ${one} lies in the skat, and the game gets cheaper.`;
  }
  const said = limit.value;
  const count = `${countText(now, c)}: **${now.value}**.`;
  if (now.value < said) {
    const rescue =
      now.value + now.base >= said
        ? ' Only Schneider could still save it, or a dearer game.'
        : ' You need a dearer game.';
    return `${count} You said ${said}, and the skat counts: *überreizt*.${rescue}`;
  }
  if (now.value > said) return `${count} The skat counts as yours, so the game has grown from ${said}.`;
  const jacks = q.skat.filter(isJack).length;
  const why = [
    'No jack in the skat',
    'That jack does not touch your run',
    'Those jacks do not touch your run',
  ][jacks];
  return `${count} ${why}, so nothing has changed.`;
}
