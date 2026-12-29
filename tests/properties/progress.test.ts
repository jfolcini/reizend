/** What the learner has done, on one device or on two, stored soundly or not (src/app/progress.ts). */
import * as fc from 'fast-check'
import { describe, expect, it } from 'vitest'

import { clean, DEFAULTS, merge, type Progress } from '../../src/app/progress.ts'
import { damaged, SEATS } from './arbitraries.ts'
import { forAll, shown } from './property.ts'

const plain = { noNullPrototype: true } as const
/** Few names and few moments, so that two devices often have something to say about the same thing at the same time. */
const ids = fc.constantFrom('karo-1', 'karo-2', 'lesson-karo', 'herz-game', 'constructor')
const moments = fc.nat({ max: 6 })
const times = fc.dictionary(ids, moments, { ...plain, maxKeys: 4 })
const triple = fc.tuple(fc.integer(), fc.integer(), fc.integer())

const drill = fc.record({ right: moments, total: moments, best: moments, last: moments }, plain)
const game = fc.record(
  {
    seed: fc.integer({ min: 1, max: 3 }),
    dealer: fc.constantFrom(...SEATS),
    at: moments,
    declarer: fc.constantFrom(null, ...SEATS),
    won: fc.boolean(),
    scores: triple,
  },
  plain,
)
const settings: fc.Arbitrary<Progress['settings']> = fc.record(
  {
    germanLetters: fc.boolean(),
    germanWords: fc.boolean(),
    strength: fc.constantFrom(null, 'beginner', 'club', 'master'),
    auction: fc.constantFrom(null, 'skip', 'bid'),
    rules: fc.constantFrom(null, 'official', 'pub'),
    pub: fc.record(
      {
        kontra: fc.constantFrom('off', 'bidders', 'anyone'),
        ramsch: fc.constantFrom('off', 'plain', 'push'),
      },
      plain,
    ),
    coach: fc.constantFrom('always', 'mistakes', 'asked'),
    tracker: fc.boolean(),
    coarse: fc.boolean(),
    chatter: fc.boolean(),
    speed: fc.constantFrom('slow', 'normal', 'fast'),
  },
  plain,
)
/** What one device remembers. */
const histories = (since = fc.constantFrom(0, 0, 0, 3)): fc.Arbitrary<Progress> =>
  fc
    .record(
      {
        v: fc.constant<1>(1),
        at: moments,
        since,
        done: times,
        missed: times,
        drills: fc.dictionary(ids, drill, { ...plain, maxKeys: 3 }),
        games: fc.array(game, { maxLength: 4 }),
        reading: fc.dictionary(
          fc.constantFrom('karo', 'herz'),
          fc.record({ part: fc.constantFrom('', 'a', 'b'), at: moments }, plain),
          plain,
        ),
        settings,
        chosen: moments,
      },
      plain,
    )
    .map((p) => shown(clean(p), (x) => JSON.stringify(x)))
/** Three devices that have all heard of the same clean slate. */
const three = fc
  .constantFrom(0, 3)
  .chain((since) => fc.tuple(...[0, 1, 2].map(() => histories(fc.constant(since)))))

describe('the progress of two devices, joined,', () => {
  forAll('is the same whichever of them asks', [histories(), histories()], (a, b) => {
    expect(merge(a, b)).toEqual(merge(b, a))
  })

  forAll('is the same in whatever order three of them meet', [three], ([a, b, c]) => {
    expect(merge(merge(a!, b!), c!)).toEqual(merge(a!, merge(b!, c!)))
  })

  forAll(
    'is the same in whatever order, even if one has wiped the slate, but for a drill it has forgotten',
    [histories(), histories(), histories()],
    (a, b, c) => {
      const but = (p: Progress): Progress => ({ ...p, drills: {} })
      expect(but(merge(merge(a, b), c))).toEqual(but(merge(a, merge(b, c))))
    },
  )

  forAll(
    'does not change when they meet again without news',
    [histories(), histories()],
    (a, b) => {
      const joined = merge(a, b)
      for (const p of [a, b, joined]) expect(merge(joined, p)).toEqual(joined)
    },
  )

  forAll(
    'has everything that was solved on either of them, with the later time',
    [histories(), histories()],
    (a, b) => {
      const joined = merge(a, b)
      const solved = [...Object.entries(a.done), ...Object.entries(b.done)].filter(
        ([, t]) => t >= joined.since,
      )
      for (const [id, t] of solved) expect(joined.done[id]).toBeGreaterThanOrEqual(t)
      for (const [id, t] of Object.entries(joined.done)) expect(solved).toContainEqual([id, t])
    },
  )

  forAll(
    'has a puzzle to win back only if it was not solved since',
    [histories(), histories()],
    (a, b) => {
      const { done, missed } = merge(a, b)
      for (const [id, t] of Object.entries(missed))
        if (Object.hasOwn(done, id)) expect(t).toBeGreaterThan(done[id]!)
    },
  )

  forAll('has nothing from before the last clean slate', [histories(), histories()], (a, b) => {
    const { since, done, missed, drills, games, reading } = merge(a, b)
    expect(since).toBe(Math.max(a.since, b.since))
    const moment = [
      ...Object.values(done),
      ...Object.values(missed),
      ...Object.values(drills).map((d) => d.last),
      ...games.map((g) => g.at),
      ...Object.values(reading).map((m) => m.at),
    ]
    for (const t of moment) expect(t).toBeGreaterThanOrEqual(since)
  })

  forAll(
    'has every deal once, in the order they were played',
    [histories(), histories()],
    (a, b) => {
      const { games, since } = merge(a, b)
      const names = games.map((g) => `${g.at}-${g.seed}`)
      expect(new Set(names).size).toBe(names.length)
      expect(games.map((g) => g.at)).toEqual(games.map((g) => g.at).toSorted((x, y) => x - y))
      for (const g of [...a.games, ...b.games])
        if (g.at >= since) expect(names).toContain(`${g.at}-${g.seed}`)
    },
  )

  forAll(
    'goes by the settings that were chosen last, whoever did something last',
    [histories(), histories()],
    (a, b) => {
      fc.pre(a.chosen !== b.chosen)
      expect(merge(a, b).settings).toEqual((a.chosen > b.chosen ? a : b).settings)
    },
  )
})

it('of all deals the last three hundred are remembered, from both devices', () => {
  const deals = (from: number) =>
    Array.from({ length: 200 }, (_, i) => ({
      seed: 7,
      dealer: 0 as const,
      at: from + 2 * i,
      declarer: null,
      won: false,
      scores: [0, 0, 0] as [number, number, number],
    }))
  const { games } = merge({ ...DEFAULTS, games: deals(0) }, { ...DEFAULTS, games: deals(1) })
  expect(games.map((g) => g.at)).toEqual(Array.from({ length: 300 }, (_, i) => 100 + i))
})

describe('what comes out of the store', () => {
  const is = (x: unknown, ...all: unknown[]): boolean => all.includes(x)
  const count = (x: unknown): boolean => typeof x === 'number' && Number.isFinite(x) && x >= 0
  /** Everything that the type of a history promises, checked by hand. */
  function sound(p: Progress): void {
    expect(Object.keys(p).toSorted()).toEqual(Object.keys(DEFAULTS).toSorted())
    expect([p.v, count(p.at), count(p.since), count(p.chosen)]).toEqual([1, true, true, true])
    for (const t of [...Object.values(p.done), ...Object.values(p.missed)])
      expect(count(t)).toBe(true)
    for (const d of Object.values(p.drills))
      expect([d.right, d.total, d.best, d.last].every(count)).toBe(true)
    for (const m of Object.values(p.reading))
      expect([typeof m.part, count(m.at)]).toEqual(['string', true])
    for (const g of p.games) {
      expect([
        is(g.dealer, 0, 1, 2),
        is(g.declarer, null, 0, 1, 2),
        is(g.won, true, false),
      ]).toEqual([true, true, true])
      expect([Number.isFinite(g.seed), count(g.at), g.scores.length]).toEqual([true, true, 3])
      expect(
        [...g.scores, ...(g.pub ?? []), ...Object.values(g.verdicts ?? {})].every(Number.isFinite),
      ).toBe(true)
    }
    const s = p.settings
    for (const x of [s.germanLetters, s.tracker, s.coarse, s.chatter])
      expect(is(x, true, false)).toBe(true)
    expect(is(s.strength, null, 'beginner', 'club', 'master')).toBe(true)
    expect(is(s.auction, null, 'skip', 'bid') && is(s.rules, null, 'official', 'pub')).toBe(true)
    expect(
      is(s.pub.kontra, 'off', 'bidders', 'anyone') && is(s.pub.ramsch, 'off', 'plain', 'push'),
    ).toBe(true)
    expect(
      is(s.coach, 'always', 'mistakes', 'asked') && is(s.speed, 'slow', 'normal', 'fast'),
    ).toBe(true)
  }

  forAll(
    'is a sound history, whatever was in there',
    [fc.oneof(fc.jsonValue(), fc.anything())],
    (x) => {
      sound(clean(x))
    },
    { runs: 300 },
  )

  forAll(
    'is a sound history after any damage, and a sound part is not lost with a broken one',
    [histories(), fc.nat({ max: 9 }), fc.jsonValue()],
    (p, n, junk) => {
      const keys = Object.keys(p) as (keyof Progress)[]
      const broken = keys[n % keys.length]!
      const out = clean({ ...p, [broken]: junk })
      sound(out)
      for (const k of keys) if (k !== broken) expect(out[k]).toEqual(p[k])
    },
  )

  forAll(
    'is a sound history after damage in many places',
    [damaged(histories())],
    (x) => {
      sound(clean(x))
      sound(merge(clean(x), clean(x)))
    },
    { runs: 300 },
  )

  forAll('is what was put in, if nothing has happened to it', [histories()], (p) => {
    expect(clean(p)).toEqual(p)
    expect(clean(JSON.parse(JSON.stringify(p)))).toEqual(p)
  })
})
