/** Level 3: is this hand a game, and which two cards go into the skat? */
import { adviseBid } from '../../../ai/bidding.ts';
import { countGrand, countSuitGame, type HandCount } from '../../../ai/handcount.ts';
import { estimateWinAfterDiscard } from '../../../ai/handEval.ts';
import type { BidAdvice } from '../../../ai/types.ts';
import {
  type Card,
  contract,
  type Game,
  type GameState,
  GRAND,
  gameValue,
  isTrump,
  NULL,
  newGame,
  nextSeat,
  type Position,
  positionOf,
  type Seat,
  SUIT_GAMES,
  sortHand,
  type View,
  viewOf,
} from '../../../engine/index.ts';
import { chance, int, type Random, stream } from './common.ts';
import { auction, pickUp, turned } from './sim.ts';

// -------------------------------------------------------------------------------------------- is it a game

export interface HandQuestion {
  view: View;
  /** What the computer player would do. */
  advice: BidAdvice;
  hand: Card[];
  seat: Position;
  /** The best suit by the club count, and the count itself. */
  suit: Game;
  count: HandCount;
  grand: HandCount;
}

/** The suit with the highest club count; the dearer one if two are equal. */
export function bestSuit(hand: readonly Card[], forehand: boolean): { suit: Game; count: HandCount } {
  let best = { suit: SUIT_GAMES[0]!, count: countSuitGame(hand, 0, forehand) };
  for (const suit of SUIT_GAMES) {
    const count = countSuitGame(hand, suit, forehand);
    if (count.total >= best.count.total) best = { suit, count };
  }
  return best;
}

/**
 * Step 1: hands that speak for themselves. Step 2: seven to nine and a half points. Step 3: around the mark, and
 * hands that count badly but may be a Grand or a Null.
 */
export function handQuestion(seed: number, step: number): HandQuestion {
  const r = stream('is-it-a-game', seed);
  const strong = chance(r, 0.5);
  for (;;) {
    const g = newGame(Math.floor(r() * 2 ** 31), int(r, 0, 2) as Seat);
    const ten = g.hands[0];
    const forehand = nextSeat(g.dealer) === 0;
    const { suit, count } = bestSuit(ten, forehand);
    const grand = countGrand(ten, forehand);
    const n = count.total;
    const low = nullChance(ten, forehand);
    const special = grand.total >= 5 || low > 0.6;
    let fits: boolean;
    if (step <= 1) fits = strong ? n >= 9.5 : n <= 6.5 && grand.total <= 3 && low < 0.2;
    else if (step === 2) fits = strong ? n >= 8 && n <= 9.5 : n >= 6.5 && n < 8 && !special;
    else fits = strong ? n < 8 && special : n >= 7 && n <= 8.5;
    if (!fits) continue;
    const view = viewOf(g, 0);
    const advice = adviseBid(view);
    // On the first step count and computer agree. Where they do not is a matter for the later ones.
    if (step <= 1 && strong !== advice.limit >= 18) continue;
    return {
      view,
      advice,
      hand: sortHand(ten, GRAND),
      seat: positionOf(0, g.dealer),
      suit,
      count,
      grand,
    };
  }
}

/** Quick look at Null: the ten cards as they are. */
const nullChance = (ten: readonly Card[], forehand: boolean): number =>
  estimateWinAfterDiscard(ten, [], NULL, forehand);

// ---------------------------------------------------------------------------------------- what to put away

export interface DiscardQuestion {
  state: GameState;
  view: View;
  /** Twelve cards, sorted for the game. */
  hand: Card[];
  game: Game;
  value: number;
}

/**
 * You have won the auction and hold twelve cards; the game is named. Step 1: suit games in which few discards are
 * good. Step 2: closer calls. Step 3: Grand and Null too.
 */
export function discardQuestion(seed: number, step: number): DiscardQuestion {
  const r = stream('what-to-put-away', seed);
  const want = step >= 3 && chance(r, 0.6) ? (chance(r, 0.65) ? GRAND : NULL) : null;
  for (let tries = 0; ; tries++) {
    const g = pickUpFor(r);
    if (!g) continue;
    const view = viewOf(g, 0);
    const forehand = nextSeat(g.dealer) === 0;
    const game = bestGame(view.hand, forehand, want);
    if (want !== null ? game !== want : game >= 4) continue;
    const { value } = gameValue(view.hand, contract(game));
    if (value < g.bid || !thinkable(view.hand, game)) continue;
    const wins = pairs(view.hand).map(([a, b]) =>
      estimateWinAfterDiscard(
        view.hand.filter((c) => c !== a && c !== b),
        [a, b],
        game,
        forehand,
      ),
    );
    const top = Math.max(...wins);
    // Worth playing, and not won with any discard.
    if (top < 0.55 || top > 0.97) continue;
    const good = wins.filter((w) => w > top - 0.035).length;
    if (good > (step <= 1 ? 2 : 4) && tries < 400) continue;
    return { state: g, view, hand: sortHand(view.hand, game), game, value };
  }
}

function pickUpFor(r: Random): GameState | null {
  const g = auction(newGame(Math.floor(r() * 2 ** 31), int(r, 0, 2) as Seat));
  return g && pickUp(turned(g, (3 - g.declarer!) % 3));
}

/** All 66 pairs of twelve cards. */
export function pairs(cards: readonly Card[]): [Card, Card][] {
  return cards.flatMap((a, i) => cards.slice(i + 1).map((b): [Card, Card] => [a, b]));
}

/** Nobody plays a suit with four trumps or a Grand without jacks; the quick estimate is not made for that either. */
function thinkable(twelve: readonly Card[], game: Game): boolean {
  if (game === NULL) return true;
  const trumps = twelve.filter((c) => isTrump(c, game)).length;
  return game === GRAND ? trumps >= 2 || countGrand(twelve, false).total >= 4 : trumps >= 5;
}

/** The game these twelve cards are best for, by average score. If one is wanted, it only has to come close. */
function bestGame(twelve: readonly Card[], forehand: boolean, want: Game | null): Game {
  const score = ([0, 1, 2, 3, 4, 5] as Game[]).map((game) => {
    if (!thinkable(twelve, game)) return Number.NEGATIVE_INFINITY;
    const { value } = gameValue(twelve, contract(game));
    const win = Math.max(
      ...pairs(twelve).map(([a, b]) =>
        estimateWinAfterDiscard(
          twelve.filter((c) => c !== a && c !== b),
          [a, b],
          game,
          forehand,
        ),
      ),
    );
    return value * (3 * win - 2);
  });
  const best = score.indexOf(Math.max(...score)) as Game;
  return want !== null && score[want]! > 0 && score[want]! >= score[best]! - 6 ? want : best;
}
