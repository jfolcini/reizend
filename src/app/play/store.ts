/** Keeps the table across reloads. Every step may fail: private mode, a full store, no store at all. */
import { type Ai, createAi } from '../../ai/index.ts';
import type { GameState } from '../../engine/index.ts';
import { reached, rulesOf, skipsAuction, strengthOf } from '../learn-next.ts';
import { progress, recordDrill, recordGame } from '../progress.ts';
import { readSaved, type Saved } from './saved.ts';
import { PACE } from './state.ts';
import { type Deps, Table } from './table.ts';

const KEY = 'reizend.table';

interface Hot {
  data?: unknown;
  snapshot?: (f: () => unknown) => void;
}
const hot = (): Hot | undefined => (globalThis as { claude?: { hot?: Hot } }).claude?.hot;

function stored(): Saved | null {
  try {
    return readSaved(JSON.parse(localStorage.getItem(KEY) ?? 'null'));
  } catch {
    return null;
  }
}
/** A new version of the page may have been published while this one was open. Then the table is handed over directly. */
const load = (): Saved | null =>
  readSaved((hot()?.data as { table?: unknown } | undefined)?.table) ?? stored();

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
/** Somebody has played on in another window while this one was out of sight. */
let outdated = false;
if (typeof document !== 'undefined') {
  addEventListener('pagehide', write);
  addEventListener('storage', (e) => {
    if (e.key !== KEY) return;
    if (document.hidden) outdated = true;
    else {
      const now = stored();
      if (!now || !shared) return;
      shared.takeOver(now);
      // What is waiting to be written was noted before that.
      if (unsaved) unsaved = shared.snapshot();
    }
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) return write();
    const now = outdated && stored();
    outdated = false;
    if (!now) return;
    // A late verdict may still be waiting to be written, on a table that is out of date.
    unsaved = null;
    shared?.reopen(now);
  });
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

/** The one table of the app. It keeps its cards while the learner looks at other screens. */
export function theTable(): Table {
  if (!shared) {
    shared = new Table(deps, load());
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
