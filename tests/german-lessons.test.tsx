/**
 * "Show the German words for everything", for the lessons: every word of the game has its German, a new one in each section
 * where it comes up, and one that is known from an earlier level once on the page.
 */
import type { ComponentType } from 'preact';
import { renderToString } from 'preact-render-to-string';
import { describe, expect, it } from 'vitest';
import { inTrainer, PAGES } from '../src/app/lesson.tsx';
import { LEVELS, type LevelId, level } from '../src/content/levels.ts';
import { Where } from '../src/lessons/place.ts';
import { GermanWords } from '../src/ui/gloss.tsx';
import { gaps, type Reach, repeats, wordsOn } from './helpers/german-visible.ts';

const insideTheTrainer = (id: LevelId, Page: ComponentType, words = true): string =>
  renderToString(
    <Where.Provider value={inTrainer(id, () => {})}>
      <GermanWords.Provider value={words}>
        <Page />
      </GermanWords.Provider>
    </Where.Provider>,
  );

const LEVEL_IDS = LEVELS.map((l) => l.id);
/** What was new in an earlier lesson is said once on the whole page. */
const reachIn =
  (id: LevelId): Reach =>
  (word) =>
    level(word.level).n < level(id).n ? 'page' : 'section';

describe.each(LEVEL_IDS)('lesson %s', (id) => {
  it('says every word of the game in German, too', async () => {
    const { default: Page } = await PAGES[id]();
    expect(gaps(renderToString(<Page />), reachIn(id)), 'on a page of its own').toEqual([]);
    expect(gaps(insideTheTrainer(id, Page), reachIn(id)), 'inside the trainer').toEqual([]);
  });

  it('says it once: a word of this level in every section, any other on the whole page', async () => {
    const { default: Page } = await PAGES[id]();
    expect(repeats(renderToString(<Page />), reachIn(id))).toEqual([]);
  });

  it('uses no word that stands only in the list of a later lesson', async () => {
    const { default: Page } = await PAGES[id]();
    const known = new Set(LEVEL_IDS.slice(0, LEVEL_IDS.indexOf(id) + 1));
    const words = [...wordsOn(renderToString(<Page />))];
    expect(words.length).toBeGreaterThan(20);
    expect(words.filter((w) => !known.has(w.level)).map((w) => w.en)).toEqual([]);
  });

  it('reads the same when the German words are hidden', async () => {
    const { default: Page } = await PAGES[id]();
    // The switch at the foot of the page has another button pressed, of course.
    const page = (words: boolean): string =>
      insideTheTrainer(id, Page, words).replace(/ aria-pressed="[a-z]+"/g, '');
    const html = page(true);
    const bare = html
      .replace(/<span class="gl" lang="de">\u00a0[^<]*<\/span>/g, '')
      .replace(/(aria-label="[a-z]+ of [a-z]+), [^"]+"/g, '$1"'); // "jack of clubs, Kreuz-Bube"
    expect(bare).toBe(page(false));
    expect(html.match(/class="gl"/g)?.length).toBeGreaterThan(20);
  });
});
