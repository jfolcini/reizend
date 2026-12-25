/** Level 8: what to throw away in a Ramsch, and Kontra or not. The computer player judges both while they are made. */
import { defenderKontra } from '../../../ai/kontra.ts';
import { adviseRamsch, type RamschSettings } from '../../../ai/ramschPlay.ts';
import type { KontraAdvice, PlayAdvice } from '../../../ai/types.ts';
import {
  type Card,
  type Game,
  type GameState,
  type HouseRules,
  isFull,
  isJack,
  isTrump,
  knowledge,
  leadOf,
  NULL,
  newGame,
  parseCards,
  RA,
  RAMSCH,
  rankOf,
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
import { asPosition, type Position } from './cards.ts';
import { mixed, pick, type Random, stream } from './common.ts';
import { bidOut, nextDeal, playCard } from './sim.ts';

const RAMSCH_RULES: HouseRules = { kontra: 'off', ramsch: 'plain' };

// ------------------------------------------------------------------------------------ which card is the danger

/** The next deal that nobody wants, before the first card. */
function ramschDeal(r: Random): GameState {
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
const QUICK: RamschSettings = { layouts: 40, budget: 1000, atLeast: 40 };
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

export interface ThrowQuestion extends Position {
  /** After every card: in how many deals somebody else pays. */
  advice: PlayAdvice;
}

/** After so many layouts the difference between two cards is known to one or two deals in 100. A Ramsch is played out in no time. */
const COUNT: RamschSettings = { layouts: 1000, budget: 2000, atLeast: 1000 };

/**
 * You cannot follow suit in the middle of a Ramsch and hold at least one full. Step 1: you play last, and there is one full to
 * find. Step 2: you play last and have two or more to choose from. Step 3: somebody plays after you, or you hold a jack.
 * Whether the coach can explain the numbers is not known here, so there is always another one.
 */
export function* throwsFrom(seed: number, step: number): Generator<ThrowQuestion, never> {
  const r = stream('which-card-is-the-danger', seed);
  for (;;) {
    const found: GameState[] = [];
    for (let g = ramschDeal(r); g.phase === 'play' && g.tricks.length < 8; g = playCard(g))
      if (toAct(g) === 0 && free(g) && fits(g, step)) found.push(g);
    const state = mixed(r, found).find((g) => matters(g, step));
    if (!state) continue;
    const position = asPosition(state);
    yield { ...position, advice: adviseRamsch(position.view, COUNT) };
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
  /** What the computer player would say with these cards. */
  advice: KontraAdvice;
}

/** Every defender may double here, so that the question is about the cards and not about who has bid. */
const KONTRA_RULES: HouseRules = { kontra: 'anyone', ramsch: 'off' };

/** Beyond this distance from the even point there is no doubt. The second step begins below it. */
const CLEAR = { kontra: 0.2, silent: 0.13 };
/** Nearer than this, nobody at a table can tell on which side of it a hand is, so nobody is asked. */
const NEAR = 0.07;

const CLUB_JACK = parseCards('CJ')[0]!;
/** Looks strong and is not: three aces, which a declarer trumps, or ♣J with hardly a trump beside it. */
function tempts(hand: readonly Card[], game: Game): boolean {
  const trumps = hand.filter((c) => isTrump(c, game)).length;
  const aces = hand.filter((c) => rankOf(c) === RA && !isTrump(c, game)).length;
  return aces >= 3 || (hand.includes(CLUB_JACK) && trumps <= 2);
}

/**
 * Among the deals as they come one in twenty wants a Kontra, and "Play on" would always be right. So every other question wants one,
 * and most of the others tempt to say it.
 */
const KINDS = ['kontra', 'kontra', 'kontra', 'tempting', 'tempting', 'any'] as const;

/** Somebody else has just named a suit game or a Grand, and you have not played a card yet. Step 2 is nearer to the line. */
export function kontraQuestion(seed: number, step: number): KontraQuestion {
  const r = stream('kontra-or-not', seed);
  const kind = pick(r, KINDS);
  const fair = ({ say, declarerWins, even }: KontraAdvice): boolean => {
    if (say !== (kind === 'kontra')) return false;
    const off = say ? even - declarerWins : declarerWins - even;
    const clear = off >= (say ? CLEAR.kontra : CLEAR.silent);
    return off >= NEAR && clear === step <= 1;
  };
  for (;;) {
    const state: GameState = { ...nextDeal(r, { declarer: [1, 2] }), rules: KONTRA_RULES };
    const view = viewOf(state, 0);
    const c = state.contract;
    if (!c || c.game === NULL || whyNotKontra(view)) continue;
    const advice = defenderKontra(view, c);
    if (!fair(advice) || (kind === 'tempting' && !tempts(view.hand, c.game))) continue;
    return { state, view, hand: sortHand(view.hand, c.game), advice };
  }
}

/** Was it right to double, or to say nothing? */
export function doubling(said: boolean, { say }: KontraAdvice): { outcome: Outcome; verdict: string } {
  if (said === say) return { outcome: 'right', verdict: say ? 'Yes, double.' : 'Yes, play on.' };
  return { outcome: 'wrong', verdict: say ? 'This one was worth a *Kontra*.' : 'No, not this one.' };
}
