/**
 * What one defender's ten cards and the auction say about a game. Club players look at their trumps before they say Kontra, and they are
 * right: fitted on simulated games, the holding tells more about the result than counting imagined deals with open cards does. Against a
 * Grand the auction tells almost as much: one that was to be had for 18 meets no resistance.
 *
 * `defenseLogit` is the log-odds that the declarer wins, given what this defender holds and has heard. It decides about
 * Kontra (kontra.ts), and once somebody has said Kontra it tells everybody else what cards to expect there (layouts.ts).
 */
import { type Game, GRAND, highestBidOf, NULL, type Seat, type View } from '../engine/index.ts';
import { DEFENSE } from './defenseWeights.ts';

const bits = (mask: number): number => {
  let n = 0;
  for (let m = mask; m; m &= m - 1) n++;
  return n;
};
const JACKS = 0x80808080;
const ACES = 0x40404040;
const TENS = 0x20202020;
/** Sevens and eights. */
const LOW = 0x03030303;

/** Side suits without a card. */
function voids(plain: number, trump: number): number {
  let n = 0;
  for (let s = 0; s < 4; s++) if (s !== trump && ((plain >>> (8 * s)) & 127) === 0) n++;
  return n;
}

/** What top trumps and side aces add in a suit game, by the number of trumps. */
function extras(trumps: number, tops: number, aces: number): number {
  const w = DEFENSE.suit;
  if (trumps <= 1) return w.acesFew * (aces - 1);
  if (trumps === 2) return w.acesMid * (aces - 1);
  if (trumps === 3) return w.topsThree * (tops - 1.5) + w.acesMid * (aces - 1);
  return trumps === 4 ? w.topsFour * (tops - 2) + w.acesFour * (aces - 1) : 0;
}

/** What a defender has heard by the time the game is named. */
export interface Heard {
  /** The highest number the partner has said or held, 0 if none. */
  partner: number;
  /** The number the game is played for. */
  bid: number;
}

/** The auction as the defender in this seat has heard it. */
export function heardBy(v: Pick<View, 'bidding' | 'bid'>, seat: Seat, declarer: Seat): Heard {
  const partner = SEATS.find((s) => s !== seat && s !== declarer);
  return { partner: partner === undefined ? 0 : highestBidOf(v.bidding, partner), bid: v.bid };
}
const SEATS: readonly Seat[] = [0, 1, 2];

/** Numbers fall into five steps: nothing, 18, up to 24, up to 46, and from 48, where somebody has a Grand in mind. */
const step = (n: number): number => (n < 18 ? 0 : n < 20 ? 1 : n < 27 ? 2 : n < 48 ? 3 : 4);

/** Jacks that win a trick by themselves, if one of two or more does: clubs, or spades with hearts behind it. */
const sureJack = (ten: number): boolean => ten >>> 31 === 1 || (ten & 0x808000) === 0x808000;

function grandLogit(ten: number): number {
  const w = DEFENSE.grand;
  const jacks = bits(ten & JACKS);
  const plain = ten & ~JACKS;
  const aces = bits(plain & ACES);
  return (
    w.jacks[jacks]! +
    (jacks >= 2 ? w.acesWithTwo : w.aces) * (aces - 1) +
    (jacks >= 2 && aces >= 2 && sureJack(ten) ? w.trickAndAces : 0) +
    w.jackOfClubs * (ten >>> 31) +
    w.tens * bits(plain & TENS) +
    w.voids * voids(plain, -1)
  );
}

function suitLogit(ten: number, game: Game): number {
  const w = DEFENSE.suit;
  const jacks = bits(ten & JACKS);
  const plain = ten & ~JACKS;
  const own = plain & (0x7f << (8 * game));
  const trumps = jacks + bits(own);
  // The four jacks, the ace and the ten.
  const tops = jacks + bits(own & (ACES | TENS));
  return (
    w.trumps[Math.min(5, trumps)]! +
    extras(trumps, tops, bits(plain & ~own & ACES)) +
    w.voids * voids(plain, game) +
    w.tens * bits(plain & ~own & TENS)
  );
}

function defenseLogit(ten: number, game: Game, heard: Heard): number {
  if (game === NULL) return DEFENSE.null[Math.min(4, bits(ten & LOW))]!;
  const cards = game === GRAND ? grandLogit(ten) : suitLogit(ten, game);
  const w = game === GRAND ? DEFENSE.grand : DEFENSE.suit;
  // A partner who has bid holds something, and so does whoever has driven the number up. A game played for 18 meets no resistance.
  return cards + w.partner[step(heard.partner)]! + w.bid[step(heard.bid)]!;
}

const sigmoid = (x: number): number => 1 / (1 + Math.exp(-x));
const logit = (p: number): number => Math.log(p / (1 - p));

/**
 * Chance that the declarer wins, as a defender with these cards has to see it after this auction. These are the terms of the lab, where
 * nobody slips. Our own players agree on average (1,289 games: said 85 %, won 85 %), but at club level their slips level things out:
 * where this says 46 % the declarer won 59 of 100.
 */
export const declarerChance = (ten: number, game: Game, heard: Heard): number =>
  sigmoid(defenseLogit(ten, game, heard));

/** Where a doubled game breaks even: a win counts once, a loss twice. */
export const EVEN = 2 / 3;

/**
 * Below this chance a Kontra is said. The even point is two in three. In the lab a Kontra between 45 and 50 % still earned 14 to 16 points,
 * between 55 and 60 % hardly any in suit games, and that is before the declarer answers or uses what the word has told him.
 */
export const SAY_BELOW = 0.5;

/**
 * How likely a defender with these cards says Kontra. People are not of one mind, so the line is soft: at 40 % seven in ten
 * say it, at 60 % one in five still does.
 */
export function doubles(ten: number, game: Game, heard: Heard): number {
  const z = logit(declarerChance(ten, game, heard));
  return 0.02 + 0.93 * sigmoid(3 * (logit(SAY_BELOW) - z));
}
