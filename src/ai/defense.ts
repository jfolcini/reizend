/**
 * What one defender's ten cards say about a game. Club players look at their trumps before they say Kontra, and they are right:
 * fitted on simulated games, the holding tells more about the result than counting imagined deals with open cards does.
 *
 * `defenseLogit` is the log-odds that the declarer wins, given what this defender holds and nothing else. It decides about
 * Kontra (kontra.ts), and once somebody has said Kontra it tells everybody else what cards to expect there (layouts.ts).
 */
import { type Game, GRAND, NULL, onlyJacks } from '../engine/index.ts';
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

/** `spoke`: this defender did not refuse 18 with the first word, so there is some strength of their own. */
export function defenseLogit(ten: number, game: Game, spoke: boolean): number {
  if (game === NULL) return DEFENSE.null[Math.min(4, bits(ten & LOW))]!;
  const jacks = bits(ten & JACKS);
  const plain = ten & ~JACKS;
  const own = onlyJacks(game) ? 0 : plain & (0x7f << (8 * game));
  const side = plain & ~own;
  const aces = bits(side & ACES);
  const tens = bits(side & TENS);
  const empty = voids(plain, onlyJacks(game) ? -1 : game);
  if (game === GRAND) {
    const w = DEFENSE.grand;
    const club = ten >>> 31;
    return (
      w.jacks[jacks]! +
      (jacks >= 2 ? w.acesWithTwo : w.aces) * (aces - 1) +
      w.jackOfClubs * club +
      w.tens * tens +
      w.voids * empty +
      (spoke ? w.spoke : 0)
    );
  }
  const w = DEFENSE.suit;
  const trumps = jacks + bits(own);
  // The four jacks, the ace and the ten.
  const tops = jacks + bits(own & (ACES | TENS));
  return (
    w.trumps[Math.min(5, trumps)]! +
    extras(trumps, tops, aces) +
    w.voids * empty +
    w.tens * tens +
    (spoke ? w.spoke : 0)
  );
}

const sigmoid = (x: number): number => 1 / (1 + Math.exp(-x));
const logit = (p: number): number => Math.log(p / (1 - p));

/**
 * Chance that the declarer wins, as a defender with these cards has to see it. In games with trumps our players win a little more often
 * than those of the lab (1,289 games).
 */
export function declarerChance(ten: number, game: Game, spoke: boolean): number {
  const z = defenseLogit(ten, game, spoke);
  return sigmoid(game === NULL ? z : 0.35 + 0.9 * z);
}

/** Where a doubled game breaks even: a win counts once, a loss twice. */
export const EVEN = 2 / 3;

/**
 * Below this chance a Kontra is said. The even point is two in three. Up to 55 % every Kontra earned about 25 points in the lab,
 * between 60 and 65 % nothing any more, and that is before the declarer uses what the word has told him.
 */
export const SAY_BELOW = 0.55;

/**
 * How likely a defender with these cards says Kontra. People are not of one mind, so the line is soft: at 45 % seven in ten
 * say it, at 65 % one in four does.
 */
export function doubles(ten: number, game: Game, spoke: boolean): number {
  const z = logit(declarerChance(ten, game, spoke));
  return 0.02 + 0.93 * sigmoid(3 * (logit(SAY_BELOW) - z));
}
