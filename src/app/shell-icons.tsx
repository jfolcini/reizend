/** Line icons of the trainer, drawn on a 24 × 24 grid. Decorative: every use carries its own text. */
import type { VNode } from 'vue'

import { component } from '../ui/component.ts'
const PATHS: Record<string, VNode> = {
  /* a winding way from one mat to the next */
  path: (
    <>
      <circle cx="5.700" cy="18.800" r="2.700" />
      <circle cx="18.300" cy="5.200" r="2.700" />
      <path d="M8.400 18.800h7.200a3.400 3.400 0 0 0 0-6.800H8.400a3.400 3.400 0 0 1 0-6.800h7.200" />
    </>
  ),
  /* a card with a question on it */
  train: (
    <>
      <rect x="5" y="2.600" width="14" height="18.800" rx="2.600" />
      <path d="M9.600 9.300a2.500 2.500 0 1 1 3.700 2.200c-.9.500-1.300 1-1.300 2" />
      <circle cx="12" cy="16.700" r=".4" />
    </>
  ),
  /* three cards in a hand */
  play: (
    <>
      <path d="M8.200 6.200 4.300 7.800a1.500 1.500 0 0 0-.8 2l3.900 9.400" />
      <path d="M15.800 6.200l3.900 1.600a1.500 1.500 0 0 1 .8 2l-3.900 9.400" />
      <rect x="8.200" y="3.600" width="7.600" height="13.800" rx="1.500" fill="currentColor" />
    </>
  ),
  /* somebody speaks, in German quotation marks */
  phrases: (
    <>
      <path d="M5.500 3.500h13a2.500 2.500 0 0 1 2.500 2.500v8.500a2.500 2.500 0 0 1-2.500 2.500H12l-4.800 4v-4H5.500A2.500 2.500 0 0 1 3 14.500V6a2.500 2.500 0 0 1 2.500-2.500z" />
      <path d="M8 13.200 9 10.800M10.700 13.200l1-2.400M13.600 9.200l1-2.400M16.300 9.200l1-2.400" />
    </>
  ),
  options: (
    <>
      <path d="M3.500 7.500h8M18 7.500h2.500M3.500 16.500H6M12.500 16.500h8" />
      <circle cx="14.700" cy="7.500" r="2.700" />
      <circle cx="9.300" cy="16.500" r="2.700" />
    </>
  ),
  contents: (
    <path d="M9 6.500h11.500M9 12h11.500M9 17.500h11.500M3.800 6.500h.5M3.800 12h.5M3.800 17.500h.5" />
  ),
  back: <path d="M14.500 4.500 7 12l7.500 7.500" />,
  next: <path d="M9.500 4.500 17 12l-7.500 7.500" />,
  done: <path d="M4.500 12.800c1.800 1.300 3.300 3 4.600 5.200C11.600 12 15 8 19.500 5" />,
  again: (
    <>
      <path d="M19.300 13.500A7.500 7.500 0 1 1 17.600 7" />
      <path d="M18.700 2.800 18.300 7.600 13.600 7" />
    </>
  ),
  close: <path d="M5.500 5.500 18.500 18.500M18.500 5.500 5.500 18.500" />,
  search: (
    <>
      <circle cx="10.500" cy="10.500" r="6.500" />
      <path d="M15.500 15.500 21 21" />
    </>
  ),
  out: <path d="M8 6h10v10M18 6 6.500 17.500" />,
}

export const Icon = component(
  (props: { name: keyof typeof PATHS; class?: string }) => () => {
    const { name, class: k } = props
    return (
      <svg
        class={k ? `ico ${k}` : 'ico'}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden="true"
      >
        {PATHS[name]}
      </svg>
    )
  },
  ['name', 'class'],
)
