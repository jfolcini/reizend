import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  clean,
  cleanSlate,
  connectStore,
  DEFAULTS,
  markDone,
  markMissed,
  merge,
  type Progress,
  progress,
  recordDrill,
  setSettings,
} from '../src/app/progress.ts';

const drill = (total: number, last: number) => ({ right: total - 1, total, best: 2, last });

it('keeps what was learned on both devices', () => {
  const phone: Progress = { ...DEFAULTS, at: 5, done: { a: 1, b: 9 }, drills: { t: drill(4, 1) } };
  const laptop: Progress = {
    ...DEFAULTS,
    at: 7,
    done: { b: 3, c: 2 },
    settings: { ...DEFAULTS.settings, germanLetters: true },
    chosen: 6,
  };
  const m = merge(phone, laptop);
  expect(m.done).toEqual({ a: 1, b: 9, c: 2 });
  expect(m.settings.germanLetters).toBe(true);
  expect(m.drills['t']?.total).toBe(4);
  expect(merge(laptop, phone)).toEqual(m);
});

it('goes by the settings that were chosen last, not by the device that did something last', () => {
  const settings = { ...DEFAULTS.settings, speed: 'fast' as const };
  const laptop: Progress = { ...DEFAULTS, at: 5, settings, chosen: 5 };
  const phone: Progress = { ...DEFAULTS, at: 9, done: { a: 9 } };
  expect(merge(phone, laptop)).toMatchObject({
    at: 9,
    done: { a: 9 },
    settings: { speed: 'fast' },
    chosen: 5,
  });
  // Older versions did not note when that was.
  const { chosen, ...old } = laptop;
  expect(clean(old).chosen).toBe(chosen);
});

it('comes to the same result on both devices if they have an equal number of tries, or the same moment', () => {
  const tried = (right: number): Progress => ({ ...DEFAULTS, drills: { t: { ...drill(4, 1), right } } });
  expect(merge(tried(1), tried(3))).toEqual(merge(tried(3), tried(1)));
});

it('knows which came later, the miss or the solution', () => {
  const missed: Progress = { ...DEFAULTS, at: 5, missed: { x: 5, y: 5 } };
  const solved: Progress = { ...DEFAULTS, at: 8, done: { x: 8, y: 3 } };
  expect(merge(missed, solved).missed).toEqual({ y: 5 });
});

it('does not bring back what was wiped off', () => {
  const old: Progress = {
    ...DEFAULTS,
    at: 5,
    done: { a: 1, b: 4 },
    missed: { x: 5 },
    drills: { t: drill(4, 3) },
    games: [{ seed: 1, dealer: 0, at: 2, declarer: 0, won: true, scores: [68, 0, 0] }],
  };
  const wiped: Progress = { ...DEFAULTS, at: 11, since: 10, done: { c: 11 } };
  const m = merge(old, wiped);
  expect(m).toMatchObject({ since: 10, done: { c: 11 }, missed: {}, drills: {}, games: [] });
});

it('lets only through what it understands', () => {
  const p = clean({
    at: 'yesterday',
    done: { a: 5, b: 'x' },
    missed: [1, 2],
    drills: { ok: drill(4, 1), broken: { right: 1 }, none: null },
    games: [null, 7, { seed: 1, at: 2, dealer: 0, declarer: null, won: false, scores: [0, 0, 0] }],
    settings: { speed: 'warp', strength: 'master', coach: 3, tracker: 'yes', germanLetters: true },
    later: 'a field of a newer version',
  });
  expect(p).toMatchObject({ at: 0, done: { a: 5 }, missed: {} });
  expect(Object.keys(p.drills)).toEqual(['ok']);
  expect(p.games).toHaveLength(1);
  expect(p.settings).toEqual({ ...DEFAULTS.settings, strength: 'master', germanLetters: true });
  for (const x of [null, 0, 'x', []]) expect(clean(x)).toEqual(DEFAULTS);
});

it('takes a strength for a choice only if it was one', () => {
  const strength = (settings: object): unknown => clean({ settings }).settings.strength;
  // Older versions wrote the default down.
  expect(strength({ strength: 'club' })).toBeNull();
  expect(strength({ strength: 'master' })).toBe('master');
  expect(strength({ strength: 'club', auction: null })).toBe('club');
});

it('joins what another tab has written instead of overwriting it', () => {
  const box = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => box.get(k) ?? null,
    setItem: (k: string, v: string) => void box.set(k, v),
  });
  markDone('this-tab');
  const stored = JSON.parse(box.get('reizend.progress')!) as Progress;
  box.set(
    'reizend.progress',
    JSON.stringify({ ...stored, done: { ...stored.done, 'other-tab': Date.now() } }),
  );
  setSettings({ speed: 'fast' });
  expect(Object.keys((JSON.parse(box.get('reizend.progress')!) as Progress).done)).toEqual(
    expect.arrayContaining(['this-tab', 'other-tab']),
  );
  setSettings({ speed: 'normal' });
});

it('works without a browser store', () => {
  markMissed('x');
  expect(progress().missed['x']).toBeGreaterThan(0);
  markDone('x');
  expect(progress().missed['x']).toBeUndefined();
  recordDrill('d', true, 3);
  expect(progress().drills['d']).toMatchObject({ right: 1, total: 1, best: 3 });
});

/** A stand-in for the private storage of a claude.ai artifact. */
function host(first: Progress | null) {
  const box = { stored: first as unknown, cached: false, fail: false, writes: 0, path: '' };
  const doc = {
    get: async () => {
      if (box.fail) throw new Error('offline');
      const data = box.stored === null ? undefined : structuredClone(box.stored);
      return { exists: data !== undefined, data: () => data, metadata: { fromCache: box.cached } };
    },
    set: async (x: unknown) => {
      box.stored = structuredClone(x);
      box.writes++;
    },
  };
  const use = async (name: string) =>
    name === 'db'
      ? {
          doc: (path: string) => {
            box.path = path;
            return doc;
          },
        }
      : name === 'user'
        ? { id: async () => 'u1' }
        : null;
  vi.stubGlobal('claude', { use });
  return box;
}
const saved = async (): Promise<void> => {
  await vi.advanceTimersByTimeAsync(2000);
};

describe('with the storage of an artifact', () => {
  /** The clock of the current test. It runs on from the tests before and from test to test, because the module keeps its state. */
  let now = Date.now();
  beforeEach(() => {
    now += 10_000_000;
    vi.useFakeTimers({ now });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('joins the stored history on arrival and saves changes after a moment', async () => {
    const box = host({ ...DEFAULTS, at: 500, done: { 'from-the-phone': 400 } });
    await connectStore();
    expect(box.path).toBe('data/users/u1/progress');
    expect(progress().done['from-the-phone']).toBe(400);
    markDone('here');
    await saved();
    expect(box.stored).toMatchObject({ done: { 'from-the-phone': 400, here: now } });
  });

  it('reads again before it writes, so that another device is never overwritten', async () => {
    const box = host({ ...DEFAULTS, at: 500 });
    await connectStore();
    await saved();
    // Meanwhile the phone saves something.
    box.stored = { ...(box.stored as Progress), at: now, done: { meanwhile: now } };
    markDone('later');
    await saved();
    expect((box.stored as Progress).done).toMatchObject({ meanwhile: now });
    expect(progress().done['meanwhile']).toBe(now);
  });

  it('does not write on the strength of a cached or failed read, nor without news', async () => {
    const box = host({ ...DEFAULTS, at: 500 });
    await connectStore();
    await saved();
    const before = box.writes;
    await connectStore();
    await saved();
    expect(box.writes).toBe(before);
    box.cached = true;
    markDone('a');
    await saved();
    box.cached = false;
    box.fail = true;
    markDone('b');
    await saved();
    expect(box.writes).toBe(before);
    box.fail = false;
    markDone('c');
    await saved();
    expect(box.writes).toBe(before + 1);
    expect((box.stored as Progress).done).toMatchObject({
      a: now + 4000,
      b: now + 6000,
      c: now + 8000,
    });
  });

  it('wipes the slate everywhere and keeps the settings', async () => {
    const box = host({ ...DEFAULTS, at: 500, done: { old: 400 } });
    await connectStore();
    setSettings({ germanLetters: true });
    cleanSlate();
    await saved();
    expect(progress().done).toEqual({});
    expect(box.stored).toMatchObject({ done: {}, settings: { germanLetters: true } });
    markDone('new');
    await saved();
    expect((box.stored as Progress).done).toEqual({ new: now + 2000 });
  });
});
