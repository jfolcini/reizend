/** A hand of cards is one stop for the Tab key; inside it the arrow keys go from card to card. */
import { computed, shallowRef } from 'vue'

const STEP: Readonly<Record<string, number>> = {
  ArrowRight: 1,
  ArrowDown: 1,
  ArrowLeft: -1,
  ArrowUp: -1,
}

/** Moves the focus among the buttons of the group that this button stands in. */
function onKeyDown(e: KeyboardEvent): void {
  const button = e.currentTarget as HTMLElement
  const group = button.closest('[role="group"]')
  if (!group) return
  const buttons = [...group.querySelectorAll<HTMLElement>('button:not(:disabled)')]
  const step = STEP[e.key]
  let to: number
  if (e.key === 'Home') to = 0
  else if (e.key === 'End') to = buttons.length - 1
  else if (step === undefined) return
  // At the end of the row it goes on at the beginning.
  else to = (buttons.indexOf(button) + step) % buttons.length
  buttons.at(to)?.focus()
  e.preventDefault()
}

export interface Stop {
  tabindex: number
  onFocus: () => void
  onKeydown: typeof onKeyDown
}

/**
 * What the button of an item needs for this. `first` picks the item where Tab arrives, as long as the learner has been
 * nowhere yet.
 */
export function useRoving<T>(
  items: () => readonly T[],
  first: (item: T) => boolean = () => true,
): (item: T) => Stop {
  const last = shallowRef<{ item: T } | null>(null)
  const stop = computed(() => {
    const now = items()
    const been = last.value
    return been && now.includes(been.item) ? been.item : (now.find(first) ?? now[0])
  })
  return (item) => ({
    tabindex: item === stop.value ? 0 : -1,
    onFocus: () => {
      last.value = { item }
    },
    onKeydown: onKeyDown,
  })
}
