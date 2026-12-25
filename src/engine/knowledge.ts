/**
 * What an attentive player can know from their own seat: which cards are still out, who has shown
 * out of what, how the points stand. The tracker, the memory drills, the coach and the computer
 * players all read the table through this one function, so none of them can peek.
 */
import { nextSeat, type Seat } from './bidding.ts';
import { type Card, DECK, isFull, sumPoints } from './cards.ts';
import type { View } from './game.ts';
import { type Game, GRAND, type Lead, leadOf, NULL, RAMSCH, TRUMP, winningIndex } from './rules.ts';

export interface Knowledge {
  game: Game;
  /** Cards this player cannot place: neither in their own hand, nor played, nor in a skat they know. */
  unseen: Card[];
  /** voids[seat] is a bit set over Lead: bit 0..3 = suits, bit 4 = trump. A set bit means "has none left". */
  voids: [number, number, number];
  /** Cards each seat still holds. */
  cardsLeft: [number, number, number];
  /** Unseen trumps, strongest first is not guaranteed; use `strength` to sort. */
  trumpsOut: Card[];
  /** Unseen side-suit cards per suit (empty for the trump suit). */
  suitOut: [Card[], Card[], Card[], Card[]];
  /** Unseen aces and tens. */
  fullsOut: Card[];
  /** Card points in tricks so far. In a Ramsch there are no sides, so only `points` means something there. */
  declarerPoints: number;
  defenderPoints: number;
  /** Card points each seat has taken in tricks. */
  points: [number, number, number];
  /** Card points in the skat if this player knows it, otherwise null. */
  skatPoints: number | null;
  /** Completed tricks. */
  tricksPlayed: number;
  /** For the trick in progress: seat currently winning it, or null. */
  winning: Seat | null;
  /** Players still to act after this player in the current trick. */
  playersAfter: Seat[];
}

export const isVoid = (k: Knowledge, seat: Seat, lead: Lead): boolean => ((k.voids[seat] >> lead) & 1) === 1;

/**
 * What a player has shown to be out of, as one would say it: trumps first, the trump suit only as trumps, and no trumps in a
 * Null.
 */
export const shownVoids = (k: Knowledge, seat: Seat): Lead[] =>
  ([TRUMP, 3, 2, 1, 0] as const).filter(
    (l) => isVoid(k, seat, l) && !(k.game < GRAND && l === k.game) && !(l === TRUMP && k.game === NULL),
  );

const SEATS: readonly Seat[] = [0, 1, 2];

/** What the cards on the table have shown: who has played how many, and who could not follow. Adds to `k`. */
function watch(
  k: Pick<Knowledge, 'game' | 'voids' | 'cardsLeft'>,
  leader: Seat,
  cards: readonly Card[],
): void {
  if (cards.length === 0) return;
  const lead = leadOf(cards[0]!, k.game);
  cards.forEach((c, i) => {
    const seat = ((leader + i) % 3) as Seat;
    k.cardsLeft[seat]--;
    if (leadOf(c, k.game) !== lead) k.voids[seat] |= 1 << lead;
  });
}

/** The cards this player can place, wherever they are. */
const placed = (v: View): Set<Card> =>
  new Set([
    ...v.hand,
    ...v.tricks.flatMap((t) => t.cards),
    ...v.trick,
    ...(v.skat ?? []),
    ...(v.declarer === null ? [] : (v.open ?? [])),
  ]);

/** Unseen cards by what they are led as: suits 0 to 3, then trumps. */
function byLead(cards: readonly Card[], game: Game): [Card[], Card[], Card[], Card[], Card[]] {
  const out: [Card[], Card[], Card[], Card[], Card[]] = [[], [], [], [], []];
  for (const c of cards) out[leadOf(c, game)].push(c);
  return out;
}

/** The suits, and trumps, of which there is none among these cards, as a bit set like `voids`. */
function missing(cards: readonly Card[], game: Game): number {
  let held = 0;
  for (const c of cards) held |= 1 << leadOf(c, game);
  return ~held & 0b11111;
}

/** Players still to act after this one, in order. */
function behind(v: View): Seat[] {
  const next = nextSeat(v.seat);
  return [next, nextSeat(next)].slice(0, Math.max(0, 2 - v.trick.length));
}

export function knowledge(v: View): Knowledge {
  const game = v.contract?.game ?? NULL;
  const voids: Knowledge['voids'] = [0, 0, 0];
  const cardsLeft: Knowledge['cardsLeft'] = [10, 10, 10];
  const points: Knowledge['points'] = [0, 0, 0];
  for (const t of v.tricks) {
    watch({ game, voids, cardsLeft }, t.leader, t.cards);
    points[t.winner] += t.points;
  }
  watch({ game, voids, cardsLeft }, v.leader, v.trick);

  const seen = placed(v);
  const unseen = DECK.filter((c) => !seen.has(c));
  const allPlaced = missing(unseen, game);
  for (const s of SEATS) {
    const inSight = s === v.seat ? v.hand : s === v.declarer ? v.open : null;
    // A hidden hand consists of unseen cards. Where none of these is left, that hand has none either.
    voids[s] |= inSight ? missing(inSight, game) : allPlaced;
  }

  const declarerPoints = v.declarer === null ? 0 : points[v.declarer];
  const [diamonds, hearts, spades, clubs, trumpsOut] = byLead(unseen, game);
  return {
    game,
    unseen,
    voids,
    cardsLeft,
    trumpsOut,
    suitOut: [diamonds, hearts, spades, clubs],
    fullsOut: unseen.filter(isFull),
    declarerPoints,
    defenderPoints: points[0] + points[1] + points[2] - declarerPoints,
    points,
    skatPoints: v.skat ? sumPoints(v.skat) : null,
    tricksPlayed: v.tricks.length,
    winning: v.trick.length ? (((v.leader + winningIndex(v.trick, game)) % 3) as Seat) : null,
    playersAfter: behind(v),
  };
}

/** Points the acting side already has for certain, as that player would count them. In a Ramsch everybody is a side. */
export function mySideHas(v: View, k: Knowledge): number {
  if (k.game === RAMSCH) return k.points[v.seat];
  return v.seat === v.declarer ? k.declarerPoints + (k.skatPoints ?? 0) : k.defenderPoints;
}
