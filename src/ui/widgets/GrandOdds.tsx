/** What the lab found out about Grands: by the rule of five, and by jacks and aces. */
import { shallowRef } from 'vue'

import handcount from '../../../data/lab/handcount.json' with { type: 'json' }
import hands from '../../../data/lab/hands.json' with { type: 'json' }
import sayings from '../../../data/lab/sayings.json' with { type: 'json' }
import seats from '../../../data/lab/seats.json' with { type: 'json' }
import { Both } from '../both.tsx'
import { component } from '../component.ts'
import { glossed } from '../gloss.tsx'
import { Aces } from './LabHands.tsx'

export const COUNT_ROWS = handcount.grand
const COUNT_HANDS = COUNT_ROWS.reduce((n, r) => n + r.n, 0)
const CELLS = hands.grand

/** Share of Grands won with so many jacks and aces, 0..1; undefined where the lab has no such hands. */
export const grandWin = (jacks: number, aces: number, forehand: boolean): number | undefined =>
  CELLS.find((c) => c.jacks === jacks && c.aces === aces && c.forehand === forehand)?.win
export const per100 = (x: number | undefined): number => Math.round((x ?? 0) * 100)

/** Grands with a count of five: made of four jacks and aces, or filled up with ♣J and the lead. */
export const FIVE_PARTS =
  COUNT_ROWS.find((r) => r.count === 5)?.parts?.map((p) => per100(p.win)) ?? []
/** Opening lead against a Grand by a defender with an ace: the ace, or the best other card. Defenders' wins. */
export const ACE_LEAD = sayings.tests.find((t) => t.id === 'grand-aces')!.played
/** What the lead adds to an even Grand if everybody sees all cards, in wins out of 100. */
export const LEAD_IN_GRAND = Math.round(
  (seats.leadWithOpenCards.games.find((g) => g.game === 'grand')!.logOdds / 4) * 100,
)

const BREAK_EVEN = 200 / 3

export const CountBars = () =>
  glossed(
    <figure>
      <ul
        class="bars even"
        style={{ '--label': '4.4rem' }}
        aria-label="Grands won out of 100 by count"
      >
        {COUNT_ROWS.map((r) => (
          <li key={r.count} class={r.win * 100 < BREAK_EVEN ? 'low' : undefined}>
            <span>
              Count {r.count}
              {r.orMore ? '+' : ''}
            </span>
            <span class="track">
              <span class="fill" style={{ width: `${r.win * 86}%` }} />
              <span class="val num">{per100(r.win)}</span>
              <span class="line" style={{ left: `${BREAK_EVEN * 0.86}%` }} />
            </span>
          </li>
        ))}
      </ul>
      <figcaption style={{ marginTop: '12px' }}>
        Grands won out of 100, by the count on the ten dealt cards. The dashed line is two out of
        three, where a game starts to pay. Simulation with {COUNT_HANDS.toLocaleString('en-US')}{' '}
        hands: skat picked up, three computer players who do not see each other’s cards. The bar for
        five is partly an estimate.
      </figcaption>
    </figure>,
  )

export const JackAceTable = component(() => {
  const lead = shallowRef(true)
  return () =>
    glossed(
      <figure>
        <fieldset class="seg" aria-label="Who leads">
          <button
            type="button"
            aria-pressed={lead.value}
            onClick={() => {
              lead.value = true
            }}
          >
            <Both en="You lead" de="Du spielst aus" />
          </button>
          <button
            type="button"
            aria-pressed={!lead.value}
            onClick={() => {
              lead.value = false
            }}
          >
            <Both en="Somebody else leads" de="Ein anderer spielt aus" />
          </button>
        </fieldset>
        <table class="grand-odds num">
          <thead>
            <tr>
              <th scope="col">
                <span class="vh">Jacks</span>
              </th>
              {[0, 1, 2, 3, 4].map((a) => (
                <th scope="col" key={a}>
                  <Aces n={a} />
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {[1, 2, 3, 4].map((j) => (
              <tr key={j}>
                <th scope="row">
                  <Both
                    en={j === 1 ? '1 jack' : `${j} jacks`}
                    de={j === 1 ? '1 Bube' : `${j} Buben`}
                  />
                </th>
                {[0, 1, 2, 3, 4].map((a) => {
                  const w = grandWin(j, a, lead.value)
                  const cls =
                    w === undefined
                      ? 'none'
                      : w >= 0.85
                        ? 'high'
                        : w * 100 >= BREAK_EVEN
                          ? 'ok'
                          : 'low'
                  return (
                    <td key={a} class={cls}>
                      {w === undefined ? <span class="vh">too weak for a Grand</span> : per100(w)}
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
        <figcaption style={{ marginTop: '10px' }}>
          Grands won out of 100 by the jacks and aces you were dealt, same simulation. Colored
          fields win more than two out of three, and where nothing stands nobody would say Grand.
          120 deals per field, smoothed with a few thousand more, and 500 in the three weakest. The
          error is up to four.
        </figcaption>
      </figure>,
    )
})
