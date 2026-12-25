/**
 * What the learner has done, and the settings. Lives in localStorage; inside a claude.ai artifact it is also
 * kept in the page's private per-person storage, so that phone and laptop share it. Everything here can fail
 * quietly: the app must work with an empty, read-only or missing store.
 */
import { useEffect, useState } from 'preact/hooks';
import type { Strength } from '../ai/types.ts';
import { type HouseRules, PUB_RULES } from '../engine/index.ts';

export interface Settings {
  /** B D K A instead of J Q K A on the cards. */
  germanLetters: boolean;
  /** The German word beside an English one where it comes up first. */
  germanWords: boolean;
  /** How the two others play. Null until the learner chooses: then it grows with the level (`strengthOf`). */
  strength: Strength | null;
  /** Who bids for the learner. Null until the learner chooses: skipped before level 2 (`skipsAuction`). */
  auction: 'skip' | 'bid' | null;
  /** By the book, or as in the pub. Null until the learner chooses: by the book before level 8 (`rulesOf`). */
  rules: 'official' | 'pub' | null;
  /** What the learner's pub has agreed on. Remembered also while the rules are official. */
  pub: HouseRules;
  /** Coach speaks after every card, only after mistakes, or only when asked. */
  coach: 'always' | 'mistakes' | 'asked';
  /** Show the memory aid (trumps out, points, fulls) during play. */
  tracker: boolean;
  /** Computer players may use the coarse sayings. */
  coarse: boolean;
  /** Computer players say things at all. */
  chatter: boolean;
  speed: 'slow' | 'normal' | 'fast';
}

export interface DrillRecord {
  right: number;
  total: number;
  /** Longest run without a mistake. */
  best: number;
  last: number;
}

export interface GameRecord {
  /** Deal number, to play it again. */
  seed: number;
  dealer: 0 | 1 | 2;
  at: number;
  /** Was the learner declarer? null = everybody passed. */
  declarer: 0 | 1 | 2 | null;
  won: boolean;
  /** Score on the sheet for each seat, tournament style: a Kontra counts once, a Ramsch not at all. */
  scores: [number, number, number];
  /** The same as the pub writes it down, if a house rule has changed it. */
  pub?: [number, number, number];
  /** Moves of the learner by verdict of the coach. */
  verdicts?: { best: number; good: number; slip: number; mistake: number; blunder: number };
}

export interface Progress {
  v: 1;
  /** Time of the last change. */
  at: number;
  /** Time of the last clean slate. Whatever another device remembers from before it is dropped. */
  since: number;
  /** Scenario, annotated game or quiz id → time it was last solved. */
  done: Record<string, number>;
  /** Scenario id → time of the last try that went wrong; those come back first until they are solved. */
  missed: Record<string, number>;
  drills: Record<string, DrillRecord>;
  games: GameRecord[];
  /** Level id → the bookmark in its lesson. An empty part means that the lesson has been read to the end. */
  reading: Record<string, Bookmark>;
  settings: Settings;
  /** Time of the last change of the settings. `at` moves with everything that is done, so it says nothing about them. */
  chosen: number;
}

export interface Bookmark {
  /** Anchor of the section. */
  part: string;
  at: number;
}

export const DEFAULTS: Progress = {
  v: 1,
  at: 0,
  since: 0,
  done: {},
  missed: {},
  drills: {},
  games: [],
  reading: {},
  settings: {
    germanLetters: false,
    germanWords: true,
    strength: null,
    auction: null,
    rules: null,
    pub: PUB_RULES,
    coach: 'mistakes',
    tracker: true,
    coarse: true,
    chatter: true,
    speed: 'normal',
  },
  chosen: 0,
};

const KEY = 'reizend.progress';
const MAX_GAMES = 300;

const isObject = (x: unknown): x is Record<string, unknown> =>
  !!x && typeof x === 'object' && !Array.isArray(x);
const oneOf = <V>(x: unknown, all: readonly V[], or: V): V => (all.includes(x as V) ? (x as V) : or);
const flag = (x: unknown, or: boolean): boolean => (typeof x === 'boolean' ? x : or);
/** A moment, or a number of things: finite, and not less than nothing. */
const isCount = (x: unknown): x is number => Number.isFinite(x) && (x as number) >= 0;
const time = (x: unknown): number => (isCount(x) ? x : 0);
const times = (x: unknown): Record<string, number> =>
  isObject(x)
    ? Object.fromEntries(Object.entries(x).filter((e): e is [string, number] => isCount(e[1])))
    : {};

const bookmarks = (x: unknown): Record<string, Bookmark> =>
  isObject(x)
    ? Object.fromEntries(
        Object.entries(x).flatMap(([id, b]) =>
          isObject(b) && typeof b['part'] === 'string' && isCount(b['at'])
            ? [[id, { part: b['part'], at: b['at'] }]]
            : [],
        ),
      )
    : {};

/** Something that should be a T: each of its keys may be there, with anything at all behind it. */
type Stored<T> = { readonly [K in keyof T]?: unknown };

const isDrillRecord = (x: unknown): x is DrillRecord => {
  if (!isObject(x)) return false;
  const r: Stored<DrillRecord> = x;
  return isCount(r.right) && isCount(r.total) && isCount(r.best) && isCount(r.last);
};

const isSeat = (x: unknown): boolean => x === 0 || x === 1 || x === 2;
const isTriple = (x: unknown): boolean => Array.isArray(x) && x.length === 3 && x.every(Number.isFinite);
const VERDICTS = ['best', 'good', 'slip', 'mistake', 'blunder'];
const isGameRecord = (x: unknown): x is GameRecord => {
  if (!isObject(x)) return false;
  const g: Stored<GameRecord> = x;
  const v = g.verdicts;
  return (
    Number.isFinite(g.seed) &&
    isCount(g.at) &&
    isSeat(g.dealer) &&
    (g.declarer === null || isSeat(g.declarer)) &&
    typeof g.won === 'boolean' &&
    isTriple(g.scores) &&
    (g.pub === undefined || isTriple(g.pub)) &&
    (v === undefined || (isObject(v) && VERDICTS.every((k) => isCount(v[k]))))
  );
};

/** Whatever was stored, by an older or a newer version or by accident: only what this version understands gets through. */
export function clean(x: unknown): Progress {
  const p: Stored<Progress> = isObject(x) ? x : {};
  const s: Stored<Settings> = isObject(p.settings) ? p.settings : {};
  const pub: Stored<HouseRules> = isObject(s.pub) ? s.pub : {};
  const d = DEFAULTS.settings;
  // Before the auction could be skipped, "club" was written down for everybody, chosen or not.
  const strength = s.strength === 'club' && !('auction' in s) ? null : s.strength;
  return {
    v: 1,
    at: time(p.at),
    since: time(p.since),
    done: times(p.done),
    missed: times(p.missed),
    drills: isObject(p.drills)
      ? Object.fromEntries(
          Object.entries(p.drills).filter((e): e is [string, DrillRecord] => isDrillRecord(e[1])),
        )
      : {},
    games: (Array.isArray(p.games) ? p.games : []).filter(isGameRecord).slice(-MAX_GAMES),
    reading: bookmarks(p.reading),
    settings: {
      germanLetters: flag(s.germanLetters, d.germanLetters),
      germanWords: flag(s.germanWords, d.germanWords),
      strength: oneOf<Strength | null>(strength, ['beginner', 'club', 'master'], d.strength),
      auction: oneOf<Settings['auction']>(s.auction, ['skip', 'bid'], d.auction),
      rules: oneOf<Settings['rules']>(s.rules, ['official', 'pub'], d.rules),
      pub: {
        kontra: oneOf(pub.kontra, ['off', 'bidders', 'anyone'], d.pub.kontra),
        ramsch: oneOf(pub.ramsch, ['off', 'plain', 'push'], d.pub.ramsch),
      },
      coach: oneOf(s.coach, ['always', 'mistakes', 'asked'], d.coach),
      tracker: flag(s.tracker, d.tracker),
      coarse: flag(s.coarse, d.coarse),
      chatter: flag(s.chatter, d.chatter),
      speed: oneOf(s.speed, ['slow', 'normal', 'fast'], d.speed),
    },
    // Older versions did not note it. What they did last is the best guess.
    chosen: time('chosen' in p ? p.chosen : p.at),
  };
}

function readLocal(): Progress {
  try {
    return clean(JSON.parse(localStorage.getItem(KEY) ?? 'null'));
  } catch {
    return clean(null);
  }
}

/**
 * Of two entries for the same thing the one with the higher first number, if these are equal the second one, and so on. If all
 * are equal any rule will do, as long as every device follows the same one: otherwise they would never agree.
 */
function better<T>(x: T, y: T, rank: (x: T) => readonly number[]): T {
  const [a, b] = [rank(x), rank(y)];
  const i = a.findIndex((n, k) => n !== b[k]);
  if (i >= 0) return a[i]! > b[i]! ? x : y;
  return JSON.stringify(sorted(x)) >= JSON.stringify(sorted(y)) ? x : y;
}

/** Everything that either side has and that is worth keeping, and one entry where both have something. */
function join<T>(
  a: Record<string, T>,
  b: Record<string, T>,
  worthKeeping: (x: T) => boolean,
  choose: (x: T, y: T) => T,
): Record<string, T> {
  const out = new Map<string, T>();
  for (const [k, x] of [...Object.entries(a), ...Object.entries(b)]) {
    const y = out.get(k);
    if (worthKeeping(x)) out.set(k, y === undefined ? x : choose(x, y));
  }
  return Object.fromEntries(out);
}

/**
 * Joins two histories: what was solved or played on either device stays, the newer settings win, a clean slate stays
 * clean. Of two records of the same drill the longer one counts, because nobody can say how much they have in common.
 * It does not matter who asks, how often, or in which order more than two meet. (One exception: a long drill record from
 * before a clean slate can hide a short one from after it, if the two meet before either has heard of the slate.)
 */
export function merge(a: Progress, b: Progress): Progress {
  const since = Math.max(a.since, b.since);
  const fresh = (t: number): boolean => t >= since;
  const done = join(a.done, b.done, fresh, Math.max);
  const missed = join(a.missed, b.missed, fresh, Math.max);
  // Solved on one device after it went wrong on the other: then it is solved.
  const solvedSince = (k: string, t: number): boolean => Object.hasOwn(done, k) && done[k]! >= t;
  const byDeal = (p: Progress): Record<string, GameRecord> =>
    Object.fromEntries(p.games.map((g) => [`${g.at}-${g.seed}`, g]));
  const games = join(
    byDeal(a),
    byDeal(b),
    (g) => fresh(g.at),
    (x, y) => better(x, y, () => []),
  );
  const choice = ({ chosen, settings }: Progress) => ({ chosen, settings });
  return clean({
    v: 1,
    at: Math.max(a.at, b.at),
    since,
    done,
    missed: Object.fromEntries(Object.entries(missed).filter(([k, t]) => !solvedSince(k, t))),
    drills: join(
      a.drills,
      b.drills,
      (d) => fresh(d.last),
      (x, y) => better(x, y, (d) => [d.total, d.last]),
    ),
    games: Object.values(games).sort((x, y) => x.at - y.at || x.seed - y.seed),
    reading: join(
      a.reading,
      b.reading,
      (m) => fresh(m.at),
      (x, y) => better(x, y, (m) => [m.at]),
    ),
    ...better(choice(a), choice(b), (x) => [x.chosen]),
  });
}

let state: Progress = readLocal();
const listeners = new Set<() => void>();

interface DocRef {
  get: () => Promise<{ exists: boolean; data: () => unknown; metadata?: { fromCache?: boolean } }>;
  set: (x: unknown) => Promise<void>;
}
let remote: DocRef | null = null;
let timer: ReturnType<typeof setTimeout> | null = null;
let busy = false;

function keep(): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    /* private mode or full: keep going without */
  }
}

const plain = (p: Progress): Progress => JSON.parse(JSON.stringify(p)) as Progress;
const same = (a: Progress, b: Progress): boolean => JSON.stringify(sorted(a)) === JSON.stringify(sorted(b));
/** Key order must not matter when two histories are compared. */
function sorted(x: unknown): unknown {
  if (Array.isArray(x)) return x.map(sorted);
  if (!x || typeof x !== 'object') return x;
  return Object.fromEntries(
    Object.entries(x)
      .sort(([a], [b]) => (a < b ? -1 : 1))
      .map(([k, v]) => [k, sorted(v)]),
  );
}

/** What is done in one tab shows up in the others. */
if (typeof addEventListener === 'function')
  addEventListener('storage', (e) => {
    if (e.key !== KEY) return;
    state = merge(state, readLocal());
    for (const f of listeners) f();
  });

function schedule(ms = 1500): void {
  if (!remote) return;
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => {
    timer = null;
    void sync();
  }, ms);
}

/**
 * Reads what is stored, joins it with what is known here, and writes only if that is news. Writing replaces the
 * whole document, so it never happens on the strength of a cached or failed read.
 */
async function sync(): Promise<void> {
  if (!remote) return;
  if (busy) return schedule();
  busy = true;
  try {
    const snap = await remote.get();
    const stored = snap.exists ? clean(snap.data()) : null;
    const before = state;
    if (stored) state = merge(state, stored);
    if (!same(before, state)) {
      keep();
      for (const f of listeners) f();
    }
    if (!snap.metadata?.fromCache && state.at > 0 && (!stored || !same(state, stored)))
      await remote.set(plain(state));
  } catch {
    /* offline or refused: this browser remembers, and the next change tries again */
  }
  busy = false;
}

export function update(change: (p: Progress) => Progress): void {
  // Another tab may have written since: join its history instead of overwriting it.
  state = clean({ ...change(merge(state, readLocal())), at: Date.now() });
  keep();
  schedule();
  for (const f of listeners) f();
}

export const progress = (): Progress => state;

export function useProgress(): Progress {
  const [, tick] = useState(0);
  useEffect(() => {
    const f = (): void => tick((n) => n + 1);
    listeners.add(f);
    return () => {
      listeners.delete(f);
    };
  }, []);
  return state;
}

export const setSettings = (s: Partial<Settings>): void =>
  update((p) => ({ ...p, settings: { ...p.settings, ...s }, chosen: Date.now() }));

export const markDone = (id: string): void =>
  update((p) => {
    const missed = { ...p.missed };
    delete missed[id];
    return { ...p, done: { ...p.done, [id]: Date.now() }, missed };
  });

export const markMissed = (id: string): void =>
  update((p) => ({ ...p, missed: { ...p.missed, [id]: Date.now() } }));

/** Puts the bookmark into a lesson. */
export const markReading = (id: string, part: string): void =>
  update((p) => ({ ...p, reading: { ...p.reading, [id]: { part, at: Date.now() } } }));

/** Wipes everything but the settings, here and at the next visit on every other device. */
export const cleanSlate = (): void =>
  update((p) => ({ ...DEFAULTS, since: Date.now(), settings: p.settings, chosen: p.chosen }));

export const recordDrill = (id: string, right: boolean, streak: number): void =>
  update((p) => {
    const d = p.drills[id] ?? { right: 0, total: 0, best: 0, last: 0 };
    return {
      ...p,
      drills: {
        ...p.drills,
        [id]: {
          right: d.right + (right ? 1 : 0),
          total: d.total + 1,
          best: Math.max(d.best, streak),
          last: Date.now(),
        },
      },
    };
  });

export const recordGame = (g: GameRecord): void => update((p) => ({ ...p, games: [...p.games, g] }));

/** Connects to the artifact's private storage if there is one. Call once after the first render. */
export async function connectStore(): Promise<void> {
  const { claude } = globalThis as { claude?: { use?: (n: string) => Promise<unknown> } };
  if (!claude?.use) return;
  try {
    const [db, user] = (await Promise.all([claude.use('db'), claude.use('user')])) as [
      { doc: (path: string) => DocRef } | null,
      { id: () => Promise<string | null> } | null,
    ];
    const id = await user?.id();
    if (!db || !id) return;
    remote = db.doc(`data/users/${id}/progress`);
    await sync();
  } catch {
    /* offline or not allowed: localStorage is enough */
  }
}
