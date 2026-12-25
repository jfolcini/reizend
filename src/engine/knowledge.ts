/**
 * What an attentive player can know from their own seat: which cards are still out, who has shown
 * out of what, how the points stand. The tracker, the memory drills, the coach and the computer
 * players all read the table through this one function, so none of them can peek.
 */
import { nextSeat, type Seat } from './bidding.ts';
import { type Card, DECK, isFull, sumPoints } from './cards.ts';
import type { View } from './game.ts';
import { type Game, type Lead, leadOf, NULL, RAMSCH, TRUMP, winningIndex } from './rules.ts';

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

export function knowledge(v: View): Knowledge {
  const game = v.contract?.game ?? NULL;
  const seen = new Set<Card>(v.hand);
  const voids: [number, number, number] = [0, 0, 0];
  const cardsLeft: [number, number, number] = [10, 10, 10];
  const points: [number, number, number] = [0, 0, 0];

  const scan = (leader: Seat, cards: readonly Card[]): void => {
    const lead = cards.length ? leadOf(cards[0]!, game) : null;
    cards.forEach((c, i) => {
      const seat = ((leader + i) % 3) as Seat;
      seen.add(c);
      cardsLeft[seat]--;
      if (i > 0 && lead !== null && leadOf(c, game) !== lead) voids[seat] |= 1 << lead;
    });
  };
  for (const t of v.tricks) {
    scan(t.leader, t.cards);
    points[t.winner] += t.points;
  }
  const declarerPoints = v.declarer === null ? 0 : points[v.declarer];
  const defenderPoints = points[0] + points[1] + points[2] - declarerPoints;
  scan(v.leader, v.trick);
  if (v.skat) for (const c of v.skat) seen.add(c);
  if (v.open && v.declarer !== null) for (const c of v.open) seen.add(c);

  const unseen = DECK.filter((c) => !seen.has(c));
  const suitOut: [Card[], Card[], Card[], Card[]] = [[], [], [], []];
  const trumpsOut: Card[] = [];
  for (const c of unseen) {
    const lead = leadOf(c, game);
    if (lead === TRUMP) trumpsOut.push(c);
    else suitOut[lead as 0 | 1 | 2 | 3].push(c);
  }

  for (const s of [0, 1, 2] as Seat[]) {
    const inSight = s === v.seat ? v.hand : s === v.declarer ? v.open : null;
    if (inSight) {
      for (let lead = 0; lead <= 4; lead++)
        if (!inSight.some((c) => leadOf(c, game) === lead)) voids[s] |= 1 << lead;
    } else {
      // If every trump (or suit) still out cannot be in a hand, that hand is void too.
      if (trumpsOut.length === 0) voids[s] |= 1 << TRUMP;
      for (let suit = 0; suit < 4; suit++) if (suitOut[suit]!.length === 0) voids[s] |= 1 << suit;
    }
  }

  const playersAfter: Seat[] = [];
  let s = v.seat;
  for (let i = v.trick.length + 1; i < 3; i++) {
    s = nextSeat(s);
    playersAfter.push(s);
  }

  return {
    game,
    unseen,
    voids,
    cardsLeft,
    trumpsOut,
    suitOut,
    fullsOut: unseen.filter(isFull),
    declarerPoints,
    defenderPoints,
    points,
    skatPoints: v.skat ? sumPoints(v.skat) : null,
    tricksPlayed: v.tricks.length,
    winning: v.trick.length ? (((v.leader + winningIndex(v.trick, game)) % 3) as Seat) : null,
    playersAfter,
  };
}

/** Points the acting side already has for certain, as that player would count them. In a Ramsch everybody is a side. */
export function mySideHas(v: View, k: Knowledge): number {
  if (k.game === RAMSCH) return k.points[v.seat];
  return v.seat === v.declarer ? k.declarerPoints + (k.skatPoints ?? 0) : k.defenderPoints;
}
