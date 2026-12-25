/**
 * Questions about one card: you defend, and you lead or add to your partner's trick.
 *
 * What a card is worth is counted in advance. Only a large count can be trusted, and that takes longer than anybody
 * wants to wait on a phone. So scripts/deal-drills.ts deals the positions, plays every card in many hundred layouts and
 * keeps the questions with a clear answer and a reason for it. Each is written down in one line, see `toLine`.
 */
import { estimateWinMask } from '../../../ai/handEval.ts';
import { load, movesReaching } from '../../../ai/solver.ts';
import {
  type Action,
  apply,
  type Card,
  contract,
  fromMask,
  type Game,
  type GameState,
  GRAND,
  highestBidOf,
  isFull,
  knowledge,
  legalBidActions,
  legalCards,
  NULL,
  newGame,
  nextSeat,
  pointsBySide,
  pointsOf,
  R10,
  RA,
  type Seat,
  SUITS,
  sortHand,
  sumPoints,
  toAct,
  toMask,
  type View,
  viewOf,
} from '../../../engine/index.ts';
import type { Outcome } from '../climb.ts';
import { chance, mixed, pick, type Random } from './common.ts';
import { nextDeal, playCard } from './sim.ts';

/** You have to choose a card. */
export interface Position {
  state: GameState;
  view: View;
  /** Sorted for display. */
  hand: Card[];
  legal: Card[];
}

/** A position in which somebody has counted what every card is worth. */
export interface CardQuestion extends Position {
  /** The card to talk about: the one a rule names, if several are equally good. */
  best: Card;
  /** For every legal card: in how many of 100 deals the best card wins and this one does not. */
  behind: ReadonlyMap<Card, number>;
}

export function positionOf(state: GameState): Position {
  const view = viewOf(state, 0);
  const { game } = state.contract!;
  return { state, view, hand: sortHand(view.hand, game), legal: legalCards(view.hand, view.trick, game) };
}

/** Up to this many wins in 100 behind the best card is as good as the best … */
export const AS_GOOD = 3;
/** … and from here on it is a mistake. What lies between can be played, but there is a better card. */
export const MISTAKE = 7;

export const outcomeOf = (behind: number): Outcome =>
  behind <= AS_GOOD ? 'right' : behind < MISTAKE ? 'close' : 'wrong';

// ---------------------------------------------------------------------------------------------- the positions

const isSuitGame = (g: GameState): boolean => g.contract!.game < GRAND;

/** The first card of all: you sit in forehand, and somebody else plays a suit game. */
export function firstLead(r: Random): GameState {
  for (;;) {
    const g = nextDeal(r, { declarer: [1, 2], dealer: 2 });
    if (isSuitGame(g)) return g;
  }
}

/** You sat in any seat, have won an early trick, and lead for the first time. */
export function laterLead(r: Random): GameState {
  for (;;) {
    let g = nextDeal(r, { declarer: [1, 2] });
    if (!isSuitGame(g) || g.leader === 0) continue;
    const mine = (): boolean => g.leader === 0 && g.trick.length === 0;
    while (g.phase === 'play' && g.tricks.length < 5 && !mine()) g = playCard(g);
    if (g.phase === 'play' && mine()) return g;
  }
}

/** You hold ace and ten of the same suit. */
const hasPair = (hand: readonly Card[]): boolean =>
  SUITS.some((s) => [RA, R10].every((rank) => hand.includes(s * 8 + rank)));

/** You sit in forehand against a Grand. Every other time you have something to cash: that is what the rule is about. */
export function grandLead(r: Random): GameState {
  const pair = chance(r, 0.5);
  for (;;) {
    const g = nextDeal(r, { declarer: [1, 2], dealer: 2 });
    if (g.contract!.game === GRAND && (!pair || hasPair(g.hands[0]))) return g;
  }
}

/** Somebody has a hand for Null, bids 18 and plays it with hidden cards. You sit in forehand. */
export function nullLead(r: Random): GameState {
  const declarer = pick(r, [1, 2] as const);
  for (;;) {
    const start = newGame(Math.floor(r() * 2 ** 31), 2);
    const twelve = toMask([...start.hands[declarer], ...start.skat]);
    let best = 0;
    let away: [Card, Card] | null = null;
    const cards = fromMask(twelve);
    for (const a of cards)
      for (const b of cards) {
        if (b <= a) continue;
        const win = estimateWinMask(twelve & ~(1 << a) & ~(1 << b), 0, NULL, false, 0);
        if (win > best) {
          best = win;
          away = [a, b];
        }
      }
    // Good enough to be played, not so good that no lead matters.
    if (!away || best < 0.55 || best > 0.93) continue;
    // Middlehand calls 18 to you, or passes and rearhand calls it.
    const calls: Action[] =
      declarer === 1
        ? [{ type: 'bid', value: 18 }, { type: 'pass' }, { type: 'pass' }]
        : [{ type: 'pass' }, { type: 'bid', value: 18 }, { type: 'pass' }];
    const g = [...calls, { type: 'pickup' } as const].reduce(apply, start);
    return apply(g, { type: 'declare', contract: contract(NULL), discard: away });
  }
}

/** With the cards as they really lie, one of yours wins the game and another one loses it. */
function matters(g: GameState): boolean {
  const [a, b, c] = g.hands;
  load({
    game: g.contract!.game,
    declarer: g.declarer!,
    hands: [toMask(a), toMask(b), toMask(c)],
    leader: g.leader,
    trick: g.trick,
    points: pointsBySide(g).declarer + sumPoints(g.skat),
  });
  const lets = movesReaching(61);
  return lets !== 0 && lets !== toMask(legalCards(a, g.trick, g.contract!.game));
}

/** Your partner is winning the trick, and you can put points on it or keep them. */
export function partnersTrick(r: Random): GameState {
  for (;;) {
    let g = nextDeal(r, { declarer: [1, 2] });
    if (!isSuitGame(g)) continue;
    const { game } = g.contract!;
    const found: GameState[] = [];
    while (g.phase === 'play' && g.tricks.length < 9) {
      // With one card on the table the declarer has to come after you, otherwise nothing is at stake.
      if (toAct(g) === 0 && (g.trick.length === 2 || (g.trick.length === 1 && nextSeat(0) === g.declarer))) {
        const legal = legalCards(g.hands[0], g.trick, game);
        const choice = legal.length >= 3 && legal.some(isFull) && legal.some((c) => pointsOf(c) < 5);
        if (choice && knowledge(viewOf(g, 0)).winning !== g.declarer) found.push(g);
      }
      g = playCard(g);
    }
    const good = mixed(r, found).find(matters);
    if (good) return good;
  }
}

// ------------------------------------------------------------------------------------------ one line of text

/** One letter for every card, in the order of their numbers. */
const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdef';
const GAMES = 'DHSCGN';
const letters = (cards: readonly Card[]): string => cards.map((c) => LETTERS[c]).join('');
const cardsIn = (text: string): Card[] => [...text].map((x) => LETTERS.indexOf(x));

/** The whole auction from how far everybody went, because nobody skips a number. */
function bidAgain(start: GameState, limits: readonly number[]): GameState {
  let g = start;
  while (g.phase === 'bidding') {
    const [yes] = legalBidActions(g.bidding);
    const price = yes?.type === 'bid' ? yes.value : g.bidding.value;
    g = apply(g, yes && price <= limits[g.bidding.turn]! ? yes : { type: 'pass' });
  }
  return g;
}

/**
 * A question as text: number of the deal, dealer, how far each of the three went in the auction, the game with the two
 * cards put away, the cards played so far, and your legal cards with what each is behind the best one, which comes first.
 */
export function toLine(g: GameState, best: Card, behind: ReadonlyMap<Card, number>): string {
  const limits = ([0, 1, 2] as Seat[]).map((s) => highestBidOf(g.bidding, s)).join('/');
  const played = letters([...g.tricks.flatMap((t) => t.cards), ...g.trick]);
  const others = [...behind].filter(([c]) => c !== best).sort((a, b) => a[1] - b[1] || a[0] - b[0]);
  const answers = [[best, 0] as const, ...others].map(([c, n]) => `${LETTERS[c]}${n}`).join('');
  return `${g.seed} ${g.dealer} ${limits} ${GAMES[g.contract!.game]}${letters(g.skat)} ${played || '-'} ${answers}`;
}

export function fromLine(line: string): CardQuestion {
  const [seed, dealer, limits, named, played, answers] = line.split(' ') as [
    string,
    string,
    string,
    string,
    string,
    string,
  ];
  const [a, b] = cardsIn(named.slice(1)) as [Card, Card];
  const actions: Action[] = [
    { type: 'pickup' },
    { type: 'declare', contract: contract(GAMES.indexOf(named[0]!) as Game), discard: [a, b] },
    ...(played === '-' ? [] : cardsIn(played)).map((card): Action => ({ type: 'play', card })),
  ];
  const start = bidAgain(newGame(Number(seed), Number(dealer) as Seat), limits.split('/').map(Number));
  const state = actions.reduce(apply, start);
  const behind = new Map(
    [...answers.matchAll(/([A-Za-f])(\d+)/g)].map((m) => [LETTERS.indexOf(m[1]!), Number(m[2])]),
  );
  return { ...positionOf(state), best: [...behind.keys()][0]!, behind };
}

/** The question with this number. Going on by one runs through the whole stack before a question comes back. */
export const drawn = (stack: readonly string[], seed: number): CardQuestion =>
  fromLine(stack[seed % stack.length]!);
