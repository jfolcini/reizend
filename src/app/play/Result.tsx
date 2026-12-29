/** After the last trick: the result, what to do next, and the review. */
import { onMounted, shallowRef } from 'vue'

import type { Ai } from '../../ai/types.ts'
import { type GameState, POSITION_DE, positionOf } from '../../engine/index.ts'
import { Both } from '../../ui/both.tsx'
import { component } from '../../ui/component.ts'
import { rich } from '../../ui/rich.tsx'
import { dealNumber } from './deal-number.ts'
import { Icon } from './icons.tsx'
import { PEOPLE, type Regular } from './people.ts'
import { ResultMat } from './ResultMat.tsx'
import { mistakeInWords } from './review.ts'
import { firstMistake, Review, sumOf } from './Review.tsx'
import { type Deal, positionBefore } from './state.ts'
import type { Table } from './table.ts'

const REGULARS: readonly Regular[] = [1, 2]

/** What the learner's cards add up to, and the way down to them: on a phone the review lies below the edge of the screen. */
const Jump = component(
  (props: { sum: string; onJump: () => void }) => () => {
    const { sum, onJump } = props
    return (
      <button type="button" class="pl-jump" onClick={onJump}>
        <span>
          <Both side en="Your cards" de="deine Karten" />: {rich(sum)}
        </span>
        <Icon name="next" />
      </button>
    )
  },
  ['sum', 'onJump'],
)

/** The same cards in other hands, the sheet, other settings. */
const Again = component(
  (props: { table: Table; d: Deal; onSheet: () => void }) => () => {
    const { table, d, onSheet } = props
    const mistake = firstMistake(d.moves.filter((m) => m.action.type === 'play'))
    const trick = mistake && positionBefore(d, mistake).tricks.length + 1
    const puzzle = d.practice === 'puzzle'
    return (
      <div class="pl-again">
        {mistake && (
          <button type="button" onClick={() => table.rewind(mistake.id)}>
            <Both en={`Try trick ${trick} again`} de={`Stich ${trick} noch einmal`} />
          </button>
        )}
        <button type="button" onClick={() => table.again()}>
          <Both en="Same cards again" de="dieselben Karten" />
        </button>
        {!puzzle &&
          REGULARS.map((k) => (
            <button type="button" key={k} onClick={() => table.playAs(k)}>
              <Both en={`Play ${PEOPLE[k].name}'s cards`} de={`Karten von ${PEOPLE[k].name}`} />
            </button>
          ))}
        <button type="button" onClick={onSheet}>
          <Both en="Score sheet" de="Spielliste" />
        </button>
        {!puzzle && (
          <button type="button" onClick={() => table.leave()}>
            <Both en="Other settings" de="andere Einstellungen" />
          </button>
        )}
      </div>
    )
  },
  ['table', 'd', 'onSheet'],
)

export const Result = component(
  (props: {
    table: Table
    g: GameState
    d: Deal
    ai: Ai
    onSheet: () => void
    onLeave?: (() => void) | undefined
  }) => {
    const review = shallowRef<HTMLDivElement | null>(null)
    // The cards are gone, and the focus with them: put it on the result instead of nowhere.
    const top = shallowRef<HTMLDivElement | null>(null)
    onMounted(() => {
      top.value?.querySelector<HTMLElement>('.pl-mat h2')?.focus({ preventScroll: true })
    })
    return () => {
      const { table, g, d, ai, onSheet, onLeave } = props
      const cards = sumOf(d.moves.filter((m) => m.action.type === 'play'))
      const besides = mistakeInWords(d, g)
      const puzzle = d.practice === 'puzzle'
      const back = puzzle && onLeave
      return (
        <div class="pl-result" ref={top}>
          <div class="pl-scroll">
            <div class="pl-resulttop">
              <ResultMat
                s={table.state}
                g={g}
                jump={
                  cards && (
                    <Jump
                      sum={besides ? `${cards}. ${besides}` : cards}
                      onJump={() => review.value?.scrollIntoView()}
                    />
                  )
                }
              />
              <Again table={table} d={d} onSheet={onSheet} />
              {g.seed > 0 && (
                <p class="pl-dealno num">
                  <Both side en={`Deal number ${dealNumber(g.seed, g.dealer)}`} de="Spielnummer" />,
                  you in <span lang="de">{POSITION_DE[positionOf(0, g.dealer)]}</span>
                </p>
              )}
            </div>
            <div class="pl-look" ref={review}>
              <Review table={table} ai={ai} g={g} d={d} />
              {onLeave && (
                <button type="button" class="btn" onClick={onLeave}>
                  {puzzle ? (
                    <Both side en="Back to the puzzle" de="zurück" />
                  ) : (
                    <Both side en="Leave the table" de="aufstehen" />
                  )}
                </button>
              )}
            </div>
          </div>
          <div class="pl-resultgo">
            <button
              type="button"
              class="pl-big yes full"
              onClick={back ? onLeave : () => void table.next()}
            >
              <b lang="de">{back ? 'Zurück' : 'Geben'}</b>
              <span>{back ? 'back to the puzzle' : 'next deal'}</span>
            </button>
          </div>
        </div>
      )
    }
  },
  ['table', 'g', 'd', 'ai', 'onSheet', 'onLeave'],
)
