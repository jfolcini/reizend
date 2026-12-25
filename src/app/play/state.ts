/** What the table remembers, as plain data, and the pure functions that read it. */
import type {
  BidAdvice,
  DeclareAdvice,
  KontraAdvice,
  PlayAdvice,
  PushAdvice,
  SkatAdvice,
} from '../../ai/types.ts';
import type { MoveReview } from '../../coach/index.ts';
import {
  type Action,
  apply,
  type Card,
  type Contract,
  cardCode,
  cardsCode,
  contract,
  declarerCards,
  type GameState,
  gameValue,
  isTrump,
  knowledge,
  matadors,
  NULL,
  newGame,
  OFFICIAL_RULES,
  RAMSCH,
  type RamschResult,
  type Seat,
  viewOf,
  whyNotKontra,
  whyNotRe,
} from '../../engine/index.ts';
import type { Settings } from '../progress.ts';
import { heldInPlay } from './cards-in-hand.ts';
import type { MemoryQuestion } from './memory.ts';
import { nextWord, PEOPLE, type Regular } from './people.ts';
import { callDe } from './words.ts';

/** What kind of cards the learner wants to practice with. */
export const WISHES = ['any', 'alone', 'defend', 'grand', 'null', 'ramsch'] as const;
export type Wish = (typeof WISHES)[number];

export type Advice =
  | { kind: 'bid'; data: BidAdvice }
  | { kind: 'skat'; data: SkatAdvice }
  | { kind: 'declare'; data: DeclareAdvice }
  | { kind: 'push'; data: PushAdvice }
  /** Kontra for a defender, Re for a declarer. */
  | { kind: 'kontra'; data: KontraAdvice }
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
  skip: boolean;
  /** These very cards were asked for, so the deal stays even if everybody passes. */
  given: boolean;
  /** Length of the log when the regulars had decided not to double. */
  settled: number | null;
  /** Length of the log when the learner decided to leave a Kontra unanswered. */
  silent: number | null;
  /** The learner's last chance to double: where it was (length of the log), and what the coach thought of it. */
  chance: { at: number; data: KontraAdvice } | null;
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
interface DoneTrick {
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
  /** For the declarer: the value, or minus twice the value, times the factor. */
  score: number;
  /** 2 after a Kontra, 4 after Kontra and Re. Missing on sheets that older versions have kept. */
  factor?: number;
  /** After a Ramsch: what each player writes down. */
  ramsch?: Triple;
  /** Card points of the declarer, skat included. */
  points: number;
  takenBack: number;
}
export type Triple = [number, number, number];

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
  /** The coach's opinion on Kontra or Re, as long as the learner may say it. */
  doubling: KontraAdvice | null;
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
    case 'kontra':
      return `k${a.seat}`;
    case 'push':
      return `p:${cardsCode([...a.cards].sort((x, y) => x - y))}`;
    default:
      return a.type;
  }
}

export const replayLog = (base: GameState, log: readonly Action[]): GameState => log.reduce(apply, base);

/** The auction goes on behind closed doors, until the game has been named. */
export const skipping = (s: Pick<TableState, 'deal' | 'game'>): boolean =>
  !!s.deal?.skip && !!s.game && ['bidding', 'skat', 'declare'].includes(s.game.phase);

/**
 * The regulars who may still double at this moment: Kontra as soon as the game has been named, Re as soon as Kontra has
 * been said. Nobody plays a card before they have made up their minds.
 */
export function whoMayDouble({ deal, game }: Pick<TableState, 'deal' | 'game'>): Regular[] {
  const last = deal?.log.at(-1)?.type;
  if (!deal || !game || (last !== 'declare' && last !== 'kontra')) return [];
  if (deal.settled === deal.log.length) return [];
  const mayNot = last === 'declare' ? whyNotKontra : whyNotRe;
  return ([1, 2] as const).filter((seat) => mayNot(viewOf(game, seat)) === null);
}

/** May the learner say Kontra now? It is never asked for: whoever plays a card has let it pass. */
export const mayKontra = (g: GameState | null): boolean => !!g && whyNotKontra(viewOf(g, 0)) === null;

/** Somebody has said Kontra to the learner's game, and nobody plays on before there is an answer. */
export const owesAnswer = ({ deal, game }: Pick<TableState, 'deal' | 'game'>): boolean =>
  !!deal &&
  !!game &&
  deal.log.at(-1)?.type === 'kontra' &&
  deal.silent !== deal.log.length &&
  whyNotRe(viewOf(game, 0)) === null;

/** What the coach would do, as an action. */
export function adviceAction(g: GameState, a: Advice): Action | null {
  if (a.kind === 'bid') return nextWord(g.bidding, a.data.limit);
  if (a.kind === 'skat')
    return a.data.pickup || !a.data.hand
      ? { type: 'pickup' }
      : { type: 'declare', contract: a.data.hand.contract };
  if (a.kind === 'kontra') {
    if (!a.data.say) return null;
    return g.declarer === 0 ? { type: 're' } : { type: 'kontra', seat: 0 };
  }
  if (a.kind === 'push') {
    const best = a.data.options[0];
    if (best) return { type: 'push', cards: best.cards };
    return { type: a.data.look ? 'pickup' : 'shove' };
  }
  const o = a.data.options[0];
  if (!o) return null;
  if ('card' in o) return { type: 'play', card: o.card };
  return o.discard ? { type: 'declare', contract: o.contract, discard: o.discard } : null;
}

/** The position before the learner's `m`-th decision. */
export const positionBefore = (d: Deal, m: Move): GameState => replayLog(d.base, d.log.slice(0, m.at));

/** A deal that everybody has passed: under the rules of a pub the Ramsch begins at once. */
export const passedOut = (g: GameState): GameState =>
  replayLog(g, [{ type: 'pass' }, { type: 'pass' }, { type: 'pass' }]);

/** The deal from its first word on; a Ramsch that was asked for begins after the auction once more. */
function anew(g: GameState, dealer: Seat, dealt: GameState['dealt']): GameState {
  const fresh = newGame(g.seed, dealer, dealt, g.rules);
  return g.ramsch ? passedOut(fresh) : fresh;
}
export const restarted = (base: GameState): GameState => anew(base, base.dealer, base.dealt);

/** The same cards seen from the chair `k` places further on: the learner gets seat k's hand. */
export function turned(base: GameState, k: 1 | 2): GameState {
  const h = base.dealt.hands;
  const at = (s: number): Card[] => h[(s + k) % 3]!;
  return anew(base, ((base.dealer - k + 3) % 3) as Seat, {
    hands: [at(0), at(1), at(2)],
    skat: base.dealt.skat,
  });
}

/** A stored deal, brought up to date: older versions knew no house rules, and not everything that is noted today. */
export const revivedDeal = (d: Deal): Deal => ({
  ...d,
  base: {
    ...d.base,
    rules: d.base.rules ?? OFFICIAL_RULES,
    kontra: d.base.kontra ?? null,
    ramsch: d.base.ramsch ?? null,
  },
  skip: d.skip ?? false,
  given: d.given ?? false,
  settled: d.settled ?? null,
  silent: d.silent ?? null,
  chance: d.chance ?? null,
});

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
  if (g.ramsch?.result) return ramschRow(g, g.ramsch.result, takenBack);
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
    factor: r?.factor ?? 1,
    points: r?.declarerPoints ?? 0,
    takenBack,
  };
}

const ramschRow = (g: GameState, r: RamschResult, takenBack: number): SheetRow => ({
  seed: g.seed,
  dealer: g.dealer,
  declarer: null,
  contract: contract(RAMSCH),
  tops: '',
  won: false,
  score: 0,
  factor: r.factor,
  ramsch: r.scores,
  points: 0,
  takenBack,
});

/** What a row changes in the three columns of the sheet. */
export function rowScores(r: SheetRow): Triple {
  if (r.ramsch) return r.ramsch;
  const out: Triple = [0, 0, 0];
  if (r.declarer !== null) out[r.declarer] = r.score;
  return out;
}

export interface SeatTotals {
  /** Sum of what was written down, as in a pub: with every Kontra and every Ramsch. */
  plain: number;
  /** Games as declarer. */
  won: number;
  lost: number;
  /**
   * What a tournament sheet would say: 50 per game won or lost, 40 for each game the others lost. There a Kontra does not
   * exist and a Ramsch is a deal that was thrown in.
   */
  tournament: number;
}

export function totals(rows: readonly SheetRow[]): [SeatTotals, SeatTotals, SeatTotals] {
  const of = (s: Seat): SeatTotals => {
    const mine = rows.filter((r) => r.declarer === s);
    const plain = rows.reduce((n, r) => n + rowScores(r)[s], 0);
    const single = mine.reduce((n, r) => n + r.score / (r.factor ?? 1), 0);
    const won = mine.filter((r) => r.won).length;
    const lost = mine.length - won;
    const others = rows.filter((r) => r.declarer !== null && r.declarer !== s && !r.won).length;
    return { plain, won, lost, tournament: single + 50 * (won - lost) + 40 * others };
  };
  return [of(0), of(1), of(2)];
}

/** Has anything on this sheet been decided by a rule of the pub? */
/**
 * What it costs to give up now. In a hand game nobody has seen the skat, and a jack in it would change the value. So the price is
 * that of the ten cards in the hand, with two harmless ones under the table.
 */
export function priceOfGivingUp(g: GameState): number {
  const v = viewOf(g, 0);
  const game = v.contract!.game;
  const harmless = (c: Card): number => (isTrump(c, game) ? 1 : 0);
  const [a, b] = [...knowledge(v).unseen].sort((x, y) => harmless(x) - harmless(y));
  const known = v.skat ? g : { ...g, skat: [a!, b!] };
  return -apply(known, { type: 'concede' }).result!.score;
}

export const hasPubScores = (rows: readonly SheetRow[]): boolean =>
  rows.some((r) => !!r.ramsch || (r.factor ?? 1) > 1);

/**
 * Card points the declarer needs: 61, or 90 if Schneider was announced or is the only thing that can still rescue an
 * overbid game. Null when points do not decide: in Null, with Schwarz announced, or when nothing can save the bid.
 */
export function declarerGoal(g: GameState, cards: readonly Card[] = declarerCards(g)): number | null {
  const c = g.contract;
  if (!c || c.game === NULL || c.game === RAMSCH || c.schwarzAnnounced) return null;
  if (gameValue(cards, c).value >= g.bid) return c.schneiderAnnounced ? 90 : 61;
  return gameValue(cards, c, { schneider: true }).value >= g.bid ? 90 : null;
}

/** The same from the learner's chair. A defender cannot see that the declarer has overbid. */
export function goalOf(g: GameState): number | null {
  // In a hand game the skat stays closed until the end: only the ten cards in sight count.
  if (g.declarer === 0) return declarerGoal(g, g.pickedUp || g.phase === 'done' ? undefined : heldInPlay(g));
  const c = g.contract;
  if (!c || c.game === NULL || c.game === RAMSCH || c.schwarzAnnounced) return null;
  return c.schneiderAnnounced ? 31 : 60;
}
