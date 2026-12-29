/** A sheet that comes up from the edge of the table. On wide screens it docks at the side. */
import { shallowRef, type ShallowRef, type VNodeChild } from 'vue'

import { Both } from '../../ui/both.tsx'
import { component, type Slotted, whenDrawn } from '../../ui/component.ts'
import { Scope } from '../../ui/gloss.tsx'
import { Icon } from './icons.tsx'

/**
 * What lies under the shade cannot be reached with the keyboard either. On a wide screen the panel stands beside the table and
 * there is no shade.
 */
function useCovered(box: Readonly<ShallowRef<HTMLElement | null>>): void {
  // Before the panel takes the focus, and after it has given it back, nothing may stand in the way.
  whenDrawn([], (clean) => {
    const panel = box.value
    const shade = panel?.previousElementSibling
    const table = panel?.parentElement
    if (!panel || !shade || !table) return
    const rest = [...table.children].filter(
      (e): e is HTMLElement =>
        e instanceof HTMLElement && e !== panel && e !== shade && !e.hasAttribute('aria-live'),
    )
    const cover = (on: boolean): void => {
      for (const e of rest) e.inert = on
    }
    const look = (): void => cover(getComputedStyle(shade).display !== 'none')
    look()
    addEventListener('resize', look)
    clean(() => {
      removeEventListener('resize', look)
      cover(false)
    })
  })
}

export const Panel = component(
  (
    props: {
      title: string
      /** The title in German, unless it is a name. */
      de?: string
      onClose: () => void
      /** Stays visible below the scrolling part. */
      foot?: VNodeChild
    },
    { slots }: Slotted,
  ) => {
    const box = shallowRef<HTMLDivElement | null>(null)
    useCovered(box)
    whenDrawn([], (clean) => {
      const before = document.activeElement as HTMLElement | null
      box.value?.focus({ preventScroll: true })
      const onKey = (e: KeyboardEvent): void => {
        if (e.key === 'Escape') props.onClose()
      }
      document.addEventListener('keydown', onKey)
      clean(() => {
        document.removeEventListener('keydown', onKey)
        before?.focus?.({ preventScroll: true })
      })
    })
    return () => {
      const { title, de, onClose, foot } = props
      return (
        <>
          <button
            type="button"
            class="pl-shade"
            aria-label="Close"
            tabindex={-1}
            onClick={onClose}
          />
          <div class="pl-panel" role="dialog" aria-label={title} ref={box} tabindex={-1}>
            <header>
              <h2>{de ? <Both side en={title} de={de} /> : title}</h2>
              <button type="button" class="iconbtn" aria-label="Close" onClick={onClose}>
                <Icon name="close" />
              </button>
            </header>
            <Scope class="pl-panelbody">{slots.default?.()}</Scope>
            {foot && <footer>{foot}</footer>}
          </div>
        </>
      )
    }
  },
  ['title', 'de', 'onClose', 'foot'],
)
