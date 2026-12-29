/** Four numbers before the first card: trumps out, points in the skat, losers, what they cost. Then: is there a 61? */
import { shallowRef } from 'vue'

import { CLUBS, isTrump, parseCards, sumPoints } from '../../engine/index.ts'
import { Both, Label } from '../both.tsx'
import { Hand, PlayingCard } from '../cards.tsx'
import { component } from '../component.ts'
import { useFocusOn } from '../focus.ts'
import { glossed } from '../gloss.tsx'
import { rich } from '../rich.tsx'
import { TrumpChip } from './Spot.tsx'

export interface PlanHand {
  name: string
  /** Ten cards after discarding, sorted as you would hold them. Clubs are trumps. */
  hand: string
  /** Who leads to the first trick. */
  lead: string
  skat: string
  /** Tricks that have to be given away if nothing special happens. */
  losers: number
  /** Cards of the hand that go with those tricks. */
  lose: string
  whyTrumps: string
  whyLosers: string
  verdict: string
  /** The same hand with random other cards, played out by three sampling players who do not see each other's cards. */
  played: { games: number; won: number; points: number }
}

/** Rule of thumb for the points that go with a lost trick. In the 6,000 games behind LOST_TRICKS (kreuz.tsx) it was 9.9. */
const PER_LOSER = 10

export const PLAN_HANDS: readonly PlanHand[] = [
  {
    name: 'A sound game',
    hand: 'SJ HJ CA C10 C9 C8 SA S9 HA H7',
    lead: 'You lead',
    skat: 'D10 DQ',
    losers: 3,
    lose: 'SJ S9 H7',
    whyTrumps: 'Eleven minus your six. Out there: ♣J ♦J ♣K ♣Q ♣7.',
    whyLosers:
      '♣J beats one of your jacks, and each ace has a small card behind it. Everything else wins.',
    verdict: 'You can even lose one trick more than planned. Draw trumps and keep it simple.',
    played: { games: 120, won: 117, points: 35 },
  },
  {
    name: 'On the limit',
    hand: 'CJ DJ CA C10 C9 C8 SK S9 HA H8',
    lead: 'Left leads, you play last',
    skat: 'D10 DK',
    losers: 5,
    lose: 'DJ C8 SK S9 H8',
    whyTrumps: 'Eleven minus your six. Out there: ♠J ♥J ♣K ♣Q ♣7.',
    whyLosers: 'Two for the jacks above your ♦J, two spades, one heart.',
    verdict: 'Enough, if nothing goes wrong. You will play this hand at the end of the page.',
    played: { games: 120, won: 107, points: 45 },
  },
  {
    name: 'One too many',
    hand: 'HJ DJ CA C10 C8 S9 S7 HA H9 H7',
    lead: 'You lead',
    skat: 'D10 DK',
    losers: 6,
    lose: 'HJ DJ S9 S7 H9 H7',
    whyTrumps: 'Eleven minus your five. Out there: ♣J ♠J ♣K ♣Q ♣9 ♣7.',
    whyLosers: 'Two for the black jacks, two spades, two hearts.',
    verdict:
      'One point short. The straight way loses, so at least one loser has to disappear on a cheap trick. Better to know that now than at trick eight.',
    played: { games: 120, won: 62, points: 59 },
  },
]

type Step = 0 | 1 | 2 | 3 | 4
const ROWS = [
  ['Trumps still out', 'Trümpfe draußen'],
  ['Points in the skat', 'Augen im Skat'],
  ['Tricks to give away', 'Stiche abgeben'],
  ['What they cost', 'Was sie kosten'],
] as const

export const planNumbers = (h: PlanHand): [number, number, number, number] => {
  const cards = parseCards(h.hand)
  return [
    11 - cards.filter((c) => isTrump(c, CLUBS)).length,
    sumPoints(parseCards(h.skat)),
    h.losers,
    h.losers * PER_LOSER,
  ]
}

function choices(step: number, right: number): number[] {
  if (step === 0) return [right - 2, right - 1, right, right + 1].filter((n) => n > 0)
  if (step === 1) return right === 13 ? [10, 12, 13, 14] : [10, 13, 14, 15]
  if (step === 2) return [right - 2, right - 1, right, right + 1]
  return [20, 30, 40, 50, 60].filter((n) => Math.abs(n - right) <= 20).slice(0, 4)
}

export const PlanFirst = component(() => {
  const k = shallowRef(0)
  const step = shallowRef<Step>(0)
  const wrong = shallowRef<number | null>(null)
  const head = useFocusOn<HTMLParagraphElement>(
    () => k.value,
    () => true,
    true,
  )
  // The numbers to choose from are new ones after a right answer, so the focus goes to the next question.
  const ask = useFocusOn<HTMLParagraphElement>(
    () => `${k.value}/${step.value}`,
    () => step.value > 0 && step.value < 4,
  )
  const onward = useFocusOn<HTMLButtonElement>(
    () => step.value,
    () => step.value === 4,
  )
  return () => {
    const h = PLAN_HANDS[k.value]!
    const numbers = planNumbers(h)
    const cards = parseCards(h.hand)
    const lose = parseCards(h.lose)
    const marked =
      step.value === 1
        ? cards.filter((c) => !isTrump(c, CLUBS))
        : step.value === 3 || step.value === 4
          ? cards.filter((c) => !lose.includes(c))
          : []
    const mine = 120 - numbers[3]
    const right = (numbers as readonly number[])[step.value] ?? 0
    const why = [
      h.whyTrumps,
      `${rankWord(h.skat)}. They are yours whatever happens.`,
      h.whyLosers,
      `About ten points a trick: ${h.losers} × 10 = ${numbers[3]}.`,
    ]
    const next = (n: number): void => {
      k.value = n
      step.value = 0
      wrong.value = null
    }
    return glossed(
      <div class="table plan">
        <p class="plan-head" ref={head} tabindex={-1}>
          <TrumpChip game={CLUBS} />
          <span>{h.lead}</span>
        </p>
        <Hand
          cards={cards}
          size="clamp(56px, 16.6vw, 80px)"
          align="left"
          dim={marked}
          label="your ten cards"
        />
        <div class="plan-body">
          <div class="plan-skat">
            <p class="cap">
              <Both en="Put away" de="Gedrückt" />
            </p>
            <span style={{ '--cw': '44px' }}>
              {parseCards(h.skat).map((c) => (
                <PlayingCard key={c} c={c} />
              ))}
            </span>
          </div>
          <dl class="plan-rows num">
            {ROWS.map(([en, de], i) => (
              <div key={en} class={i === step.value ? 'now' : i < step.value ? 'done' : ''}>
                <dt>
                  <Both en={en} de={de} />
                </dt>
                <dd>{i < step.value ? numbers[i] : i === step.value ? '?' : ''}</dd>
              </div>
            ))}
          </dl>
        </div>
        {step.value < 4 ? (
          <div class="plan-ask">
            <p id="plan-q" ref={ask} tabindex={-1}>
              <strong>{QUESTIONS[step.value]}</strong>
            </p>
            <div class="seg num" role="group" aria-labelledby="plan-q">
              {choices(step.value, right).map((n) => (
                <button
                  type="button"
                  key={`${k.value}-${step.value}-${n}`}
                  onClick={() => {
                    if (n === right) {
                      step.value = (step.value + 1) as Step
                      wrong.value = null
                    } else wrong.value = n
                  }}
                >
                  {n}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div
            class="plan-bar num"
            role="img"
            aria-label={`About ${mine} points for you, 61 needed`}
          >
            <span class="plan-fill" style={{ width: `${(mine / 120) * 100}%` }}>
              you {mine}
            </span>
            <span class="plan-rest">{numbers[3]}</span>
            <span class="plan-61" style={{ left: `${(61 / 120) * 100}%` }}>
              61
            </span>
          </div>
        )}
        <div class="plan-foot" aria-live="polite">
          {wrong.value !== null ? (
            <p>
              Not {wrong.value}. {HINTS[step.value]}
            </p>
          ) : step.value === 0 ? (
            <p class="cap">Four numbers, then you know whether you have a plan.</p>
          ) : step.value < 4 ? (
            <p>{rich(why[step.value - 1]!)}</p>
          ) : (
            <>
              <p>
                {rich(why[3]!)} That leaves <strong>{mine}</strong> for you. {rich(h.verdict)}
              </p>
              <p class="cap">
                We let three computer players play it {h.played.games} times with random other
                cards. The declarer won {h.played.won} times and gave away {h.played.points} points
                on average.
              </p>
              <button
                type="button"
                class="btn primary"
                ref={onward}
                onClick={() => next((k.value + 1) % PLAN_HANDS.length)}
              >
                <Label en={k.value + 1 < PLAN_HANDS.length ? 'Next hand' : 'From the start'} />
              </button>
            </>
          )}
        </div>
      </div>,
    )
  }
})

const QUESTIONS = [
  'How many trumps do the other two hold?',
  'How many points are already yours?',
  'How many tricks will you have to give away?',
  'Roughly how many points go with them?',
]
const HINTS = [
  'There are eleven trumps: four jacks and seven clubs. Take away what you see.',
  'Ten 10, king 4, queen 3.',
  'Every jack above yours takes one trick. In the side suits, everything that is not on top loses.',
  'For a quick plan count ten for each of these tricks. That was the average in 6,000 games. Level 3 added up every single card, which is more careful and takes longer.',
]

const NAME: Record<string, string> = { '10': 'Ten 10', K: 'king 4', Q: 'queen 3' }
const rankWord = (skat: string): string =>
  skat
    .split(' ')
    .map((c) => NAME[c.slice(1)] ?? c)
    .join(', ')
