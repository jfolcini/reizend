/** Renders every screen to a string, without a browser. The build does the same for the first paint. */
import type { ComponentChild } from 'preact';
import { renderToString } from 'preact-render-to-string';
import { beforeEach, describe, expect, it } from 'vitest';
import { DRILLS } from '../src/app/drills/index.tsx';
import { PathScreen, progressText } from '../src/app/learn.tsx';
import { levelSteps } from '../src/app/learn-next.ts';
import { OptionsScreen } from '../src/app/options.tsx';
import App from '../src/app/page.tsx';
import { groupOf, matches, PhrasesScreen, SAY_GROUPS } from '../src/app/phrases.tsx';
import { DEFAULTS, type Progress, setSettings, update } from '../src/app/progress.ts';
import { nextPuzzle, PuzzleScreen } from '../src/app/scenario.tsx';
import { CONTENT } from '../src/app/shell.tsx';
import { PARTS } from '../src/app/shell-route.ts';
import { LevelScreen, roleLine, TrainScreen } from '../src/app/train.tsx';
import { MixedScreen, resultText } from '../src/app/train-mixed.tsx';
import { saveRun, type Verdict } from '../src/app/train-select.ts';
import { GameScreen } from '../src/app/walk.tsx';
import { GAMES } from '../src/content/games/index.ts';
import { BID_MEANS, SENTENCES, TERM_GROUPS, TERMS } from '../src/content/glossary.ts';
import { LEVELS } from '../src/content/levels.ts';
import { SAYINGS } from '../src/content/sayings.ts';
import { gameAtQuestion } from '../src/content/scenario.ts';
import { SCENARIOS } from '../src/content/scenarios/index.ts';
import { BIDS } from '../src/engine/index.ts';

const text = (html: string): string =>
  html
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/\s+/g, ' ');

/** Renders and looks for the usual accidents: missing values, leftover markup, untyped objects. */
function show(node: ComponentChild): string {
  const html = renderToString(node as never);
  const t = text(html);
  expect(t).not.toMatch(/undefined|NaN|\[object|\*\*|\*[A-Za-zÄÖÜäöüß]/);
  return t;
}

beforeEach(() => {
  update(() => structuredClone(DEFAULTS));
  saveRun(null);
});

describe('first paint', () => {
  it('needs no window and starts with level 1', () => {
    expect(globalThis).not.toHaveProperty('window');
    const html = renderToString(<App />);
    const t = text(html);
    expect(t).toContain('Start with the basics');
    for (const l of LEVELS) expect(t).toContain(l.de);
    for (const tab of ['#train', '#play', '#phrases', '#options']) expect(html).toContain(`href="${tab}"`);
    expect(html).toContain('aria-current="page"');
  });
});

describe('screens', () => {
  it('path, for somebody in the middle of it', () => {
    update((p) => ({ ...p, done: { 'lesson-karo': 1, 'first-game': 2 } }));
    const t = show(<PathScreen />);
    expect(t).toContain('Read again');
  });
  it('practice, every level', () => {
    show(<TrainScreen />);
    for (const l of LEVELS) {
      const t = show(<LevelScreen id={l.id} />);
      expect(t).toContain(l.de);
      for (const s of SCENARIOS.filter((x) => x.level === l.id)) expect(t).toContain(s.title);
      for (const g of GAMES.filter((x) => x.level === l.id)) expect(t).toContain(g.title);
    }
  });
  it('every puzzle, before the answer', () => {
    for (const s of SCENARIOS) {
      const t = show(<PuzzleScreen id={s.id} />);
      expect(t, s.id).toContain(s.title);
      // Nothing of the solution may be on the screen yet.
      expect(t, s.id).not.toContain(text(s.takeaway).slice(0, 40));
    }
    expect(show(<PuzzleScreen id="nope" />)).toContain('does not exist');
  });
  it('every annotated game', () => {
    for (const g of GAMES) {
      const t = show(<GameScreen id={g.id} />);
      expect(t).toContain(g.title);
      expect(t).toMatch(/from lesson \d, card for card/);
      expect(t, 'the summary waits for the end').not.toContain('What this game teaches');
    }
    expect(show(<GameScreen id="nope" />)).toContain('does not exist');
  });
  it('mixed set, with or without puzzles', () => {
    const t = show(<MixedScreen />);
    expect(t).toContain('Mixed set');
  });
  it('phrasebook and options', () => {
    for (const part of PARTS) show(<PhrasesScreen part={part} />);
    const t = show(<OptionsScreen />);
    expect(t).toContain('International Skat Order');
  });
  it('cards by name: every suit and every rank, and what a German deck prints on it', () => {
    const t = show(<PhrasesScreen part="cards" />);
    for (const name of ['Kreuz', 'Pik', 'Herz', 'Karo', 'das Ass', 'die Zehn', 'der König', 'die Dame'])
      expect(t).toContain(` ${name} `);
    expect(t).toContain('Printed J, on a German deck B. Worth 2 points.');
    expect(t).toContain('Printed A. Worth 11 points.');
    expect(t).toContain('Printed 7. Worth no points.');
  });
  it('drills are linked from the training page', () => {
    const t = show(<TrainScreen />);
    for (const d of DRILLS) expect(t).toContain(d.title);
  });
  it('German letters reach the running text', () => {
    setSettings({ germanLetters: true });
    const html = renderToString(<App />);
    expect(html).toContain('>B</text>');
  });
});

describe('helpers', () => {
  const p = (x: Partial<Progress>): Progress => ({ ...structuredClone(DEFAULTS), ...x });
  const all = (
    [
      ['a', 'karo'],
      ['b', 'karo'],
      ['c', 'karo'],
      ['x', 'herz'],
    ] as const
  ).map(([id, level]) => ({ id, level, title: id, titleDe: id }));

  it('goes to the next open puzzle of the level, then to the ones left behind', () => {
    expect(nextPuzzle('a', p({}), all)).toBe('b');
    expect(nextPuzzle('b', p({ done: { b: 1, c: 1 } }), all)).toBe('a');
    expect(nextPuzzle('a', p({ done: { b: 1, c: 1 }, missed: { c: 1 } }), all)).toBe('c');
    expect(nextPuzzle('a', p({ done: { b: 1, c: 1 } }), all)).toBeNull();
    expect(nextPuzzle('c', p({}), all)).toBe('a');
  });
  it('counts what a level has, and what is done once something is', () => {
    const c = { ...CONTENT, scenarios: all, games: [], drills: [] };
    const count = (x: Progress, level: 'karo' | 'herz' | 'pik') => progressText(levelSteps(level, x, c));
    expect(count(p({}), 'karo')).toEqual({ en: '3 puzzles', de: '3 Aufgaben' });
    expect(count(p({ done: { a: 1 } }), 'karo')).toEqual({ en: '1 of 3 puzzles', de: '1 von 3 Aufgaben' });
    expect(count(p({}), 'herz')).toEqual({ en: '1 puzzle', de: '1 Aufgabe' });
    expect(count(p({}), 'pik')).toEqual({ en: '', de: '' });
  });
  it('has an honest word for every result', () => {
    const times = (n: number, v: Verdict): Verdict[] => Array.from({ length: n }, () => v);
    const r = (best: number, fine: number, bad: number) =>
      resultText([...times(best, 'best'), ...times(fine, 'fine'), ...times(bad, 'bad')]);
    expect(r(10, 0, 0)).toContain('Every single one');
    expect(r(9, 1, 0)).toContain('One was playable');
    expect(r(9, 0, 1)).toContain('The one you missed comes back');
    expect(r(5, 0, 5)).toContain('The five you missed come back');
    expect(r(1, 0, 9)).toContain('A hard set');
  });
  it('says what a puzzle is about without giving it away', () => {
    for (const s of SCENARIOS) {
      const line = roleLine(s, gameAtQuestion(s));
      expect(line, s.id).toMatch(
        /^(The auction|You have won|Twelve cards|You play|You defend|Ramsch|Schieberamsch)/,
      );
    }
  });
});

describe('phrasebook', () => {
  it('has a drawer for every saying and no empty drawer', () => {
    const used = new Set(SAYINGS.map(groupOf));
    expect([...used].sort()).toEqual(SAY_GROUPS.map((g) => g.id).sort());
    const byId = (id: string) => groupOf(SAYINGS.find((s) => s.id === id)!);
    expect(byId('grand-aesse')).toBe('defense');
    expect(byId('spaltarsch')).toBe('result');
    expect(byId('waldspecht')).toBe('naming');
    expect(byId('trumpf-seele')).toBe('alone');
    expect(byId('was-liegt')).toBe('table');
  });
  it('finds words with and without umlauts', () => {
    expect(matches('hören', 'Geben, Hören, Sagen.')).toBe(true);
    expect(matches('hoeren', 'Geben, Hören, Sagen.')).toBe(true);
    expect(matches('horen', 'Geben, Hören, Sagen.')).toBe(true);
    expect(matches('hoer', 'A good horse')).toBe(false);
    expect(matches('dreissig', 'dreißig')).toBe(true);
    expect(matches('jack clubs', '*der Alte*', '♣J, the jack of clubs')).toBe(true);
    expect(matches('jack hearts', 'the jack of clubs')).toBe(false);
  });
  it('has complete entries', () => {
    expect(new Set(TERMS.map((t) => t.de)).size).toBe(TERMS.length);
    for (const g of TERM_GROUPS) expect(TERMS.some((t) => t.group === g.id)).toBe(true);
    for (const t of TERMS) expect(t.de && t.en).toBeTruthy();
    for (const n of Object.keys(BID_MEANS)) expect(BIDS).toContain(Number(n));
    const sentences = SENTENCES.flatMap((g) => g.list);
    expect(sentences.length).toBeGreaterThanOrEqual(15);
    expect(new Set(sentences.map((s) => s.de)).size).toBe(sentences.length);
  });
});
