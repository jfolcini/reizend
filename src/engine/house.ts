/**
 * House rules. The International Skat Order knows neither Kontra nor Ramsch, but few tables in a pub do without them.
 *
 * Kontra: a defender doubles the game before playing a first card, and the declarer may double once more ("Re").
 * Ramsch: everybody has passed, so everybody plays alone, only the jacks are trumps, and the most card points lose.
 */
import { type BidState, forehand, type Seat } from './bidding.ts';
import { type Card, isJack, sumPoints } from './cards.ts';
import type { Phase, Trick } from './game.ts';
import { type Contract, nextBid } from './value.ts';

export interface HouseRules {
  /** Nobody may double, only defenders who did not refuse 18 with their first word, or every defender. */
  kontra: 'off' | 'bidders' | 'anyone';
  /**
   * What happens when everybody passes: the cards are thrown in ("eingepasst"), a Ramsch is played with the skat face down
   * ("plain"), or everybody may first exchange two cards with the skat ("push", Schieberamsch).
   */
  ramsch: 'off' | 'plain' | 'push';
}

export const OFFICIAL_RULES: HouseRules = { kontra: 'off', ramsch: 'off' };
export const PUB_RULES: HouseRules = { kontra: 'bidders', ramsch: 'plain' };

export interface Kontra {
  by: Seat;
  re: boolean;
  /** Cards the declarer held when Kontra was said. Re has to come before the next one is played. */
  left: number;
}

/** How often the game counts: 1, 2 with Kontra, 4 with Kontra and Re. */
export const kontraFactor = (k: Kontra | null): 1 | 2 | 4 => (k ? (k.re ? 4 : 2) : 1);

/** What decides who may double, as one player sees it. A `View` has all of it. */
export interface DoublingView {
  seat: Seat;
  dealer: Seat;
  phase: Phase;
  hand: readonly Card[];
  bidding: BidState;
  declarer: Seat | null;
  contract: Contract | null;
  rules: HouseRules;
  kontra: Kontra | null;
}

/** The number a player refused with the very first word. Null for everybody who has said or held a number. */
export function refusedAtOnce(b: BidState, seat: Seat, dealer: Seat): number | null {
  const first = b.history.find((e) => e.seat === seat);
  if (first?.kind !== 'pass') return null;
  // Forehand answers the number that was said; the others would have had to say the next one.
  return seat === forehand(dealer) ? first.value || 18 : nextBid(first.value);
}

/** Why this player may not say Kontra now, or null. */
export function whyNotKontra(v: DoublingView): string | null {
  if (v.rules.kontra === 'off') return 'Kontra is not played at this table.';
  if (v.phase !== 'play' || v.declarer === null || !v.contract) return 'There is no game to double.';
  if (v.seat === v.declarer) return 'Only the defenders can say Kontra.';
  if (v.kontra) return 'Kontra has already been said.';
  if (v.hand.length < 10) return 'Too late: Kontra has to come before your first card.';
  if (v.contract.ouvert) return 'The cards are on the table, so nobody doubles any more.';
  if (v.rules.kontra === 'bidders' && refusedAtOnce(v.bidding, v.seat, v.dealer) === 18)
    return 'You passed at 18. At this table that rules out a Kontra.';
  return null;
}

/** Why this player may not answer with Re now, or null. */
export function whyNotRe(v: DoublingView): string | null {
  if (!v.kontra) return 'Re is the answer to a Kontra, and nobody has said one.';
  if (v.seat !== v.declarer) return 'Only the declarer can answer with Re.';
  if (v.kontra.re) return 'Re has already been said.';
  if (v.phase !== 'play' || v.hand.length !== v.kontra.left)
    return 'Too late: Re has to come before your next card.';
  return null;
}

type Triple = [number, number, number];
export type Pair = [Card, Card];

/** The course of a Ramsch. */
export interface Ramsch {
  /** Who may exchange cards with the skat now; null as soon as the first card can be played. */
  turn: Seat | null;
  /** Players who passed the skat on without looking at it. Each of them doubles the deal. */
  shoved: Seat[];
  /** The two cards each player has passed on after looking. */
  passed: [Pair | null, Pair | null, Pair | null];
  result: RamschResult | null;
}

export const newRamsch = (turn: Seat | null): Ramsch => ({
  turn,
  shoved: [],
  passed: [null, null, null],
  result: null,
});

/** Jacks stay where they are: the two cards passed on have to be plain ones. Returns the reason if they are not. */
export function whyNotPush(hand: readonly Card[], cards: readonly Card[]): string | null {
  if (cards.length !== 2 || cards[0] === cards[1]) return 'Pass on exactly two cards.';
  if (!cards.every((c) => hand.includes(c))) return 'You can only pass on cards you hold.';
  if (cards.some(isJack)) return 'Jacks may not be passed on.';
  return null;
}

export interface RamschResult {
  /** Card points of each player. The skat belongs to whoever took the last trick. */
  points: Triple;
  tricks: Triple;
  /** Whoever has the most points pays: one player, or two who are level. Empty after a march and when all three are level. */
  losers: Seat[];
  /** Players without a single trick ("Jungfrau"). */
  virgins: Seat[];
  /** The player who took all ten tricks ("Durchmarsch") and is paid for it. */
  march: Seat | null;
  /** Doubled for every player who shoved the skat, and once more if one player took no trick. */
  factor: number;
  /** What goes on the sheet: minus the own points for the loser, plus 120 for a march, both times the factor. */
  scores: Triple;
}

/** Card points and tricks per seat. */
export function seatTally(tricks: readonly Trick[]): { points: Triple; tricks: Triple } {
  const points: Triple = [0, 0, 0];
  const count: Triple = [0, 0, 0];
  for (const t of tricks) {
    points[t.winner] += t.points;
    count[t.winner]++;
  }
  return { points, tricks: count };
}

const SEATS: readonly Seat[] = [0, 1, 2];

export function settleRamsch(tricks: readonly Trick[], skat: readonly Card[], shoved: number): RamschResult {
  const { points, tricks: count } = seatTally(tricks);
  const last = tricks.at(-1);
  if (last) points[last.winner] += sumPoints(skat);
  const virgins = SEATS.filter((s) => count[s] === 0);
  const march = SEATS.find((s) => count[s] === tricks.length) ?? null;
  const factor = 2 ** (shoved + (virgins.length === 1 ? 1 : 0));
  const most = Math.max(...points);
  const highest = SEATS.filter((s) => points[s] === most);
  const losers = march !== null || highest.length === 3 ? [] : highest;
  const scores = SEATS.map((s) =>
    s === march ? 120 * factor : losers.includes(s) ? -points[s] * factor : 0,
  ) as Triple;
  return { points, tricks: count, losers, virgins, march, factor, scores };
}
