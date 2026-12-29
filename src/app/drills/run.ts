/** Runs one exercise: questions from seeds, the streak, the difficulty, and the next question ready in advance. */
import { onBeforeUnmount, shallowRef } from 'vue'

import { whenDrawn } from '../../ui/component.ts'
import { progress, recordDrill } from '../progress.ts'
import { type Climb, climb, firstStep, type Outcome } from './climb.ts'
import type { DrillId } from './info.ts'

/** Every exercise can be started at a given question; used by tests and for looking at one closely. */
export interface DrillProps {
  seed?: number
  step?: number
}

export interface Spec<Q, J> {
  id: DrillId
  /** What makes each step what it is, a few words. */
  steps: readonly string[]
  /** Only questions that keep what the step promises, the very first one included. */
  make: (seed: number, step: number) => Q
  /** An opinion that takes time to form, usually the computer player's. */
  judge?: (q: Q) => Promise<J>
}

interface Item<Q, J> {
  seed: number
  step: number
  q: Q
  judged: J | null
  wait: Promise<J> | null
}

export interface Run<Q, J = null> {
  id: DrillId
  steps: readonly string[]
  /** Number of the question, from 1. Use it as a key: a new question starts with a clean screen. */
  readonly n: number
  readonly q: Q
  /** The slow opinion, or null while it is being formed. */
  readonly judged: J | null
  readonly step: number
  /** Set for one question after the difficulty changed: +1 harder, -1 easier. */
  readonly moved: number
  readonly streak: number
  readonly best: number
  readonly outcome: Outcome | null
  answer: (o: Outcome) => void
  next: () => void
  /** Goes on at another step, with a new question. */
  jump: (step: number) => void
}

function create<Q, J>(spec: Spec<Q, J>, seed: number, step: number): Item<Q, J> {
  const q = spec.make(seed, step)
  const item: Item<Q, J> = { seed, step, q, judged: null, wait: null }
  if (spec.judge) {
    item.wait = spec.judge(q)
    void item.wait.then((j) => {
      item.judged = j
    })
  }
  return item
}

/** To be called while a component is set up. Whoever reads from the run while drawing is drawn again when it goes on. */
export function useRun<Q, J = null>(spec: Spec<Q, J>, start: DrillProps = {}): Run<Q, J> {
  const steps = spec.steps.length
  const ladder = shallowRef<Climb>({
    step: Math.min(steps, start.step ?? firstStep(progress().drills[spec.id]?.best ?? 0, steps)),
    run: 0,
    misses: 0,
  })
  const n = shallowRef(1)
  const streak = shallowRef(0)
  const best = shallowRef(progress().drills[spec.id]?.best ?? 0)
  const outcome = shallowRef<Outcome | null>(null)
  const moved = shallowRef(0)

  const item = shallowRef(
    create(spec, start.seed ?? Math.floor(Math.random() * 2 ** 30), ladder.value.step),
  )
  const judged = shallowRef<{ now: J | null }>({ now: null })
  let ahead: Item<Q, J> | null = null
  let timer: ReturnType<typeof setTimeout> | undefined
  onBeforeUnmount(() => clearTimeout(timer))

  // Show the opinion as soon as it is there, unless the question has changed in the meantime.
  whenDrawn([item], () => {
    const now = item.value
    void now.wait?.then(() => {
      if (item.value === now) judged.value = { now: now.judged }
    })
  })

  const answer = (o: Outcome): void => {
    if (outcome.value) return
    const to = climb(ladder.value, o, steps)
    const row = o === 'right' ? streak.value + 1 : o === 'wrong' ? 0 : streak.value
    outcome.value = o
    moved.value = to.step - ladder.value.step
    ladder.value = to
    streak.value = row
    best.value = Math.max(best.value, row)
    // "Playable" is neither a hit nor a miss, so it leaves no trace in the statistics.
    if (o !== 'close') recordDrill(spec.id, o === 'right', row)
    // Some questions take a phone half a second to find: not while the reason is coming into view.
    timer = setTimeout(() => {
      ahead = create(spec, item.value.seed + 1, to.step)
    }, 600)
  }

  const goOn = (to: Item<Q, J>): void => {
    clearTimeout(timer)
    ahead = null
    item.value = to
    judged.value = { now: to.judged }
    outcome.value = null
    n.value += 1
  }

  const next = (): void => {
    if (outcome.value) goOn(ahead ?? create(spec, item.value.seed + 1, ladder.value.step))
  }

  const jump = (step: number): void => {
    if (step === item.value.step && !outcome.value) return
    ladder.value = { step, run: 0, misses: 0 }
    goOn(create(spec, item.value.seed + 1, step))
  }

  return {
    id: spec.id,
    steps: spec.steps,
    get n() {
      return n.value
    },
    get q() {
      return item.value.q
    },
    get judged() {
      return judged.value.now
    },
    // While the feedback is shown, the caption still belongs to the question that was answered.
    get step() {
      return item.value.step
    },
    get moved() {
      return outcome.value ? moved.value : 0
    },
    get streak() {
      return streak.value
    },
    get best() {
      return best.value
    },
    get outcome() {
      return outcome.value
    },
    answer,
    next,
    jump,
  }
}
