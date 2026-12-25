/** Level 8: what to throw away in a Ramsch, and Kontra or not. Both are judged by the computer player and the coach. */
import { adviseRamsch, type RamschSettings } from '../../../ai/ramschPlay.ts';
import type { KontraAdvice } from '../../../ai/types.ts';
import {
  type Card,
  type GameState,
  type HouseRules,
  isFull,
  isJack,
  knowledge,
  leadOf,
  legalCards,
  NULL,
  newGame,
  RAMSCH,
  type Seat,
  SUITS,
  type Suit,
  sortHand,
  suitOf,
  toAct,
  type View,
  viewOf,
  whyNotKontra,
} from '../../../engine/index.ts';
import type { Outcome } from '../climb.ts';
import { mixed, type Random, stream } from './common.ts';
import type { CardQuestion } from './kontra.ts';
import { bidOut, nextDeal, playCard } from './sim.ts';

const RAMSCH_RULES: HouseRules = { kontra: 'off', ramsch: 'plain' };

// ------------------------------------------------------------------------------------ which card is the danger

/** The next deal that nobody wants, before the first card. */
export function ramschDeal(r: Random): GameState {
  for (;;) {
    const dealer = Math.floor(r() * 3) as Seat;
    const g = bidOut(newGame(Math.floor(r() * 2 ** 31), dealer, undefined, RAMSCH_RULES));
    if (g.phase === 'play') return g;
  }
}

/** You have none of the suit that was led, so every card of your hand may go. */
const free = (g: GameState): boolean =>
  g.trick.length > 0 && !g.hands[0].some((c) => leadOf(c, RAMSCH) === leadOf(g.trick[0]!, RAMSCH));

/** A quick look with few layouts: is there a card to find, or does it hardly matter what you throw? */
const QUICK: RamschSettings = { layouts: 40, budget: 1000, atLeast: 40, deals: 320 };
function matters(g: GameState, step: number): boolean {
  const [best, second] = adviseRamsch(viewOf(g, 0), QUICK).options;
  if (!best || !second) return false;
  // The first step is about throwing a full at all, the others are about which card.
  return best.score - second.score >= 3 && (step > 2 || isFull(best.card));
}

function fits(g: GameState, step: number): boolean {
  const hand = g.hands[0];
  const fulls = hand.filter(isFull).length;
  if (hand.length < 3 || fulls === 0 || fulls === hand.length) return false;
  const last = g.trick.length === 2;
  if (step <= 1) return last && fulls === 1;
  if (step === 2) return last && fulls >= 2;
  return !last || hand.some(isJack);
}

/**
 * You cannot follow suit in the middle of a Ramsch and hold at least one full. Step 1: you play last, and there is one full to
 * find. Step 2: you play last and have two or more to choose from. Step 3: somebody plays after you, or you hold a jack.
 */
export function throwQuestion(seed: number, step: number): CardQuestion {
  const r = stream('which-card-is-the-danger', seed);
  for (;;) {
    const found: GameState[] = [];
    for (let g = ramschDeal(r); g.phase === 'play' && g.tricks.length < 8; g = playCard(g))
      if (toAct(g) === 0 && free(g) && fits(g, step)) found.push(g);
    const state = mixed(r, found).find((g) => matters(g, step));
    if (!state) continue;
    const view = viewOf(state, 0);
    return {
      state,
      view,
      hand: sortHand(view.hand, RAMSCH),
      legal: legalCards(view.hand, view.trick, RAMSCH),
    };
  }
}

/** What is still out in the suits you hold: nobody can have kept track of a deal that was not watched. */
export function stillOut(v: View): { suit: Suit; cards: Card[] }[] {
  const { suitOut } = knowledge(v);
  return [...SUITS]
    .reverse()
    .filter((s) => v.hand.some((c) => suitOf(c) === s && !isJack(c)))
    .map((suit) => ({ suit, cards: sortHand(suitOut[suit], RAMSCH) }));
}

// -------------------------------------------------------------------------------------------- Kontra or not

export interface KontraQuestion {
  state: GameState;
  view: View;
  hand: Card[];
}

/** Every defender may double here, so that the question is about the cards and not about who has bid. */
const KONTRA_RULES: HouseRules = { kontra: 'anyone', ramsch: 'off' };

/** Somebody else has just named a suit game or a Grand, and you have not played a card yet. */
export function kontraQuestion(seed: number): KontraQuestion {
  const r = stream('kontra-or-not', seed);
  for (;;) {
    const state: GameState = { ...nextDeal(r, { declarer: [1, 2] }), rules: KONTRA_RULES };
    const view = viewOf(state, 0);
    const game = state.contract?.game;
    if (game === undefined || game === NULL || whyNotKontra(view)) continue;
    return { state, view, hand: sortHand(view.hand, game) };
  }
}

/** Nearer to the even point than this, nobody at a table can tell on which side of it a hand is. */
const NEAR = 0.05;

/** Was it right to double, or to say nothing? */
export function doubling(said: boolean, a: KontraAdvice): { outcome: Outcome; verdict: string } {
  const off = a.declarerWins - a.even;
  if (Math.abs(off) <= NEAR) return { outcome: 'close', verdict: 'Too close to call.' };
  const worth = off < 0;
  if (said === worth) return { outcome: 'right', verdict: worth ? 'Yes, double.' : 'Yes, play on.' };
  return { outcome: 'wrong', verdict: worth ? 'This one was worth a *Kontra*.' : 'No, not this one.' };
}
