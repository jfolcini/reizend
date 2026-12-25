/**
 * Real deals for the exercises: the auction, the discard and the tricks are played by the rule-of-thumb player.
 * Seat 0 is always the learner, 1 sits to the left, 2 to the right.
 */
import { bidAction, simpleBid, simpleDeclare, simplePlay } from '../../../ai/simple.ts';
import {
  apply,
  type Card,
  type Deal,
  type GameState,
  newGame,
  type Seat,
  toAct,
  viewOf,
} from '../../../engine/index.ts';
import type { Random } from './common.ts';

/** Bids a deal to the end. */
export function bidOut(start: GameState): GameState {
  const limits: (number | undefined)[] = [];
  let g = start;
  while (g.phase === 'bidding') {
    const seat = toAct(g)!;
    const v = viewOf(g, seat);
    limits[seat] ??= simpleBid(v).limit;
    g = apply(g, bidAction(v, limits[seat]));
  }
  return g;
}

/** The same if somebody gets the game. Null if everybody passed. */
export function auction(start: GameState): GameState | null {
  const g = bidOut(start);
  return g.phase === 'skat' ? g : null;
}

/** The winner of the auction picks up the skat; the twelve cards are in hand. */
export const pickUp = (g: GameState): GameState => apply(g, { type: 'pickup' });

/** Puts two cards away and names the game. */
export function declare(g: GameState): GameState {
  const best = simpleDeclare(viewOf(g, g.declarer!))[0]!;
  return apply(g, { type: 'declare', contract: best.contract, discard: best.discard! });
}

/** The same deal with everybody moved `by` places round the table. Works from the auction to the last trick. */
export function turned(g: GameState, by: number): GameState {
  if (by % 3 === 0) return g;
  const to = (s: Seat): Seat => ((s + by) % 3) as Seat;
  const around = (hands: Deal['hands']): Deal['hands'] =>
    [0, 1, 2].map((s) => [...hands[((s - by + 3) % 3) as Seat]]) as Deal['hands'];
  const b = g.bidding;
  return {
    ...g,
    dealer: to(g.dealer),
    dealt: { hands: around(g.dealt.hands), skat: g.dealt.skat },
    hands: around(g.hands),
    bidding: {
      ...b,
      caller: to(b.caller),
      listener: to(b.listener),
      turn: to(b.turn),
      history: b.history.map((e) => ({ ...e, seat: to(e.seat) })),
      winner: b.winner === null ? null : to(b.winner),
    },
    declarer: g.declarer === null ? null : to(g.declarer),
    leader: to(g.leader),
    tricks: g.tricks.map((t) => ({ ...t, leader: to(t.leader), winner: to(t.winner) })),
  };
}

export interface Wanted {
  /** Seats the declarer may sit in. */
  declarer: readonly Seat[];
  /** If given, this seat must be the dealer. */
  dealer?: Seat;
}

/**
 * The next deal in which somebody bids, with the declarer in one of the wanted seats; the skat has not been
 * picked up yet. If the dealer is fixed, deals are thrown away until it fits; otherwise the table is turned.
 */
export function nextAuction(r: Random, w: Wanted): GameState {
  for (;;) {
    const seed = Math.floor(r() * 2 ** 31);
    const dealer = w.dealer ?? (Math.floor(r() * 3) as Seat);
    const g = auction(newGame(seed, dealer));
    if (!g) continue;
    if (w.dealer !== undefined) {
      if (w.declarer.includes(g.declarer!)) return g;
      continue;
    }
    const at = w.declarer[Math.floor(r() * w.declarer.length)]!;
    return turned(g, (at - g.declarer! + 3) % 3);
  }
}

export const nextDeal = (r: Random, w: Wanted): GameState => declare(pickUp(nextAuction(r, w)));

/** One card further. */
export const playCard = (g: GameState): GameState =>
  apply(g, { type: 'play', card: simplePlay(viewOf(g, toAct(g)!)).options[0]!.card });

/** The state after 0, 1, 2 … `n` complete tricks. Shorter if the game ends before that. */
export function playTricks(start: GameState, n: number): GameState[] {
  const states = [start];
  let g = start;
  while (g.phase === 'play' && g.tricks.length < n) {
    g = playCard(g);
    if (g.trick.length === 0) states.push(g);
  }
  return states;
}

/** Card of each seat in a trick, for display. */
export function bySeat(leader: Seat, cards: readonly Card[]): [Card | null, Card | null, Card | null] {
  const out: [Card | null, Card | null, Card | null] = [null, null, null];
  cards.forEach((c, i) => {
    out[(leader + i) % 3] = c;
  });
  return out;
}
