import {
  applyBid,
  type BidAction,
  type BidState,
  forehand,
  legalBidActions,
  nextSeat,
  type Seat,
  startBidding,
} from './bidding.ts';
import { type Card, DECK, isJack, sumPoints } from './cards.ts';
import {
  type HouseRules,
  type Kontra,
  kontraFactor,
  newRamsch,
  OFFICIAL_RULES,
  type Pair,
  type Ramsch,
  settleRamsch,
  whyNotKontra,
  whyNotPush,
  whyNotRe,
} from './house.ts';
import {
  type Game,
  GRAND,
  legalCards,
  NULL,
  RAMSCH,
  SUIT_GAMES,
  trickPoints,
  whyIllegal,
  winningIndex,
} from './rules.ts';
import { BASE_VALUE, type Contract, contract, nullValue, type Settlement, settle } from './value.ts';

/** Small seeded generator (mulberry32), so that every deal has a number and can be replayed or shared. */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffled(cards: readonly Card[], random: () => number): Card[] {
  const a = [...cards];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
}

export interface Dealt {
  /** Indexed by seat. */
  hands: [Card[], Card[], Card[]];
  skat: [Card, Card];
}

/** Deals the way it is done at the table: three each, two to the skat, four each, three each. */
export function deal(seed: number, dealer: Seat): Dealt {
  const d = shuffled(DECK, rng(seed));
  const order: Seat[] = [forehand(dealer), nextSeat(forehand(dealer)), dealer];
  const hands: [Card[], Card[], Card[]] = [[], [], []];
  let i = 0;
  const give = (n: number): void => {
    for (const s of order) {
      hands[s].push(...d.slice(i, i + n));
      i += n;
    }
  };
  give(3);
  const skat: [Card, Card] = [d[i]!, d[i + 1]!];
  i += 2;
  give(4);
  give(3);
  return { hands, skat };
}

export interface Trick {
  leader: Seat;
  /** In the order played, starting with the leader. */
  cards: Card[];
  winner: Seat;
  points: number;
}

/** `push` comes only before a Schieberamsch: everybody in turn may exchange two cards with the skat. */
export type Phase = 'bidding' | 'push' | 'skat' | 'declare' | 'play' | 'done';

export interface GameState {
  seed: number;
  dealer: Seat;
  dealt: Dealt;
  rules: HouseRules;
  phase: Phase;
  hands: [Card[], Card[], Card[]];
  /** Before the declarer picks up: the dealt skat. Afterwards: the two cards put away. */
  skat: Card[];
  bidding: BidState;
  /** Null during the auction, in a Ramsch, and when the cards have been thrown in. */
  declarer: Seat | null;
  /** The number that won the auction. */
  bid: number;
  pickedUp: boolean;
  contract: Contract | null;
  /** Doubled by a defender, perhaps doubled again by the declarer. */
  kontra: Kontra | null;
  /** Set as soon as a Ramsch begins, and only then. */
  ramsch: Ramsch | null;
  /** Who led the current trick. */
  leader: Seat;
  trick: Card[];
  tricks: Trick[];
  /** How a game with a declarer has ended. Stays null when the cards were thrown in ("eingepasst") and in a Ramsch. */
  result: Settlement | null;
}

export type Action =
  | BidAction
  | { type: 'pickup' }
  /** Put two cards away (after picking up) and name the game; or name a hand game without looking. */
  | { type: 'declare'; contract: Contract; discard?: Pair }
  /** The only word that may be said out of turn. */
  | { type: 'kontra'; seat: Seat }
  | { type: 're' }
  /** Before a Schieberamsch: hand on two cards after picking up the skat, or hand on the skat without looking. */
  | { type: 'push'; cards: Pair }
  | { type: 'shove' }
  | { type: 'play'; card: Card }
  /** The declarer gives up. Allowed only before their second card, as in the official rules. */
  | { type: 'concede' };

export function newGame(
  seed: number,
  dealer: Seat,
  dealt: Dealt = deal(seed, dealer),
  rules: HouseRules = OFFICIAL_RULES,
): GameState {
  const all = [...dealt.hands.flat(), ...dealt.skat];
  if (all.length !== 32 || new Set(all).size !== 32)
    throw new Error('A deal needs all 32 cards exactly once.');
  return {
    seed,
    dealer,
    dealt,
    rules,
    phase: 'bidding',
    hands: [[...dealt.hands[0]], [...dealt.hands[1]], [...dealt.hands[2]]],
    skat: [...dealt.skat],
    bidding: startBidding(dealer),
    declarer: null,
    bid: 0,
    pickedUp: false,
    contract: null,
    kontra: null,
    ramsch: null,
    leader: forehand(dealer),
    trick: [],
    tricks: [],
    result: null,
  };
}

/** Whose turn it is, or null when the deal is over. */
export function toAct(g: GameState): Seat | null {
  switch (g.phase) {
    case 'bidding':
      return g.bidding.turn;
    case 'push':
      return g.ramsch?.turn ?? null;
    case 'skat':
    case 'declare':
      return g.declarer;
    case 'play':
      return ((g.leader + g.trick.length) % 3) as Seat;
    default:
      return null;
  }
}

/** The declarer's own twelve cards: hand plus skat, which always belongs to the declarer. */
export function declarerCards(g: GameState): Card[] {
  if (g.declarer === null) return [];
  const played = g.tricks.flatMap((t) => t.cards.filter((_, i) => (t.leader + i) % 3 === g.declarer));
  const inTrick = g.trick.filter((_, i) => (g.leader + i) % 3 === g.declarer);
  return [...g.hands[g.declarer], ...played, ...inTrick, ...g.skat];
}

/** Card points taken so far. The skat is not included. */
export function pointsBySide(g: GameState): { declarer: number; defenders: number } {
  let declarer = 0;
  let defenders = 0;
  for (const t of g.tricks) {
    if (t.winner === g.declarer) declarer += t.points;
    else defenders += t.points;
  }
  return { declarer, defenders };
}

/** Is this contract allowed for this declarer right now? Returns the reason if not. */
export function whyNotDeclare(g: GameState, c: Contract, discard?: readonly Card[]): string | null {
  if (c.game !== NULL && BASE_VALUE[c.game] === undefined)
    return 'Whoever plays alone names a suit, Grand or Null. A Ramsch begins when everybody has passed.';
  if (g.pickedUp) {
    if (c.hand || c.schneiderAnnounced || c.schwarzAnnounced)
      return 'After picking up the skat you can no longer announce hand, Schneider or Schwarz.';
    if (c.ouvert && c.game !== NULL) return 'Only Null can be played open after picking up the skat.';
    if (discard?.length !== 2 || discard[0] === discard[1]) return 'Put exactly two cards away.';
    if (!discard.every((x) => g.hands[g.declarer!].includes(x)))
      return 'You can only put away cards you hold.';
  } else if (!c.hand) return 'Without the skat this has to be a hand game.';
  if (c.game === NULL && nullValue(c.hand, c.ouvert) < g.bid)
    return `Null is worth ${nullValue(c.hand, c.ouvert)}, less than your bid of ${g.bid}.`;
  return null;
}

/** The state after an action. Throws if the rules do not allow it; the state before stays as it was. */
export function apply(g: GameState, a: Action): GameState {
  switch (a.type) {
    case 'bid':
    case 'hold':
    case 'pass':
      return speak(g, a);
    case 'pickup':
      return pickUp(g);
    case 'push':
      return push(g, a.cards);
    case 'shove':
      return shove(g);
    case 'kontra':
      return sayKontra(g, a.seat);
    case 're':
      return sayRe(g);
    case 'declare':
      return declare(g, a.contract, a.discard);
    case 'play':
      return playCard(g, a.card);
    case 'concede':
      return concede(g);
  }
}

function speak(g: GameState, a: BidAction): GameState {
  if (g.phase !== 'bidding') throw new Error('The auction is over.');
  const bidding = applyBid(g.bidding, a, g.dealer);
  if (bidding.stage !== 'done') return { ...g, bidding };
  if (bidding.winner === null) return allPassed({ ...g, bidding });
  return { ...g, bidding, phase: 'skat', declarer: bidding.winner, bid: bidding.value };
}

function pickUp(g: GameState): GameState {
  const seat = toAct(g);
  if ((g.phase !== 'skat' && g.phase !== 'push') || seat === null || g.skat.length === 0)
    throw new Error('There is no skat to pick up now.');
  const hands = copyHands(g);
  hands[seat] = [...hands[seat], ...g.skat];
  if (g.phase === 'push') return { ...g, hands, skat: [] };
  return { ...g, hands, skat: [], pickedUp: true, phase: 'declare' };
}

function push(g: GameState, cards: Pair): GameState {
  const seat = toAct(g);
  if (g.phase !== 'push' || seat === null || g.skat.length > 0)
    throw new Error('Pick up the skat before you pass two cards on.');
  const problem = whyNotPush(g.hands[seat], cards);
  if (problem) throw new Error(problem);
  const hands = copyHands(g);
  hands[seat] = hands[seat].filter((x) => !cards.includes(x));
  const passed: Ramsch['passed'] = [...g.ramsch!.passed];
  passed[seat] = [...cards];
  return pushOn({ ...g, hands, skat: [...cards], ramsch: { ...g.ramsch!, passed } }, seat);
}

function shove(g: GameState): GameState {
  const seat = toAct(g);
  if (g.phase !== 'push' || seat === null) throw new Error('There is nothing to pass on now.');
  if (g.skat.length === 0) throw new Error('You have looked at the skat, so you have to pass two cards on.');
  return pushOn({ ...g, ramsch: { ...g.ramsch!, shoved: [...g.ramsch!.shoved, seat] } }, seat);
}

function sayKontra(g: GameState, seat: Seat): GameState {
  const problem = whyNotKontra(viewOf(g, seat));
  if (problem) throw new Error(problem);
  return { ...g, kontra: { by: seat, re: false, left: g.hands[g.declarer!].length } };
}

function sayRe(g: GameState): GameState {
  if (g.declarer === null || !g.kontra) throw new Error('Re is the answer to a Kontra.');
  const problem = whyNotRe(viewOf(g, g.declarer));
  if (problem) throw new Error(problem);
  return { ...g, kontra: { ...g.kontra, re: true } };
}

function declare(g: GameState, wanted: Contract, discard?: Pair): GameState {
  if ((g.phase !== 'skat' && g.phase !== 'declare') || g.declarer === null)
    throw new Error('There is nothing to declare now.');
  const c = contract(wanted.game, { ...wanted });
  const problem = whyNotDeclare(g, c, discard);
  if (problem) throw new Error(problem);
  const hands = copyHands(g);
  let skat = g.skat;
  if (g.pickedUp) {
    skat = [...discard!];
    hands[g.declarer] = hands[g.declarer].filter((x) => !skat.includes(x));
  }
  return { ...g, hands, skat, contract: c, phase: 'play', leader: forehand(g.dealer) };
}

function concede(g: GameState): GameState {
  if (g.phase !== 'play' || g.declarer === null) throw new Error('There is no game to concede.');
  if (!canConcede(g)) throw new Error('You can only concede while you still hold at least nine cards.');
  return finish(g, true);
}

/** Nobody wants the game: the cards are thrown in, or the house rules ask for a Ramsch. */
function allPassed(g: GameState): GameState {
  if (g.rules.ramsch === 'off') return { ...g, phase: 'done' };
  if (g.rules.ramsch === 'plain')
    return { ...g, phase: 'play', contract: contract(RAMSCH), ramsch: newRamsch(null) };
  return { ...g, phase: 'push', contract: contract(RAMSCH), ramsch: newRamsch(forehand(g.dealer)) };
}

/** The skat goes on to the next player, and after the dealer the first card is played. */
function pushOn(g: GameState, seat: Seat): GameState {
  const over = seat === g.dealer;
  return {
    ...g,
    phase: over ? 'play' : 'push',
    ramsch: { ...g.ramsch!, turn: over ? null : nextSeat(seat) },
  };
}

export const canConcede = (g: GameState): boolean =>
  g.phase === 'play' && g.declarer !== null && g.hands[g.declarer].length >= 9;

const copyHands = (g: GameState): [Card[], Card[], Card[]] => [
  [...g.hands[0]],
  [...g.hands[1]],
  [...g.hands[2]],
];

function playCard(g: GameState, c: Card): GameState {
  if (g.phase !== 'play' || !g.contract) throw new Error('No card can be played now.');
  const seat = toAct(g)!;
  const problem = whyIllegal(c, g.hands[seat], g.trick, g.contract.game);
  if (problem) throw new Error(problem);
  const hands = copyHands(g);
  hands[seat] = hands[seat].filter((x) => x !== c);
  const trick = [...g.trick, c];
  if (trick.length < 3) return { ...g, hands, trick };

  const winner = ((g.leader + winningIndex(trick, g.contract.game)) % 3) as Seat;
  const tricks: Trick[] = [
    ...g.tricks,
    { leader: g.leader, cards: trick, winner, points: trickPoints(trick) },
  ];
  const next: GameState = { ...g, hands, trick: [], tricks, leader: winner };
  const nullLost = g.contract.game === NULL && winner === g.declarer;
  return tricks.length === 10 || nullLost ? finish(next, false) : next;
}

function finish(g: GameState, conceded: boolean): GameState {
  if (g.ramsch)
    return {
      ...g,
      phase: 'done',
      ramsch: { ...g.ramsch, result: settleRamsch(g.tricks, g.skat, g.ramsch.shoved.length) },
    };
  const side = pointsBySide(g);
  const declarerTricks = g.tricks.filter((t) => t.winner === g.declarer).length;
  const cards12 = declarerCards(g);
  const isNull = g.contract!.game === NULL;
  const result = settle(
    cards12,
    g.contract!,
    g.bid,
    {
      // A conceded game is lost at its plain value, so avoid counting it as Schneider or Schwarz.
      declarerPoints: conceded && !isNull ? 60 : side.declarer + sumPoints(g.skat),
      declarerTricks: conceded ? 1 : declarerTricks,
      defenderTricks: conceded ? 1 : g.tricks.length - declarerTricks,
    },
    kontraFactor(g.kontra),
  );
  return {
    ...g,
    phase: 'done',
    result: conceded ? { ...result, reason: 'The declarer gave up.' } : result,
  };
}

/** Everything one player is allowed to know. Computer players and the coach only ever see this. */
export interface View {
  seat: Seat;
  dealer: Seat;
  rules: HouseRules;
  phase: Phase;
  hand: Card[];
  bidding: BidState;
  declarer: Seat | null;
  bid: number;
  contract: Contract | null;
  kontra: Kontra | null;
  leader: Seat;
  trick: Card[];
  tricks: Trick[];
  /** The two cards lying in the skat, if this player has put them there. */
  skat: Pair | null;
  /** The two cards this player has handed on before a Schieberamsch: the next player got them. */
  passed: Pair | null;
  /** Players who have shoved the skat on without looking. */
  shoved: Seat[];
  /** The declarer's remaining cards when the game is played open. */
  open: Card[] | null;
}

/** What a player hands on before a Ramsch is the skat, unless somebody behind them has looked and handed on two others. */
function exchangedBehind(g: GameState, seat: Seat): boolean {
  for (let s = seat; s !== g.dealer; ) {
    s = nextSeat(s);
    if (g.ramsch?.passed[s]) return true;
  }
  return false;
}

export function viewOf(g: GameState, seat: Seat): View {
  const mine = seat === g.declarer;
  const passed = g.ramsch?.passed[seat] ?? null;
  const buried = mine ? g.pickedUp : passed !== null && !exchangedBehind(g, seat);
  return {
    seat,
    dealer: g.dealer,
    rules: g.rules,
    phase: g.phase,
    hand: [...g.hands[seat]],
    bidding: g.bidding,
    declarer: g.declarer,
    bid: g.bid,
    contract: g.contract,
    kontra: g.kontra,
    leader: g.leader,
    trick: [...g.trick],
    tricks: g.tricks,
    skat: buried && g.skat.length === 2 ? [g.skat[0]!, g.skat[1]!] : null,
    passed,
    shoved: g.ramsch?.shoved ?? [],
    open: g.contract?.ouvert && g.declarer !== null && !mine ? [...g.hands[g.declarer]] : null,
  };
}

/** Kontra and Re, as far as somebody may say them now. They are never asked for: whoever says nothing plays on. */
export function announcements(g: GameState): Action[] {
  const kontra = ([0, 1, 2] as Seat[])
    .filter((seat) => whyNotKontra(viewOf(g, seat)) === null)
    .map((seat): Action => ({ type: 'kontra', seat }));
  const re = g.declarer !== null && whyNotRe(viewOf(g, g.declarer)) === null;
  return re ? [...kontra, { type: 're' }] : kontra;
}

/**
 * All legal actions for the player to act. Not the declaration, which has thousands, nor Kontra and Re, which nobody has to
 * say.
 */
export function legalActions(g: GameState): Action[] {
  switch (g.phase) {
    case 'bidding':
      return legalBidActions(g.bidding);
    case 'push':
      return g.skat.length > 0
        ? [{ type: 'pickup' }, { type: 'shove' }]
        : pairs(g.hands[toAct(g)!].filter((c) => !isJack(c))).map(
            (cards): Action => ({ type: 'push', cards }),
          );
    case 'skat':
      return [{ type: 'pickup' }, ...handContracts(g).map((c): Action => ({ type: 'declare', contract: c }))];
    case 'play':
      return legalCards(g.hands[toAct(g)!], g.trick, g.contract!.game).map(
        (c): Action => ({ type: 'play', card: c }),
      );
    default:
      return [];
  }
}

const pairs = (cards: readonly Card[]): Pair[] =>
  cards.flatMap((a, i) => cards.slice(i + 1).map((b): Pair => [a, b]));

function handContracts(g: GameState): Contract[] {
  const games: Game[] = [...SUIT_GAMES, GRAND];
  const out = games.map((game) => contract(game, { hand: true }));
  for (const ouvert of [false, true]) {
    const c = contract(NULL, { hand: true, ouvert });
    if (nullValue(true, ouvert) >= g.bid) out.push(c);
  }
  return out;
}
