/** Keeps the table across reloads. Every step may fail: private mode, a full store, no store at all. */
import { type Ai, createAi } from '../../ai/index.ts';
import type { GameState } from '../../engine/index.ts';
import { reached, rulesOf, skipsAuction, strengthOf } from '../learn-next.ts';
import { progress, recordDrill, recordGame } from '../progress.ts';
import { PACE, type Saved } from './state.ts';
import { type Deps, Table } from './table.ts';

const KEY = 'reizend.table';

interface Hot {
  data?: unknown;
  snapshot?: (f: () => unknown) => void;
}
const hot = (): Hot | undefined => (globalThis as { claude?: { hot?: Hot } }).claude?.hot;

const valid = (x: unknown): x is Saved =>
  !!x && typeof x === 'object' && (x as Saved).v === 1 && Array.isArray((x as Saved).sheet);

function load(): Saved | null {
  // A new version of the page was published while this one was open.
  const kept = (hot()?.data as { table?: unknown } | undefined)?.table;
  if (valid(kept)) return kept;
  try {
    const x: unknown = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    return valid(x) ? x : null;
  } catch {
    return null;
  }
}

let unsaved: Saved | null = null;
let timer: ReturnType<typeof setTimeout> | null = null;

function write(): void {
  if (timer) clearTimeout(timer);
  timer = null;
  if (!unsaved) return;
  try {
    localStorage.setItem(KEY, JSON.stringify(unsaved));
  } catch {
    /* the game goes on, it only does not survive a reload */
  }
  unsaved = null;
}

/** Writes a moment later, so that a tap never waits for the store, and at once when the page goes away. */
function save(s: Saved): void {
  unsaved = s;
  timer ??= setTimeout(write, 150);
}
if (typeof document !== 'undefined') {
  addEventListener('pagehide', write);
  document.addEventListener('visibilitychange', () => document.hidden && write());
}

/** The computer players are started when they are first needed, not when the page is rendered. */
let players: Ai | null = null;
const real = (): Ai => {
  players ??= createAi();
  return players;
};
export const ai: Ai = {
  bid: (v, s) => real().bid(v, s),
  skat: (v, s) => real().skat(v, s),
  declare: (v, s) => real().declare(v, s),
  push: (v, s) => real().push(v, s),
  kontra: (v, s) => real().kontra(v, s),
  play: (v, s) => real().play(v, s),
  act: (v, s) => real().act(v, s),
  openValues: (g) => real().openValues(g),
  hurry: () => players?.hurry?.(),
  dispose: () => {
    players?.dispose();
    players = null;
  },
};

const deps: Deps = {
  ai,
  settings: () => {
    const p = progress();
    return {
      ...p.settings,
      strength: strengthOf(p),
      auction: skipsAuction(p) ? 'skip' : 'bid',
      house: rulesOf(p),
      suitsOnly: !reached('grand', p),
    };
  },
  random: Math.random,
  pace: (s) => PACE[s],
  patience: 9000,
  save,
  recordGame,
  recordDrill,
};

let shared: Table | null = null;

/** The one table of the app. It keeps its cards while other tabs are open. */
export function theTable(): Table {
  if (!shared) {
    try {
      shared = new Table(deps, load());
    } catch {
      shared = new Table(deps, null);
    }
    try {
      hot()?.snapshot?.(() => ({ table: shared?.snapshot() }));
    } catch {
      /* only a convenience */
    }
  }
  return shared;
}

const ignore = (): void => undefined;

/** A table for one puzzle. It borrows the preferences and leaves sheet and store alone. */
export function puzzleTable(from: GameState): Table {
  const { prefs, recent } = theTable().snapshot();
  const t = new Table(
    { ...deps, save: ignore, recordGame: ignore },
    { v: 1, deal: null, sheet: [], prefs, dealer: 0, recent, streaks: {} },
  );
  t.playFrom(from, false);
  return t;
}
