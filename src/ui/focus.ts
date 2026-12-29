/** Keeps keyboard and eyes where the reading goes on when the button that was just pressed disappears. */
import { type ShallowRef, shallowRef, watch } from 'vue'

/**
 * Focuses an element whenever `key` changes, but never when the page loads: the new question after "Next", the "Next"
 * button after an answer. Give text elements tabindex={-1}. With `show` the element is also brought back into view if
 * it has ended up above the screen, because an explanation has just been folded away under it.
 */
export function useFocusOn<T extends HTMLElement>(
  key: () => unknown,
  when: () => boolean = () => true,
  show = false,
): Readonly<ShallowRef<T | null>> {
  const element = shallowRef(null) as ShallowRef<T | null>
  watch(
    key,
    () => {
      const el = element.value
      if (!when() || !el) return
      el.focus({ preventScroll: true })
      if (show && el.getBoundingClientRect().top < 0) el.scrollIntoView({ block: 'start' })
    },
    { flush: 'post' },
  )
  return element
}

/**
 * Scrolls an element into view whenever `key` changes, but never when the page loads and never further than needed: on a
 * phone the reason for an answer comes up below the edge of the screen.
 */
export function useInView<T extends HTMLElement>(
  key: () => unknown,
  when: () => boolean = () => true,
): Readonly<ShallowRef<T | null>> {
  const element = shallowRef(null) as ShallowRef<T | null>
  watch(
    key,
    () => {
      const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
      if (when())
        element.value?.scrollIntoView({ block: 'nearest', behavior: calm ? 'auto' : 'smooth' })
    },
    { flush: 'post' },
  )
  return element
}
