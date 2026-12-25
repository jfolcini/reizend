/** "Show the German words for everything", for the lessons: no English word of the game stands there without its German. */
import type { ComponentType } from 'preact';
import { renderToString } from 'preact-render-to-string';
import { describe, expect, it } from 'vitest';
import { inTrainer, PAGES } from '../src/app/lesson.tsx';
import { LEVELS, type LevelId } from '../src/content/levels.ts';
import { Where } from '../src/lessons/place.ts';
import { GermanWords } from '../src/ui/gloss.tsx';
import { gaps, wordsOn } from './helpers/german-visible.ts';

const insideTheTrainer = (id: LevelId, Page: ComponentType, words = true): string =>
  renderToString(
    <Where.Provider value={inTrainer(id, () => {})}>
      <GermanWords.Provider value={words}>
        <Page />
      </GermanWords.Provider>
    </Where.Provider>,
  );

const LEVEL_IDS = LEVELS.map((l) => l.id);

describe.each(LEVEL_IDS)('lesson %s', (id) => {
  it('says every word of the game in German, too', async () => {
    const { default: Page } = await PAGES[id]();
    expect(gaps(renderToString(<Page />)), 'on a page of its own').toEqual([]);
    expect(gaps(insideTheTrainer(id, Page)), 'inside the trainer').toEqual([]);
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
    expect(html.match(/class="gl"/g)?.length).toBeGreaterThan(40);
  });
});
