/** What ten cards are worth, as measured by the lab: by trumps and aces, and by the club count. */

import handcount from '../../../data/lab/handcount.json' with { type: 'json' }
import hands from '../../../data/lab/hands.json' with { type: 'json' }
import { per100 } from '../../engine/index.ts'
import { Both, Label } from '../both.tsx'
import { glossed } from '../gloss.tsx'
import { half } from './HandJudge.tsx'

/** From here on a game pays, because a loss counts double. */
export const LINE = 2 / 3

export const COUNT_ROWS = handcount.suit.map((r) => ({
  label: `${half(r.count)}${r.orMore ? ' or more' : ''}`,
  count: r.count,
  win: r.win,
  se: r.se,
}))
export const countGames = handcount.suit.reduce((n, r) => n + r.n, 0)

/** Win rate by club count, with the line of two out of three. */
export const CountChart = () =>
  glossed(
    <div class="cc num" role="img" aria-label={countText}>
      <p class="cc-line">
        <span style={{ left: `${LINE * 100}%` }}>two out of three</span>
      </p>
      {COUNT_ROWS.map((r) => (
        <p
          key={r.label}
          class={`cc-row${r.win >= LINE ? ' over' : ''}${r.count === 8.5 ? ' mark' : ''}`}
        >
          <span class="cc-label">{r.label.replace(' or more', '+')}</span>
          <span class="cc-track">
            <i style={{ width: `${r.win * 100}%` }} />
            <s style={{ left: `${LINE * 100}%` }} />
          </span>
          <b>{per100(r.win)}</b>
        </p>
      ))}
    </div>,
  )
const countText = `Games won out of 100, by hand count: ${COUNT_ROWS.map((r) => `${r.label}: ${per100(r.win)}`).join('; ')}.`

const TRUMPS = [4, 5, 6, 7]
const ACES = [0, 1, 2, 3]
export const cell = (trumps: number, aces: number): { win: number; se: number; n: number } =>
  hands.suit.byTrumpsAndAces.find((x) => x.trumps === trumps && x.aces === aces)!
export const cellGames = TRUMPS.flatMap((t) => ACES.map((a) => cell(t, a).n)).reduce(
  (a, b) => a + b,
  0,
)

/** Share of the page color behind a win rate: pale below the line, strong enough for white figures above it. */
const shade = (win: number): number =>
  Math.round(win >= LINE ? 86 + ((win - LINE) / (1 - LINE)) * 14 : (win / LINE) * 38)

/** "2 aces", "2 Asse" */
export const Aces = ({ n }: { n: number }) => (
  <Both
    en={n === 0 ? 'no ace' : n === 1 ? '1 ace' : `${n} aces`}
    de={n === 0 ? 'kein Ass' : n === 1 ? '1 Ass' : `${n} Asse`}
  />
)

/** Win rate by dealt trumps and side aces. The darker, the better; bold from two out of three on. */
export const TrumpsAces = () =>
  glossed(
    <table class="ta num">
      <thead>
        <tr>
          <th scope="col">
            <Label en="Trumps" />
          </th>
          {ACES.map((a) => (
            <th key={a} scope="col">
              <Aces n={a} />
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {TRUMPS.map((t) => (
          <tr key={t}>
            <th scope="row">{t}</th>
            {ACES.map((a) => {
              const { win } = cell(t, a)
              return (
                <td
                  key={a}
                  class={win >= LINE ? 'over' : ''}
                  style={{
                    background: `color-mix(in srgb, var(--field) ${shade(win)}%, var(--soft))`,
                  }}
                >
                  {per100(win)}
                </td>
              )
            })}
          </tr>
        ))}
      </tbody>
    </table>,
  )
