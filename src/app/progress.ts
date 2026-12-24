/**
 * What the learner has done, and the settings. Lives in localStorage; inside a claude.ai artifact it is also
 * kept in the page's private per-person storage, so that phone and laptop share it. Everything here can fail
 * quietly: the app must work with an empty, read-only or missing store.
 */
import { useEffect, useState } from 'preact/hooks';
import type { Strength } from '../ai/types.ts';

export interface Settings {
  /** B D K A instead of J Q K A on the cards. */
  germanLetters: boolean;
  strength: Strength;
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
  /** Score on the sheet for each seat, tournament style. */
  scores: [number, number, number];
  /** Moves of the learner by verdict of the coach. */
  verdicts?: { best: number; good: number; slip: number; mistake: number; blunder: number };
}

export interface Progress {
  v: 1;
  at: number;
  /** Scenario, annotated game or quiz id → time it was last solved. */
  done: Record<string, number>;
  /** Scenario id → number of tries that went wrong; those come back first. */
  missed: Record<string, number>;
  drills: Record<string, DrillRecord>;
  games: GameRecord[];
  settings: Settings;
}

export const DEFAULTS: Progress = {
  v: 1,
  at: 0,
  done: {},
  missed: {},
  drills: {},
  games: [],
  settings: {
    germanLetters: false,
    strength: 'club',
    coach: 'mistakes',
    tracker: true,
    coarse: true,
    chatter: true,
    speed: 'normal',
  },
};

const KEY = 'reizend.progress';
const MAX_GAMES = 300;

function clean(x: unknown): Progress {
  const p = (x && typeof x === 'object' ? x : {}) as Partial<Progress>;
  return {
    ...DEFAULTS,
    ...p,
    v: 1,
    done: { ...p.done },
    missed: { ...p.missed },
    drills: { ...p.drills },
    games: Array.isArray(p.games) ? p.games.slice(-MAX_GAMES) : [],
    settings: { ...DEFAULTS.settings, ...p.settings },
  };
}

function readLocal(): Progress {
  try {
    return clean(JSON.parse(localStorage.getItem(KEY) ?? 'null'));
  } catch {
    return clean(null);
  }
}

/** Joins two histories: nothing learned on either device is lost, the newer settings win. */
export function merge(a: Progress, b: Progress): Progress {
  const newer = a.at >= b.at ? a : b;
  const max = (x: Record<string, number>, y: Record<string, number>): Record<string, number> => {
    const out = { ...x };
    for (const [k, v] of Object.entries(y)) out[k] = Math.max(out[k] ?? 0, v);
    return out;
  };
  const drills = { ...a.drills };
  for (const [k, d] of Object.entries(b.drills)) if (!drills[k] || d.total > drills[k].total) drills[k] = d;
  const games = new Map([...a.games, ...b.games].map((g) => [`${g.at}-${g.seed}`, g]));
  return clean({
    v: 1,
    at: Math.max(a.at, b.at),
    done: max(a.done, b.done),
    missed: max(a.missed, b.missed),
    drills,
    games: [...games.values()].sort((x, y) => x.at - y.at),
    settings: newer.settings,
  });
}

let state: Progress = readLocal();
const listeners = new Set<() => void>();

interface DocRef {
  get(): Promise<{ exists: boolean; data(): unknown }>;
  set(x: unknown): Promise<void>;
}
let remote: DocRef | null = null;
let saving: ReturnType<typeof setTimeout> | null = null;

function store(): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    /* private mode or full: keep going without */
  }
  if (!remote) return;
  if (saving) clearTimeout(saving);
  saving = setTimeout(() => {
    saving = null;
    remote?.set(JSON.parse(JSON.stringify(state))).catch(() => {});
  }, 1500);
}

export function update(change: (p: Progress) => Progress): void {
  state = clean({ ...change(state), at: Date.now() });
  store();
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
  update((p) => ({ ...p, settings: { ...p.settings, ...s } }));

export const markDone = (id: string): void =>
  update((p) => {
    const missed = { ...p.missed };
    delete missed[id];
    return { ...p, done: { ...p.done, [id]: Date.now() }, missed };
  });

export const markMissed = (id: string): void =>
  update((p) => ({ ...p, missed: { ...p.missed, [id]: (p.missed[id] ?? 0) + 1 } }));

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
  const claude = (globalThis as { claude?: { use?(n: string): Promise<unknown> } }).claude;
  if (!claude?.use) return;
  try {
    const [db, user] = (await Promise.all([claude.use('db'), claude.use('user')])) as [
      { doc(path: string): DocRef } | null,
      { id(): Promise<string | null> } | null,
    ];
    const id = await user?.id();
    if (!db || !id) return;
    const ref = db.doc(`data/users/${id}/progress`);
    const snap = await ref.get();
    if (snap.exists) state = merge(state, clean(snap.data()));
    remote = ref;
    store();
    for (const f of listeners) f();
  } catch {
    /* offline or not allowed: localStorage is enough */
  }
}
