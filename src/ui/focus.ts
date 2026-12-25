/** Keeps keyboard and eyes where the reading goes on when the button that was just pressed disappears. */
import type { RefObject } from 'preact';
import { useEffect, useRef } from 'preact/hooks';

/**
 * Focuses an element whenever `key` changes, but never when the page loads: the new question after "Next", the "Next"
 * button after an answer. Give text elements tabIndex={-1}. With `show` the element is also brought back into view if
 * it has ended up above the screen, because an explanation has just been folded away under it.
 */
export function useFocusOn<T extends HTMLElement>(
  key: unknown,
  when = true,
  show = false,
): RefObject<T | null> {
  const ref = useRef<T>(null);
  const last = useRef(key);
  useEffect(() => {
    if (last.current === key) return;
    last.current = key;
    const el = ref.current;
    if (!when || !el) return;
    el.focus({ preventScroll: true });
    if (show && el.getBoundingClientRect().top < 0) el.scrollIntoView({ block: 'start' });
  }, [key, when, show]);
  return ref;
}

/**
 * Scrolls an element into view whenever `key` changes, but never when the page loads and never further than needed: on a
 * phone the reason for an answer comes up below the edge of the screen.
 */
export function useInView<T extends HTMLElement>(key: unknown, when = true): RefObject<T | null> {
  const ref = useRef<T>(null);
  const last = useRef(key);
  useEffect(() => {
    if (last.current === key) return;
    last.current = key;
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (when) ref.current?.scrollIntoView({ block: 'nearest', behavior: calm ? 'auto' : 'smooth' });
  }, [key, when]);
  return ref;
}
