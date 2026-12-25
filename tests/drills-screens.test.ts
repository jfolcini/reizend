/** The exercises as the learner meets them: registry, first screen of every question, and the reasons given. */
import { h } from 'preact';
import { renderToString } from 'preact-render-to-string';
import { describe, expect, it, vi } from 'vitest';
import { waterQuestion, whyWater } from '../src/app/drills/gen/grand.ts';
import { howHighQuestion, valueQuestion, whyHowHigh } from '../src/app/drills/gen/herz.ts';
import { addQuestion, howToAdd, legalQuestion } from '../src/app/drills/gen/karo.ts';
import { voidQuestion, whyVoid } from '../src/app/drills/gen/kontra.ts';
import { countdownQuestion, planQuestion, planVerdict, whyCountdown } from '../src/app/drills/gen/kreuz.ts';
import { factText, lastQuestion, whyLast } from '../src/app/drills/gen/last.ts';
import { rebuildQuestion, stopQuestion, whyRebuild, whyStop } from '../src/app/drills/gen/ouvert.ts';
import { DRILLS } from '../src/app/drills/index.tsx';
import { LEVELS } from '../src/content/levels.ts';
import { saying } from '../src/content/sayings.ts';
import { suitOf } from '../src/engine/index.ts';

// These screens are looked at before the computer player has made up its mind, so it may as well stay out of it.
vi.mock('../src/ai/index.ts', async (original) => {
  const silent = (): Promise<never> => new Promise(() => {});
  return {
    ...(await original<typeof import('../src/ai/index.ts')>()),
    createAi: () => ({ bid: silent, declare: silent, kontra: silent, play: silent }),
  };
});

/** Traces of a template that met a missing value, and things that do not belong into a sentence. */
const BROKEN = /undefined|null|NaN|\[object|\s{2,}|\s[,.:;]|\.\.|, \.|!/;
const clean = (text: string): void => expect(text).not.toMatch(BROKEN);

describe('registry', () => {
  it('has all exercises in course order with complete descriptions', () => {
    expect(DRILLS.map((d) => d.id)).toEqual([
      'who-takes-it',
      'legal-cards',
      'add-points',
      'matadors',
      'game-value',
      'spoken-bids',
      'how-high',
      'is-it-a-game',
      'what-to-put-away',
      'trump-countdown',
      'running-points',
      'plan-61',
      'first-lead',
      'smear-or-save',
      'who-is-void',
      'lead-no-trump',
      'grand-or-suit',
      'watertight',
      'stops-at',
      'rebuild-the-hand',
      'last-three',
      'kontra-or-not',
      'which-card-is-the-danger',
    ]);
    const order = LEVELS.map((l) => l.id as string);
    const levels = DRILLS.map((d) => order.indexOf(d.level));
    expect(levels).toEqual([...levels].sort((a, b) => a - b));
    for (const d of DRILLS) {
      const words = d.title.split(' ').length;
      expect(words >= 2 && words <= 6, d.title).toBe(true);
      expect(d.title.charAt(0)).toBe(d.title.charAt(0).toUpperCase());
      expect(d.blurb.length).toBeGreaterThan(20);
      expect(d.blurb).not.toMatch(/[*♣♠♥♦!]/);
    }
  });
});

describe('screens', () => {
  for (const d of DRILLS)
    it(`${d.id}: every step renders without holes in the text`, () => {
      for (const step of [1, 2, 3, 4])
        for (let seed = 0; seed < 4; seed++) {
          const html = renderToString(h(d.Component, { seed: 100 * step + seed, step }));
          const text = html
            .replace(/<svg[\s\S]*?<\/svg>/g, '')
            .replace(/<[^>]+>/g, '|')
            .replace(/&[a-z]+;/g, '');
          expect(text).not.toMatch(/undefined|NaN|\[object/);
          expect(html).toContain('d-task');
          expect(html).toContain(`lv-${d.level}`);
          // Whatever can be tapped has a name: the words on it, or a label if there is only a picture.
          for (const [, tag, inside] of html.matchAll(/<button([^>]*)>([\s\S]*?)<\/button>/g)) {
            const words = inside!.replace(/<svg[\s\S]*?<\/svg>/g, '').replace(/<[^>]+>/g, '');
            if (!words.trim()) expect(tag).toContain('aria-label');
          }
        }
    });
});

describe('reasons', () => {
  const n = 40;
  const each = (f: (seed: number, step: number) => string | string[]): void => {
    for (const step of [1, 2, 3])
      for (let s = 0; s < n; s++)
        for (const t of [f(s, step)].flat()) {
          clean(t);
          expect(t.length).toBeGreaterThan(8);
          expect(t).toMatch(/[.?]$/);
        }
  };
  it('read like sentences', () => {
    each((s, step) => howToAdd(addQuestion(s, step)));
    each((s, step) => legalQuestion(s, step).why);
    each((s, step) => whyHowHigh(howHighQuestion(s, step)));
    each((s, step) => whyCountdown(countdownQuestion(s, step)));
    each((s, step) => planVerdict(planQuestion(s, step)));
    each((s, step) => whyVoid(voidQuestion(s, step)));
    each((s, step) => whyStop(stopQuestion(s, step)));
    each((s, step) => {
      const q = waterQuestion(s, step);
      return q.suits.map((x) => whyWater(q.hand.filter((c) => suitOf(c) === x)));
    });
  });
  it('for the last level too', () => {
    for (const step of [1, 2, 3])
      for (let s = 0; s < 12; s++) {
        clean(whyRebuild(rebuildQuestion(s, step)));
        const q = lastQuestion(s, step);
        for (const c of q.legal) clean(whyLast(q, c));
        for (const f of factText(q)) clean(f);
      }
  });
  it('use the approved sayings', () => {
    for (const id of ['fahrradklingel', 'null-ist-gut', 'acht-alleine', 'mauer'])
      expect(saying(id).id).toBe(id);
  });
  it('the chant is what the engine speaks', () => {
    for (let s = 0; s < 60; s++) {
      const q = valueQuestion(s, 2);
      expect(q.value.spoken).toMatch(
        /^(Mit|Ohne) \d+, Spiel \d+.*, mal (Karo|Herz|Pik|Kreuz|Grand) \d+: \d+$/,
      );
    }
  });
});
