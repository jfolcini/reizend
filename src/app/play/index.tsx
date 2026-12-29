/** Full games against Renate and Jupp, with a coach. The logic is in table.ts, the picture in TableView.tsx. */
import './styles.css'
import { computed, Fragment, onErrorCaptured, shallowRef } from 'vue'

import type { GameState } from '../../engine/index.ts'
import { component, type Slotted, whenDrawn } from '../../ui/component.ts'
import { inHandler } from '../shell.tsx'
import type { Wish } from './state.ts'
import { puzzleTable, theTable } from './store.ts'
import type { Table } from './table.ts'
import { TableView } from './TableView.tsx'

export interface PlayScreenProps {
  /** Start from this position (a puzzle played out) instead of a fresh deal. Seat 0 is the learner. */
  from?: GameState
  /** What the next deal should be good for. A deal that is still running is not put away for it. */
  wish?: Wish | undefined
  /** The wish has been taken down. Asked for a second time it would put away a result, or overrule a choice at the table. */
  onWished?: () => void
  /** Called when the learner leaves the table. */
  onLeave?: () => void
}

/**
 * A deal kept by an older version, or damaged in the store, must not lock anybody out of the table: on the first error
 * the cards are put away and the screen starts again. A second error goes on to the app.
 */
const Guard = component(
  (props: { table: Table }, { slots }: Slotted) => {
    const failed = shallowRef(0)
    onErrorCaptured((error, _who, where) => {
      if (inHandler(where) || failed.value > 0 || !props.table.state.deal) return
      console.warn('The cards on the table could not be shown and were put away.', error)
      props.table.leave()
      failed.value = 1
      return false
    })
    return () => <Fragment key={failed.value}>{slots.default?.()}</Fragment>
  },
  ['table'],
)

export const PlayScreen = component(
  (props: PlayScreenProps) => {
    const table = computed(() => (props.from ? puzzleTable(props.from) : theTable()))
    whenDrawn([table], (clean) => {
      const here = table.value
      here.wake()
      clean(() => here.sleep())
    })
    whenDrawn([table, () => props.wish], () => {
      if (!props.wish) return
      table.value.setPrefs({ wish: props.wish })
      if (table.value.over) table.value.leave()
      props.onWished?.()
    })
    return () => (
      <Guard table={table.value}>
        <TableView table={table.value} onLeave={props.onLeave} />
      </Guard>
    )
  },
  ['from', 'wish', 'onWished', 'onLeave'],
)
