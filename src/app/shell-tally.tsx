/**
 * Progress the way a waiter writes it: pencil strokes on a beer mat. One stroke for every lesson read, game
 * watched, drill trained and puzzle solved.
 */
import { type LevelId, level } from '../content/levels.ts'
import { component, type Slotted } from '../ui/component.ts'
import { SUIT_PATH } from '../ui/suit-shapes.ts'

/** A little unsteadiness, the same every time: -1 … 1. */
const shake = (i: number, k: number): number => {
  const x = Math.sin(i * 127.1 + k * 311.7) * 43758.5453
  return (x - Math.floor(x)) * 2 - 1
}
const f = (n: number): string => n.toFixed(1)

/**
 * Strokes in bundles of five, the fifth across the other four. `fresh` draws the last one in; `of` shows faintly
 * how many there are to earn.
 */
export function Tally({
  n,
  of = 0,
  fresh,
  label,
}: {
  n: number
  of?: number
  fresh?: boolean
  label?: string
}) {
  const total = Math.max(n, of)
  const bundles = Math.max(1, Math.ceil(total / 5))
  const width = bundles * 34 - 8
  const strokes = Array.from({ length: total }, (_, i) => {
    const x0 = Math.floor(i / 5) * 34 + 3
    const k = i % 5
    return k < 4
      ? `M${f(x0 + k * 6.5 + shake(i, 1))} ${f(3 + shake(i, 2) * 1.4)}L${f(x0 + k * 6.5 + shake(i, 3) * 1.6)} ${f(25 + shake(i, 4) * 1.6)}`
      : `M${f(x0 - 3)} ${f(20 + shake(i, 1) * 1.5)}L${f(x0 + 23)} ${f(8 + shake(i, 2) * 1.5)}`
  })
  return (
    <svg
      class="tally"
      viewBox={`0 0 ${width} 28`}
      style={{ width: `${width / 16}em` }}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : 'true'}
    >
      {strokes.map((d, i) => (
        <path
          key={i}
          d={d}
          pathLength="1"
          class={i >= n ? 'is-open' : fresh && i === n - 1 ? 'a-fresh' : undefined}
        />
      ))}
    </svg>
  )
}

/** The suit of a level or its first letter, to be placed inside another SVG around the origin. */
const Sign = ({ id }: { id: LevelId }) => {
  const { n, de } = level(id)
  return n <= 4 ? (
    <path d={SUIT_PATH[n - 1]} transform="scale(1.62) translate(-12 -12)" />
  ) : (
    <text
      y="13.500"
      text-anchor="middle"
      font-size="42"
      font-weight="700"
      font-family="var(--gothic)"
    >
      {de.charAt(0)}
    </text>
  )
}

/**
 * The beer mat of a level: ring and sign in its color, one place on the rim for everything there is to do.
 * A place is a faint dot until it is done; then it carries a stroke.
 */
export function LevelMat({
  id,
  steps,
  label,
  fresh,
}: {
  id: LevelId
  steps: readonly { id: string; state: string }[]
  label?: string
  /** Id of the step whose stroke is being drawn right now. */
  fresh?: string
}) {
  return (
    <svg
      class={`lvmat lv-${id}`}
      viewBox="-50 -50 100 100"
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : 'true'}
    >
      <circle r="50" class="lvmat-paper" />
      <circle r="44" class="lvmat-ring" />
      {steps.map((s, i) => {
        const a = ((i + 0.5) / steps.length) * 2 * Math.PI - Math.PI / 2
        if (s.state !== 'done')
          return (
            <circle
              key={i}
              cx={f(Math.cos(a) * 33.5)}
              cy={f(Math.sin(a) * 33.5)}
              r="1.700"
              class="lvmat-dot"
            />
          )
        const b = a + shake(i, 5) * 0.05
        const c = a + shake(i, 6) * 0.05
        const r1 = 28 + shake(i, 7)
        const r2 = 38 + shake(i, 8) * 0.8
        return (
          <path
            key={i}
            class={s.id === fresh ? 'lvmat-stroke a-fresh' : 'lvmat-stroke'}
            pathLength="1"
            d={`M${f(Math.cos(b) * r1)} ${f(Math.sin(b) * r1)}L${f(Math.cos(c) * r2)} ${f(Math.sin(c) * r2)}`}
          />
        )
      })}
      <g class="lvmat-sign">
        <Sign id={id} />
      </g>
    </svg>
  )
}

/** A big mat to put words on. `ring`: 'level' takes the color of the surrounding level, 'all' shows the colors of all levels. */
export const Coaster = component(
  (
    props: {
      ring?: 'level' | 'all'
      class?: string
    },
    { slots }: Slotted,
  ) =>
    () => {
      const { ring = 'level', class: k = '' } = props
      return <div class={`coaster ring-${ring} ${k}`}>{slots.default?.()}</div>
    },
  ['ring', 'class'],
)
