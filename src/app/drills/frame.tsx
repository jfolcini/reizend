/** The look all exercises share: step and streak, the task, the table, and a panel in reach of the thumb. */
import './drills.css'
import { shallowRef, type VNodeChild, watch } from 'vue'

import { saying } from '../../content/sayings.ts'
import { cap } from '../../engine/index.ts'
import { Both, Label } from '../../ui/both.tsx'
import { component, type Slotted, whenDrawn } from '../../ui/component.ts'
import { Glossed, glossed, Scope } from '../../ui/gloss.tsx'
import { rich } from '../../ui/rich.tsx'
import { SpeakButton } from '../../ui/speak.tsx'
import { Tally } from '../shell-tally.tsx'
import { type Outcome, STEP_UP } from './climb.ts'
import { word } from './gen/common.ts'
import { infoOf } from './info.ts'
import type { Run } from './run.ts'

export interface Feedback {
  /** The right answer in short, if it is one thing: "44", "with 2", "♠J". Stands beside the verdict. */
  answer?: string | undefined
  /** Or the verdict as a clause of its own: "it leaks" becomes "Yes, it leaks." and "No, it leaks." */
  says?: string | undefined
  /** Or the whole line, if none of these words fit. */
  verdict?: string | undefined
  /** The reason, one or two sentences. */
  why: VNodeChild
  /** Id of a saying that belongs here. */
  say?: string | null | undefined
  /** Something to open for those who want to know more. */
  more?: VNodeChild
}

export interface FrameProps {
  run: Run<unknown, unknown>
  /** What to do, as a question or an order. */
  task: VNodeChild
  /** Buttons to answer with, or a hint if the answer is given on the table. */
  panel: VNodeChild
  /** Replaces the panel once the question is answered. */
  feedback: Feedback | null
}

/** Not "Right": that is also the name of a player. */
const VERDICT: Record<Outcome, string> = { right: 'Yes', close: 'Playable', wrong: 'No' }

/** "Yes, 46." "No, it is 46." "Playable, but the best is ♣10." */
function verdictLine(o: Outcome, f: Pick<Feedback, 'answer' | 'says' | 'verdict'>): string {
  if (f.verdict) return f.verdict
  if (f.says) return `${VERDICT[o]}, ${f.says}.`
  if (!f.answer) return `${VERDICT[o]}.`
  return `${VERDICT[o]}${o === 'right' ? ', ' : o === 'wrong' ? ', it is ' : ', but the best is '}${f.answer}.`
}

const Mark = ({ kind }: { kind: Outcome }) => (
  <svg class="d-mark" viewBox="0 0 24 24" aria-hidden="true">
    <circle cx="12" cy="12" r="12" />
    <path
      d={
        kind === 'right'
          ? 'M6.500 12.500l3.700 3.700 7.300-8'
          : kind === 'wrong'
            ? 'M7.500 7.500l9 9m0-9l-9 9'
            : 'M6 14c2-4 4-4 6-2s4 2 6-2'
      }
    />
  </svg>
)

/** The box around the exercise that scrolls when there is more to see than fits. */
function scrollerOf(el: HTMLElement): HTMLElement {
  for (let box = el.parentElement; box && box !== document.body; box = box.parentElement)
    if (/(auto|scroll)/.test(getComputedStyle(box).overflowY)) return box
  return document.documentElement
}

/** Where the visible part of a scrolling box begins, seen from the window. */
const topOf = (scroller: HTMLElement): number =>
  scroller === document.documentElement ? 0 : scroller.getBoundingClientRect().top

/**
 * Lets the exercise use the rest of the screen it was put into, whoever built that screen: the table grows, and
 * the panel ends up at the bottom, where the thumb is.
 */
function useRoom() {
  const root = shallowRef<HTMLElement | null>(null)
  whenDrawn([], (clean) => {
    const el = root.value
    if (!el) return
    const scroller = scrollerOf(el)
    let below = 0
    for (let box = el.parentElement; box && box !== document.body; box = box.parentElement) {
      below += Number.parseFloat(getComputedStyle(box).paddingBottom) || 0
      if (box === scroller) break
    }
    const measure = (): void => {
      const top = el.getBoundingClientRect().top - topOf(scroller) + scroller.scrollTop
      el.style.setProperty(
        '--room',
        `${Math.max(0, Math.floor(scroller.clientHeight - top - below))}px`,
      )
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(scroller)
    clean(() => observer.disconnect())
  })
  return root
}

/**
 * Brings the button to go on into view. What has to make room for it goes completely, first the steps, then the question, then
 * what lies on the table from the top: half a line of it under the title bar looks like a mistake.
 */
function reveal(button: HTMLElement, edges: readonly Element[], root: HTMLElement): void {
  const scroller = scrollerOf(button)
  const top = topOf(scroller)
  const hidden = button.getBoundingClientRect().bottom - top - scroller.clientHeight
  if (hidden <= 0) return
  const bar = Number.parseFloat(getComputedStyle(scroller).scrollPaddingTop) || 0
  const above = (x: Element): number => x.getBoundingClientRect().top - top - bar
  const first = edges.find((x) => above(x) >= hidden)
  // Where the page would end too early for that, it gets as much longer as it takes.
  const left = scroller.scrollHeight - scroller.clientHeight - scroller.scrollTop
  if (first) root.style.marginBottom = `${Math.max(0, above(first) - left)}px`
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches
  ;(first ?? button).scrollIntoView({
    block: first ? 'start' : 'nearest',
    behavior: still ? 'auto' : 'smooth',
  })
}

export const Frame = component(
  (props: FrameProps, { slots }: Slotted) => {
    const root = useRoom()
    const question = shallowRef<HTMLHeadingElement | null>(null)
    const table = shallowRef<HTMLDivElement | null>(null)
    const nextButton = shallowRef<HTMLButtonElement | null>(null)

    // A new question: start reading at the top. The first one leaves the focus where it was.
    watch(
      () => props.run.n,
      () => {
        question.value?.focus({ preventScroll: true })
        const box = root.value
        if (!box) return
        box.style.marginBottom = ''
        if (box.getBoundingClientRect().top < 0) box.scrollIntoView({ block: 'start' })
      },
      { flush: 'post' },
    )

    // Answered: the way on is one tap or one key away, and the reason is on the screen.
    whenDrawn([() => props.feedback !== null && props.run.outcome !== null], () => {
      if (!nextButton.value || !question.value || !table.value || !root.value) return
      nextButton.value.focus({ preventScroll: true })
      const edges = [question.value, table.value, ...table.value.children]
      reveal(nextButton.value, edges, root.value)
    })
    return () => {
      const { run, task, panel, feedback } = props
      const info = infoOf(run.id)
      const answered = feedback !== null && run.outcome !== null

      const { streak, best, outcome } = run
      return (
        <Scope
          as="section"
          class={`drill lv-${info.level}`}
          aria-label={info.title}
          element={root}
          data-step={run.step}
          page={run.n}
        >
          <div class="d-strip num">
            <div class="d-steps" role="group" aria-label="Difficulty">
              {run.steps.map((name, i) => (
                <button
                  type="button"
                  key={name}
                  aria-pressed={i + 1 === run.step}
                  aria-label={`Step ${i + 1}: ${name}`}
                  onClick={() => run.jump(i + 1)}
                >
                  {i + 1}
                </button>
              ))}
            </div>
            <p class="d-step">{run.steps[run.step - 1]}</p>
            {streak > 0 ? (
              <p class="d-streak">
                {streak > 20 && <b>{streak}</b>}
                <Tally
                  n={streak > 20 ? 5 : streak}
                  fresh={outcome === 'right'}
                  label={`${streak} right in a row`}
                />
              </p>
            ) : (
              best > 0 && (
                <p class="d-streak">
                  <Both en={`Best run: ${best}`} de="Rekord" />
                </p>
              )
            )}
          </div>
          <h2 class="d-task" tabindex={-1} ref={question}>
            <Glossed>{task}</Glossed>
          </h2>
          <div class="d-table" ref={table}>
            {slots.default?.()}
          </div>
          <div class={`d-panel${answered ? ` is-${outcome}` : ''}`}>
            <div class="d-say" aria-live="polite">
              {answered && (
                <>
                  <p class="d-verdict">
                    <Mark kind={outcome!} />
                    <span class="num">{rich(verdictLine(outcome!, feedback))}</span>
                  </p>
                  <div class="d-why">
                    {typeof feedback.why === 'string' ? <p>{rich(feedback.why)}</p> : feedback.why}
                  </div>
                  {feedback.say && <SayLine id={feedback.say} />}
                  {feedback.more}
                  {run.moved > 0 && (
                    <p class="d-moved">
                      {cap(word(STEP_UP))} in a row. Now it gets harder: {run.steps[run.step]}.
                    </p>
                  )}
                  {run.moved < 0 && (
                    <p class="d-moved">
                      One step back, to get the hang of it: {run.steps[run.step - 2]}.
                    </p>
                  )}
                </>
              )}
            </div>
            {answered ? (
              <button type="button" class="btn primary d-go" ref={nextButton} onClick={run.next}>
                <Label en="Next" />
              </button>
            ) : (
              panel
            )}
          </div>
        </Scope>
      )
    }
  },
  ['run', 'task', 'panel', 'feedback'],
)

/** A saying in one line: German first, then what it says in English. */
function SayLine({ id }: { id: string }) {
  const s = saying(id)
  return (
    <p class="d-saying">
      <SpeakButton text={s.de} />
      <q lang="de">{s.de}</q> <span>{s.en}</span>
    </p>
  )
}

/** Shown when the learner was quicker than the computer. */
export const Waiting = () => (
  <p class="d-hint d-wait" role="status">
    The computer is still counting <span aria-hidden="true">…</span>
  </p>
)

/** The thoughts that lead to the answer, one tap away. */
export const Thoughts = ({ steps }: { steps: readonly string[] }) =>
  steps.length > 0
    ? glossed(
        <details class="d-think">
          <summary>
            <Label en="How a player thinks here" side />
          </summary>
          <ol>
            {steps.map((x) => (
              <li key={x}>{rich(x)}</li>
            ))}
          </ol>
        </details>,
      )
    : null

export interface Choice {
  key: string | number
  /** What stands on the button, which is its spoken name as well. */
  label: VNodeChild
}

/** A row or a grid of big buttons; one tap answers. */
export const Choices = component(
  (props: {
    items: readonly Choice[]
    cols: number
    onPick: (index: number) => void
    label?: string
    /** Numbers set large. */
    big?: boolean
  }) =>
    () => {
      const { items, cols, onPick, label, big } = props
      return (
        <div
          class={`d-choices${big ? ' big num' : ''}`}
          style={{ '--cols': cols }}
          role="group"
          aria-label={label ?? 'Answers'}
        >
          {items.map((x, i) => (
            <button type="button" key={x.key} onClick={() => onPick(i)}>
              {x.label}
            </button>
          ))}
        </div>
      )
    },
  ['items', 'cols', 'onPick', 'label', 'big'],
)

/** Numbers to choose from. */
export const NumberChoices = component(
  (props: {
    options: readonly number[]
    onPick: (n: number) => void
    cols?: number
    label?: string
  }) =>
    () => {
      const { options, onPick, cols = 3, label } = props
      return (
        <Choices
          big
          cols={cols}
          {...(label ? { label } : {})}
          items={options.map((n) => ({ key: n, label: n < 0 ? `−${-n}` : String(n) }))}
          onPick={(i) => onPick(options[i]!)}
        />
      )
    },
  ['options', 'onPick', 'cols', 'label'],
)
