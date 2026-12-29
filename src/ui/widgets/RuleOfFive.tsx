/** Four hands: Grand or not? The reader decides first, then the rule of five is counted on the cards. */
import { computed, shallowRef } from 'vue'

import { countGrand } from '../../ai/handcount.ts'
import { type Card, isJack, parseCards, RA, rankOf } from '../../engine/index.ts'
import { Both, Label, Nth } from '../both.tsx'
import { Hand } from '../cards.tsx'
import { component } from '../component.ts'
import { useFocusOn } from '../focus.ts'
import { Scope } from '../gloss.tsx'
import { rich } from '../rich.tsx'

export interface FiveHand {
  cards: string
  forehand: boolean
  /** Would a good player announce it? */
  play: boolean
  why: string
  /** Games won out of 100 with the lead and on average over the two other seats; 1,000 deals per seat, lab/lesson-grand.sh. */
  win: { lead: number; other: number }
}

export const FIVE_HANDS: readonly FiveHand[] = [
  {
    cards: 'CJ HJ SA S10 SK S8 S7 HA H9 D10',
    forehand: true,
    play: true,
    why: 'It is even better than the count. The rule sees jacks and aces and does not notice that five spades from the top run by themselves.',
    win: { lead: 96, other: 93 },
  },
  {
    cards: 'CJ SJ DJ SK SQ H10 H9 DK D8 C7',
    forehand: true,
    play: false,
    why: 'A coin toss. Three jacks take three tricks, and then there is nothing to run. Without an ace a Grand has no second act.',
    win: { lead: 52, other: 52 },
  },
  {
    cards: 'CJ SA S10 SK SQ S8 HA H10 DA C7',
    forehand: true,
    play: true,
    why: 'A Grand with a single jack. Three aces and five spades from the top carry it. The jack is not for pulling, it is there to bring you back in.',
    win: { lead: 85, other: 84 },
  },
  {
    cards: 'CJ HJ CK C9 SA S8 S7 HK H9 D9',
    forehand: false,
    play: false,
    why: 'One ace, and behind it nothing but holes: the two kings win no trick before their aces and tens are gone. Two jacks and an ace make a good defender.',
    win: { lead: 37, other: 39 },
  },
]

/** What the lead is worth to this hand, said when the reader takes it away or gives it back. */
function leadNote(h: FiveHand, lead: boolean): string {
  const { lead: withLead, other } = h.win
  const count = `${lead ? 'With' : 'Without'} the lead the rule counts one point ${lead ? 'more' : 'less'}`
  return `${count}, but the wins hardly move: ${withLead} of 100 with it, ${other} without. ${
    h.play
      ? 'With jacks and aces like these you get in anyway.'
      : 'Being on lead helps only if you have something to run.'
  }`
}

const marked = (cards: readonly Card[]): Card[] =>
  cards.filter((c) => isJack(c) || rankOf(c) === RA)

export const RuleOfFive = component(() => {
  const k = shallowRef(0)
  const said = shallowRef<boolean | null>(null)
  const fore = shallowRef(FIVE_HANDS[0]!.forehand)
  const cards = computed(() => parseCards(FIVE_HANDS[k.value]!.cards))
  const head = useFocusOn<HTMLParagraphElement>(
    () => k.value,
    () => true,
    true,
  )
  return () => {
    const h = FIVE_HANDS[k.value]!
    const count = countGrand(cards.value, fore.value)
    const win = fore.value ? h.win.lead : h.win.other
    const next = (): void => {
      const n = (k.value + 1) % FIVE_HANDS.length
      k.value = n
      said.value = null
      fore.value = FIVE_HANDS[n]!.forehand
    }
    return (
      <Scope class="quiz rf" page={k.value}>
        <p class="count num">
          <Nth what="Hand" n={k.value + 1} of={FIVE_HANDS.length} side />
        </p>
        <p class="q" ref={head} tabindex={-1}>
          {fore.value
            ? 'You are in forehand and lead.'
            : 'You are in middlehand, somebody else leads.'}{' '}
          Is this a Grand?
        </p>
        <div class="cards">
          <Hand
            cards={cards.value}
            size={66}
            align="left"
            picked={said.value === null ? [] : marked(cards.value)}
          />
        </div>
        {said.value === null ? (
          <div class="rf-ask">
            <button
              type="button"
              class="btn"
              onClick={() => {
                said.value = true
              }}
            >
              Grand
            </button>
            <button
              type="button"
              class="btn"
              onClick={() => {
                said.value = false
              }}
            >
              <Both en="Not a Grand" de="Kein Grand" />
            </button>
          </div>
        ) : (
          <div aria-live="polite">
            <table class="facts rf-count num">
              <tbody>
                {count.lines.map((l) => (
                  <tr key={l.label}>
                    <td>
                      {rich(l.label.replace('jack of clubs counts double', '♣J counts double'))}
                    </td>
                    <td class="r">{l.points}</td>
                  </tr>
                ))}
                <tr class="sum">
                  <td>
                    {count.total >= 6 ? 'Play it' : count.total === 5 ? 'Consider it' : 'Leave it'},
                    says the rule
                  </td>
                  <td class="r">{count.total}</td>
                </tr>
              </tbody>
            </table>
            {fore.value === h.forehand ? (
              <p class="fb">
                <b class={said.value === h.play ? '' : 'no'}>
                  <Label en={said.value === h.play ? 'Yes.' : 'Think again.'} side />
                </b>{' '}
                {rich(h.why)}
              </p>
            ) : (
              <p class="fb">{leadNote(h, fore.value)}</p>
            )}
            <p class="rf-win num">
              Wins about <b>{win}</b> of 100{' '}
              {fore.value ? 'when you lead' : 'when somebody else leads'}.{' '}
              <span class="cap">Simulated, skat picked up, 1,000 deals per seat.</span>
            </p>
            <div class="rf-ask">
              <button
                type="button"
                class="btn"
                aria-pressed={!fore.value}
                onClick={() => {
                  fore.value = !fore.value
                }}
              >
                {fore.value ? (
                  <Both en="Take the lead away" de="Ohne Ausspiel" />
                ) : (
                  <Both en="Give me the lead" de="Mit Ausspiel" />
                )}
              </button>
              <button type="button" class="btn primary" onClick={next}>
                <Label en={k.value + 1 < FIVE_HANDS.length ? 'Next hand' : 'From the start'} />
              </button>
            </div>
          </div>
        )}
      </Scope>
    )
  }
})
