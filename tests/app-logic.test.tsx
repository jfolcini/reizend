import { describe, expect, it } from 'vitest';
import type { Drill } from '../src/app/drills/index.tsx';
import {
  type Content,
  currentLevel,
  DRILL_GOAL,
  lessonKey,
  levelSteps,
  lower,
  nextStep,
} from '../src/app/learn-next.ts';
import { DEFAULTS, type Progress } from '../src/app/progress.ts';
import { hashOf, isInner, PARTS, parseRoute, plain, type Route, tabOf } from '../src/app/shell-route.ts';
import { MIXED_SIZE, mixedTen } from '../src/app/train-select.ts';
import { LEVELS } from '../src/content/levels.ts';

const NOW = 1_800_000_000_000;
const HOUR = 3600_000;

/** Every level with a lesson, one game, two drills and four puzzles. */
const content: Content = {
  games: LEVELS.map((l) => ({
    id: `${l.id}-game`,
    level: l.id,
    title: `Game ${l.n}`,
    titleDe: `Spiel ${l.n}`,
  })),
  drills: LEVELS.flatMap((l) =>
    ['a', 'b'].map((x) => ({
      id: `${l.id}-drill-${x}`,
      level: l.id,
      title: `Drill ${x}`,
      titleDe: `Übung ${x}`,
      blurb: 'Trains something.',
    })),
  ) satisfies Omit<Drill, 'Component'>[],
  scenarios: LEVELS.flatMap((l) =>
    [1, 2, 3, 4].map((k) => ({
      id: `${l.id}-${k}`,
      level: l.id,
      title: `Puzzle ${l.n}.${k}`,
      titleDe: `Aufgabe ${l.n}.${k}`,
    })),
  ),
};

const blank = (): Progress => structuredClone({ ...DEFAULTS, at: NOW });
/** Marks lesson, game, drills and puzzles of the given levels as done. */
function finished(ids: readonly string[], p = blank()): Progress {
  for (const id of ids) {
    p.done[`lesson-${id}`] = p.done[`${id}-game`] = NOW;
    for (const x of ['a', 'b'])
      p.drills[`${id}-drill-${x}`] = { right: DRILL_GOAL, total: 7, best: 3, last: NOW };
    for (const k of [1, 2, 3, 4]) p.done[`${id}-${k}`] = NOW + k;
  }
  return p;
}
const deals = (p: Progress, n: number, at = NOW): Progress => ({
  ...p,
  games: Array.from({ length: n }, (_, i) => ({
    seed: i,
    dealer: 0 as const,
    at: at + i,
    declarer: 0 as const,
    won: true,
    scores: [0, 0, 0] as [number, number, number],
  })),
});

describe('addresses', () => {
  it('understands every screen and writes the same address back', () => {
    const routes: Route[] = [
      { at: 'path' },
      { at: 'train' },
      { at: 'level', level: 'karo' },
      { at: 'lesson', level: 'karo' },
      { at: 'lesson', level: 'ouvert', part: 'six-tricks' },
      { at: 'mixed' },
      { at: 'puzzle', id: 'kontra-smear-2' },
      { at: 'game', id: 'first-game' },
      { at: 'drill', id: 'who-takes-it' },
      { at: 'play' },
      { at: 'play', from: 'kreuz-3' },
      ...PARTS.map((part) => ({ at: 'phrases', part }) as const),
      { at: 'options' },
    ];
    for (const r of routes) {
      expect(parseRoute(hashOf(r))).toEqual(r);
      // Anything else is lost between an artifact and its address bar.
      expect(hashOf(r)).toMatch(/^#[a-z0-9-]+$/);
    }
  });
  it('sends a lesson link to the level', () => {
    for (const l of LEVELS) expect(parseRoute(`#train-${l.id}`)).toEqual({ at: 'level', level: l.id });
  });
  it('keeps what an address asks for in passing apart from the screen', () => {
    expect(parseRoute('#read-pik')).toEqual({ at: 'level', level: 'pik', read: true });
    const screen = (hash: string): string => hashOf(plain(parseRoute(hash)));
    expect(screen('#read-pik')).toBe('#train-pik');
    expect(screen('#lesson-grand-null')).toBe('#lesson-grand');
    expect(screen('#play-null')).toBe('#play');
    // The table of a puzzle is a place of its own.
    expect(screen('#play-the-missing-jack')).toBe('#play-the-missing-jack');
    for (const l of LEVELS) expect(screen(`#train-${l.id}`)).toBe(`#train-${l.id}`);
  });
  it('falls back instead of failing', () => {
    expect(parseRoute('')).toEqual({ at: 'path' });
    expect(parseRoute('#')).toEqual({ at: 'path' });
    expect(parseRoute('#nonsense')).toEqual({ at: 'path' });
    expect(parseRoute('#/train?x=1')).toEqual({ at: 'path' });
    expect(parseRoute('#train-poker')).toEqual({ at: 'train' });
    expect(parseRoute('#lesson-poker')).toEqual({ at: 'path' });
    expect(parseRoute('#lesson')).toEqual({ at: 'path' });
    expect(parseRoute('#lesson-karo-')).toEqual({ at: 'lesson', level: 'karo' });
    expect(parseRoute('#puzzle-')).toEqual({ at: 'train' });
    expect(parseRoute('#phrases-verbs')).toEqual({ at: 'phrases', part: 'sayings' });
    expect(parseRoute('#PLAY')).toEqual({ at: 'play' });
  });
  it('lights the right tab and gives puzzles the whole phone', () => {
    expect(tabOf(parseRoute('#puzzle-x'))).toBe('train');
    expect(tabOf(parseRoute('#train-pik'))).toBe('train');
    expect(tabOf(parseRoute('#phrases-words'))).toBe('phrases');
    expect(tabOf(parseRoute('#options'))).toBeNull();
    expect(isInner(parseRoute('#puzzle-x'))).toBe(true);
    expect(tabOf(parseRoute('#lesson-pik-mat'))).toBe('train');
    expect(isInner(parseRoute('#lesson-pik'))).toBe(true);
    expect(isInner(parseRoute('#play'))).toBe(false);
  });
});

describe('what a level offers', () => {
  it('lists lesson, game, drills and puzzles with their state', () => {
    const p = blank();
    p.done['karo-1'] = NOW;
    p.missed['karo-2'] = 1;
    p.drills['karo-drill-a'] = { right: DRILL_GOAL - 1, total: 9, best: 2, last: NOW };
    const steps = levelSteps('karo', p, content);
    expect(steps.map((s) => s.kind)).toEqual([
      'lesson',
      'game',
      'drill',
      'drill',
      'puzzle',
      'puzzle',
      'puzzle',
      'puzzle',
    ]);
    expect(steps.map((s) => s.state)).toEqual(['new', 'new', 'new', 'new', 'done', 'missed', 'new', 'new']);
    p.drills['karo-drill-a'].right++;
    expect(levelSteps('karo', p, content)[2]!.state).toBe('done');
  });
  it('knows a lesson with a bookmark from a new one and from one that has been read', () => {
    const p = blank();
    const lesson = () => levelSteps('herz', p, content)[0]!.state;
    expect(lesson()).toBe('new');
    p.reading['herz'] = { part: 'auction', at: NOW };
    expect(lesson()).toBe('begun');
    p.reading['herz'] = { part: '', at: NOW + 1 };
    expect(lesson()).toBe('new');
    p.done[lessonKey('herz')] = NOW;
    p.reading['herz'] = { part: 'auction', at: NOW + 2 };
    expect(lesson()).toBe('done');
  });
});

describe('the next step', () => {
  const next = (p: Progress, now = NOW, c = content) => nextStep(p, c, now);

  it('starts everybody with level 1', () => {
    expect(next(blank())).toMatchObject({ kind: 'lesson', level: 'karo', href: '#lesson-karo' });
  });
  it('leads back to the bookmark in a lesson that has been put down', () => {
    const p = blank();
    p.reading['karo'] = { part: 'tricks', at: NOW };
    expect(next(p)).toMatchObject({
      kind: 'lesson',
      href: '#lesson-karo',
      title: 'Go on with the basics',
      action: 'Go on reading',
    });
    const q = finished(['karo']);
    q.reading['herz'] = { part: 'auction', at: NOW };
    expect(next(q)).toMatchObject({ level: 'herz', title: 'Go on with bidding' });
  });
  it('goes lesson, game, drill, puzzle', () => {
    const p = blank();
    p.done[lessonKey('karo')] = NOW;
    expect(next(p)).toMatchObject({ kind: 'game', id: 'karo-game' });
    p.done['karo-game'] = NOW;
    expect(next(p)).toMatchObject({ kind: 'drill', id: 'karo-drill-a', action: 'Start the drill' });
    p.drills['karo-drill-a'] = { right: 2, total: 3, best: 2, last: NOW };
    expect(next(p)).toMatchObject({ kind: 'drill', id: 'karo-drill-a', action: 'Go on' });
    for (const x of ['a', 'b']) p.drills[`karo-drill-${x}`] = { right: 5, total: 5, best: 5, last: NOW };
    expect(next(p)).toMatchObject({ kind: 'puzzle', id: 'karo-1' });
  });
  it('does not send somebody back to a lesson who is already practicing', () => {
    const p = blank();
    p.done['karo-1'] = NOW;
    // One puzzle is a look around, also if it went wrong. Three are work.
    expect(next(p)).toMatchObject({ kind: 'lesson', level: 'karo' });
    p.missed['karo-2'] = NOW;
    expect(next(p)).toMatchObject({ kind: 'lesson', level: 'karo' });
    p.done['karo-3'] = NOW;
    expect(next(p)).toMatchObject({ kind: 'game' });
  });
  it('is not impressed by somebody who only opens all the lessons', () => {
    const p = blank();
    for (const l of LEVELS) p.done[lessonKey(l.id)] = NOW;
    expect(currentLevel(p, content).id).toBe('karo');
    expect(next(p)).toMatchObject({ kind: 'game', level: 'karo' });
  });
  it('follows a learner who jumps ahead, and comes back for the gaps in the end', () => {
    const p = blank();
    for (const k of [1, 2, 3]) p.done[`kreuz-${k}`] = NOW;
    expect(currentLevel(p, content).id).toBe('kreuz');
    expect(next(p)).toMatchObject({ level: 'kreuz', kind: 'game' });
    const q = deals(finished(LEVELS.slice(3).map((l) => l.id)), 30);
    expect(next(q)).toMatchObject({ level: 'karo', kind: 'lesson' });
  });
  it('moves on when a level is complete', () => {
    expect(next(finished(['karo']))).toMatchObject({ kind: 'lesson', level: 'herz' });
  });
  it('sends you to the table after level 2', () => {
    const p = finished(['karo', 'herz']);
    expect(next(p)).toMatchObject({ kind: 'deal', href: '#play', title: 'Now play three deals' });
    expect(next(deals(p, 2))).toMatchObject({ kind: 'deal', title: 'Now play one deal' });
    expect(next(deals(p, 3))).toMatchObject({ kind: 'lesson', level: 'pik' });
  });
  it('brings missed puzzles back after a break, or when three are waiting', () => {
    const p = blank();
    p.missed['karo-2'] = 1;
    expect(next(p, NOW + 60_000).kind).not.toBe('again');
    expect(next(p, NOW + 5 * HOUR)).toMatchObject({
      kind: 'again',
      href: '#puzzle-karo-2',
      title: 'One puzzle to win back',
    });
    p.missed['karo-3'] = 1;
    p.missed['karo-4'] = 2;
    expect(next(p, NOW + 60_000)).toMatchObject({
      kind: 'again',
      href: '#mixed',
      title: 'Three puzzles to win back',
    });
  });
  it('ignores missed puzzles that no longer exist', () => {
    const p = blank();
    p.missed['gone-1'] = p.missed['gone-2'] = p.missed['gone-3'] = 1;
    expect(next(p, NOW + 9 * HOUR).kind).toBe('lesson');
  });
  it('still has an idea when everything is done', () => {
    const all = finished(LEVELS.map((l) => l.id));
    expect(next(deals(all, 30, NOW - HOUR))).toMatchObject({ kind: 'deal' });
    expect(next(deals(all, 30, NOW + HOUR))).toMatchObject({ kind: 'mixed', href: '#mixed' });
    const one = deals(finished(LEVELS.map((l) => l.id)), 30);
    delete one.done['pik-2'];
    one.missed['pik-2'] = 1;
    expect(next(one)).toMatchObject({ kind: 'again', href: '#puzzle-pik-2' });
  });
  it('never comes up empty, even without anything to practice', () => {
    const nothing: Content = { scenarios: [], games: [], drills: [] };
    expect(next(blank(), NOW, nothing)).toMatchObject({ kind: 'lesson', level: 'karo' });
    const p = finished(LEVELS.map((l) => l.id));
    expect(next(deals(p, 30), NOW, nothing)).toMatchObject({ kind: 'deal', href: '#play' });
  });
  it('keeps names of games in capitals', () => {
    expect(lower('Grand and Null')).toBe('Grand and Null');
    expect(lower('Bidding')).toBe('bidding');
  });
});

describe('mixed set', () => {
  const levelOf = (id: string) => content.scenarios.find((s) => s.id === id)!.level;

  it('starts with the missed ones', () => {
    const p = finished(['karo', 'herz', 'pik']);
    for (const id of ['karo-2', 'pik-4']) {
      delete p.done[id];
      p.missed[id] = 1;
    }
    const ten = mixedTen(p, content, 7);
    expect(ten).toHaveLength(MIXED_SIZE);
    expect(new Set(ten).size).toBe(MIXED_SIZE);
    expect(ten.slice(0, 2).sort()).toEqual(['karo-2', 'pik-4']);
  });
  it('stays within the levels reached, plus what was already met', () => {
    const p = finished(['karo', 'herz']);
    p.missed['ouvert-1'] = 1;
    for (let seed = 0; seed < 20; seed++) {
      const ten = mixedTen(p, content, seed);
      expect(ten[0]).toBe('ouvert-1');
      for (const id of ten.slice(1)) expect(['karo', 'herz']).toContain(levelOf(id));
    }
  });
  it('mixes two new ones with one old one, the longest ago first', () => {
    const p = finished(['karo']);
    p.done['karo-3'] = NOW - 99 * HOUR;
    for (const k of [1, 2, 3]) p.done[`herz-${k}`] = NOW;
    const ten = mixedTen(p, content, 1);
    // Only one new puzzle (herz-4) is left in the two levels, so the rest is review.
    expect(ten[0]).toBe('herz-4');
    expect(ten[1]).toBe('karo-3');
    const q = blank();
    q.done['karo-1'] = NOW;
    const [a, b, c] = mixedTen(q, content, 3);
    expect([a, b]).not.toContain('karo-1');
    expect(c).toBe('karo-1');
  });
  it('takes what there is when there are fewer than ten', () => {
    expect(mixedTen(blank(), content, 5)).toHaveLength(4);
    expect(mixedTen(blank(), { ...content, scenarios: [] }, 5)).toEqual([]);
  });
  it('is the same for the same number and different for others', () => {
    const p = finished(['karo', 'herz']);
    delete p.done['karo-1'];
    delete p.done['karo-2'];
    delete p.done['herz-1'];
    delete p.done['herz-2'];
    expect(mixedTen(p, content, 4)).toEqual(mixedTen(p, content, 4));
    const seen = new Set(Array.from({ length: 12 }, (_, i) => mixedTen(p, content, i).join()));
    expect(seen.size).toBeGreaterThan(3);
  });
});
