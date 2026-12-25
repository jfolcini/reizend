/** One learner with the app in front of him: opens screens, changes settings, taps cards. */
import { test as base, expect, type Page } from '@playwright/test';
import type { Progress, Settings } from '../../src/app/progress.ts';
import { faults } from '../helpers/german-visible.ts';
import { misfits } from './misfits.ts';

const KEY = 'reizend.progress';
/** Goes on after a failure, so that one run names everything that is wrong. */
const softly = expect.configure({ soft: true });

export class App {
  readonly page: Page;

  constructor(page: Page) {
    this.page = page;
  }

  /** Loads the trainer at an address, as a bookmark would. */
  async load(route = '#path'): Promise<void> {
    await this.page.goto(`/index.html${route}`);
    await expect(this.page.locator('.app-main')).toBeVisible();
  }

  /** Goes to another screen without loading anything. */
  async open(route: string): Promise<void> {
    await this.page.evaluate((hash) => {
      location.hash = hash;
    }, route);
    await this.settled();
  }

  /** Two frames later everything has been drawn, and the lazy part of a lesson has arrived. */
  async settled(): Promise<void> {
    await this.page.evaluate(
      () => new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => done()))),
    );
    if (await this.page.locator('.reading').count())
      await expect(this.page.locator('#onward')).toBeAttached();
  }

  /** What has been saved on this device. */
  progress(): Promise<Record<string, unknown>> {
    return this.page.evaluate(
      (key) => JSON.parse(localStorage.getItem(key) ?? '{}') as Record<string, unknown>,
      KEY,
    );
  }

  /** Settings that are there when the page opens. Comes before `load`. */
  async settings(settings: Partial<Settings>): Promise<void> {
    await this.page.addInitScript(
      ([key, wanted]) => {
        const p = JSON.parse(localStorage.getItem(key) ?? '{}') as Partial<Progress>;
        localStorage.setItem(
          key,
          JSON.stringify({ ...p, v: 1, at: p.at ?? 1, settings: { ...wanted, ...p.settings } }),
        );
      },
      [KEY, settings] as const,
    );
  }

  /** The screen has nothing on it that is too wide, too small or cut off. */
  async fits(what: string): Promise<void> {
    // Cards that are still on their way lie over other things.
    await this.page.evaluate(() =>
      Promise.allSettled(
        document
          .getAnimations()
          .filter((x) => x.effect?.getComputedTiming().iterations !== Number.POSITIVE_INFINITY)
          .map((x) => x.finished),
      ),
    );
    // What somebody says lies over the names for a moment, so a second look is allowed. What stays in the way is found anyway.
    await softly
      .poll(() => this.page.evaluate(misfits, { root: '.app-main', finger: 40, print: 11.9 }), {
        message: `${what} does not fit`,
        timeout: 12_000,
      })
      .toEqual([]);
  }

  /** No word of the game is on the screen without its German: what tests/german-*.test.tsx check, after a tap. */
  async speaksGerman(what: string): Promise<void> {
    const html = await this.page.locator('.app-main').evaluate((e) => e.outerHTML);
    expect.soft(faults(html), `${what} lacks some German`).toEqual([]);
  }

  /** The table, and what one does there. */
  readonly table = {
    deal: () => this.page.getByRole('button', { name: /^Geben/ }),
    coach: () => this.page.getByRole('button', { name: /^Coach/ }),
    result: () => this.page.locator('.pl-result'),
    /** Cards of the hand that may be played. */
    playable: () => this.page.locator('.pl-row button:not([aria-disabled="true"])'),
    turn: () => this.page.locator('.pl-empty.mine'),
  };

  /** Asks the coach and does what he says, whatever there is to decide. */
  async followCoach(): Promise<void> {
    await this.table.coach().click();
    const panel = this.page.getByRole('dialog', { name: 'Coach' });
    const show = panel.getByRole('button', { name: /^Show me/ });
    if (await show.count()) await show.click();
    await panel.locator('footer button').click();
    await expect(panel).toBeHidden();
  }

  /** Follows the coach until the deal is over. */
  async playToTheEnd(): Promise<void> {
    for (let turn = 0; turn < 40; turn++) {
      await expect(this.table.result().or(this.table.coach().and(this.page.locator(':enabled')))).toBeVisible(
        {
          timeout: 30_000,
        },
      );
      if (await this.table.result().count()) return;
      await this.followCoach();
    }
    throw new Error('Forty decisions, and the deal is still not over.');
  }
}

interface Fixtures {
  app: App;
}

/** The same cards in every run, and other cards in every test: a test that fails here fails again. */
const dealtLike = (name: string): number => {
  let h = 2166136261;
  for (const c of name) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return h >>> 0;
};
const seedRandom = (page: Page, seed: number): Promise<unknown> =>
  page.addInitScript((start) => {
    let a = start;
    Math.random = () => {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }, seed);

/** A test with the app. Fails at the end if the page has complained, or has asked the network for anything. */
export const test = base.extend<Fixtures>({
  app: async ({ page, baseURL }, use, info) => {
    await seedRandom(page, dealtLike(info.title));
    const trouble: string[] = [];
    page.on('pageerror', (e) => trouble.push(`error: ${e.message}`));
    page.on('console', (m) => {
      if (m.type() === 'error' || m.type() === 'warning') trouble.push(`${m.type()}: ${m.text()}`);
    });
    page.on('request', (r) => {
      const url = r.url();
      if (!url.startsWith(baseURL ?? '-') && !/^(data|blob|about):/.test(url))
        trouble.push(`asks for ${url}`);
    });
    await use(new App(page));
    expect(trouble).toEqual([]);
  },
});

export { expect } from '@playwright/test';
