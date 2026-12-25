/** What a machine can say about accessibility: contrast, names, roles, order of headings. */
import { AxeBuilder } from '@axe-core/playwright';
import { INFO } from '../../src/app/drills/info.ts';
import { SCENARIOS } from '../../src/content/scenarios/index.ts';
import { LEVELS } from '../../src/lessons/levels.ts';
import { expect, test } from './app.ts';

/** One of each kind of screen, all lessons and all exercises. In parts, so that no test takes minutes. */
const SCREENS: Record<string, string[]> = {
  'the lists, the table and the phrases': [
    '#path',
    '#train',
    ...LEVELS.map((l) => `#train-${l.id}`),
    '#mixed',
    '#play',
    '#phrases',
    '#phrases-words',
    '#phrases-numbers',
    '#phrases-sentences',
    '#options',
  ],
  'the lessons': LEVELS.map((l) => `#lesson-${l.id}`),
  'the exercises': INFO.map((d) => `#drill-${d.id}`),
  'the puzzles': LEVELS.flatMap((l) => SCENARIOS.filter((s) => s.level === l.id).slice(0, 2)).map(
    (s) => `#puzzle-${s.id}`,
  ),
};
const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'];

for (const colorScheme of ['light', 'dark'] as const)
  for (const [part, routes] of Object.entries(SCREENS))
    test(`nothing to complain about in ${part}, ${colorScheme} theme`, async ({ app }) => {
      await app.page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
      await app.load();
      // The letters on the cards are part of a drawing. A card is called by its name: "ten of hearts".
      await app.page.evaluate(() =>
        document.styleSheets[0]!.insertRule(':is(.card, .d-card) svg text { visibility: hidden }'),
      );
      for (const route of routes) {
        await app.open(route);
        const { violations } = await new AxeBuilder({ page: app.page }).withTags(TAGS).analyze();
        const found = violations.map(
          (v) =>
            `${v.id}: ${v.nodes
              .slice(0, 3)
              .map((n) => n.target.join(' '))
              .join(', ')}`,
        );
        expect.soft(found, route).toEqual([]);
      }
    });
