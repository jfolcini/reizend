/** Ten puzzles across the levels, the missed ones first, and a mat with the result. */

import { shallowRef } from 'vue'

import { LABELS } from '../content/labels.ts'
import { level } from '../content/levels.ts'
import { cap } from '../engine/index.ts'
import { Both, Label } from '../ui/both.tsx'
import { component } from '../ui/component.ts'
import { countWord } from './learn-next.ts'
import { progress } from './progress.ts'
import { lastAnswer, PuzzlePlayer, VerdictIcon } from './scenario.tsx'
import { Coaster, Tally } from './shell-tally.tsx'
import { CONTENT, InnerHead, scenarioById } from './shell.tsx'
import { loadRun, mixedTen, type Run, saveRun, type Verdict } from './train-select.ts'

const MIXED = { title: 'Mixed set', titleDe: LABELS['Mixed set'] }
const known = (id: string): boolean => scenarioById(id) !== undefined
const fresh = (): Run => ({ ids: mixedTen(progress(), CONTENT, Date.now()), results: [] })

export const MixedScreen = component(() => {
  const run = shallowRef<Run>(
    (() => {
      const r = loadRun(known) ?? fresh()
      saveRun(r)
      return r
    })(),
  )
  /**
   * Which puzzle is on the screen. It stays there after the answer until "Next", also when its position was played out
   * in between.
   */
  const at = shallowRef(
    (() => {
      const n = run.value.results.length
      return n > 0 && lastAnswer(run.value.ids[n - 1]!) ? n - 1 : n
    })(),
  )
  return () => {
    const change = (r: Run): void => {
      saveRun(r)
      run.value = r
    }

    if (run.value.ids.length === 0)
      return (
        <div class="ipage">
          <InnerHead back="#train" backLabel="Back to practice" {...MIXED} />
          <div class="a-note">
            <p>
              No puzzles have been written yet. Until then, play a deal: every card you play is a
              question.
            </p>
            <p class="a-row">
              <a class="btn primary" href="#play">
                <Label en="Play a deal" />
              </a>
            </p>
          </div>
        </div>
      )

    if (at.value >= run.value.ids.length)
      return (
        <Result
          run={run.value}
          again={() => {
            change(fresh())
            at.value = 0
          }}
        />
      )

    const s = scenarioById(run.value.ids[at.value]!)!
    const right = run.value.results.filter((v) => v !== 'bad').length
    const last = at.value === run.value.ids.length - 1
    return (
      <div class={`ipage lv-${s.level}`}>
        <InnerHead back="#train" backLabel="Back to practice" {...MIXED}>
          {right > 0 && (
            <Tally
              n={right}
              fresh={run.value.results.length > at.value && run.value.results[at.value] !== 'bad'}
            />
          )}
          <span>
            {at.value + 1} of {run.value.ids.length}
          </span>
        </InnerHead>
        <PuzzlePlayer
          key={`${at.value}-${s.id}`}
          s={s}
          afresh={run.value.results.length <= at.value}
          onJudged={(v) => {
            // The first answer counts, however often the puzzle is solved again.
            if (run.value.results.length <= at.value)
              change({ ...run.value, results: [...run.value.results, v] })
          }}
          next={{
            label: <Label en={last ? 'See the result' : 'Next puzzle'} />,
            onClick: () => {
              at.value = at.value + 1
            },
          }}
        />
      </div>
    )
  }
})

/** What the count means, without flattery. */
export function resultText(results: readonly Verdict[]): string {
  const n = results.length
  const bad = results.filter((v) => v === 'bad').length
  const fine = results.filter((v) => v === 'fine').length
  if (bad === 0 && fine === 0)
    return 'Every single one. Nobody at the table would have played them better.'
  if (bad === 0)
    return `Nothing lost. ${fine === 1 ? 'One was' : `${cap(countWord(fine))} were`} playable, with a better choice next to it.`
  const back = `${bad === 1 ? 'The one you missed comes' : `The ${countWord(bad)} you missed come`} back next time.`
  if (bad <= n * 0.3) return `Good enough for a table with money on it. ${back}`
  if (bad <= n * 0.6) return `Half the battle. ${back}`
  return `A hard set. Read the thoughts once more, they are worth more than the answers. ${back}`
}

function Result({ run, again }: { run: Run; again: () => void }) {
  const right = run.results.filter((v) => v !== 'bad').length
  return (
    <div class="ipage mx-result">
      <InnerHead back="#train" backLabel="Back to practice" {...MIXED} />
      <div class="mx-top">
        <Coaster ring="all">
          <p class="mx-n num">
            {right} of {run.ids.length}
          </p>
          <Tally n={right} label={`${right} strokes`} />
          <p>{resultText(run.results)}</p>
        </Coaster>
      </div>
      <div class="a-sheet">
        <ul class="a-rows two">
          {run.ids.map((id, i) => {
            const s = scenarioById(id)!
            return (
              <li key={id} class={`lv-${s.level}`}>
                <a class="a-item" href={`#puzzle-${id}`}>
                  <VerdictIcon v={run.results[i] ?? 'bad'} />
                  <span class="a-item-t">
                    <b>
                      <Both en={s.title} de={s.titleDe} />
                    </b>
                    <small>
                      <span lang="de">{level(s.level).de}</span>
                    </small>
                  </span>
                </a>
              </li>
            )
          })}
        </ul>
        <p class="lvl-end">
          <button type="button" class="btn primary" onClick={again}>
            <Both en="Another set" de="Noch eine Runde" />
          </button>
          <a class="btn" href="#train">
            <Label en="Back to practice" />
          </a>
        </p>
      </div>
    </div>
  )
}
