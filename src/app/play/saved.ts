/**
 * What the table keeps across reloads, and the check at the door: whatever lies in the store may come from an older version,
 * from a newer one, or be damaged. Only what this version understands gets in. The rest is left out, piece by piece, so that a
 * broken deal does not cost the score sheet.
 */
import { type GameState, OFFICIAL_RULES, RAMSCH, type Seat } from '../../engine/index.ts';
import { type Deal, type Move, type Prefs, replayLog, type SheetRow, WISHES, type Wish } from './state.ts';

export interface Saved {
  v: 1;
  deal: Deal | null;
  sheet: SheetRow[];
  prefs: Prefs;
  dealer: Seat | null;
  recent: string[];
  streaks: Record<string, number>;
}

/** Something that should be a T: each of its keys may be there, with anything at all behind it. */
type Stored<T> = { readonly [K in keyof T]?: unknown };

const isObject = (x: unknown): x is Record<string, unknown> =>
  typeof x === 'object' && x !== null && !Array.isArray(x);
const isSeat = (x: unknown): x is Seat => x === 0 || x === 1 || x === 2;
const isWhole = (x: unknown): x is number => Number.isInteger(x) && (x as number) >= 0;
const isNumber = (x: unknown): x is number => Number.isFinite(x);
const isText = (x: unknown): x is string => typeof x === 'string';
const listOf = <T>(x: unknown, is: (y: unknown) => y is T): T[] => (Array.isArray(x) ? x.filter(is) : []);

const isContract = (x: unknown): boolean => isObject(x) && isWhole(x['game']) && x['game'] <= RAMSCH;

function isRow(x: unknown): x is SheetRow {
  if (!isObject(x)) return false;
  const r: Stored<SheetRow> = x;
  return (
    (r.declarer === null || isSeat(r.declarer)) &&
    (r.contract === null || isContract(r.contract)) &&
    isText(r.tops) &&
    typeof r.won === 'boolean' &&
    isNumber(r.score) &&
    (r.factor === undefined || isWhole(r.factor)) &&
    (r.ramsch === undefined || (Array.isArray(r.ramsch) && r.ramsch.length === 3 && r.ramsch.every(isNumber)))
  );
}

const isMove = (x: unknown): x is Move => {
  if (!isObject(x)) return false;
  const m: Stored<Move> = x;
  return (
    isWhole(m.id) &&
    isWhole(m.at) &&
    isObject(m.action) &&
    (m.advice === null || isObject(m.advice)) &&
    (m.review === null || (isObject(m.review) && isText(m.review['text'])))
  );
};

/** All 32 cards, each in one place, and three hands. */
function isPack(hands: unknown, ...others: unknown[]): boolean {
  if (!Array.isArray(hands) || hands.length !== 3 || !hands.every(Array.isArray)) return false;
  const cards = [...hands, ...others].flat(3);
  return cards.length === 32 && new Set(cards).size === 32 && cards.every((c) => isWhole(c) && c < 32);
}
const trickCards = (tricks: unknown): unknown =>
  Array.isArray(tricks) && tricks.map((t: unknown) => (isObject(t) ? t['cards'] : null));

/** A position in which play can begin: a new deal, or the one a puzzle asks about. */
function isPosition(x: unknown): x is GameState {
  if (!isObject(x) || !isObject(x['dealt']) || !isObject(x['bidding'])) return false;
  const g: Stored<GameState> = x;
  return (
    isPack(g.hands, g.trick, g.skat, trickCards(g.tricks)) &&
    isPack(x['dealt']['hands'], x['dealt']['skat']) &&
    Array.isArray(x['bidding']['history']) &&
    isSeat(g.dealer) &&
    isWhole(g.seed)
  );
}

/** A deal as this version knows it. The first version had neither house rules nor a skipped auction. */
function dealFrom(x: unknown): Deal | null {
  if (!isObject(x) || !isPosition(x['base']) || !Array.isArray(x['log']) || !Array.isArray(x['moves']))
    return null;
  const d = x as Stored<Deal> as Deal;
  const { base } = d;
  const deal: Deal = {
    ...d,
    base: {
      ...base,
      rules: base.rules ?? OFFICIAL_RULES,
      kontra: base.kontra ?? null,
      ramsch: base.ramsch ?? null,
    },
    moves: d.moves.filter((m) => isMove(m) && m.at < d.log.length),
    heard: Array.isArray(d.heard) ? d.heard : [],
    quizAfter: listOf(d.quizAfter, isWhole),
    talkLeft: isNumber(d.talkLeft) ? d.talkLeft : 0,
    skip: d.skip ?? false,
    given: d.given ?? false,
    settled: d.settled ?? null,
    silent: d.silent ?? null,
    chance: d.chance ?? null,
  };
  try {
    // Every word and every card has to be possible.
    replayLog(deal.base, deal.log);
    return deal;
  } catch {
    return null;
  }
}

/** What can be used of something that was kept; null if it is not the table of this app at all. */
export function savedFrom(x: unknown): Saved | null {
  if (!isObject(x) || x['v'] !== 1) return null;
  const s: Stored<Saved> = x;
  const p: Stored<Prefs> = isObject(s.prefs) ? s.prefs : {};
  return {
    v: 1,
    deal: dealFrom(s.deal),
    sheet: listOf(s.sheet, isRow),
    prefs: {
      wish: (WISHES as readonly unknown[]).includes(p.wish) ? (p.wish as Wish) : 'any',
      test: p.test === true,
      voice: p.voice === true,
    },
    dealer: isSeat(s.dealer) ? s.dealer : null,
    recent: listOf(s.recent, isText),
    streaks: isObject(s.streaks)
      ? Object.fromEntries(Object.entries(s.streaks).filter((e): e is [string, number] => isWhole(e[1])))
      : {},
  };
}
