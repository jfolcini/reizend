/**
 * "Show the German words for everything", for the exercises and all other screens of the trainer. What an exercise says after an
 * answer is looked at in the browser (tests/browser/exercises.spec.ts), where somebody can tap it.
 */
import { describe, expect, it, vi } from 'vitest'
import { h } from 'vue'

import { DRILLS } from '../src/app/drills/index.tsx'
import { OptionsScreen } from '../src/app/options.tsx'
import App from '../src/app/page.tsx'
import { PhrasesScreen } from '../src/app/phrases.tsx'
import { PARTS } from '../src/app/shell-route.ts'
import { MixedScreen } from '../src/app/train-mixed.tsx'
import { LevelScreen, TrainScreen } from '../src/app/train.tsx'
import { LEVELS } from '../src/content/levels.ts'
import type { Screen as ScreenOf } from '../src/ui/component.ts'
import { renderToString } from './helpers/draw.ts'
import { complaints } from './helpers/german-visible.ts'

// The exercises are looked at before the computer player has made up its mind.
vi.mock('../src/ai/index.ts', async (original) => {
  const silent = (): Promise<never> => new Promise(() => {})
  return {
    ...(await original<typeof import('../src/ai/index.ts')>()),
    createAi: () => ({ bid: silent, declare: silent, kontra: silent, play: silent }),
  }
})

describe('every word of the game has its German', () => {
  it.each(DRILLS.map((d) => [d.id, d] as const))(
    'in the exercise %s, at every difficulty',
    (_, d) => {
      for (const step of [1, 2, 3])
        for (let seed = 0; seed < 3; seed++) {
          const html = renderToString(h(d.Component, { seed: 100 * step + seed, step }))
          expect(complaints(html), `step ${step}, question ${seed}`).toEqual([])
        }
    },
  )

  const screens: readonly (readonly [name: string, Screen: ScreenOf])[] = [
    ['on the path', App],
    ['on the training page', TrainScreen],
    ['in the mixed set', MixedScreen],
    ['in the options', OptionsScreen],
    ...LEVELS.map(
      ({ n, id }) => [`on the page of level ${n}`, () => <LevelScreen id={id} />] as const,
    ),
    ...PARTS.map(
      (part) => [`in the phrasebook, ${part}`, () => <PhrasesScreen part={part} />] as const,
    ),
  ]
  it.each(screens)('%s', (_, Screen) => {
    expect(complaints(renderToString(<Screen />))).toEqual([])
  })
})
