/** What the table remembers, as plain data, and the pure functions that read it. */
import type { BidAdvice, DeclareAdvice, PlayAdvice, SkatAdvice } from '../../ai/types.ts';
import type { MoveReview } from '../../coach/index.ts';
import {
  type Action,
  apply,
  type Card,
  type Contract,
  cardCode,
  cardsCode,
  declarerCards,
  type GameState,
  gameValue,
  matadors,
  NULL,
  newGame,
  type Seat,
} from '../../engine/index.ts';
import type { Settings } from '../progress.ts';
import { heldInPlay } from './cards-in-hand.ts';
import type { MemoryQuestion } from './memory.ts';
import { nextWord, PEOPLE } from './people.ts';
import { callDe } from './words.ts';

export type Wish = 'any' | 'alone' | 'defend';

export type Advice =
  | { kind: 'bid'; data: BidAdvice }
  | { kind: 'skat'; data: SkatAdvice }
  | { kind: 'declare'; data: DeclareAdvice }
  | { kind: 'play'; data: PlayAdvice };

/** One decision of the learner. */
export interface Move {
  id: number;
  /** The action is `log[at]`; the position before it is base + log up to `at`. */
  at: number;
  action: Action;
  /** Arrive a little later, from the background. */
  advice: Advice | null;
  review: MoveReview | null;
}

export interface Deal {
  base: GameState;
  log: Action[];
  moves: Move[];
  /** Set when this deal must not count: known cards, a puzzle, or played on after going back. */
  practice: 'again' | 'seat' | 'puzzle' | 'rewind' | null;
  /** Already on the score sheet. */
  scored: boolean;
  /** Already in the history of games. */
  recorded: boolean;
  /** The end has been announced. */
  closed: boolean;
  takenBack: number;
  /** Sayings the regulars may still use in this deal, and those already heard. */
  talkLeft: number;
  heard: { seat: Seat; id: string }[];
  /** Tricks after which the memory test asks. */
  quizAfter: number[];
  lastQuiz: string;
  /** The coach bids for the learner and names the game; the learner sees the cards with the first trick. */
  skip?: boolean;
  /** These very cards were asked for, so the deal stays even if everybody passes. */
  given?: boolean;
}

export interface Bubble {
  n: number;
  seat: Seat;
  /** What is said in the auction or announced, with the number in digits. */
  call: { de: string; en: string; value?: number } | null;
  /** Id of a saying. */
  say: string | null;
}

/** A finished trick that is still lying on the table. */
export interface DoneTrick {
  leader: Seat;
  cards: Card[];
  winner: Seat;
  points: number;
  leaving: boolean;
}

export interface SheetRow {
  seed: number;
  dealer: Seat;
  declarer: Seat | null;
  contract: Contract | null;
  /** "with 2", "without 1"; empty for Null and for a deal that was passed in. */
  tops: string;
  won: boolean;
  /** For the declarer: the value, or minus twice the value. */
  score: number;
  /** Card points of the declarer, skat included. */
  points: number;
  takenBack: number;
}

export interface Prefs {
  wish: Wish;
  /** The memory aid is covered and the table asks instead. */
  test: boolean;
  /** Read calls and sayings aloud. */
  voice: boolean;
}

export interface TableState {
  deal: Deal | null;
  game: GameState | null;
  done: DoneTrick | null;
  /** The regular whose move is awaited. */
  thinking: Seat | null;
  shuffling: boolean;
  /** The coach's opinion on the decision the learner has to make now. */
  advice: Advice | null;
  bubbles: readonly [Bubble | null, Bubble | null, Bubble | null];
  quiz: { q: MemoryQuestion; picked: number | null } | null;
  sheet: SheetRow[];
  prefs: Prefs;
  /** Dealer of the next deal that counts. */
  dealer: Seat;
  recent: string[];
  streaks: Record<string, number>;
  /** The last thing that happened, for screen readers. */
  event: string;
}

export interface Saved {
  v: 1;
  deal: Deal | null;
  sheet: SheetRow[];
  prefs: Prefs;
  dealer: Seat;
  recent: string[];
  streaks: Record<string, number>;
}

/** Milliseconds a word, a card, a finished trick and its way to the winner take. */
export interface Pace {
  word: number;
  card: number;
  trick: number;
  sweep: number;
}

export const PACE: Record<Settings['speed'], Pace> = {
  slow: { word: 1100, card: 1400, trick: 2100, sweep: 420 },
  normal: { word: 750, card: 850, trick: 1300, sweep: 360 },
  fast: { word: 320, card: 360, trick: 650, sweep: 240 },
};

/** Short text for an action; a list of them identifies a position within a deal. */
export function actionCode(a: Action): string {
  switch (a.type) {
    case 'bid':
      return `b${a.value}`;
    case 'play':
      return cardCode(a.card);
    case 'declare': {
      const c = a.contract;
      const flags = [c.hand && 'h', c.schneiderAnnounced && 's', c.schwarzAnnounced && 'z', c.ouvert && 'o'];
      return `d${c.game}${flags.filter(Boolean).join('')}:${cardsCode([...(a.discard ?? [])].sort((x, y) => x - y))}`;
    }
    default:
      return a.type;
  }
}

export const replayLog = (base: GameState, log: readonly Action[]): GameState => log.reduce(apply, base);

/** The auction goes on behind closed doors. */
export const skipping = (s: Pick<TableState, 'deal' | 'game'>): boolean =>
  !!s.deal?.skip && !!s.game && s.game.phase !== 'play' && s.game.phase !== 'done';

/** What the coach would do, as an action. */
export function adviceAction(g: GameState, a: Advice): Action | null {
  if (a.kind === 'bid') return nextWord(g.bidding, a.data.limit);
  if (a.kind === 'skat')
    return a.data.pickup || !a.data.hand
      ? { type: 'pickup' }
      : { type: 'declare', contract: a.data.hand.contract };
  const o = a.data.options[0];
  if (!o) return null;
  if ('card' in o) return { type: 'play', card: o.card };
  return o.discard ? { type: 'declare', contract: o.contract, discard: o.discard } : null;
}

/** The position before the learner's `m`-th decision. */
export const positionBefore = (d: Deal, m: Move): GameState => replayLog(d.base, d.log.slice(0, m.at));

/** The same cards seen from the chair `k` places further on: the learner gets seat k's hand. */
export function turned(g: GameState, k: 1 | 2): GameState {
  const h = g.dealt.hands;
  const at = (s: number): Card[] => h[(s + k) % 3]!;
  return newGame(g.seed, ((g.dealer - k + 3) % 3) as Seat, {
    hands: [at(0), at(1), at(2)],
    skat: g.dealt.skat,
  });
}

/** The last word of everybody in the auction, as bubbles. */
export function callsOf(g: GameState, number: () => number): [Bubble | null, Bubble | null, Bubble | null] {
  const out: [Bubble | null, Bubble | null, Bubble | null] = [null, null, null];
  if (g.phase !== 'bidding' && g.phase !== 'skat') return out;
  for (const e of g.bidding.history)
    out[e.seat] = { n: number(), seat: e.seat, call: wordOf(e.seat, e.kind, e.value), say: null };
  return out;
}

export function wordOf(
  seat: Seat,
  kind: 'bid' | 'hold' | 'pass',
  value: number,
): NonNullable<Bubble['call']> {
  if (kind === 'pass') return { de: seat === 0 ? 'Weg' : PEOPLE[seat].pass, en: 'pass' };
  if (kind === 'hold') return { de: 'Ja', en: `yes to ${value}`, value };
  return { de: callDe(value), en: `${value}`, value };
}

export function sheetRow(g: GameState, takenBack: number): SheetRow {
  const r = g.result;
  const c = g.contract;
  let tops = '';
  if (r && c && c.game !== NULL && g.declarer !== null) {
    const m = matadors([...g.dealt.hands[g.declarer], ...g.dealt.skat], c.game);
    tops = `${m.with ? 'with' : 'without'} ${m.count}`;
  }
  return {
    seed: g.seed,
    dealer: g.dealer,
    declarer: r ? g.declarer : null,
    contract: r ? c : null,
    tops,
    won: r?.won ?? false,
    score: r?.score ?? 0,
    points: r?.declarerPoints ?? 0,
    takenBack,
  };
}

export interface SeatTotals {
  /** Sum of the game values, as written down in a pub. */
  plain: number;
  won: number;
  lost: number;
  /** With the bonuses of a tournament sheet: 50 per game won or lost, 40 for each game the others lost. */
  tournament: number;
}

export function totals(rows: readonly SheetRow[]): [SeatTotals, SeatTotals, SeatTotals] {
  return ([0, 1, 2] as Seat[]).map((s) => {
    const mine = rows.filter((r) => r.declarer === s);
    const plain = mine.reduce((n, r) => n + r.score, 0);
    const won = mine.filter((r) => r.won).length;
    const lost = mine.length - won;
    const others = rows.filter((r) => r.declarer !== null && r.declarer !== s && !r.won).length;
    return { plain, won, lost, tournament: plain + 50 * (won - lost) + 40 * others };
  }) as [SeatTotals, SeatTotals, SeatTotals];
}

/**
 * Card points the declarer needs: 61, or 90 if Schneider was announced or is the only thing that can still rescue an
 * overbid game. Null when points do not decide: in Null, with Schwarz announced, or when nothing can save the bid.
 */
export function declarerGoal(g: GameState, cards: readonly Card[] = declarerCards(g)): number | null {
  const c = g.contract;
  if (!c || c.game === NULL || c.schwarzAnnounced) return null;
  if (gameValue(cards, c).value >= g.bid) return c.schneiderAnnounced ? 90 : 61;
  return gameValue(cards, c, { schneider: true }).value >= g.bid ? 90 : null;
}

/** The same from the learner's chair. A defender cannot see that the declarer has overbid. */
export function goalOf(g: GameState): number | null {
  // In a hand game the skat stays closed until the end: only the ten cards in sight count.
  if (g.declarer === 0) return declarerGoal(g, g.pickedUp || g.phase === 'done' ? undefined : heldInPlay(g));
  const c = g.contract;
  if (!c || c.game === NULL || c.schwarzAnnounced) return null;
  return c.schneiderAnnounced ? 31 : 60;
}
