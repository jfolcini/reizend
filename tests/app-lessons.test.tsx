/** The lessons inside the trainer: every address in them has to lead somewhere inside. */
import { renderToString } from 'preact-render-to-string';
import { describe, expect, it } from 'vitest';
import { DRILLS } from '../src/app/drills/index.tsx';
import { inTrainer, PAGES } from '../src/app/lesson.tsx';
import { hashOf, parseRoute } from '../src/app/shell-route.ts';
import { GAMES } from '../src/content/games/index.ts';
import { LEVELS, type LevelId } from '../src/content/levels.ts';
import { SCENARIOS } from '../src/content/scenarios/index.ts';
import { Where } from '../src/lessons/place.ts';

async function html(id: LevelId, inside: boolean): Promise<string> {
  const { default: Page } = await PAGES[id]();
  if (!inside) return renderToString(<Page />);
  return renderToString(
    <Where.Provider value={inTrainer(id, () => {})}>
      <Page />
    </Where.Provider>,
  );
}
const all = (page: string, pattern: RegExp): string[] => [...page.matchAll(pattern)].map((m) => m[1]!);

/** Does this address of the trainer show something? */
function exists(hash: string): boolean {
  const r = parseRoute(hash);
  if (r.at === 'path') return hash === '#path';
  if (r.at === 'drill') return DRILLS.some((d) => d.id === r.id);
  if (r.at === 'game') return GAMES.some((g) => g.id === r.id);
  if (r.at === 'puzzle') return SCENARIOS.some((s) => s.id === r.id);
  return hashOf(r) === hash;
}

describe.each(LEVELS.map((l) => [l.id, l] as const))('lesson %s', (id, l) => {
  it('never leads out of the trainer, and never to a screen that is not there', async () => {
    const page = await html(id, true);
    const links = all(page, /href="([^"]+)"/g);
    expect(links.length).toBeGreaterThan(8);
    for (const href of links) expect(exists(href), href).toBe(true);
    expect(links).toContain(`#train-${id}`);
    const next = LEVELS[l.n];
    if (next) expect(links).toContain(`#lesson-${next.id}`);
  });

  it('has every section that its contents promise, under a name that survives in an address', async () => {
    const page = await html(id, true);
    // Every drawn card brings the clip path of its picture, so those come more than once.
    const ids = all(page, /<(?!clipPath)[^>]* id="([^"]+)"/g);
    expect(new Set(ids).size, 'ids are unique').toBe(ids.length);
    const contents = all(page, new RegExp(`href="#lesson-${id}-([^"]+)"`, 'g'));
    expect(contents.length).toBeGreaterThan(4);
    for (const anchor of contents) {
      expect(anchor).toMatch(/^[a-z0-9-]+$/);
      expect(ids, anchor).toContain(anchor);
    }
  });

  it('keeps its own bar and plain anchors on a page of its own', async () => {
    const page = await html(id, false);
    expect(page).toContain('class="bar"');
    expect(page).toContain('href="#mat"');
    expect(page, 'the foot of the lesson says that it has been read').toContain(
      `href="./index.html#read-${id}"`,
    );
    expect(page).not.toContain('#lesson-');
  });
});
