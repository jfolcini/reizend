/** Which trump do I lead first? Depends on the jacks you hold and the ones you miss. */
import { shallowRef } from 'vue'

import { cardText, parseCards } from '../../engine/index.ts'
import { Both } from '../both.tsx'
import { Hand, SuitIcon } from '../cards.tsx'
import { component } from '../component.ts'
import { glossed } from '../gloss.tsx'
import { rich } from '../rich.tsx'

export interface TrumpStart {
  /** Jacks held, as suits: 3 clubs, 2 spades, 1 hearts, 0 diamonds. */
  jacks: (0 | 1 | 2 | 3)[]
  trumps: string
  lead: string
  head: string
  text: string
  /** Games lost out of START_N random layouts after leading this card, everybody seeing all cards from then on. */
  lost: [string, number][]
}

/** The rest of the hand is the same every time, and ♦10 ♦Q are put away. */
export const START_SIDE = 'HA H10 H8 S9'
export const START_SKAT = 'D10 DQ'
export const START_N = 300

export const TRUMP_STARTS: readonly TrumpStart[] = [
  {
    jacks: [3, 2],
    trumps: 'CJ SJ CA C10 C9 C8',
    lead: 'CJ',
    head: 'From the top.',
    text: '♣J, then ♠J. Nobody can beat them, and each one pulls two.',
    lost: [
      ['CJ', 3],
      ['C8', 8],
      ['CA', 15],
    ],
  },
  {
    jacks: [3, 1],
    trumps: 'CJ HJ CA C10 C9 C8',
    lead: 'CJ',
    head: '♣J first.',
    text: 'It pulls two for free and sometimes catches ♠J on its own. ♥J goes next and forces ♠J out. Some players lead ♥J first to save the old man; that is a close second.',
    lost: [
      ['CJ', 6],
      ['HJ', 12],
      ['C8', 19],
      ['CA', 30],
    ],
  },
  {
    jacks: [2, 1],
    trumps: 'SJ HJ CA C10 C9 C8',
    lead: 'SJ',
    head: 'Send one jack to fetch ♣J.',
    text: 'It costs a trick, but an early and cheap one, because the other defender has to follow with a trump. After that ♥J is the highest card in the game.',
    lost: [
      ['SJ', 13],
      ['C8', 26],
      ['CA', 52],
    ],
  },
  {
    jacks: [1, 0],
    trumps: 'HJ DJ CA C10 C9 C8',
    lead: 'HJ',
    head: 'Jacks again, and patience.',
    text: 'Two black jacks have to come out before ace and ten are safe. Your red jacks do that work.',
    lost: [
      ['HJ', 19],
      ['C8', 35],
      ['CA', 60],
    ],
  },
  {
    jacks: [3],
    trumps: 'CJ CA C10 C9 C8 C7',
    lead: 'CJ',
    head: 'Now or later, both work.',
    text: 'Leading ♣J pulls two for free. If you keep it and start with a small one, you hold a trump that always gets you back in. The difference was too small to matter.',
    lost: [
      ['CJ', 17],
      ['C7', 21],
      ['CA', 66],
    ],
  },
  {
    jacks: [],
    trumps: 'CA C10 CK C9 C8 C7',
    lead: 'C7',
    head: 'From below.',
    text: 'Lead the small ones and let the jacks fall on nothing. Ace and ten wait until the jacks are gone, or until you can trump with them in last seat.',
    lost: [
      ['C7', 51],
      ['CK', 59],
      ['CA', 124],
    ],
  },
]

export const FirstTrump = component(() => {
  const k = shallowRef(0)
  return () => {
    const t = TRUMP_STARTS[k.value]!
    const best = parseCards(t.lead)[0]!
    return glossed(
      <div class="table first">
        <fieldset class="seg">
          <legend class="cap">
            <Both en="Jacks in your hand" de="Buben auf der Hand" side />
          </legend>
          {TRUMP_STARTS.map((x, i) => (
            <button
              type="button"
              key={x.trumps}
              aria-pressed={k.value === i}
              aria-label={
                x.jacks.length > 0
                  ? x.jacks.map((s) => ['diamonds', 'hearts', 'spades', 'clubs'][s]).join(' and ')
                  : 'none'
              }
              onClick={() => {
                k.value = i
              }}
            >
              {x.jacks.length > 0 ? (
                x.jacks.map((s) => <SuitIcon key={s} suit={s} plain />)
              ) : (
                <Both en="none" de="keinen" />
              )}
            </button>
          ))}
        </fieldset>
        <Hand
          cards={parseCards(t.trumps)}
          size="clamp(56px, 16vw, 78px)"
          align="left"
          win={[best]}
        />
        <div class="first-text" aria-live="polite">
          <p>
            <strong>{rich(t.head)}</strong> {rich(t.text)}
          </p>
        </div>
        <div>
          <p class="cap">Games lost out of 100, by first card</p>
          <ul class="first-bars num">
            {t.lost.map(([c, n]) => {
              const card = parseCards(c)[0]!
              const pct = Math.round((n / START_N) * 100)
              return (
                <li key={c} class={card === best ? 'best' : ''}>
                  <span>{rich(cardText(card))}</span>
                  <span class="track">
                    <span style={{ width: `${pct * 1.9}%` }} />
                    {pct}
                  </span>
                </li>
              )
            })}
          </ul>
        </div>
      </div>,
    )
  }
})
