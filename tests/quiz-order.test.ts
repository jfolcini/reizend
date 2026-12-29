import { expect, it } from 'vitest'

import { GAMES } from '../src/content/games/index.ts'
import { QUESTIONS as grand } from '../src/lessons/grand.tsx'
import { QUESTIONS as herz, LIMITS } from '../src/lessons/herz.tsx'
import { QUESTIONS as karo } from '../src/lessons/karo.tsx'
import type { Question } from '../src/lessons/kit.tsx'
import { QUESTIONS as kontra } from '../src/lessons/kontra.tsx'
import { QUESTIONS as kreuz } from '../src/lessons/kreuz.tsx'
import { EXAM } from '../src/lessons/ouvert.tsx'
import { QUESTIONS as pik } from '../src/lessons/pik.tsx'
import { askOrders } from '../src/ui/GameStepper.tsx'
import { quizOrder } from '../src/ui/mixed.ts'

const QUIZZES: Record<string, readonly Question[]> = {
  karo,
  herz,
  pik,
  kreuz,
  kontra,
  grand,
  ouvert: EXAM,
}
/** The place on the screen where the right answer of each question stands. */
const places = (quiz: readonly Question[]): number[] =>
  quizOrder(quiz).map((order, i) => order.indexOf(quiz[i]!.answer))

it('keeps rising numbers in order and every answer in the game, always the same way', () => {
  const numbers = { q: 'How high?', options: ['18', '27', '36', '72'], answer: 1 }
  expect(quizOrder([numbers])).toEqual([[0, 1, 2, 3]])
  for (const quiz of [...Object.values(QUIZZES), LIMITS]) {
    const orders = quizOrder(quiz)
    expect(quizOrder(quiz)).toEqual(orders)
    orders.forEach((o, i) => {
      expect([...o].toSorted((a, b) => a - b)).toEqual(quiz[i]!.options.map((_, k) => k))
    })
  }
})

it('puts the right answer into every place, and into no place too often', () => {
  for (const [id, quiz] of Object.entries(QUIZZES)) {
    const at = places(quiz)
    const most = Math.max(...quiz.map((x) => x.options.length))
    for (let k = 0; k < most; k++) {
      const n = at.filter((x) => x === k).length
      expect(n, `${id}: place ${k + 1}, ${at.map((x) => x + 1).join(' ')}`).toBeGreaterThanOrEqual(
        1,
      )
      expect(n, `${id}: place ${k + 1}, ${at.map((x) => x + 1).join(' ')}`).toBeLessThanOrEqual(
        Math.ceil(quiz.length / 2),
      )
    }
  }
})

it('does the same with the questions inside the annotated games', () => {
  for (const w of GAMES) {
    const asks = w.steps.flatMap((s, i) => (s.ask ? [{ ask: s.ask, order: askOrders(w)[i]! }] : []))
    const at = asks.map(({ ask, order }) => order.indexOf(ask.options.findIndex((o) => o.right)))
    if (at.length > 2)
      expect(new Set(at).size, `${w.id}: ${at.join(' ')}`).toBeGreaterThanOrEqual(3)
  }
})
