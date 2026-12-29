import * as fc from 'fast-check'
import { describe, expect } from 'vitest'

import { WISHES } from '../../src/app/play/state.ts'
import { hashOf, isInner, PARTS, parseRoute, type Route, tabOf } from '../../src/app/shell-route.ts'
import { LEVELS } from '../../src/lessons/levels.ts'
import { forAll } from './property.ts'

/** Of a puzzle, a game or an exercise. A wish for certain cards is none. */
const id = fc
  .stringMatching(/^[a-z0-9][a-z0-9-]{0,20}$/)
  .filter((x) => !(WISHES as readonly string[]).includes(x))
const level = fc.constantFrom(...LEVELS.map((l) => l.id))
const plain = { noNullPrototype: true } as const

/** Every screen there is. */
const routes: fc.Arbitrary<Route> = fc.oneof(
  fc.record({ at: fc.constantFrom('path', 'train', 'mixed', 'play', 'options') }, plain),
  fc.record({ at: fc.constant('level'), level }, plain),
  fc.record({ at: fc.constant('lesson'), level }, plain),
  fc.record({ at: fc.constant('lesson'), level, part: id }, plain),
  fc.record({ at: fc.constantFrom('puzzle', 'game', 'drill'), id }, plain),
  fc.record({ at: fc.constant('play'), from: id }, plain),
  fc.record({ at: fc.constant('play'), wish: fc.constantFrom(...WISHES) }, plain),
  fc.record({ at: fc.constant('phrases'), part: fc.constantFrom(...PARTS) }, plain),
)
/** Hashes as somebody might mistype them, and texts that are no hashes at all. */
const hashes = fc.oneof(
  fc.string(),
  fc
    .tuple(
      fc.constantFrom('', '#', '##', '#/'),
      fc.constantFrom(
        'path',
        'train',
        'lesson',
        'mixed',
        'puzzle',
        'game',
        'drill',
        'play',
        'phrases',
        'options',
        'PLAY',
        'constructor',
        '',
      ),
      fc.array(
        fc.oneof(
          fc.constantFrom('-', '--', 'karo', 'ramsch', 'words', '7', '?x=1', '__proto__', 'Ä'),
          fc.string({ maxLength: 3 }),
        ),
        { maxLength: 4 },
      ),
    )
    .map(([sign, screen, rest]) => sign + screen + rest.join('')),
)

describe('an address', () => {
  forAll('leads to the screen it was made for', [routes], (r) => {
    expect(parseRoute(hashOf(r))).toEqual(r)
  })

  forAll(
    'has only letters, digits and hyphens, because nothing else survives between an artifact and its address bar',
    [routes],
    (r) => {
      expect(hashOf(r)).toMatch(/^#[a-z0-9-]+$/)
    },
  )

  forAll(
    'leads somewhere whatever it says, and to the same place if it is written down again',
    [hashes],
    (hash) => {
      const r = parseRoute(hash)
      expect(parseRoute(hashOf(r))).toEqual(r)
      expect(hashOf(r)).toMatch(/^#[a-z0-9-]+$/)
      expect([null, 'path', 'train', 'play', 'phrases']).toContain(tabOf(r))
      if (r.at === 'level' || r.at === 'lesson') expect(LEVELS.map((l) => l.id)).toContain(r.level)
      if (isInner(r)) expect(r.at).not.toBe('path')
    },
    {
      runs: 500,
      examples: [
        ['#lesson-karo-'],
        ['#lesson-karo--'],
        ['#puzzle--'],
        ['#play-'],
        ['#train-constructor'],
      ],
    },
  )
})
