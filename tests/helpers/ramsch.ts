/** Ramsch deals for the tests of the computer players. */
import { simpleRamsch } from '../../src/ai/ramsch.ts';
import * as T from '../../src/ai/ramschTable.ts';
import {
  apply,
  type Card,
  DECK,
  deal,
  type GameState,
  legalCards,
  newGame,
  parseCards,
  RAMSCH,
  rng,
  type Seat,
  seatTally,
  shuffled,
  sumPoints,
  toAct,
  toMask,
  viewOf,
} from '../../src/engine/index.ts';

export const SEATS: readonly Seat[] = [0, 1, 2];

/** Everybody passes. */
function passed(g: GameState): GameState {
  let h = g;
  while (h.phase === 'bidding') h = apply(h, { type: 'pass' });
  return h;
}

/** A random deal that nobody wants to play, whatever the cards. */
export function ramschDeal(seed: number, kind: 'plain' | 'push' = 'plain'): GameState {
  const dealer = (seed % 3) as Seat;
  return passed(newGame(seed, dealer, deal(seed, dealer), { kontra: 'off', ramsch: kind }));
}

/** Seat 0 leads (seat 2 has dealt) and holds `mine`. What is not given to the others or the skat is dealt at random. */
export function ramschWith(o: {
  mine: string;
  left?: string;
  right?: string;
  skat?: string;
  seed?: number;
  kind?: 'plain' | 'push';
}): GameState {
  const given = [o.mine, o.left ?? '', o.right ?? '', o.skat ?? ''].map((x) => parseCards(x));
  const rest = shuffled(
    DECK.filter((c) => !given.flat().includes(c)),
    rng(o.seed ?? 1),
  );
  const [mine, left, right, skat] = given.map((some, i) => [
    ...some,
    ...rest.splice(0, (i < 3 ? 10 : 2) - some.length),
  ]);
  const [a, b] = skat ?? [];
  if (!mine || !left || !right || a === undefined || b === undefined)
    throw new Error('Every seat needs cards.');
  const cards = { hands: [mine, left, right] as [Card[], Card[], Card[]], skat: [a, b] as [Card, Card] };
  return passed(newGame(0, 2, cards, { kontra: 'off', ramsch: o.kind ?? 'plain' }));
}

export const playCard = (g: GameState, card: Card): GameState => apply(g, { type: 'play', card });

/**
 * Plays until the player to move holds only `left` cards. Half of the cards are what a beginner would play, the rest are any legal ones:
 * random play alone leads to endings in which everything has been decided long ago.
 */
export function playedDown(start: GameState, left: number, random: () => number): GameState {
  let g = start;
  for (;;) {
    const seat = toAct(g);
    if (seat === null || g.hands[seat].length <= left) return g;
    const cards = legalCards(g.hands[seat], g.trick, RAMSCH);
    const any = cards[Math.floor(random() * cards.length)]!;
    g = playCard(g, random() < 0.5 ? any : simpleRamsch(viewOf(g, seat)).options[0]!.card);
  }
}

/** Puts a deal on the bare table of the simulation. */
export function layOut(
  g: GameState,
  hands: GameState['hands'] = g.hands,
  skat: readonly Card[] = g.skat,
): void {
  const tally = seatTally(g.tricks);
  for (const s of SEATS) {
    T.hands[s] = toMask(hands[s]);
    T.points[s] = tally.points[s];
    T.tricks[s] = tally.tricks[s];
  }
  T.at[T.LEADER] = g.leader;
  T.at[T.PLACE] = g.trick.length;
  T.at[T.FIRST] = g.trick[0] ?? 0;
  T.at[T.SECOND] = g.trick[1] ?? 0;
  T.at[T.LEFT] = toMask([...hands.flat(), ...skat]);
  T.at[T.SKAT] = sumPoints(skat);
}
