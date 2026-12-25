/**
 * Reads the table as a browser has kept it: written by this version, by an older one, or damaged. Nothing in it is taken on
 * trust. The deal begins anew with its cards and is played again word by word; if that does not work the cards are put
 * away, and the score sheet stays. An opinion of the coach that cannot be read is asked for once more.
 */
import {
  type Action,
  type Card,
  type Contract,
  contract,
  type GameState,
  type HouseRules,
  newGame,
  OFFICIAL_RULES,
  type Pair,
  type Seat,
} from '../../engine/index.ts';
import { type Deal, type Move, type Prefs, passedOut, replayLog, type SheetRow, WISHES } from './state.ts';

/** What has to survive a reload. */
export interface Saved {
  v: 1;
  deal: Deal | null;
  sheet: SheetRow[];
  prefs: Prefs;
  dealer: Seat;
  recent: string[];
  streaks: Record<string, number>;
}

/** Something that should be a T: each of its keys may be there, with anything at all behind it. */
type Stored<T> = { readonly [K in keyof T]?: unknown };

const isObject = (x: unknown): x is Record<string, unknown> =>
  typeof x === 'object' && x !== null && !Array.isArray(x);
const isCount = (x: unknown): x is number => Number.isSafeInteger(x) && Number(x) >= 0;
const isNumber = (x: unknown): x is number => Number.isFinite(x);
const isSeat = (x: unknown): x is Seat => x === 0 || x === 1 || x === 2;
const isCard = (x: unknown): x is Card => isCount(x) && x < 32;
const isPair = (x: unknown): x is Pair => Array.isArray(x) && x.length === 2 && x.every(isCard);
const isText = (x: unknown): x is string => typeof x === 'string';
const list = <T>(x: unknown, is: (y: unknown) => y is T): T[] => (Array.isArray(x) ? x.filter(is) : []);
const orNull = <T>(x: unknown, is: (y: unknown) => y is T): T | null => (is(x) ? x : null);

function readContract(x: unknown): Contract | null {
  if (!isObject(x)) return null;
  const c: Stored<Contract> = x;
  if (!isCount(c.game) || c.game > 6) return null;
  return contract(c.game as Contract['game'], {
    hand: c.hand === true,
    schneiderAnnounced: c.schneiderAnnounced === true,
    schwarzAnnounced: c.schwarzAnnounced === true,
    ouvert: c.ouvert === true,
  });
}

/** An action with nothing in it that does not belong there. Whether the rules allow it is seen when it is played. */
function readAction(x: unknown): Action {
  const a = isObject(x) ? x : {};
  const { type, value, card, cards, seat, discard } = a;
  switch (type) {
    case 'bid':
      if (isCount(value)) return { type, value };
      break;
    case 'play':
      if (isCard(card)) return { type, card };
      break;
    case 'push':
      if (isPair(cards)) return { type, cards };
      break;
    case 'kontra':
      if (isSeat(seat)) return { type, seat };
      break;
    case 'declare': {
      const named = readContract(a['contract']);
      if (named) return { type, contract: named, ...(isPair(discard) ? { discard } : {}) };
      break;
    }
    case 'hold':
    case 'pass':
    case 'pickup':
    case 'shove':
    case 're':
    case 'concede':
      return { type };
    default:
  }
  throw new Error('Nobody can have done this.');
}

const KONTRA: readonly unknown[] = ['bidders', 'anyone'] satisfies HouseRules['kontra'][];
const RAMSCH: readonly unknown[] = ['plain', 'push'] satisfies HouseRules['ramsch'][];
/** Older versions knew no house rules. */
function readRules(x: unknown): HouseRules {
  const r: Stored<HouseRules> = isObject(x) ? x : {};
  return {
    kontra: KONTRA.includes(r.kontra) ? (r.kontra as HouseRules['kontra']) : OFFICIAL_RULES.kontra,
    ramsch: RAMSCH.includes(r.ramsch) ? (r.ramsch as HouseRules['ramsch']) : OFFICIAL_RULES.ramsch,
  };
}

/** The first position, dealt anew from its 32 cards. */
function readBase(x: unknown): GameState {
  const g: Stored<GameState> = isObject(x) ? x : {};
  const dealt: Stored<GameState['dealt']> = isObject(g.dealt) ? g.dealt : {};
  const [a, b, c] = Array.isArray(dealt.hands) ? dealt.hands.map((h) => list(h, isCard)) : [];
  if (!isCount(g.seed) || !isSeat(g.dealer) || !a || !b || !c || !isPair(dealt.skat))
    throw new Error('Not a deal.');
  if ([a, b, c].some((h) => h.length !== 10)) throw new Error('Ten cards for everybody.');
  const fresh = newGame(g.seed, g.dealer, { hands: [a, b, c], skat: dealt.skat }, readRules(g.rules));
  // A Ramsch that was asked for begins after an auction in which nobody has said a word.
  return isObject(g.ramsch) ? passedOut(fresh) : fresh;
}

/** A puzzle begins in the middle of a deal. Its position is taken as it stands, if all 32 cards are in it. */
function readPosition(x: unknown): GameState {
  const fresh = readBase(x);
  const g = x as GameState;
  const cards: unknown[] = [g.hands, g.skat, g.trick, g.tricks.map((t) => t.cards)].flat(3);
  if (cards.length !== 32 || new Set(cards).size !== 32 || !cards.every(isCard))
    throw new Error('Some cards are missing.');
  return { ...fresh, ...g };
}

/** The list that belongs to each kind of opinion. The screens go through it, so it has to be one. */
const LISTS: ReadonlyMap<unknown, string | null> = new Map([
  ['bid', 'games'],
  ['skat', null],
  ['declare', 'options'],
  ['push', 'options'],
  ['kontra', null],
  ['play', 'options'],
]);
function isAdvice(x: unknown): x is NonNullable<Move['advice']> {
  if (!isObject(x) || !LISTS.has(x['kind']) || !isObject(x['data'])) return false;
  const name = LISTS.get(x['kind']);
  return !name || Array.isArray(x['data'][name]);
}

/** What the learner has decided, as far as it is what stands in the log. */
function readMoves(x: unknown, log: readonly Action[]): Move[] {
  const moves: Move[] = [];
  for (const entry of Array.isArray(x) ? x : []) {
    const m: Stored<Move> = isObject(entry) ? entry : {};
    const { id, at, advice, review } = m;
    if (!isCount(id) || !isCount(at) || moves.some((y) => y.id === id || y.at >= at)) continue;
    const action = log[at];
    if (!action) continue;
    const known = orNull(advice, isAdvice);
    const verdict = known && isObject(review) ? (review as unknown as Move['review']) : null;
    moves.push({ id, at, action, advice: known, review: verdict });
  }
  return moves;
}

const PRACTICE: readonly unknown[] = ['again', 'seat', 'puzzle', 'rewind'] satisfies Deal['practice'][];

function readDeal(x: unknown): Deal | null {
  if (!isObject(x)) return null;
  const d: Stored<Deal> = x;
  try {
    const base = d.practice === 'puzzle' ? readPosition(d.base) : readBase(d.base);
    const log = (Array.isArray(d.log) ? d.log : []).map(readAction);
    const over = replayLog(base, log).phase === 'done';
    const chance: Stored<NonNullable<Deal['chance']>> = isObject(d.chance) ? d.chance : {};
    return {
      base,
      log,
      moves: readMoves(d.moves, log),
      practice: PRACTICE.includes(d.practice) ? (d.practice as Deal['practice']) : null,
      scored: over && d.scored === true,
      recorded: over && d.scored === true && d.recorded === true,
      closed: over && d.closed === true,
      talkLeft: isNumber(d.talkLeft) ? d.talkLeft : 0,
      heard: list(
        d.heard,
        (h): h is Deal['heard'][number] => isObject(h) && isSeat(h['seat']) && isText(h['id']),
      ),
      quizAfter: list(d.quizAfter, isCount),
      lastQuiz: isText(d.lastQuiz) ? d.lastQuiz : '',
      skip: d.skip === true,
      given: d.given === true,
      settled: orNull(d.settled, isCount),
      silent: orNull(d.silent, isCount),
      chance:
        isCount(chance.at) && isObject(chance.data) ? { at: chance.at, data: chance.data as never } : null,
    };
  } catch {
    return null;
  }
}

/** A row that cannot be read is left out: a sum with a hole in it is worse than a missing row. */
function readRow(x: unknown): SheetRow[] {
  if (!isObject(x)) return [];
  const r: Stored<SheetRow> = x;
  const { declarer, tops, won, score, factor, ramsch } = r;
  const ok =
    (declarer === null || isSeat(declarer)) &&
    typeof won === 'boolean' &&
    isNumber(score) &&
    (factor === undefined || (isCount(factor) && factor > 0)) &&
    (ramsch === undefined || (Array.isArray(ramsch) && ramsch.length === 3 && ramsch.every(isNumber)));
  if (!ok) return [];
  return [
    {
      declarer,
      contract: readContract(r.contract),
      tops: isText(tops) ? tops : '',
      won,
      score,
      ...(factor === undefined ? {} : { factor }),
      ...(ramsch === undefined ? {} : { ramsch: ramsch as NonNullable<SheetRow['ramsch']> }),
    },
  ];
}

function readPrefs(x: unknown): Prefs {
  const p: Stored<Prefs> = isObject(x) ? x : {};
  return {
    wish: WISHES.find((w) => w === p.wish) ?? 'any',
    test: p.test === true,
    voice: p.voice === true,
  };
}

/** The table as it was left, or null if this is no table at all. */
export function readSaved(x: unknown): Saved | null {
  if (!isObject(x)) return null;
  const s: Stored<Saved> = x;
  if (s.v !== 1) return null;
  const streaks = isObject(s.streaks) ? Object.entries(s.streaks).filter(([, n]) => isCount(n)) : [];
  return {
    v: 1,
    deal: readDeal(s.deal),
    sheet: Array.isArray(s.sheet) ? s.sheet.flatMap(readRow) : [],
    prefs: readPrefs(s.prefs),
    dealer: isSeat(s.dealer) ? s.dealer : 0,
    recent: list(s.recent, isText),
    streaks: Object.fromEntries(streaks) as Saved['streaks'],
  };
}
