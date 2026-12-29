/** How the missing trumps lie: exact odds as bars, and what pulling them would cost you. */
import { shallowRef } from 'vue'

import { percent, splits } from '../../content/odds.ts'
import { Both } from '../both.tsx'
import { component } from '../component.ts'
import { glossed } from '../gloss.tsx'

const COMMENT: Record<number, string> = {
  5: 'With five trumps you cannot pull everything: against a 4-2 split a single one would be left to you. Draw a round or two, then stop and use the others for trumping.',
  6: 'Six is the normal game. Three rounds clear the way seven times out of ten. In more than one deal out of four somebody holds four of them.',
  7: 'Four missing trumps lie 3-1 more often than 2-2. Plan for three rounds, be glad about two.',
  8: 'Two rounds are enough four times out of five.',
}

export const Splits = component(() => {
  const mine = shallowRef(6)
  return () => {
    const out = 11 - mine.value
    const rows = splits(out).toSorted((a, b) => a.more - b.more)
    return glossed(
      <figure class="splits">
        <fieldset class="seg num" aria-label="Trumps in your hand">
          <legend class="cap">You hold</legend>
          {[5, 6, 7, 8].map((n) => (
            <button
              type="button"
              key={n}
              aria-pressed={mine.value === n}
              onClick={() => {
                mine.value = n
              }}
            >
              <Both en={`${n} trumps`} de="Trümpfe" />
            </button>
          ))}
        </fieldset>
        <table class="splits-t num" aria-live="polite">
          <caption class="cap">{out} are out. They lie …</caption>
          <thead class="vh">
            <tr>
              <th scope="col">Split</th>
              <th scope="col">Chance</th>
              <th scope="col">After pulling them all</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.more}>
                <th scope="row">
                  {r.more}-{r.fewer}
                  <span class="splits-pips" aria-hidden="true">
                    {'●'.repeat(r.more)}
                    <i />
                    {'●'.repeat(r.fewer)}
                  </span>
                </th>
                <td class="splits-bar">
                  <span style={{ width: `${Math.max(r.chance * 100, 0.8)}%` }} />
                  <b>{percent(r.chance)}</b>
                </td>
                <td class="splits-left">
                  {mine.value - r.more > 0
                    ? `${r.more} rounds, ${mine.value - r.more} left`
                    : `${r.more} rounds, none left`}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <figcaption>
          <p>{COMMENT[mine.value]}</p>
          <p>
            Exact, for two hands of ten unknown cards. If both others were bidding, expect it to be
            worse.
          </p>
        </figcaption>
      </figure>,
    )
  }
})
