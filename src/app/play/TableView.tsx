/** The screen: before the deal, the running game, or the result, and whatever panel is open. */
import { computed, type ShallowRef, shallowRef, watch } from 'vue'

import { Both } from '../../ui/both.tsx'
import { GermanLetters } from '../../ui/cards.tsx'
import { component, type Slotted, whenDrawn } from '../../ui/component.ts'
import { speakInTurn } from '../../ui/speak.tsx'
import { progress } from '../progress.ts'
import { SkatBacks } from './Declare.tsx'
import { newWords } from './moment.ts'
import { isOfTheMoment, type Open } from './OpenPanel.tsx'
import { Panel } from './Panel.tsx'
import { ScoreSheet } from './Panels.tsx'
import { Result } from './Result.tsx'
import { Running } from './Running.tsx'
import { Setup } from './Setup.tsx'
import { actionCode, owesAnswer, skipping, type TableState } from './state.ts'
import { ai } from './store.ts'
import type { Table } from './table.ts'

/** After so many milliseconds of silence somebody says something. */
const LONG_SILENCE = 45_000

/** Reads new calls and sayings aloud, if the learner wants that. */
function useVoice(table: () => Table): void {
  const length = (): number => table().state.deal?.log.length ?? 0
  const bubbles = (): TableState['bubbles'] => table().state.bubbles
  const voice = (): boolean => table().state.prefs.voice
  // An auction that is skipped takes place behind closed doors.
  const closed = (): boolean => skipping(table().state)
  // Whatever hangs in the air when the view appears has been said before: another tab was open in between.
  let heard = { bubbles: bubbles(), length: length() }
  whenDrawn([bubbles, length, voice, closed], () => {
    const before = heard
    heard = { bubbles: bubbles(), length: length() }
    // After something has been taken back the last words of everybody hang there once more.
    if (!voice() || closed() || heard.length < before.length) return
    const { text, isCall } = newWords(before.bubbles, heard.bubbles)
    if (text) speakInTurn(text, isCall)
  })
}

/** Whoever plays with the keyboard finds the focus in his hand when the turn comes round. */
function useKeyboardFocus(
  yours: () => boolean,
  position: () => string,
): Readonly<ShallowRef<HTMLElement | null>> {
  const frame = shallowRef<HTMLElement | null>(null)
  let byKey = false
  whenDrawn([], (clean) => {
    const onKey = (): void => {
      byKey = true
    }
    const onPointer = (): void => {
      byKey = false
    }
    document.addEventListener('keydown', onKey)
    document.addEventListener('pointerdown', onPointer)
    clean(() => {
      document.removeEventListener('keydown', onKey)
      document.removeEventListener('pointerdown', onPointer)
    })
  })
  // Every new position is a new question.
  whenDrawn([yours, position], () => {
    if (!yours() || !byKey) return
    if (document.activeElement && document.activeElement !== document.body) return
    frame.value
      ?.querySelector<HTMLElement>(
        '.pl-row button:not([aria-disabled="true"]), .pl-big.yes:not(:disabled)',
      )
      ?.focus({ preventScroll: true })
  })
  return frame
}

/** Everything on and around one table. */
export const TableView = component(
  (props: { table: Table; onLeave?: (() => void) | undefined }) => {
    const open = shallowRef<Open>(null)
    const state = (): TableState => props.table.state
    const position = computed(() => {
      const { deal } = state()
      return deal ? `${deal.base.seed}/${deal.log.map(actionCode).join(' ')}` : ''
    })
    const frame = useKeyboardFocus(
      () => (props.table.myTurn || owesAnswer(state())) && !open.value,
      () => position.value,
    )
    useVoice(() => props.table)

    // A long silence on your side gets a comment now and then. It begins anew with every position.
    const waiting = (): boolean => props.table.myTurn && !open.value && progress().settings.chatter
    whenDrawn([waiting, position, () => props.table], (clean) => {
      if (!waiting()) return
      const t = setTimeout(() => props.table.nudge(), LONG_SILENCE)
      clean(() => clearTimeout(t))
    })

    // Whatever was open belongs to a position that is gone,
    watch(position, () => {
      if (isOfTheMoment(open.value)) open.value = null
    })
    // to a deal that is over, or would lie on top of a question of the memory test.
    watch([() => props.table.over, () => state().deal?.base, () => state().quiz?.q], () => {
      open.value = null
    })
    return () => {
      const { table, onLeave } = props
      const { settings } = progress()
      const s = table.state
      const { game: g, deal } = s

      const sheet = open.value?.what === 'sheet' && (
        <Panel
          title="Score sheet"
          de="Spielliste"
          onClose={() => {
            open.value = null
          }}
        >
          <ScoreSheet rows={s.sheet} onClear={() => table.clearSheet()} />
        </Panel>
      )
      const openSheet = (): void => {
        open.value = { what: 'sheet' }
      }

      if (s.shuffling || skipping(s))
        return (
          <Frame frame={frame} live={s.event}>
            <div class="pl-shuffle" aria-live="polite">
              <SkatBacks
                note={
                  <>
                    <b lang="de">Mischen</b> shuffling
                  </>
                }
              />
            </div>
          </Frame>
        )
      if (!g || !deal)
        return (
          <Frame frame={frame}>
            <Setup table={table}>
              {s.sheet.length > 0 && (
                <button type="button" class="btn" onClick={openSheet}>
                  <Both side en="Score sheet" de="Spielliste" />
                </button>
              )}
            </Setup>
            {sheet}
          </Frame>
        )
      return (
        <Frame german={settings.germanLetters} frame={frame} live={s.event}>
          {table.over ? (
            <>
              <Result table={table} g={g} d={deal} ai={ai} onSheet={openSheet} onLeave={onLeave} />
              {sheet}
            </>
          ) : (
            <Running
              table={table}
              g={g}
              deal={deal}
              settings={settings}
              position={position.value}
              open={open.value}
              onOpen={(next) => {
                open.value = next
              }}
              onLeave={onLeave}
            />
          )}
        </Frame>
      )
    }
  },
  ['table', 'onLeave'],
)

const Frame = component(
  (
    props: {
      german?: boolean
      frame: Readonly<ShallowRef<HTMLElement | null>>
      /** What just happened, for screen readers. The region stays the same on every screen, or nobody would hear the change. */
      live?: string
    },
    { slots }: Slotted,
  ) => {
    GermanLetters.share(() => props.german ?? false)
    return () => (
      <section class="pl" aria-label="Skat table" ref={props.frame}>
        <p class="vh" aria-live="polite">
          {props.live}
        </p>
        {slots.default?.()}
      </section>
    )
  },
  ['german', 'frame', 'live'],
)
