/**
 * Before a Schieberamsch: look at the skat or hand it on unseen, and which two cards go after a look. Every pair is tried in
 * many imagined deals. The players behind exchange cards by a table (ramschTaste.ts), then the fast player finishes the deal.
 */
import {
  type Card,
  forehand,
  isJack,
  JACK_MASK,
  nextSeat,
  type Pair,
  rng,
  type Seat,
  toMask,
  type View,
} from '../engine/index.ts';
import { maskPoints } from './layouts.ts';
import { finish, type Patience, seedOf } from './play.ts';
import type { RamschSettings } from './ramschPlay.ts';
import { playOut } from './ramschPolicy.ts';
import { RamschSum } from './ramschSum.ts';
import * as T from './ramschTable.ts';
import { HANDED_ON, LEFT_BEHIND } from './ramschTaste.ts';
import type { PushAdvice } from './types.ts';

const SEATS: readonly Seat[] = [0, 1, 2];

/**
 * What it is worth to hand on these two cards, in points: the suits left behind, and what the cards do to the next player. Only
 * differences between pairs of the same hand mean anything.
 */
export function pairValue(twelve: number, a: Card, b: Card, dealer: boolean): number {
  const gift = HANDED_ON[dealer ? 1 : 0]!;
  const suit = (c: Card): number => (twelve >>> (c & 24)) & 127;
  const without = (cards: number, c: Card): number => cards & ~(1 << (c & 7));
  const passed = gift[a & 7]! + gift[b & 7]!;
  if (a >> 3 === b >> 3)
    return passed + LEFT_BEHIND[without(without(suit(a), a), b)]! - LEFT_BEHIND[suit(a)]!;
  return (
    passed +
    LEFT_BEHIND[without(suit(a), a)]! -
    LEFT_BEHIND[suit(a)]! +
    LEFT_BEHIND[without(suit(b), b)]! -
    LEFT_BEHIND[suit(b)]!
  );
}

/** The two cards somebody hands on after a short look. */
export function quickPush(twelve: number, dealer: boolean): number {
  let best = -1e9;
  let pair = 0;
  for (let x = twelve & ~JACK_MASK; x; x &= x - 1) {
    const a = T.lowest(x);
    for (let y = x & (x - 1); y; y &= y - 1) {
      const b = T.lowest(y);
      const v = pairValue(twelve, a, b, dealer);
      if (v > best) {
        best = v;
        pair = (1 << a) | (1 << b);
      }
    }
  }
  return pair;
}

/** The short look counts as much as this many layouts played out. */
const QUICK_LOOK = 25;
/**
 * Before looking, "look" is judged with a quick choice of the pair. The careful choice made later brings this much more: in
 * forehand 8 points, further down the line about 2, because fewer others touch the skat again (390 hands).
 */
const CAREFUL = { first: 8, later: 2 };

interface Exchange {
  hands: Int32Array;
  skat: number;
}

/** The players after `seat` exchange cards with the skat in turn. */
function passOn(e: Exchange, seat: Seat, dealer: Seat): void {
  for (let s = seat; s !== dealer; ) {
    s = nextSeat(s);
    const twelve = e.hands[s]! | e.skat;
    e.skat = quickPush(twelve, s === dealer);
    e.hands[s] = twelve & ~e.skat;
  }
}

/** Plays the deal out from the first card and books the result. */
function deal(e: Exchange, v: View, sum: RamschSum, i: number, share: number): void {
  for (const s of SEATS) {
    T.hands[s] = e.hands[s]!;
    T.points[s] = 0;
    T.tricks[s] = 0;
  }
  T.at.fill(0);
  T.at[T.LEADER] = forehand(v.dealer);
  T.at[T.LEFT] = e.hands[0]! | e.hands[1]! | e.hands[2]! | e.skat;
  T.at[T.SKAT] = maskPoints(e.skat);
  sum.add(i, playOut(), v.seat, share);
}

/** What to do with the skat. Before looking: look or shove. Afterwards: every pair that may be handed on, best first. */
export function* pushSteps(
  v: View,
  settings: RamschSettings,
  random: () => number = rng(seedOf(v)),
  patience?: Patience,
): Generator<void, PushAdvice> {
  const mine = toMask(v.hand);
  const looked = v.hand.length > 10;
  const plain = v.hand.filter((c) => !isJack(c));
  const pairs: Pair[] = looked ? plain.flatMap((a, i) => plain.slice(i + 1).map((b): Pair => [a, b])) : [];
  const next = nextSeat(v.seat);
  const last = nextSeat(next);
  const unseen = Array.from({ length: 32 }, (_, c) => c).filter((c) => !((mine >>> c) & 1));
  const sum = new RamschSum(Math.max(2, pairs.length));
  const e: Exchange = { hands: new Int32Array(3), skat: 0 };
  const start = performance.now();
  for (let n = 0; n < settings.layouts; n++) {
    if (n >= settings.atLeast && (patience?.hurry || performance.now() - start >= settings.budget)) break;
    for (let x = unseen.length - 1; x > 0; x--) {
      const y = Math.floor(random() * (x + 1));
      [unseen[x], unseen[y]] = [unseen[y]!, unseen[x]!];
    }
    const a = toMask(unseen.slice(0, 10));
    const b = toMask(unseen.slice(10, 20));
    const skat = toMask(unseen.slice(20));
    const lay = (hand: number, away: number): void => {
      e.hands[v.seat] = hand;
      e.hands[next] = a;
      e.hands[last] = b;
      e.skat = away;
      passOn(e, v.seat, v.dealer);
    };
    if (looked)
      pairs.forEach((pair, i) => {
        const away = toMask(pair);
        lay(mine & ~away, away);
        deal(e, v, sum, i, 1);
      });
    else {
      const away = quickPush(mine | skat, v.seat === v.dealer);
      lay((mine | skat) & ~away, away);
      deal(e, v, sum, 0, 1);
      lay(mine, skat);
      // Whoever does not look doubles the deal.
      deal(e, v, sum, 1, 2);
    }
    sum.share++;
    yield;
  }
  const total = sum.share || 1;
  if (!looked) {
    const careful = v.seat === forehand(v.dealer) ? CAREFUL.first : CAREFUL.later;
    return { look: sum.value[0]! / total + careful >= sum.value[1]! / total, options: [] };
  }
  const factor = 2 ** v.shoved.length;
  const quick = pairs.map(([a, b]) => pairValue(mine, a, b, v.seat === v.dealer));
  const rating = pairs.map((_, i) => sum.value[i]! + QUICK_LOOK * quick[i]!);
  const order = pairs.map((_, i) => i).sort((x, y) => rating[y]! - rating[x]!);
  return {
    look: true,
    options: order.map((i) => ({
      cards: pairs[i]!,
      win: 1 - sum.pays[i]! / total,
      expected: (factor * sum.own[i]!) / total,
    })),
  };
}
export const advisePush = (v: View, settings: RamschSettings, random?: () => number): PushAdvice =>
  finish(pushSteps(v, settings, random));
