/** Kontra and Re in money: what a game brings the declarer on average, plain, doubled and doubled twice. */
import { shallowRef } from 'vue'

import { kontraFactor, signed } from '../../engine/index.ts'
import { Both } from '../both.tsx'
import { component } from '../component.ts'
import { glossed } from '../gloss.tsx'
import { rich } from '../rich.tsx'

/** Average per deal for the declarer: the value if won, minus twice the value if lost, times the factor. */
export const perDeal = (value: number, won: number, factor: number): number =>
  (factor * value * (3 * won - 200)) / 100

export const WORDS = [
  { label: 'as it is', de: 'einfach', factor: kontraFactor(null) },
  { label: 'Kontra', de: 'Kontra', factor: kontraFactor({ by: 1, re: false, left: 10 }) },
  { label: 'Kontra, Re', de: 'Kontra, Re', factor: kontraFactor({ by: 1, re: true, left: 10 }) },
] as const

const VALUE = 24
const LOW = 40
const HIGH = 95
/** The longest bar there is, so that none ever leaves the picture. */
const FULL = Math.max(Math.abs(perDeal(VALUE, LOW, 4)), Math.abs(perDeal(VALUE, HIGH, 4)))

/** Whom the word serves at this chance. */
export function verdict(won: number): string {
  if (won === 66 || won === 67)
    return 'About even. Doubling changes nothing, except that everybody has learned something about your cards.'
  return won < 66
    ? 'The declarer loses in the long run, so doubling serves the defenders. A Re would only make it worse.'
    : 'The declarer wins in the long run. Now a Kontra is a present, and a Re doubles it.'
}

export const EvenPoint = component(() => {
  const won = shallowRef(55)
  return () =>
    glossed(
      <figure class="evens">
        <label>
          <span>
            The declarer wins <b class="num">{won.value}</b> of 100
          </span>
          <input
            type="range"
            min={LOW}
            max={HIGH}
            value={won.value}
            aria-label="Games won by the declarer, out of 100"
            onInput={(e) => {
              won.value = Number((e.currentTarget as HTMLInputElement).value)
            }}
          />
        </label>
        <dl class="num" aria-live="polite">
          {WORDS.map((w) => {
            const x = perDeal(VALUE, won.value, w.factor)
            const share = (Math.abs(x) / FULL) * 50
            return (
              <div key={w.label}>
                <dt>
                  <Both en={w.label} de={w.de} />
                </dt>
                <dd>
                  <span class="evens-track">
                    <i
                      class={x < 0 ? 'minus' : 'plus'}
                      style={{ width: `${share}%`, left: x < 0 ? `${50 - share}%` : '50%' }}
                    />
                  </span>
                  <b>{signed(x)}</b>
                </dd>
              </div>
            )
          })}
        </dl>
        <p class="evens-says">{rich(verdict(won.value))}</p>
        <figcaption>
          What a game worth {VALUE} brings the declarer per deal on average. Won: plus {VALUE}.
          Lost: minus {2 * VALUE}.
        </figcaption>
      </figure>,
    )
})
