/** How often a game has to be won before it pays: pub scoring and tournament scoring side by side. */
import { shallowRef } from 'vue'

import data from '../../../data/lab/breakeven.json' with { type: 'json' }
import { Both } from '../both.tsx'
import { component } from '../component.ts'
import { glossed } from '../gloss.tsx'

export type Scoring = 'pub' | 'tournament3' | 'tournament4'
export const SCORINGS: { id: Scoring; label: string; de: string }[] = [
  { id: 'pub', label: 'Pub', de: 'Kneipe' },
  { id: 'tournament3', label: 'Tournament, 3 players', de: 'Turnier zu dritt' },
  { id: 'tournament4', label: '4 players', de: 'zu viert' },
]
const VALUES = [18, 24, 36, 48, 72] as const

/** What a won and a lost game mean for the declarer, compared with the average of the opponents. */
export function stakes(value: number, s: Scoring): { win: number; lose: number } {
  if (s === 'pub') return { win: value, lose: 2 * value }
  return { win: value + 50, lose: 2 * value + 50 + (s === 'tournament3' ? 40 : 30) }
}
const row = (value: number) => data.rows.find((r) => r.value === value)!
export const breakEven = (value: number, s: Scoring): number => row(value)[s]

/** The lowest and the highest break-even over all values from 18 to 72, in whole per cent. */
export function range(s: Scoring | 'listOnly'): [number, number] {
  const all = data.rows.map((r) => r[s])
  return [Math.round(Math.min(...all) * 100), Math.round(Math.max(...all) * 100)]
}

const n = (x: number): string => Math.abs(x).toLocaleString('en-US')
const signed = (x: number): string => (x < 0 ? `−${n(x)}` : x > 0 ? `+${n(x)}` : '0')

export const RiskDial = component(() => {
  const p = shallowRef(66)
  const value = shallowRef<number>(24)
  const s = shallowRef<Scoring>('pub')
  return () => {
    const k = stakes(value.value, s.value)
    const won = p.value * k.win
    const lost = (100 - p.value) * k.lose
    const line = breakEven(value.value, s.value) * 100
    return glossed(
      <div class="risk">
        <div class="seg" role="group" aria-label="Scoring">
          {SCORINGS.map((x) => (
            <button
              type="button"
              key={x.id}
              aria-pressed={x.id === s.value}
              onClick={() => {
                s.value = x.id
              }}
            >
              <Both en={x.label} de={x.de} />
            </button>
          ))}
        </div>
        <div class="seg num" role="group" aria-label="Value of the game">
          {VALUES.map((v) => (
            <button
              type="button"
              key={v}
              aria-pressed={v === value.value}
              onClick={() => {
                value.value = v
              }}
            >
              {v}
            </button>
          ))}
        </div>
        <label class="risk-l">
          <span>
            You win <b class="num">{p.value}</b> of 100 such games
          </span>
          <input
            type="range"
            min={40}
            max={95}
            value={p.value}
            aria-label="Games won out of 100"
            onInput={(e) => {
              p.value = Number((e.currentTarget as HTMLInputElement).value)
            }}
          />
        </label>
        <div class="risk-bar" aria-hidden="true">
          <span
            class={`risk-fill${p.value >= line ? ' ok' : ''}`}
            style={{ width: `${((p.value - 40) / 55) * 100}%` }}
          />
          <span class="risk-mark" style={{ left: `${((line - 40) / 55) * 100}%` }}>
            <span class="num">{line.toFixed(1)}%</span>
          </span>
        </div>
        <table class="facts num risk-t" aria-live="polite">
          <tbody>
            <tr>
              <td>
                {p.value} won, {k.win} each
              </td>
              <td class="r">{signed(won)}</td>
            </tr>
            <tr>
              <td>
                {100 - p.value} lost, {k.lose} each
              </td>
              <td class="r">{signed(-lost)}</td>
            </tr>
            <tr class="sum">
              <th scope="row">{won >= lost ? 'It pays' : 'It costs you'}</th>
              <td class="r">
                <b>{signed(won - lost)}</b>
              </td>
            </tr>
          </tbody>
        </table>
        <p class="cap">
          {s.value === 'pub'
            ? 'A won game brings its value, a lost one costs twice that.'
            : `Won: ${value.value} and 50 on top. Lost: ${2 * value.value}, 50 more for the lost game, and each of the ${s.value === 'tournament3' ? 'two' : 'three'} opponents gets ${k.lose - 2 * value.value - 50}, which puts you as far behind. ${2 * value.value} + 50 + ${k.lose - 2 * value.value - 50} = ${k.lose}.`}
        </p>
      </div>,
    )
  }
})
