import { describe, expect, it } from 'vitest'

import { FIRST_GAME } from '../src/content/games/first-game.ts'
import { SAYINGS, saying, sayingsFor } from '../src/content/sayings.ts'
import { replay } from '../src/content/walkthrough.ts'

describe('annotated games', () => {
  it('replays the first game to 78 against 42', () => {
    const states = replay(FIRST_GAME)
    const end = states.at(-1)!
    expect(end.phase).toBe('done')
    expect(end.result).toMatchObject({
      won: true,
      declarerPoints: 78,
      defenderPoints: 42,
      score: 18,
    })
    for (const s of FIRST_GAME.steps) if (s.say) saying(s.say)
  })
})

describe('sayings', () => {
  it('have unique ids and complete texts', () => {
    expect(new Set(SAYINGS.map((s) => s.id)).size).toBe(SAYINGS.length)
    for (const s of SAYINGS) expect(s.de && s.en && s.means).toBeTruthy()
  })

  it('know something to say about every turn of the house rules, without a coarse word', () => {
    for (const cue of ['kontra', 're', 'ramsch', 'ramsch-trick', 'ramsch-lost', 'march'] as const)
      expect(sayingsFor(cue, false).length, cue).toBeGreaterThanOrEqual(2)
  })
})
