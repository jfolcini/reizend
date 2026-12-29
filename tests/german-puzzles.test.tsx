/** "Show the German words for everything", for puzzles and annotated games: at every step, and after every answer. */
import { renderToString } from 'preact-render-to-string'
import { afterEach, describe, expect, it } from 'vitest'

import { type Answer, gameOf } from '../src/app/scenario-judge.ts'
import { keepAnswer, PuzzleScreen } from '../src/app/scenario.tsx'
import { GameScreen } from '../src/app/walk.tsx'
import { GAMES } from '../src/content/games/index.ts'
import { LEVELS } from '../src/content/levels.ts'
import { pickCards, type Scenario, type ScenarioOption } from '../src/content/scenario.ts'
import { SCENARIOS } from '../src/content/scenarios/index.ts'
import { GameStepper } from '../src/ui/GameStepper.tsx'
import { complaints } from './helpers/german-visible.ts'

/** What the learner has done to choose this option. */
function answerOf(s: Scenario, o: ScenarioOption): Answer {
  const [a, b] =
    s.kind === 'play' || s.kind === 'discard' || s.kind === 'push' ? pickCards(o.pick) : []
  if (a === undefined) return { kind: 'say', pick: o.pick }
  return b === undefined
    ? { kind: 'play', card: a }
    : { kind: 'discard', cards: [a, b], game: gameOf(o.pick) }
}

afterEach(() => keepAnswer(null))

describe('every word of the game has its German', () => {
  it.each(LEVELS.map((l) => l.id))(
    'in the puzzles of level %s, before and after each answer',
    (level) => {
      const puzzles = SCENARIOS.filter((s) => s.level === level)
      expect(puzzles.length).toBeGreaterThan(3)
      for (const s of puzzles) {
        keepAnswer(null)
        expect(complaints(renderToString(<PuzzleScreen id={s.id} />)), s.id).toEqual([])
        for (const o of s.options) {
          keepAnswer({ id: s.id, answer: answerOf(s, o) })
          const html = renderToString(<PuzzleScreen id={s.id} />)
          expect(html, `${s.id}: "${o.pick}" is judged`).toContain('is-judged')
          expect(complaints(html), `${s.id} after "${o.pick}"`).toEqual([])
        }
      }
    },
  )

  it.each(GAMES.map((g) => g.id))('in the game %s, step by step', (id) => {
    const game = GAMES.find((g) => g.id === id)!
    expect(complaints(renderToString(<GameScreen id={id} />)), 'its screen').toEqual([])
    game.steps.forEach((step, at) => {
      expect(
        complaints(renderToString(<GameStepper game={game} at={at} />)),
        `step ${at + 1}`,
      ).toEqual([])
      for (const answered of step.ask?.options.keys() ?? []) {
        const html = renderToString(<GameStepper game={game} at={at} answered={answered} />)
        expect(complaints(html), `step ${at + 1}, answer ${answered + 1}`).toEqual([])
      }
    })
  })
})
