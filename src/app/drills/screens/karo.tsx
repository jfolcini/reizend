/** Level 1: who takes the trick, what may be played, how much is in the pile. */
import { useRef, useState } from 'preact/hooks'

import type { LabelText } from '../../../content/labels.ts'
import { type Card, cardText, winningIndex } from '../../../engine/index.ts'
import { Both, Label } from '../../../ui/both.tsx'
import { rich } from '../../../ui/rich.tsx'
import { whyWins } from '../../../ui/widgets/explain.ts'
import type { TrickQuestion } from '../../../ui/widgets/WhoTakesIt.tsx'
import { Frame, NumberChoices } from '../frame.tsx'
import {
  type AddQuestion,
  addQuestion,
  howToAdd,
  type LegalQuestion,
  legalQuestion,
} from '../gen/karo.ts'
import { trickToRead } from '../gen/trick.ts'
import { type CardMark, CardRows, GameChip } from '../parts.tsx'
import { type DrillProps, type Run, type Spec, useRun } from '../run.ts'

interface Props<Q> {
  run: Run<Q>
  q: Q
}

// ---------------------------------------------------------------------------------------------- who takes it

const WHO: Spec<TrickQuestion, null> = {
  id: 'who-takes-it',
  steps: ['one trump at most', 'with jacks', 'several trumps, Grand'],
  make: trickToRead,
}

export function WhoTakesTheTrick(p: DrillProps) {
  const run = useRun(WHO, p)
  return <WhoQuestion key={run.n} run={run} q={run.q} />
}

const ORDER = ['led', 'second', 'last'] as const satisfies readonly LabelText[]

function WhoQuestion({ run, q }: Props<TrickQuestion>) {
  const w = winningIndex(q.cards, q.game)
  const done = run.outcome !== null
  return (
    <Frame
      run={run}
      task="Which card takes the trick?"
      panel={
        <p class="d-hint">
          Tap it. Any trump beats any other suit. Without a trump, the highest card of the suit that
          was led wins.
        </p>
      }
      feedback={done ? { answer: cardText(q.cards[w]!), why: whyWins(q.cards, q.game) } : null}
    >
      <p class="d-info">
        <GameChip game={q.game} />
      </p>
      <div class="d-trick">
        {q.cards.map((c, i) => (
          <figure key={c}>
            <CardRows
              cards={[c]}
              label={ORDER[i]!}
              onTap={() => run.answer(i === w ? 'right' : 'wrong')}
              disabled={done}
              dim={() => done && i !== w}
              glow={() => done && i === w}
            />
            <figcaption>
              <Label en={ORDER[i]!} />
            </figcaption>
          </figure>
        ))}
      </div>
    </Frame>
  )
}

// ---------------------------------------------------------------------------------------------- legal cards

const LEGAL: Spec<LegalQuestion, null> = {
  id: 'legal-cards',
  steps: ['six cards', 'mind the jacks', 'ten cards, Grand'],
  make: legalQuestion,
}

export function WhatMayYouPlay(p: DrillProps) {
  const run = useRun(LEGAL, p)
  return <LegalCards key={run.n} run={run} q={run.q} />
}

function LegalCards({ run, q }: Props<LegalQuestion>) {
  const [picked, setPicked] = useState<Card[]>([])
  const done = run.outcome !== null
  const all = q.hand.length
  const toggle = (c: Card): void =>
    setPicked(picked.includes(c) ? picked.filter((x) => x !== c) : [...picked, c])
  const check = (): void => {
    const right = picked.length === q.legal.length && picked.every((c) => q.legal.includes(c))
    run.answer(right ? 'right' : 'wrong')
  }
  const marks = new Map<Card, CardMark>()
  if (done)
    for (const c of q.hand) {
      if (q.legal.includes(c)) marks.set(c, picked.includes(c) ? 'yes' : 'also')
      else if (picked.includes(c)) marks.set(c, 'no')
    }
  return (
    <Frame
      run={run}
      task="It is your turn. Mark every card you may play."
      panel={
        <>
          <p class="d-hint">
            {picked.length === 0
              ? 'Only the first card on the table counts: that is what everybody has to follow.'
              : `${picked.length} of ${all} marked.`}
          </p>
          <div class="d-two">
            <button
              type="button"
              class="btn"
              onClick={() => setPicked(picked.length === all ? [] : [...q.hand])}
            >
              {picked.length === all ? (
                <Both en="Clear all" de="Auswahl aufheben" />
              ) : (
                <Both en="Mark all" de="Alle markieren" />
              )}
            </button>
            <button
              type="button"
              class="btn primary"
              disabled={picked.length === 0}
              onClick={check}
            >
              <Label en="Check" />
            </button>
          </div>
        </>
      }
      feedback={done ? { why: q.why } : null}
    >
      <div class="d-top">
        <p class="d-info">
          <GameChip game={q.game} />
        </p>
        <div class="d-lead">
          {q.trick.map((c, i) => (
            <figure key={c}>
              <CardRows cards={[c]} label={ORDER[i]!} />
              <figcaption>
                <Label en={ORDER[i]!} />
              </figcaption>
            </figure>
          ))}
        </div>
      </div>
      <CardRows
        cards={q.hand}
        onTap={toggle}
        picked={done ? [] : picked}
        marks={marks}
        disabled={done}
        dim={(c) => done && !q.legal.includes(c)}
      />
    </Frame>
  )
}

// ----------------------------------------------------------------------------------------------- add points

const ADD: Spec<AddQuestion, null> = {
  id: 'add-points',
  steps: ['one trick', 'five cards', 'seven cards', 'nine cards'],
  make: addQuestion,
}

export function AddPoints(p: DrillProps) {
  const run = useRun(ADD, p)
  return <Pile key={run.n} run={run} q={run.q} />
}

function Pile({ run, q }: Props<AddQuestion>) {
  const since = useRef(performance.now())
  const [chosen, setChosen] = useState<number | null>(null)
  const [seconds, setSeconds] = useState(0)
  const done = run.outcome !== null
  const pick = (n: number): void => {
    setChosen(n)
    setSeconds((performance.now() - since.current) / 1000)
    run.answer(n === q.total ? 'right' : 'wrong')
  }
  const took = seconds < 60 ? ` That took you ${seconds.toFixed(1)} seconds.` : ''
  return (
    <Frame
      run={run}
      task="How many points is this pile worth?"
      panel={<NumberChoices options={q.options} onPick={pick} />}
      feedback={
        done
          ? {
              answer: String(q.total),
              why: (
                <p>
                  {rich(howToAdd(q))}
                  {chosen === q.total ? took : ` You said ${chosen}.`}
                </p>
              ),
            }
          : null
      }
    >
      {done ? (
        <div class="d-blocks">
          {q.blocks.map((b) => (
            <figure key={b.cards[0]} class={b.sum === 0 ? 'zero' : undefined}>
              <CardRows cards={b.cards} cols={b.cards.length} label="block" />
              <figcaption class="num">{b.sum}</figcaption>
            </figure>
          ))}
        </div>
      ) : (
        <CardRows cards={q.cards} label="the pile" />
      )}
    </Frame>
  )
}
