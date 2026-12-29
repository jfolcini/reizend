/** Three cards left, one card nobody can place. Every lead against both possible worlds. */
import { shallowRef } from 'vue'

import { type Card, cardText, parseCard, parseCards } from '../../engine/index.ts'
import { Both, Label } from '../both.tsx'
import { Hand } from '../cards.tsx'
import { component } from '../component.ts'
import { Scope } from '../gloss.tsx'
import { rich } from '../rich.tsx'

/** Hearts are trumps, the declarer sits on your left and plays after you. */
export const ASSUME = {
  game: 1 as const,
  declarer: 1 as const,
  you: 'CA C10 H8',
  /** The two cards you cannot tell apart: one is with the declarer, the other with your partner. */
  declarerHas: 'H9 DK',
  partnerHas: 'CQ S7',
  open: ['D10', 'D9'] as const,
  /** What you two have so far. */
  have: 34,
}

export interface AssumeLine {
  card: string
  /** Final points of the defenders: ♦10 with your partner, ♦10 with the declarer. Best play by everybody. */
  points: [number, number]
  text: string
}

export const ASSUME_LINES: readonly AssumeLine[] = [
  {
    card: 'CA',
    points: [58, 58],
    text: 'The card everybody wants to play. The declarer trumps it with the last trump, and after that ♣10 brings you to 58, wherever ♦10 is.',
  },
  {
    card: 'C10',
    points: [59, 59],
    text: 'One point better than the ace, and still one short. One of your two clubs gets trumped, whichever you lead.',
  },
  {
    card: 'H8',
    points: [72, 34],
    text: 'The declarer has to spend ♥9 on it, and now both clubs are good. If your partner has ♦10, one of the two diamonds is taken, and you get everything that is left. If not, you lose with 34 and not with 59. That costs the same.',
  },
]

export const AssumeTable = component(() => {
  const picked = shallowRef<Card | null>(null)
  return () => {
    const line = ASSUME_LINES.find((l) => parseCard(l.card) === picked.value)
    return (
      <Scope class="quiz as">
        <p class="count">Hearts are trumps. Left plays alone and is next. Three cards each.</p>
        <ul>
          <li>{rich('You two have **34** points and need 26 more.')}</li>
          <li>{rich('The declarer holds the last other trump, ♥9, and ♦K.')}</li>
          <li>{rich('Your partner has ♣Q and ♠7. No more trumps.')}</li>
          <li>
            {rich(
              '♦10 and ♦9 are missing. Each of them has one, and you do not know which way round.',
            )}
          </li>
        </ul>
        <p class="q">You lead. Which card?</p>
        <div class="cards">
          <Hand
            cards={parseCards(ASSUME.you)}
            size={66}
            align="left"
            onPick={(next) => {
              picked.value = next
            }}
            picked={picked.value === null ? [] : [picked.value]}
          />
        </div>
        <div aria-live="polite">
          {line ? (
            <>
              <p class="fb">
                <b class={line.card === 'H8' ? '' : 'no'}>
                  <Label en={line.card === 'H8' ? 'Yes.' : 'Lost.'} side />
                </b>{' '}
                {rich(line.text)}
              </p>
              <table class="facts as-t">
                <thead>
                  <tr>
                    <th scope="col">
                      <Both en="Your lead" de="Dein Ausspiel" />
                    </th>
                    <th scope="col" class="r">
                      {rich('♦10 with your partner')}
                    </th>
                    <th scope="col" class="r">
                      {rich('♦10 with the declarer')}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {ASSUME_LINES.map((l) => (
                    <tr key={l.card} class={l === line ? 'here' : undefined}>
                      <th scope="row">{rich(cardText(parseCard(l.card)))}</th>
                      {l.points.map((x, i) => (
                        <td key={i} class={`r${x >= 60 ? ' won' : ''}`}>
                          {x}
                          <small>
                            {' '}
                            <Label en={x >= 60 ? 'won' : 'lost'} side />
                          </small>
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </>
          ) : (
            <p class="fb cap">Tap a card and see what it brings in both cases.</p>
          )}
        </div>
      </Scope>
    )
  }
})
