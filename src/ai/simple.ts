/**
 * The rule-of-thumb player: no search, just the maxims a beginner is taught. It is the "beginner"
 * opponent, the fallback when nothing stronger has loaded, and a yardstick for the real one.
 */
import {
  type Action,
  type Card,
  type Contract,
  contract,
  floorBid,
  type Game,
  type GameState,
  GRAND,
  gameValue,
  isJack,
  isTrump,
  type Knowledge,
  knowledge,
  leadOf,
  legalCards,
  minimumCall,
  NULL,
  nextSeat,
  nullRank,
  nullValue,
  pointsOf,
  R10,
  RA,
  rankOf,
  strength,
  suitOf,
  sumPoints,
  TRUMP,
  type View,
  whyNotKontra,
  whyNotRe,
  winningIndex,
} from '../engine/index.ts';
import { EVEN } from './defense.ts';
import { countGrand, countSuitGame } from './handcount.ts';
import { isRamsch, simplePush, simpleRamsch } from './ramsch.ts';
import type {
  Ai,
  BidAdvice,
  DeclareAdvice,
  GameEstimate,
  KontraAdvice,
  OpenValue,
  PlayAdvice,
  PlayOption,
  PushAdvice,
  SkatAdvice,
} from './types.ts';

const logistic = (x: number): number => 1 / (1 + Math.exp(-x));
const isForehand = (v: View): boolean => v.seat === nextSeat(v.dealer);

/** Rough win chance of a game with these ten cards (before the skat is seen). */
export function roughWin(hand: readonly Card[], game: Game, forehand: boolean): number {
  if (game === NULL) return nullSafety(hand);
  if (game === GRAND) return logistic(1.3 * (countGrand(hand, forehand).total - 5));
  return logistic(1.1 * (countSuitGame(hand, game, forehand).total - 7.8));
}

/** Null: a suit is safe if you can always duck. Every card that cannot get under what is left costs safety. */
function nullSafety(hand: readonly Card[]): number {
  let risk = 0;
  for (let s = 0; s < 4; s++) {
    const mine = hand
      .filter((c) => suitOf(c) === s)
      .map(nullRank)
      .sort((a, b) => a - b);
    mine.forEach((r, i) => {
      // The i-th lowest card is safe if at most i cards below it are missing from this hand… 0, 2, 4 …
      const lowerOut = r - i;
      if (lowerOut > i) risk += 0.35 * (lowerOut - i) * (mine.length <= 2 ? 0.8 : 1);
    });
  }
  return Math.max(0, 0.97 - risk);
}

const expectedScore = (value: number, win: number): number => value * win - 2 * value * (1 - win);

function bestDiscard(cards12: readonly Card[], game: Game): [Card, Card] {
  const keepValue = (c: Card): number => {
    if (game === NULL)
      return -nullRank(c) * (1 + 0.1 * (8 - cards12.filter((x) => suitOf(x) === suitOf(c)).length));
    if (isTrump(c, game)) return 100 + strength(c, game);
    const suit = cards12.filter((x) => suitOf(x) === suitOf(c) && !isTrump(x, game));
    const hasAce = suit.some((x) => rankOf(x) === RA);
    if (rankOf(c) === RA) return 60;
    if (rankOf(c) === R10) return hasAce ? 50 : suit.length >= 3 ? 18 : 5;
    // Short suits without the ace go first; among equals the card with more points goes into the skat.
    return (hasAce ? 22 : 10) + suit.length * 3 - pointsOf(c);
  };
  const sorted = [...cards12].sort((a, b) => keepValue(a) - keepValue(b));
  return [sorted[0]!, sorted[1]!];
}

export function simpleBid(v: View): BidAdvice {
  const f = isForehand(v);
  const games: BidAdvice['games'] = [];
  for (const game of [0, 1, 2, 3, 4, 5] as Game[]) {
    const win = roughWin(v.hand, game, f);
    const value = game === NULL ? nullValue(false, win > 0.9) : gameValue(v.hand, contract(game)).value;
    games.push({ game, win, value, limit: win >= 0.62 ? floorBid(value) : 0 });
  }
  games.sort((a, b) => b.limit - a.limit || b.win - a.win);
  return { limit: Math.max(0, ...games.map((g) => g.limit)), games };
}

export function simpleDeclare(v: View): GameEstimate[] {
  const out: GameEstimate[] = [];
  for (const game of [0, 1, 2, 3, 4, 5] as Game[]) {
    const discard = bestDiscard(v.hand, game);
    const rest = v.hand.filter((c) => !discard.includes(c));
    const win0 = roughWin(rest, game, isForehand(v));
    const options: Contract[] =
      game === NULL ? [contract(NULL), contract(NULL, { ouvert: true })] : [contract(game)];
    for (const c of options) {
      const value = gameValue(v.hand, c).value;
      if (value < v.bid) continue;
      const win = c.ouvert ? win0 ** 2 : win0;
      out.push({ contract: c, discard, value, win, expected: expectedScore(value, win) });
    }
  }
  if (out.length === 0) {
    // Overbid: hope for Schneider in the best suit.
    const game = ([0, 1, 2, 3, 4] as Game[]).reduce((b, g) =>
      gameValue(v.hand, contract(g)).value > gameValue(v.hand, contract(b)).value ? g : b,
    );
    const value = gameValue(v.hand, contract(game)).value;
    out.push({
      contract: contract(game),
      discard: bestDiscard(v.hand, game),
      value,
      win: 0.05,
      expected: -2 * value,
    });
  }
  return out.sort((a, b) => b.expected - a.expected);
}

/** Scores every legal card by rule of thumb. Higher is better; only the order means anything. */
export function thumbScores(v: View): { card: Card; score: number }[] {
  const k = knowledge(v);
  const legal = legalCards(v.hand, v.trick, k.game);
  return legal.map((card) => ({
    card,
    score: k.game === NULL ? nullScore(v, card) : trumpScore(v, k, card),
  }));
}

function nullScore(v: View, c: Card): number {
  const mine = v.seat === v.declarer;
  if (v.trick.length === 0) {
    const length = v.hand.filter((x) => suitOf(x) === suitOf(c)).length;
    return mine ? -nullRank(c) : 10 - 3 * length - nullRank(c) * 0.5;
  }
  const wins = winningIndex([...v.trick, c], NULL) === v.trick.length;
  if (mine) return wins ? -50 - nullRank(c) : nullRank(c);
  const declarerWinning = (v.leader + winningIndex(v.trick, NULL)) % 3 === v.declarer;
  if (declarerWinning) return wins ? -50 : nullRank(c);
  return nullRank(c) * (leadOf(c, NULL) === leadOf(v.trick[0]!, NULL) ? 1 : 1.2);
}

function trumpScore(v: View, k: Knowledge, c: Card): number {
  const mine = v.seat === v.declarer;
  if (v.trick.length === 0) return mine ? declarerLeads(v, k, c) : defenderLeads(v, k, c);
  return mine ? declarerFollows(v, k, c) : defenderFollows(v, k, c);
}

/** Nobody else can hold a higher card of this suit. */
function isMaster(k: Knowledge, c: Card): boolean {
  const out = isTrump(c, k.game) ? k.trumpsOut : k.suitOut[suitOf(c)]!;
  return !out.some((x) => strength(x, k.game) > strength(c, k.game));
}

function declarerLeads(v: View, k: Knowledge, c: Card): number {
  const { game } = k;
  const pts = pointsOf(c);
  const drawn = k.trumpsOut.length === 0;
  if (isTrump(c, game)) {
    if (drawn) return -5;
    // Pull trumps while they are out: from the top with the top jacks, otherwise with a cheap one.
    const long = v.hand.filter((x) => isTrump(x, game)).length > 4;
    return (isMaster(k, c) ? 40 + strength(c, game) : 26 - pts) + (long ? 6 : 0);
  }
  if (isMaster(k, c)) return drawn ? 45 + pts : 28 + pts;
  return 8 - pts;
}

function defenderLeads(v: View, k: Knowledge, c: Card): number {
  const { game } = k;
  const pts = pointsOf(c);
  if (isTrump(c, game)) return -12 - pts;
  const length = v.hand.filter((x) => suitOf(x) === suitOf(c) && !isTrump(x, game)).length;
  const declarerNext = nextSeat(v.seat) === v.declarer;
  // Short to the friend, long to the foe.
  const shape = declarerNext ? length * 3 : (4 - length) * 3;
  if (isMaster(k, c)) return 14 + shape + (game === GRAND ? 20 : 0);
  return shape + (rankOf(c) === R10 ? -14 : 0) - pts * 0.4;
}

const takesTrick = (v: View, k: Knowledge, c: Card): boolean =>
  winningIndex([...v.trick, c], k.game) === v.trick.length;

function declarerFollows(v: View, k: Knowledge, c: Card): number {
  const pts = pointsOf(c);
  const pot = sumPoints(v.trick);
  const trump = isTrump(c, k.game);
  if (!takesTrick(v, k, c)) return -pts * 1.5 - (trump ? 6 : 0) - (pot > 8 ? 6 : 0);
  const last = v.trick.length === 2;
  const cheap = trump ? strength(c, k.game) * 0.6 : 0;
  return 10 + pot + pts * (last ? 1 : 0.2) - cheap - (trump && pot === 0 && !last ? 6 : 0);
}

function defenderFollows(v: View, k: Knowledge, c: Card): number {
  const { game } = k;
  const pts = pointsOf(c);
  const trump = isTrump(c, game);
  const takes = takesTrick(v, k, c);
  const partnerHasIt = (v.leader + winningIndex(v.trick, game)) % 3 !== v.declarer;
  const declarerToCome = k.playersAfter.includes(v.declarer!);
  if (partnerHasIt && !declarerToCome) return takes ? 4 + pts - 3 : 12 + pts; // smear
  if (takes)
    return (
      10 + sumPoints(v.trick) + (declarerToCome ? -pts * 0.5 : pts) - (trump ? strength(c, game) * 0.5 : 0)
    );
  if (partnerHasIt)
    return 4 + (isJack(c) ? -8 : 0) - pts * 0.3 + (leadOf(v.trick[0]!, game) === TRUMP ? 1 : 0);
  return -pts * 1.6 - (trump ? 4 : 0);
}

/** So many cards look like tricks to a beginner that a Kontra seems right. */
const HIGH_CARDS = 4;
/** How good the own hand has to look for a Re. */
const CERTAIN = 0.95;

/**
 * Counts the jacks, the ace and ten of trumps and the other aces, and says Kontra on four. How many trumps there are would tell more
 * (docs/ai.md), so this is said rarely and often in vain: in suit games the declarer still wins two in three. A Null is left alone,
 * though doubling it would pay. The answer Re needs a hand that looks certain, and comes before the own first card or not at all.
 */
export function simpleKontra(v: View): KontraAdvice {
  const game = v.contract?.game ?? NULL;
  if (v.seat === v.declarer) {
    const win = v.hand.length === 10 ? roughWin(v.hand, game, isForehand(v)) : EVEN;
    return { say: whyNotRe(v) === null && win >= CERTAIN, declarerWins: win, even: EVEN, samples: 0 };
  }
  const high = v.hand.filter((c) => isJack(c) || rankOf(c) === RA || (rankOf(c) === R10 && isTrump(c, game)));
  const say = whyNotKontra(v) === null && game !== NULL && high.length >= HIGH_CARDS;
  return { say, declarerWins: say ? 0.5 : 0.75, even: EVEN, samples: 0 };
}

export function simplePlay(v: View): PlayAdvice {
  if (isRamsch(v)) return simpleRamsch(v);
  const scored = thumbScores(v).sort((a, b) => b.score - a.score);
  const best = scored[0]?.score ?? 0;
  const options: PlayOption[] = scored.map(({ card, score }) => ({
    card,
    win: Math.max(0.05, 0.6 - (best - score) * 0.01),
    points: 60,
    score,
  }));
  return { options, samples: 0 };
}

/** Turns advice into the next spoken word of the auction. */
export function bidAction(v: View, limit: number): Action {
  const b = v.bidding;
  if (b.stage === 'fore-alone') return limit >= 18 ? { type: 'bid', value: 18 } : { type: 'pass' };
  if (b.turn === b.listener) return limit >= b.value ? { type: 'hold' } : { type: 'pass' };
  const min = minimumCall(b);
  return min !== null && min <= limit ? { type: 'bid', value: min } : { type: 'pass' };
}

/** Turns advice into what is done with the skat before a Schieberamsch. */
export function pushAction(a: PushAdvice): Action {
  const best = a.options[0];
  if (best) return { type: 'push', cards: best.cards };
  return { type: a.look ? 'pickup' : 'shove' };
}

export class SimpleAi implements Ai {
  async bid(v: View): Promise<BidAdvice> {
    return simpleBid(v);
  }
  async skat(v: View): Promise<SkatAdvice> {
    const games = simpleBid(v).games;
    return {
      pickup: true,
      hand: null,
      pickupExpected: expectedScore(games[0]?.value ?? 18, games[0]?.win ?? 0.5),
    };
  }
  async declare(v: View): Promise<DeclareAdvice> {
    return { options: simpleDeclare(v) };
  }
  async push(v: View): Promise<PushAdvice> {
    return simplePush(v);
  }
  async kontra(v: View): Promise<KontraAdvice> {
    return simpleKontra(v);
  }
  async play(v: View): Promise<PlayAdvice> {
    return simplePlay(v);
  }
  async act(v: View): Promise<Action> {
    if (v.phase === 'bidding') return bidAction(v, simpleBid(v).limit);
    if (v.phase === 'push') return pushAction(simplePush(v));
    if (v.phase === 'skat') return { type: 'pickup' };
    if (v.phase === 'declare') {
      const best = simpleDeclare(v)[0]!;
      return { type: 'declare', contract: best.contract, discard: best.discard! };
    }
    return { type: 'play', card: simplePlay(v).options[0]!.card };
  }
  async openValues(_state: GameState): Promise<OpenValue[]> {
    return [];
  }
  dispose(): void {
    // Every answer comes at once, so there is nothing to end.
  }
}
