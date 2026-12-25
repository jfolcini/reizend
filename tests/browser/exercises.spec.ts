/** Every exercise and every puzzle is done once, by somebody with fingers. */
import type { Locator } from '@playwright/test';
import { INFO } from '../../src/app/drills/info.ts';
import type { Scenario, ScenarioOption } from '../../src/content/scenario.ts';
import { SCENARIOS } from '../../src/content/scenarios/index.ts';
import { cardName, cardNameDe, GAME_NAME_DE, parseCards } from '../../src/engine/index.ts';
import { LEVELS } from '../../src/lessons/levels.ts';
import { type App, expect, test } from './app.ts';

/** The same row of numbers every time, so that a failure can be repeated. */
function dice(seed: number): () => number {
  let x = seed;
  return () => {
    x = (x * 48271) % 2147483647;
    return x / 2147483647;
  };
}

/**
 * Answers one question of an exercise without understanding it: taps whatever can be tapped until there is a verdict.
 * Black buttons ("Check", "Next trick") come first, but not always, because some want something chosen before.
 */
async function answer(app: App, random: () => number): Promise<void> {
  const drill = app.page.locator('.drill');
  const verdict = drill.locator('.d-verdict');
  const things = drill.locator(
    ':is(.d-table, .d-panel) button:enabled:visible:not(.speak, [aria-pressed="true"], [aria-disabled="true"])',
  );
  for (let taps = 0; taps < 80; taps++) {
    if (await verdict.isVisible()) return;
    // Between two tricks, and while the computer counts, there is nothing to tap.
    await expect(things.or(verdict).first()).toBeVisible();
    const n = await things.count();
    if (n === 0) continue;
    const black = things.and(app.page.locator('.primary'));
    const target: Locator =
      (await black.count()) && random() < 0.6 ? black.first() : things.nth(Math.floor(random() * n));
    await target.click({ timeout: 2000 }).catch(() => {});
  }
  throw new Error('Eighty taps and no verdict');
}

for (const { id, title } of INFO) {
  test(`exercise "${title}": every step has a question, a verdict and a next one`, async ({ app }) => {
    await app.load(`#drill-${id}`);
    const steps = app.page.locator('.d-steps button');
    const random = dice(id.length * 7919);
    for (let step = 0; step < (await steps.count()); step++) {
      await steps.nth(step).click();
      for (let round = 0; round < 2; round++) {
        await answer(app, random);
        await expect(app.page.locator('.d-verdict')).not.toBeEmpty();
        await app.speaksGerman(`${id}, step ${step + 1}, answered`);
        if (round === 0) await app.fits(`${id}, step ${step + 1}, answered`);
        await app.page.locator('.d-go').click();
        await expect(app.page.locator('.d-task')).not.toBeEmpty();
      }
    }
    const { drills } = (await app.progress()) as { drills: Record<string, { total: number }> };
    // What was close is not written down.
    expect(drills[id]?.total).toBeGreaterThan(0);
  });
}

/** Chooses an option of a puzzle the way a learner does it. */
async function choose(app: App, s: Scenario, option: ScenarioOption): Promise<void> {
  const { page } = app;
  const hand = page.getByRole('group', { name: 'your hand' });
  if (s.kind === 'play' || s.kind === 'discard' || s.kind === 'push') {
    const words = option.pick.split(' ');
    const letter = words.at(-1)!.length === 1 ? words.pop()! : null;
    for (const c of parseCards(words.join(' '))) {
      // Aim at the corner that sticks out: that is what a finger does, too.
      await hand
        .getByRole('button', { name: `${cardName(c)}, ${cardNameDe(c)}`, exact: true })
        .click({ position: { x: 10, y: 20 } });
    }
    const games = page.locator('.pz-games');
    if (letter && (await games.count())) {
      const name = GAME_NAME_DE['DHSCGN'.indexOf(letter)]!;
      await games.getByRole('button', { name: new RegExp(name) }).click();
    }
    await page.locator('.pz-bar .btn.primary').click();
  } else {
    await page.locator(`.opts .opt[data-pick=${JSON.stringify(option.pick)}]`).click();
  }
}

for (const { id: level, n } of LEVELS) {
  const puzzles = SCENARIOS.filter((s) => s.level === level);
  if (!puzzles.length) continue;
  test(`puzzles of level ${n}: a wrong answer, then the right one, then the rest of the deal`, async ({
    app,
  }) => {
    await app.load();
    for (const s of puzzles) {
      await app.open(`#puzzle-${s.id}`);
      const { page } = app;
      const verdict = page.locator('.pz-verdict h2');
      const bad = s.options.find((o) => o.verdict === 'bad');
      const best = s.options.find((o) => o.verdict === 'best')!;
      if (bad) {
        await choose(app, s, bad);
        await expect(verdict, s.id).toHaveClass(/is-bad/);
        await expect(verdict).toBeInViewport();
        await app.fits(`${s.id} with the answer`);
        await page.getByRole('button', { name: /^Solve it again/ }).click();
      }
      await choose(app, s, best);
      await expect(verdict, s.id).toHaveClass(/is-best/);
      const all = page.getByRole('button', { name: /^Next thought/ });
      while (await all.count()) await all.click();
      await page.getByRole('button', { name: /^Show all cards/ }).click();
      await app.speaksGerman(`${s.id} with everything open`);
      const rest = page.getByRole('button', { name: /^Watch the rest/ });
      if (await rest.count()) {
        await rest.click();
        const on = page.getByRole('button', { name: /^Next trick/ });
        while (await on.count()) await on.click();
        await page.getByRole('button', { name: /^Back to the question/ }).click();
      }
      const { done, missed } = (await app.progress()) as Record<'done' | 'missed', Record<string, number>>;
      expect(done[s.id], `${s.id} is solved`).toBeGreaterThan(0);
      expect(missed[s.id]).toBeUndefined();
    }
  });
}
