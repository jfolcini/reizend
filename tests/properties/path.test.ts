/** What to do next: the path through the course, the mixed set, and the steps of a drill. */
import * as fc from 'fast-check'
import { describe, expect } from 'vitest'

import { climb, firstStep, type Outcome, STEP_DOWN, STEP_UP } from '../../src/app/drills/climb.ts'
import {
  currentLevel,
  DRILL_GOAL,
  lessonKey,
  levelSteps,
  nextStep,
  reached,
  type Suggestion,
} from '../../src/app/learn-next.ts'
import { DEFAULTS, type Progress } from '../../src/app/progress.ts'
import { parseRoute } from '../../src/app/shell-route.ts'
import { CONTENT } from '../../src/app/shell.tsx'
import { MIXED_SIZE, mixedTen } from '../../src/app/train-select.ts'
import { LEVELS, type LevelId } from '../../src/lessons/levels.ts'
import { seeds } from './arbitraries.ts'
import { forAll, shown } from './property.ts'

const NOW = 1_800_000_000_000
const { scenarios, games, drills } = CONTENT
const EVERYTHING = [
  ...LEVELS.map((l) => lessonKey(l.id)),
  ...games.map((g) => g.id),
  ...scenarios.map((s) => s.id),
]

/** Somebody who has done some of the course, in any order, or hardly anything, or everything. */
const learners: fc.Arbitrary<Progress> = fc
  .record({
    done: fc.oneof(
      fc.subarray(EVERYTHING),
      fc.constant(EVERYTHING),
      fc.subarray(EVERYTHING, { maxLength: 6 }),
    ),
    missed: fc.subarray(
      scenarios.map((s) => s.id),
      { maxLength: 5 },
    ),
    drilled: fc.oneof(fc.subarray(drills.map((d) => d.id)), fc.constant(drills.map((d) => d.id))),
    right: fc.nat({ max: DRILL_GOAL + 1 }),
    begun: fc.subarray(LEVELS.map((l) => l.id)),
    deals: fc.nat({ max: 30 }),
    at: fc.nat({ max: 10 * 3600_000 }),
  })
  .map((x) =>
    shown<Progress>(
      {
        ...DEFAULTS,
        at: NOW - x.at,
        done: Object.fromEntries(x.done.map((id, i) => [id, 1 + ((i * 37) % 1000)])),
        missed: Object.fromEntries(x.missed.map((id, i) => [id, 2000 + i])),
        drills: Object.fromEntries(
          x.drilled.map((id) => [id, { right: x.right, total: x.right, best: 1, last: 1 }]),
        ),
        reading: Object.fromEntries(x.begun.map((id) => [id, { part: 'a', at: 1 }])),
        games: Array.from({ length: x.deals }, (_, i) => ({
          seed: i + 1,
          dealer: 0,
          at: 1500 + i,
          declarer: null,
          won: false,
          scores: [0, 0, 0],
        })),
      },
      () => JSON.stringify(x),
    ),
  )

/** Does what is suggested, successfully. */
function follow(p: Progress, s: Suggestion): Progress {
  const at = NOW
  const solve = (ids: readonly string[]): Progress => ({
    ...p,
    done: { ...p.done, ...Object.fromEntries(ids.map((id) => [id, at])) },
    missed: Object.fromEntries(Object.entries(p.missed).filter(([id]) => !ids.includes(id))),
  })
  switch (s.kind) {
    case 'lesson': {
      return solve([lessonKey(s.level)])
    }
    case 'drill': {
      const right = (p.drills[s.id!]?.right ?? 0) + 1
      return { ...p, drills: { ...p.drills, [s.id!]: { right, total: right, best: 1, last: at } } }
    }
    case 'mixed': {
      return solve(mixedTen(p, CONTENT, 1))
    }
    case 'again': {
      return solve(s.id ? [s.id] : mixedTen(p, CONTENT, 1))
    }
    case 'deal': {
      return {
        ...p,
        games: [...p.games, { seed: 1, dealer: 0, at, declarer: 0, won: true, scores: [68, 0, 0] }],
      }
    }
    default: {
      return solve([s.id!])
    }
  }
}
/** Something else than the lesson has been tried in this level. Then nobody is sent back to read it. */
const practiced = (level: LevelId, p: Progress): boolean =>
  levelSteps(level, p, CONTENT).some((s) => s.kind !== 'lesson' && s.state !== 'new')
const practiceDone = (p: Progress): boolean =>
  LEVELS.every((l) =>
    levelSteps(l.id, p, CONTENT).every((s) => s.kind === 'lesson' || s.state === 'done'),
  )

describe('the next step', () => {
  forAll(
    'leads to a screen that is there, and says in words what to do',
    [learners, fc.nat({ max: 10 * 3600_000 })],
    (p, later) => {
      const s = nextStep(p, CONTENT, NOW + later)
      const r = parseRoute(s.href)
      expect(s.href).toMatch(/^#[a-z0-9-]+$/)
      if (r.at === 'puzzle') expect(scenarios.map((x) => x.id)).toContain(r.id)
      else if (r.at === 'game') expect(games.map((x) => x.id)).toContain(r.id)
      else if (r.at === 'drill') expect(drills.map((x) => x.id)).toContain(r.id)
      else expect(['lesson', 'mixed', 'play']).toContain(r.at)
      for (const text of [s.title, s.text, s.action]) expect(text).toMatch(/^[A-Z“].*[^ ]$/)
      expect(`${s.title} ${s.text}`).not.toMatch(/undefined|NaN/)
    },
  )

  forAll(
    'leads through all games, drills and puzzles without a detour, and into no level before its lesson',
    [learners],
    (start) => {
      let p = start
      // Every step once, every drill as often as it takes, and the deals between the levels.
      const most =
        EVERYTHING.length + scenarios.length + drills.length * DRILL_GOAL + 3 * LEVELS.length
      let steps = 0
      while (!practiceDone(p) && steps++ <= most) {
        const s = nextStep(p, CONTENT, NOW)
        const isStep = s.kind === 'game' || s.kind === 'drill' || s.kind === 'puzzle'
        if (isStep && !practiced(s.level, p)) expect(p.done[lessonKey(s.level)]).toBeGreaterThan(0)
        p = follow(p, s)
      }
      expect(steps).toBeLessThanOrEqual(most)
    },
    { runs: 25 },
  )

  forAll(
    'never sends anybody back a level for having done more',
    [learners, fc.constantFrom(...EVERYTHING)],
    (p, id) => {
      const more: Progress = { ...p, done: { ...p.done, [id]: NOW } }
      expect(currentLevel(more, CONTENT).n).toBeGreaterThanOrEqual(currentLevel(p, CONTENT).n)
      for (const l of LEVELS) if (reached(l.id, p)) expect(reached(l.id, more)).toBe(true)
    },
  )
})

describe('a mixed set', () => {
  forAll(
    'has up to ten different puzzles, those to win back first',
    [learners, seeds()],
    (p, seed) => {
      const ids = mixedTen(p, CONTENT, seed)
      expect(new Set(ids).size).toBe(ids.length)
      expect(ids.length).toBeLessThanOrEqual(MIXED_SIZE)
      const missed = scenarios.filter((s) => p.missed[s.id]).map((s) => s.id)
      const first = ids.slice(0, missed.length)
      expect(first.every((id) => missed.includes(id))).toBe(true)
      expect(ids.slice(missed.length).some((id) => missed.includes(id))).toBe(false)
    },
  )

  forAll(
    'has only puzzles from levels the learner has come to, or has met before',
    [learners, seeds()],
    (p, seed) => {
      const { n } = currentLevel(p, CONTENT)
      for (const id of mixedTen(p, CONTENT, seed)) {
        const s = scenarios.find((x) => x.id === id)!
        const met = p.done[id] !== undefined || p.missed[id] !== undefined
        expect(met || LEVELS.find((l) => l.id === s.level)!.n <= n).toBe(true)
      }
    },
  )
})

describe('the steps of a drill', () => {
  const answers = fc.array(fc.constantFrom<Outcome>('right', 'close', 'wrong'), { maxLength: 60 })
  forAll(
    'stay between the first and the last, and move one at a time',
    [answers, fc.integer({ min: 1, max: 6 })],
    (all, steps) => {
      let c = { step: 1, run: 0, misses: 0 }
      for (const o of all) {
        const next = climb(c, o, steps)
        expect(next.step >= 1 && next.step <= steps).toBe(true)
        expect(Math.abs(next.step - c.step)).toBeLessThanOrEqual(1)
        if (next.step > c.step) expect(o).toBe('right')
        if (next.step < c.step) expect(o).toBe('wrong')
        if (o === 'close') expect(next).toEqual(c)
        c = next
      }
    },
  )

  forAll(
    'go up after four right answers in a row and down after two wrong ones',
    [fc.integer({ min: 2, max: 5 })],
    (step) => {
      const stepAfter = (o: Outcome, times: number): number =>
        Array.from({ length: times }).reduce<{ step: number; run: number; misses: number }>(
          (c) => climb(c, o, 6),
          { step, run: 0, misses: 0 },
        ).step
      expect([stepAfter('right', STEP_UP - 1), stepAfter('right', STEP_UP)]).toEqual([
        step,
        step + 1,
      ])
      expect([stepAfter('wrong', STEP_DOWN - 1), stepAfter('wrong', STEP_DOWN)]).toEqual([
        step,
        step - 1,
      ])
    },
  )

  forAll(
    'begin for everybody at one that exists, and not lower for a longer row',
    [fc.nat({ max: 200 }), fc.nat({ max: 200 }), fc.integer({ min: 1, max: 6 })],
    (a, b, steps) => {
      const [low, high] = [Math.min(a, b), Math.max(a, b)].map((best) => firstStep(best, steps))
      expect(low! >= 1 && high! <= steps && low! <= high!).toBe(true)
    },
  )
})
