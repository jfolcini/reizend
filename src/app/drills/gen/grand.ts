/** Level 6: is a Null suit watertight, and which game does a hand want to be? */
import { adviseBid } from '../../../ai/bidding.ts';
import { countGrand, countSuitGame } from '../../../ai/handcount.ts';
import { estimateWinMask } from '../../../ai/handEval.ts';
import type { BidAdvice } from '../../../ai/types.ts';
import {
  type Card,
  cardText,
  DECK,
  type Game,
  GRAND,
  NULL,
  newGame,
  nextSeat,
  nullHoles,
  nullRank,
  R7,
  R8,
  R9,
  RJ,
  rankOf,
  type Seat,
  SUIT_GAMES,
  SUITS,
  type Suit,
  sortHand,
  suitOf,
  toMask,
  type View,
  viewOf,
} from '../../../engine/index.ts';
import { chance, int, mixed, pick, type Random, stream } from './common.ts';

// ---------------------------------------------------------------------------------------------- watertight

const low = (a: Card, b: Card): number => nullRank(a) - nullRank(b);
/** The eight cards of a suit from the seven up, in the order of Null: 7 8 9 10 J Q K A. */
export const nullSuit = (s: Suit): Card[] => DECK.filter((c) => suitOf(c) === s).sort(low);

/** Can you always play under in this suit, whatever they lead and however the rest lies? */
export const isWatertight = (suit: readonly Card[]): boolean => nullHoles(suit).length === 0;

export interface Duck {
  led: Card;
  /** Your answer; the last one takes the trick if the suit leaks. */
  mine: Card;
  under: boolean;
}

/**
 * The hardest attack on a suit: one defender holds everything you miss and leads it from the bottom, the other
 * one has none of it. You always answer with the highest card that still goes under.
 */
export function attack(suit: readonly Card[]): Duck[] {
  const mine = [...suit].sort(low);
  const theirs = nullSuit(suitOf(suit[0]!)).filter((c) => !suit.includes(c));
  const out: Duck[] = [];
  for (const led of theirs) {
    if (!mine.length) break;
    const under = mine.filter((c) => nullRank(c) < nullRank(led)).at(-1);
    const card = under ?? mine[0]!;
    out.push({ led, mine: card, under: under !== undefined });
    if (under === undefined) break;
    mine.splice(mine.indexOf(card), 1);
  }
  return out;
}

export interface WaterQuestion {
  /** Step 1 and 2: one suit. Step 3: ten cards. */
  hand: Card[];
  suits: Suit[];
  /** The suit that leaks, or null. */
  leak: Suit | null;
}

function oneSuit(r: Random, s: Suit, size: number, safe: boolean): Card[] {
  for (;;) {
    const cards = mixed(r, nullSuit(s)).slice(0, size);
    if (isWatertight(cards) !== safe) continue;
    // A leak should not be visible from across the room: usually there is a seven, and one card is wrong.
    if (!safe && nullHoles(cards).length > 1) continue;
    if (!safe && !cards.some((c) => rankOf(c) === 0) && chance(r, 0.75)) continue;
    return cards;
  }
}

export function waterQuestion(seed: number, step: number): WaterQuestion {
  const r = stream('watertight', seed);
  if (step <= 2) {
    const s = pick(r, SUITS);
    const size = step <= 1 ? int(r, 2, 3) : int(r, 3, 5);
    const hand = oneSuit(r, s, size, chance(r, 0.5)).sort((a, b) => low(b, a));
    return { hand, suits: [s], leak: isWatertight(hand) ? null : s };
  }
  const leaks = chance(r, 0.78);
  const bad = pick(r, SUITS);
  for (;;) {
    // Ten cards in three or four suits.
    const sizes = SUITS.map(() => int(r, 0, 5));
    if (sizes.reduce((a, b) => a + b, 0) !== 10 || sizes.filter((n) => n > 0).length < 3) continue;
    if (leaks && (sizes[bad] === 0 || sizes[bad]! > 4)) continue;
    const hand = SUITS.flatMap((s) => (sizes[s] ? oneSuit(r, s, sizes[s], !(leaks && s === bad)) : []));
    return {
      hand: sortHand(hand, NULL),
      suits: [3, 2, 1, 0].filter((s) => sizes[s]! > 0) as Suit[],
      leak: leaks ? bad : null,
    };
  }
}

const NTH = ['first', 'second', 'third', 'fourth', 'fifth'];

/** Why the suit holds, or where it breaks. The single ducks are shown on the table, see `attack`. */
export function whyWater(suit: readonly Card[]): string {
  const mine = [...suit].sort(low);
  const names = mine.map((c) => cardText(c)).join(' ');
  if (isWatertight(suit)) {
    if (mine.length === 1) return `${names} is under everything. You can always duck.`;
    const limits = ['seven', 'at most nine', 'at most jack', 'at most king', 'anything'].slice(
      0,
      mine.length,
    );
    return `From below: ${limits.join(', ')}. ${names} fits, so you can always play under.`;
  }
  const line = attack(suit);
  const last = line.at(-1)!;
  const alone = line.length === mine.length;
  return `Their ${NTH[line.length - 1]} lead is ${cardText(last.led)}, and your ${alone && mine.length > 1 ? 'last' : mine.length === 1 ? 'only' : 'lowest'} card is ${cardText(last.mine)}. If the other defender has none of the suit, you take the trick.`;
}

/** Id of a saying that belongs to this suit, if there is one. */
export function waterSaying(suit: readonly Card[]): string | null {
  const ranks = suit.map(rankOf);
  if (suit.length === 1 && ranks[0] === R8) return 'acht-alleine';
  if (isWatertight(suit) && [R7, R9, RJ].every((x) => ranks.includes(x))) return 'mauer';
  return null;
}

// ----------------------------------------------------------------------------------------- which game is it

export interface GameQuestion {
  view: View;
  /** Ten cards, jacks first. */
  hand: Card[];
  /** What the computer player thinks of every game, the best one first. */
  games: Prospect[];
}

export interface Prospect {
  game: Game;
  value: number;
  win: number;
  /** Average score per deal: a loss counts double. */
  brings: number;
}

/** What a game brings on average on the sheet: a loss counts double. */
export const onAverage = (value: number, win: number): number => value * (3 * win - 2);

/** All games by what they bring on average, best first. */
export function prospects(a: BidAdvice): Prospect[] {
  return a.games
    .map((g) => ({ game: g.game, value: g.value, win: g.win, brings: onAverage(g.value, g.win) }))
    .sort((x, y) => y.brings - x.brings);
}

/** The best game is worth playing. On the first step it stands out, on the second one another comes close. */
function keepsPromise([best, second]: readonly Prospect[], step: number): boolean {
  if (!best || !second || best.brings < 3) return false;
  const gap = best.brings - second.brings;
  return step <= 1 ? gap >= 10 : gap >= 2 && gap <= 14;
}

/**
 * A hand somebody would play. The counts of the club players keep the hopeless hands out and Grand, suit and Null in balance,
 * and the computer player says whether two games come close.
 */
export function gameQuestion(seed: number, step: number): GameQuestion {
  const r = stream('grand-or-suit', seed);
  const want = pick(
    r,
    step <= 1 ? (['suit', 'grand'] as const) : (['suit', 'grand', 'both', 'both', 'null'] as const),
  );
  for (;;) {
    const g = newGame(Math.floor(r() * 2 ** 31), int(r, 0, 2) as Seat);
    const ten = g.hands[0];
    const first = nextSeat(g.dealer) === 0;
    const suit = Math.max(...SUIT_GAMES.map((s) => countSuitGame(ten, s, first).total));
    const grand = countGrand(ten, first).total;
    const fits =
      want === 'suit'
        ? suit >= 9 && grand <= 4
        : want === 'grand'
          ? grand >= 6
          : want === 'both'
            ? suit >= 9 && grand >= 5
            : estimateWinMask(toMask(ten), 0, NULL, first, 0) > 0.5;
    if (!fits) continue;
    const view = viewOf(g, 0);
    const games = prospects(adviseBid(view));
    if (keepsPromise(games, step)) return { view, hand: sortHand(ten, GRAND), games };
  }
}
