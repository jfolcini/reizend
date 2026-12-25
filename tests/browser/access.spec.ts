/** What a machine can say about accessibility: contrast, names, roles, order of headings. */
import { AxeBuilder } from '@axe-core/playwright';
import { INFO } from '../../src/app/drills/info.ts';
import { SCENARIOS } from '../../src/content/scenarios/index.ts';
import { LEVELS } from '../../src/lessons/levels.ts';
import { expect, test } from './app.ts';

/** One of each kind of screen, and all lessons. */
const SCREENS = [
  '#path',
  '#train',
  ...LEVELS.map((l) => `#train-${l.id}`),
  ...LEVELS.map((l) => `#lesson-${l.id}`),
  '#mixed',
  '#play',
  '#phrases',
  '#phrases-words',
  '#phrases-numbers',
  '#phrases-sentences',
  '#options',
  ...INFO.map((d) => `#drill-${d.id}`),
  ...LEVELS.flatMap((l) => SCENARIOS.filter((s) => s.level === l.id).slice(0, 2)).map(
    (s) => `#puzzle-${s.id}`,
  ),
];

for (const colorScheme of ['light', 'dark'] as const) {
  test(`nothing to complain about in the ${colorScheme} theme`, async ({ app }) => {
    await app.page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
    await app.load();
    // The letters on the cards are part of a drawing. A card is called by its name: "ten of hearts".
    await app.page.evaluate(() =>
      document.styleSheets[0]!.insertRule('.card svg text { visibility: hidden }'),
    );
    for (const route of SCREENS) {
      await app.open(route);
      const { violations } = await new AxeBuilder({ page: app.page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'])
        .analyze();
      expect
        .soft(
          violations.map(
            (v) =>
              `${v.id}: ${v.nodes
                .slice(0, 3)
                .map((n) => n.target.join(' '))
                .join(', ')}`,
          ),
          route,
        )
        .toEqual([]);
    }
  });
}
