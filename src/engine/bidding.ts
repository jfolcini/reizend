import { BIDS, nextBid } from './value.ts';

/** Players sit clockwise 0 → 1 → 2 → 0. */
export type Seat = 0 | 1 | 2;
export const nextSeat = (s: Seat): Seat => ((s + 1) % 3) as Seat;
export const prevSeat = (s: Seat): Seat => ((s + 2) % 3) as Seat;

/** Vorhand (forehand) leads to the first trick, Mittelhand sits next, Hinterhand (the dealer) last. */
export type Position = 'forehand' | 'middlehand' | 'rearhand';
export const POSITION_DE: Record<Position, string> = {
  forehand: 'Vorhand',
  middlehand: 'Mittelhand',
  rearhand: 'Hinterhand',
};
export const forehand = (dealer: Seat): Seat => nextSeat(dealer);
export const middlehand = (dealer: Seat): Seat => prevSeat(dealer);
export const rearhand = (dealer: Seat): Seat => dealer;
export function positionOf(seat: Seat, dealer: Seat): Position {
  if (seat === forehand(dealer)) return 'forehand';
  return seat === middlehand(dealer) ? 'middlehand' : 'rearhand';
}

export interface BidEvent {
  seat: Seat;
  kind: 'bid' | 'hold' | 'pass';
  value: number;
}

/**
 * The auction. One player calls numbers ("sagen"), the other listens ("hören") and answers
 * yes or pass. First middlehand calls to forehand; whoever survives then listens to rearhand.
 * If nobody has said a number, forehand may still take the game for 18.
 */
export interface BidState {
  stage: 'middle-vs-fore' | 'rear-vs-survivor' | 'fore-alone' | 'done';
  caller: Seat;
  listener: Seat;
  /** Whose turn it is to speak. */
  turn: Seat;
  /** Highest number said so far; 0 if none. */
  value: number;
  history: BidEvent[];
  winner: Seat | null;
}

export type BidAction = { type: 'bid'; value: number } | { type: 'hold' } | { type: 'pass' };

export function startBidding(dealer: Seat): BidState {
  const caller = middlehand(dealer);
  return {
    stage: 'middle-vs-fore',
    caller,
    listener: forehand(dealer),
    turn: caller,
    value: 0,
    history: [],
    winner: null,
  };
}

/** The lowest number the caller may say next. */
export const minimumCall = (b: BidState): number | null => nextBid(b.value);

export function legalBidActions(b: BidState): BidAction[] {
  if (b.stage === 'done') return [];
  if (b.stage === 'fore-alone') return [{ type: 'bid', value: 18 }, { type: 'pass' }];
  if (b.turn === b.listener) return [{ type: 'hold' }, { type: 'pass' }];
  const min = minimumCall(b);
  return min === null ? [{ type: 'pass' }] : [{ type: 'bid', value: min }, { type: 'pass' }];
}

export function applyBid(b: BidState, a: BidAction, dealer: Seat): BidState {
  if (b.stage === 'done') throw new Error('The auction is over.');
  const seat = b.turn;
  const log = (kind: BidEvent['kind'], value: number): BidEvent[] => [...b.history, { seat, kind, value }];

  if (b.stage === 'fore-alone') {
    if (a.type === 'pass') return { ...b, stage: 'done', history: log('pass', 0), winner: null };
    if (a.type !== 'bid' || a.value !== 18) throw new Error('Forehand plays for 18 or passes.');
    return { ...b, stage: 'done', value: 18, history: log('bid', 18), winner: seat };
  }

  if (seat === b.caller) {
    if (a.type === 'bid') {
      if (!BIDS.includes(a.value) || a.value <= b.value)
        throw new Error(`${a.value} is not a legal call here.`);
      return { ...b, value: a.value, turn: b.listener, history: log('bid', a.value) };
    }
    if (a.type === 'pass') return endDuel(b, b.listener, log('pass', b.value), dealer);
    throw new Error('The caller says a number or passes.');
  }
  if (a.type === 'hold') return { ...b, turn: b.caller, history: log('hold', b.value) };
  if (a.type === 'pass') return endDuel(b, b.caller, log('pass', b.value), dealer);
  throw new Error('The listener says yes or passes.');
}

function endDuel(b: BidState, survivor: Seat, history: BidEvent[], dealer: Seat): BidState {
  if (b.stage === 'middle-vs-fore') {
    const caller = rearhand(dealer);
    return { ...b, stage: 'rear-vs-survivor', caller, listener: survivor, turn: caller, history };
  }
  if (b.value === 0) {
    // Nobody has said a number: forehand decides alone.
    return { ...b, stage: 'fore-alone', listener: survivor, turn: survivor, history };
  }
  return { ...b, stage: 'done', history, winner: survivor };
}

/** Highest number a seat has committed to (said or held). 0 if it passed at once. */
export const highestBidOf = (b: BidState, seat: Seat): number =>
  b.history.reduce((m, e) => (e.seat === seat && e.kind !== 'pass' ? Math.max(m, e.value) : m), 0);

/** How the numbers are spoken at the table: the tens are usually dropped, and 22 is "zwo", not "zwei". */
const SPOKEN: Record<number, string> = {
  18: 'achtzehn',
  20: 'zwanzig',
  22: 'zwo',
  23: 'null',
  24: 'vier',
  27: 'sieben',
  30: 'dreißig',
  33: 'drei',
  35: 'fünf',
  36: 'sechs',
  40: 'vierzig',
  44: 'vier',
  45: 'fünf',
  46: 'sechs',
  48: 'acht',
  50: 'fünfzig',
  54: 'vier',
  55: 'fünf',
  59: 'neun',
  60: 'sechzig',
};
const ONES = ['', 'ein', 'zwei', 'drei', 'vier', 'fünf', 'sechs', 'sieben', 'acht', 'neun'];
const TENS = [
  '',
  'zehn',
  'zwanzig',
  'dreißig',
  'vierzig',
  'fünfzig',
  'sechzig',
  'siebzig',
  'achtzig',
  'neunzig',
];

/** The full German number word, 1..299. */
export function germanNumber(n: number): string {
  if (n >= 100) {
    const h = Math.floor(n / 100);
    const rest = n % 100;
    return `${h === 1 ? 'ein' : ONES[h]}hundert${rest ? germanNumber(rest) : ''}`;
  }
  const teens: Record<number, string> = {
    1: 'eins',
    10: 'zehn',
    11: 'elf',
    12: 'zwölf',
    16: 'sechzehn',
    17: 'siebzehn',
  };
  if (teens[n]) return teens[n];
  if (n < 10) return ONES[n]!;
  if (n < 20) return `${ONES[n - 10]}zehn`;
  const t = Math.floor(n / 10);
  const o = n % 10;
  return o ? `${ONES[o]}und${TENS[t]}` : TENS[t]!;
}

/** Table shorthand for a bid, falling back to the full number word. */
export const spokenBid = (value: number): string => SPOKEN[value] ?? germanNumber(value);
