import {
  applyBid,
  type BidAction,
  type BidState,
  forehand,
  legalBidActions,
  nextSeat,
  positionOf,
  type Seat,
  startBidding,
} from './bidding.ts';
import { type Card, cardName, DECK, sumPoints } from './cards.ts';
import {
  type Game,
  GRAND,
  legalCards,
  NULL,
  SUIT_GAMES,
  trickPoints,
  whyIllegal,
  winningIndex,
} from './rules.ts';
import { type Contract, contract, gameValue, nullValue, type Settlement, settle } from './value.ts';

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

export interface Deal {
  /** Indexed by seat. */
  hands: [Card[], Card[], Card[]];
  skat: [Card, Card];
}

/** Deals the way it is done at the table: three each, two to the skat, four each, three each. */
export function deal(seed: number, dealer: Seat): Deal {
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

export type Phase = 'bidding' | 'skat' | 'declare' | 'play' | 'done';

export interface GameState {
  seed: number;
  dealer: Seat;
  dealt: Deal;
  phase: Phase;
  hands: [Card[], Card[], Card[]];
  /** Before the declarer picks up: the dealt skat. Afterwards: the two cards put away. */
  skat: Card[];
  bidding: BidState;
  declarer: Seat | null;
  /** The number that won the auction. */
  bid: number;
  pickedUp: boolean;
  contract: Contract | null;
  /** Who led the current trick. */
  leader: Seat;
  trick: Card[];
  tricks: Trick[];
  /** Null once everyone has passed ("eingepasst"). */
  result: Settlement | null;
}

export type Action =
  | BidAction
  | { type: 'pickup' }
  /** Put two cards away (after picking up) and name the game; or name a hand game without looking. */
  | { type: 'declare'; contract: Contract; discard?: [Card, Card] }
  | { type: 'play'; card: Card }
  /** The declarer gives up. Allowed only before their second card, as in the official rules. */
  | { type: 'concede' };

export function newGame(seed: number, dealer: Seat, dealt: Deal = deal(seed, dealer)): GameState {
  const all = [...dealt.hands.flat(), ...dealt.skat];
  if (all.length !== 32 || new Set(all).size !== 32)
    throw new Error('A deal needs all 32 cards exactly once.');
  return {
    seed,
    dealer,
    dealt,
    phase: 'bidding',
    hands: [[...dealt.hands[0]], [...dealt.hands[1]], [...dealt.hands[2]]],
    skat: [...dealt.skat],
    bidding: startBidding(dealer),
    declarer: null,
    bid: 0,
    pickedUp: false,
    contract: null,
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

export function apply(g: GameState, a: Action): GameState {
  switch (a.type) {
    case 'bid':
    case 'hold':
    case 'pass': {
      if (g.phase !== 'bidding') throw new Error('The auction is over.');
      const bidding = applyBid(g.bidding, a, g.dealer);
      if (bidding.stage !== 'done') return { ...g, bidding };
      if (bidding.winner === null) return { ...g, bidding, phase: 'done' };
      return { ...g, bidding, phase: 'skat', declarer: bidding.winner, bid: bidding.value };
    }
    case 'pickup': {
      if (g.phase !== 'skat' || g.declarer === null) throw new Error('There is no skat to pick up now.');
      const hands = copyHands(g);
      hands[g.declarer] = [...hands[g.declarer], ...g.skat];
      return { ...g, hands, skat: [], pickedUp: true, phase: 'declare' };
    }
    case 'declare': {
      if ((g.phase !== 'skat' && g.phase !== 'declare') || g.declarer === null)
        throw new Error('There is nothing to declare now.');
      const c = contract(a.contract.game, { ...a.contract });
      const problem = whyNotDeclare(g, c, a.discard);
      if (problem) throw new Error(problem);
      const hands = copyHands(g);
      let skat = g.skat;
      if (g.pickedUp) {
        skat = [...a.discard!];
        hands[g.declarer] = hands[g.declarer].filter((x) => !skat.includes(x));
      }
      return { ...g, hands, skat, contract: c, phase: 'play', leader: forehand(g.dealer) };
    }
    case 'play':
      return playCard(g, a.card);
    case 'concede': {
      if (g.phase !== 'play' || g.declarer === null) throw new Error('There is no game to concede.');
      if (!canConcede(g)) throw new Error('You can only concede while you still hold at least nine cards.');
      return finish(g, true);
    }
  }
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
  const side = pointsBySide(g);
  const declarerTricks = g.tricks.filter((t) => t.winner === g.declarer).length;
  const cards12 = declarerCards(g);
  const isNull = g.contract!.game === NULL;
  const result = settle(cards12, g.contract!, g.bid, {
    // A conceded game is lost at its plain value, so avoid counting it as Schneider or Schwarz.
    declarerPoints: conceded && !isNull ? 60 : side.declarer + sumPoints(g.skat),
    declarerTricks: conceded ? 1 : declarerTricks,
    defenderTricks: conceded ? 1 : g.tricks.length - declarerTricks,
  });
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
  phase: Phase;
  hand: Card[];
  bidding: BidState;
  declarer: Seat | null;
  bid: number;
  contract: Contract | null;
  leader: Seat;
  trick: Card[];
  tricks: Trick[];
  /** The two cards put away, if this player is the declarer and picked up the skat. */
  skat: [Card, Card] | null;
  /** The declarer's remaining cards when the game is played open. */
  open: Card[] | null;
}

export function viewOf(g: GameState, seat: Seat): View {
  const mine = seat === g.declarer;
  return {
    seat,
    dealer: g.dealer,
    phase: g.phase,
    hand: [...g.hands[seat]],
    bidding: g.bidding,
    declarer: g.declarer,
    bid: g.bid,
    contract: g.contract,
    leader: g.leader,
    trick: [...g.trick],
    tricks: g.tricks,
    skat: mine && g.pickedUp && g.skat.length === 2 ? [g.skat[0]!, g.skat[1]!] : null,
    open: g.contract?.ouvert && g.declarer !== null && !mine ? [...g.hands[g.declarer]] : null,
  };
}

/** All legal actions for the player to act. Declarations are listed without discards. */
export function legalActions(g: GameState): Action[] {
  switch (g.phase) {
    case 'bidding':
      return legalBidActions(g.bidding);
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

function handContracts(g: GameState): Contract[] {
  const games: Game[] = [...SUIT_GAMES, GRAND];
  const out = games.map((game) => contract(game, { hand: true }));
  for (const ouvert of [false, true]) {
    const c = contract(NULL, { hand: true, ouvert });
    if (nullValue(true, ouvert) >= g.bid) out.push(c);
  }
  return out;
}

/** Would this game cover the bid on the cards known now? (Schneider may still rescue it later.) */
export const coversBid = (cards: readonly Card[], c: Contract, bid: number): boolean =>
  gameValue(cards, c).value >= bid;

/** "Forehand led the ace of hearts" – short description of a move, for logs and screen readers. */
export function describePlay(g: GameState, seat: Seat, c: Card): string {
  return `${positionOf(seat, g.dealer)} played the ${cardName(c)}`;
}
