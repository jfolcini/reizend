/** Level 2: matadors, values, the numbers of the auction, and how high a hand may go. */
import { shallowRef } from 'vue'

import { type Card, GRAND, matadors, NULL, trumpOrder } from '../../../engine/index.ts'
import { Both, Label } from '../../../ui/both.tsx'
import { CardRef } from '../../../ui/cards.tsx'
import { component, whenDrawn } from '../../../ui/component.ts'
import { rich } from '../../../ui/rich.tsx'
import { SpeakButton, speakGerman, useSpeech } from '../../../ui/speak.tsx'
import { gameDe } from '../../play/words.ts'
import { Frame, NumberChoices } from '../frame.tsx'
import { gameWord } from '../gen/common.ts'
import {
  billOf,
  type HowHighQuestion,
  howHighQuestion,
  MAX_RUN,
  type MatadorQuestion,
  matadorQuestion,
  type NumberQuestion,
  numberQuestion,
  type ValueQuestion,
  valueQuestion,
  whatIsBehind,
  whyHowHigh,
  whyMatadors,
} from '../gen/herz.ts'
import { Bill, CardRows, CardTag, GameChip, GameChoices } from '../parts.tsx'
import { type DrillProps, type Run, type Spec, useRun } from '../run.ts'

interface Props<Q> {
  run: Run<Q>
  q: Q
}

// ------------------------------------------------------------------------------------------------- matadors

const MATADORS: Spec<MatadorQuestion, null> = {
  id: 'matadors',
  steps: ['one or two', 'up to four, Grand', 'past the jacks'],
  make: matadorQuestion,
}

export const WithOrWithout = component(
  (p: DrillProps) => {
    const run = useRun(MATADORS, p)
    return () => <Matadors key={run.n} run={run} q={run.q} />
  },
  ['seed', 'step'],
)

const SIDES = [
  { with: true, en: 'with' },
  { with: false, en: 'without' },
] as const

function Matadors({ run, q }: Props<MatadorQuestion>) {
  const done = run.outcome !== null
  // The run and the card that ends it.
  const shown = trumpOrder(q.game).slice(0, q.count + 1)
  const numbers = Array.from({ length: q.game === GRAND ? 4 : MAX_RUN }, (_, i) => i + 1)
  return (
    <Frame
      run={run}
      task="Which matadors: with or without, and how many?"
      panel={
        <div class="d-sides num">
          {SIDES.map((s) => (
            <div key={s.en} role="group" aria-label={s.en}>
              <p>
                <Label en={s.en} side />
              </p>
              <div class="d-choices big" style={{ '--cols': MAX_RUN }}>
                {numbers.map((n) => (
                  <button
                    type="button"
                    key={n}
                    aria-label={`${s.en} ${n}`}
                    onClick={() =>
                      run.answer(s.with === q.with && n === q.count ? 'right' : 'wrong')
                    }
                  >
                    {n}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      }
      feedback={
        done ? { answer: `${q.with ? 'with' : 'without'} ${q.count}`, why: whyMatadors(q) } : null
      }
    >
      <p class="d-info">
        <GameChip game={q.game} />
      </p>
      <CardRows cards={q.hand} glow={(c) => done && q.with && shown.slice(0, -1).includes(c)} />
      {done && (
        <p class="d-run">
          {shown.map((c) => (
            <CardTag key={c} c={c} class={q.hand.includes(c) ? 'strong' : 'gone'} />
          ))}
        </p>
      )}
    </Frame>
  )
}

// ----------------------------------------------------------------------------------------------- game value

const VALUE: Spec<ValueQuestion, null> = {
  id: 'game-value',
  steps: ['matadors and game', 'Hand, Schneider, Grand', 'announced, lost, Null'],
  make: valueQuestion,
}

export const WhatIsItWorth = component(
  (p: DrillProps) => {
    const run = useRun(VALUE, p)
    return () => <GameValue key={run.n} run={run} q={run.q} />
  },
  ['seed', 'step'],
)

function GameValue({ run, q }: Props<ValueQuestion>) {
  const done = run.outcome !== null
  const { contract: c, value } = q
  const nul = c.game === NULL
  const facts = [
    c.hand && 'from the hand',
    c.ouvert && 'cards open',
    c.schneiderAnnounced && 'Schneider announced',
  ].filter((x): x is string => typeof x === 'string')
  const said = { en: `${gameWord(c.game)}, ${facts.join(', ')}`, de: gameDe(c) }
  const outcome = nul
    ? q.won
      ? 'You take no trick.'
      : 'You have to take a trick.'
    : q.schwarz
      ? 'You take every trick.'
      : `You end up with **${q.points}** points${run.step === 2 && q.points >= 90 ? ', so they are Schneider' : ''}.`
  const sheet = run.step >= 3
  return (
    <Frame
      run={run}
      task={
        <>
          {sheet ? 'What goes on the sheet for you?' : 'What is this game worth?'}
          <small>{rich(outcome)}</small>
        </>
      }
      panel={
        <NumberChoices
          options={q.options}
          cols={q.options.length === 4 ? 2 : 3}
          onPick={(n) => run.answer(n === q.answer ? 'right' : 'wrong')}
        />
      }
      feedback={
        done
          ? {
              answer: q.answer < 0 ? `−${-q.answer}` : String(q.answer),
              why: (
                <p class="d-chant">
                  <SpeakButton text={value.spoken} />
                  <q lang="de">{value.spoken}</q>
                </p>
              ),
            }
          : null
      }
    >
      <p class="d-info">
        <GameChip game={c.game} said={facts.length > 0 ? said : undefined} />
      </p>
      {done && !nul ? (
        <Bill
          rows={[
            ...billOf(q).map(([text, n]) => ({ text: rich(text), value: n, key: text })),
            {
              text: `times ${gameWord(c.game)}`,
              value: `× ${value.base}`,
              key: 'base',
            },
          ]}
          total={
            q.won
              ? { text: 'Value', value: value.value }
              : { text: `${value.value}, lost, counts double`, value: `−${-q.answer}` }
          }
        />
      ) : done ? (
        <Bill
          rows={[
            { text: 'Null', value: 23 },
            { text: 'Null from the hand', value: 35 },
            { text: 'Null with open cards', value: 46 },
            { text: 'Null open, from the hand', value: 59 },
          ]}
          {...(q.won ? {} : { total: { text: 'Lost, counts double', value: `−${-q.answer}` } })}
        />
      ) : (
        <>
          <CardRows cards={q.hand} />
          <div class="d-skat">
            <CardRows cards={q.skat} label="the skat" />
            <p>
              {c.hand
                ? 'The skat, turned over at the end. It counts for the matadors.'
                : 'You put these away. They count for the matadors.'}
            </p>
          </div>
        </>
      )}
    </Frame>
  )
}

// ------------------------------------------------------------------------------------- the spoken numbers

const NUMBERS: Spec<NumberQuestion, null> = {
  id: 'spoken-bids',
  steps: ['18 to 36', 'and the game behind', 'up to 60'],
  make: numberQuestion,
}

/** Whether the word is hidden and only spoken; kept while the page is open. */
let byEar = false

export const NumbersByEar = component(
  (p: DrillProps) => {
    const run = useRun(NUMBERS, p)
    return () => <SpokenNumber key={run.n} run={run} q={run.q} />
  },
  ['seed', 'step'],
)

const SpokenNumber = component(
  (props: Props<NumberQuestion>) => {
    const ear = shallowRef(byEar)
    const number = shallowRef<number | null>(null)
    // By ear, a new question speaks up by itself. It follows a tap, so the browser allows it.
    const canSpeak = useSpeech()
    whenDrawn([canSpeak, () => props.q.word], () => {
      if (byEar && canSpeak.value) void speakGerman(props.q.word)
    })
    return () => {
      const { run, q } = props
      const done = run.outcome !== null
      const hidden = ear.value && canSpeak.value && !done
      const pickNumber = (n: number): void => {
        number.value = n
        if (n !== q.value) run.answer('wrong')
        else if (!q.behind) run.answer('right')
      }
      const asksGame = number.value === q.value && q.behind !== null && !done
      const toggle = (): void => {
        byEar = !ear.value
        ear.value = byEar
        if (byEar) void speakGerman(q.word)
      }
      return (
        <Frame
          run={run}
          task={
            asksGame ? `${q.value}, right. And what is usually behind it?` : 'Which number is that?'
          }
          panel={
            asksGame ? (
              <GameChoices onPick={(g) => run.answer(q.behind!.includes(g) ? 'right' : 'wrong')} />
            ) : (
              <NumberChoices options={q.options} onPick={pickNumber} />
            )
          }
          feedback={
            done
              ? {
                  // The second question was about the game, so the answer is one, too.
                  answer:
                    number.value === q.value && q.behind
                      ? q.behind.map(gameWord).join(' or ')
                      : String(q.value),
                  why: whatIsBehind(q.value),
                }
              : null
          }
        >
          <div class="d-word">
            {q.after !== null && (
              <p>
                The last number was <b class="num">{q.after}</b>. Now you hear:
              </p>
            )}
            {hidden ? (
              <button type="button" class="d-hear" onClick={() => void speakGerman(q.word)}>
                <Speaker />
                <Both en="Hear it" de="Anhören" />
              </button>
            ) : (
              <p class="d-wordline">
                <q lang="de">{q.word}</q>
                <SpeakButton text={q.word} />
              </p>
            )}
            {canSpeak.value && !done && (
              <button type="button" class="d-link" onClick={toggle}>
                {ear.value ? (
                  <Both en="Show the word" de="Wort zeigen" side />
                ) : (
                  <Both en="Hide the word, by ear only" de="Nur hören" side />
                )}
              </button>
            )}
          </div>
        </Frame>
      )
    }
  },
  ['run', 'q'],
)

const Speaker = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M3 9v6h4l5.500 4.500v-15L7 9zM15.500 8.200a5 5 0 0 1 0 7.600l1.300 1.500a7 7 0 0 0 0-10.600z" />
  </svg>
)

// ------------------------------------------------------------------------------------------------- how high

const HIGH: Spec<HowHighQuestion, null> = {
  id: 'how-high',
  steps: ['plain games', 'Grand, Hand, Null', 'and then the skat'],
  make: howHighQuestion,
}

export const HowHigh = component(
  (p: DrillProps) => {
    const run = useRun(HIGH, p)
    return () => <Highest key={run.n} run={run} q={run.q} />
  },
  ['seed', 'step'],
)

function Highest({ run, q }: Props<HowHighQuestion>) {
  const done = run.outcome !== null
  const { contract: c } = q
  const extras = [c.hand && 'from the hand', c.ouvert && 'cards open'].filter(Boolean).join(', ')
  // What the count rests on: the run you hold, or the highest trump you have if the ones above are missing.
  const twelve = [...q.hand, ...(q.skat ?? [])]
  const run12 = c.game === NULL ? null : matadors(twelve, c.game)
  const order = c.game === NULL ? [] : trumpOrder(c.game)
  const counted = run12 ? (run12.with ? order.slice(0, run12.count) : [order[run12.count]]) : []
  const glow = (x: Card): boolean => done && counted.includes(x)
  return (
    <Frame
      run={run}
      task={
        q.skat ? (
          <>
            You said {q.limit.value} and got the game. What is it worth now?
            <small>You wanted to play {gameWord(c.game)}. This is the skat.</small>
          </>
        ) : (
          <>
            You want to play {gameWord(c.game)}
            {extras && `, ${extras}`}. What is the highest number you may say?
          </>
        )
      }
      panel={
        <NumberChoices
          options={q.options}
          onPick={(n) => run.answer(n === q.answer ? 'right' : 'wrong')}
        />
      }
      feedback={done ? { answer: String(q.answer), why: whyHowHigh(q) } : null}
    >
      <CardRows cards={q.hand} glow={glow} />
      {q.skat && (
        <div class="d-skat">
          <CardRows cards={q.skat} label="the skat" glow={glow} />
          <p>
            {done ? <SkatNote q={q} /> : 'The skat belongs to you and counts for the matadors.'}
          </p>
        </div>
      )}
    </Frame>
  )
}

/** "You said 40, now it is 30." */
function SkatNote({ q }: { q: HowHighQuestion }) {
  const jacks = q.skat!.filter((x) => (x & 7) === 7)
  return (
    <>
      Said <b class="num">{q.limit.value}</b>, worth <b class="num">{q.now.value}</b>
      {jacks.length > 0 && (
        <>
          {' '}
          with{' '}
          {jacks.map((x) => (
            <CardRef key={x} c={x} />
          ))}{' '}
          in the skat
        </>
      )}
      .
    </>
  )
}
