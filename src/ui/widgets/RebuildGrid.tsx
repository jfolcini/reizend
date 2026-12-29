/** Rebuild the declarer's hand by filling in a grid: what is still out in each suit, and where it can be. */
import { computed, shallowRef } from 'vue'

import {
  type Card,
  cardsCode,
  DECK,
  type Game,
  type Lead,
  leadOf,
  parseCards,
  type Seat,
  type Suit,
  sortHand,
  TRUMP,
} from '../../engine/index.ts'
import { Both, Label, SuitName } from '../both.tsx'
import { Hand, SuitIcon } from '../cards.tsx'
import { component } from '../component.ts'
import { glossed } from '../gloss.tsx'
import { PickCard } from '../PickCard.tsx'
import { rich } from '../rich.tsx'
import { type PlayedTrick, Tags, TrickSheet } from './TrickSheet.tsx'

interface RebuildStep {
  row: Lead
  col: 'out' | 'decl'
  q: string
  answer: number
  /** Shown after a wrong number. */
  hint: string
  /** Shown once the number is in the grid. */
  why: string
  /** Cards to look at while the question is open. */
  mark?: string
}

export interface RebuildPuzzle {
  id: string
  title: string
  titleDe: string
  intro: string
  /** Trump suit. */
  game: Suit
  declarer: Seat
  /** You, left, right: ten cards each. */
  hands: readonly [string, string, string]
  skat: string
  tricks: readonly (readonly [Seat, string])[]
  steps: readonly RebuildStep[]
  /** Said when the hand is complete. */
  done: string
  ask: string
  answers: Record<string, { best?: boolean; fine?: boolean; text: string }>
  otherwise: string
}

export const PUZZLES: readonly RebuildPuzzle[] = [
  {
    id: 'one-clue',
    title: 'One card is enough',
    titleDe: 'Eine Karte genügt',
    intro: 'Spades are trumps. Left plays alone, and you have just won the fourth trick.',
    game: 2,
    declarer: 1,
    hands: [
      'CJ CK CQ C8 SJ S10 S7 HK D10 D7',
      'CA SA SK SQ S9 S8 HJ HQ DJ D9',
      'C10 C7 HA H10 H9 H8 H7 DA DK DQ',
    ],
    skat: 'C9 D8',
    tricks: [
      [1, 'D9 DQ D10'],
      [0, 'D7 HQ DA'],
      [2, 'C7 C8 CA'],
      [1, 'DJ H10 SJ'],
    ],
    steps: [
      {
        row: TRUMP,
        col: 'out',
        q: 'There are eleven trumps. How many are still out, neither played nor in your hand?',
        answer: 6,
        hint: 'Two have been played, ♦J and ♠J. You hold three: ♣J, ♠10 and ♠7.',
        why: 'Six are missing: ♥J ♠A ♠K ♠Q ♠9 ♠8.',
        mark: 'DJ SJ CJ S10 S7',
      },
      {
        row: TRUMP,
        col: 'decl',
        q: 'Look at what your partner played in trick 4. How many of the six are with the declarer?',
        answer: 6,
        hint: 'Trumps were led, and your partner threw ♥10. What does that say about your partner’s trumps?',
        why: 'All of them. Your partner has none, and nobody puts trumps into the skat.',
        mark: 'DJ H10',
      },
    ],
    done: 'Six trumps, and six cards in the hand. One card from your partner was enough to see all of it.',
    ask: 'You lead, and the declarer has nothing but trumps. Which card?',
    answers: {
      HK: {
        best: true,
        text: 'The declarer has to trump it, has one trump less and must lead trumps next, into your ♣J and ♠10. Yours stay where they are.',
      },
      CK: {
        best: true,
        text: 'Good. Any side suit costs the declarer a trump, and the next lead has to come from over there.',
      },
      CQ: {
        best: true,
        text: 'Good. Any side suit costs the declarer a trump, and the next lead has to come from over there.',
      },
      CJ: {
        text: 'That is what the declarer would like to do and cannot do without help. Lead ♣J, and a lost game is won.',
      },
      S10: {
        text: 'Ten points for ♠A. Nothing over there can touch your ten as long as you do not lead it.',
      },
      S7: {
        text: 'A trump from you is a present here. The declarer wins it cheaply, and your ♠10 stands alone afterwards.',
      },
    },
    otherwise: '',
  },
  {
    id: 'where-is-the-ace',
    title: 'Where is the ace?',
    titleDe: 'Wo ist das Ass?',
    intro: 'Diamonds are trumps. Left plays alone. Seven tricks are over, three cards are left.',
    game: 0,
    declarer: 1,
    hands: [
      'CJ C10 CK C7 S7 HK HQ DA DQ D8',
      'CA C9 C8 SA HJ DJ D10 DK D9 D7',
      'CQ SJ S10 SK SQ S9 S8 HA H9 H7',
    ],
    skat: 'H10 H8',
    tricks: [
      [1, 'DJ SJ DQ'],
      [2, 'SK S7 SA'],
      [1, 'D7 CQ D8'],
      [0, 'HK D9 H7'],
      [1, 'C8 SQ C10'],
      [0, 'C7 C9 H9'],
      [1, 'HJ S10 CJ'],
    ],
    steps: [
      {
        row: TRUMP,
        col: 'out',
        q: 'How many trumps are still out?',
        answer: 2,
        hint: 'Eleven. Eight have been played, and ♦A is yours.',
        why: '♦10 and ♦K.',
        mark: 'DJ SJ DQ D7 D8 HJ D9 CJ DA',
      },
      {
        row: TRUMP,
        col: 'decl',
        q: 'How many of them are with the declarer? Trick 3 tells you.',
        answer: 2,
        hint: '♦7 was led, and your partner threw ♣Q.',
        why: 'Both. Your partner ran out of trumps in trick 3.',
        mark: 'D7 CQ',
      },
      {
        row: 3,
        col: 'out',
        q: 'Clubs have seven cards without the jack. How many are still out?',
        answer: 1,
        hint: 'Played: ♣Q, ♣8, ♣10, ♣7 and ♣9. You hold ♣K.',
        why: 'One, and it is ♣A.',
        mark: 'CQ C8 C10 C7 C9 CK',
      },
      {
        row: 3,
        col: 'decl',
        q: 'Where is ♣A? How many clubs does the declarer have?',
        answer: 1,
        hint: 'In trick 5 clubs were led and your partner threw ♠Q. That leaves the declarer and the skat.',
        why: 'Your partner has no clubs, and hardly anybody puts an ace into the skat. So it is over there.',
        mark: 'C8 SQ',
      },
      {
        row: 1,
        col: 'decl',
        q: 'The declarer has three cards. How many places are left for hearts and spades?',
        answer: 0,
        hint: 'Two trumps and one club are in already.',
        why: 'None. And that places ♥A as well: it is with your partner.',
      },
    ],
    done: '♦10, ♦K and ♣A. You two have 37 points and need 23 more.',
    ask: 'You lead. Which card?',
    answers: {
      DA: {
        best: true,
        text: 'The highest trump left. The declarer has to follow with ♦K or ♦10, and your partner puts ♥A on it: at least 26 points, 63 together. Defenders do not lead trumps, unless they hold the best one.',
      },
      CK: {
        fine: true,
        text: 'Only slower. ♣A takes it, and you get your points with ♦A one trick later. If you can end it now, end it now.',
      },
      HQ: {
        text: 'Your partner has only ♥A to follow with, and the declarer trumps it. 24 points go the wrong way, and with them the game.',
      },
    },
    otherwise: '',
  },
  {
    id: 'the-small-trump',
    title: 'One loser left',
    titleDe: 'Einen gibt er noch ab',
    intro: 'Spades are trumps. Right plays alone. Six tricks are over, and you two have 49 points.',
    game: 2,
    declarer: 2,
    hands: [
      'CA CK C8 SJ SA S7 H10 H9 H8 D7',
      'CJ C10 CQ C7 SK HQ DA DK D9 D8',
      'C9 S10 SQ S9 S8 HJ HA HK H7 DJ',
    ],
    skat: 'D10 DQ',
    tricks: [
      [1, 'DK SQ D7'],
      [2, 'DJ SJ SK'],
      [0, 'CA C7 C9'],
      [0, 'CK CQ S10'],
      [2, 'S8 SA CJ'],
      [1, 'HQ HK H10'],
    ],
    steps: [
      {
        row: TRUMP,
        col: 'out',
        q: 'How many trumps are still out?',
        answer: 2,
        hint: 'Eight have been played: two in tricks 1 and 4, six in tricks 2 and 5. You hold ♠7.',
        why: '♥J and ♠9.',
        mark: 'SQ DJ SJ SK S10 S8 SA CJ S7',
      },
      {
        row: 0,
        col: 'decl',
        q: 'How many diamonds does the declarer have?',
        answer: 0,
        hint: 'Look at trick 1. What was led, and what did Right play?',
        why: 'None. ♦K was led, and ♠Q came down.',
        mark: 'DK SQ',
      },
      {
        row: 3,
        col: 'decl',
        q: 'And clubs?',
        answer: 0,
        hint: 'Trick 3 went well. Look at trick 4.',
        why: 'None either. ♣K was led and trumped.',
        mark: 'CK S10',
      },
      {
        row: 1,
        col: 'out',
        q: 'How many hearts are still out?',
        answer: 2,
        hint: 'Seven without the jack. ♥Q, ♥K and ♥10 were played, ♥9 and ♥8 are yours.',
        why: '♥A and ♥7.',
        mark: 'HQ HK H10 H9 H8',
      },
      {
        row: 1,
        col: 'decl',
        q: 'The declarer has four cards, and they can only be trumps and hearts. How many are hearts?',
        answer: 2,
        hint: 'Two trumps and two hearts are missing, and four places have to be filled.',
        why: 'Both of them, and both trumps. Four cards, four places.',
      },
    ],
    done: '♥J, ♠9, ♥A and ♥7, for certain. You need 11 more points, and ♦A should be with your partner: hardly anybody puts an ace away.',
    ask: 'Only ♥7 can still lose. You lead. Which card?',
    answers: {
      S7: {
        best: true,
        text: 'It looks like help and gives nothing away. The declarer wins an empty trick and has to lead again. Sooner or later ♥7 comes, you take it, and your partner puts ♦A on it: 49 and 11 are 60. Enough.',
      },
      C8: {
        text: 'The declarer has no clubs and throws ♥7 on it, the only loser in the hand. Your partner’s ♣10 wins the trick: 59 points. One short.',
      },
      H9: {
        text: 'Your partner has to choose before the declarer plays. With ♦A on it ♥A takes everything, without it you get ♥7 and an empty trick. Either way you stay below 60.',
      },
      H8: {
        text: 'Your partner has to choose before the declarer plays. With ♦A on it ♥A takes everything, without it you get ♥7 and an empty trick. Either way you stay below 60.',
      },
    },
    otherwise: '',
  },
]

const puzzleTricks = (p: Pick<RebuildPuzzle, 'tricks'>): PlayedTrick[] =>
  p.tricks.map(([leader, cards]) => ({ leader, cards: parseCards(cards) }))

/** Everything the grid can show, counted from the cards. */
export function countGrid(p: RebuildPuzzle) {
  const gone = new Set(p.tricks.flatMap(([, cards]) => parseCards(cards)))
  const now = (s: Seat): Card[] =>
    sortHand(
      parseCards(p.hands[s]).filter((c) => !gone.has(c)),
      p.game,
    )
  const unseen = DECK.filter((c) => !gone.has(c) && !now(0).includes(c))
  const theirs = now(p.declarer)
  const of = (cards: readonly Card[], row: Lead): number =>
    cards.filter((c) => leadOf(c, p.game as Game) === row).length
  const rows: Lead[] = [TRUMP, ...([3, 2, 1, 0] as Suit[]).filter((s) => s !== p.game)]
  return {
    mine: now(0),
    theirs,
    rows,
    out: Object.fromEntries(rows.map((r) => [r, of(unseen, r)])) as Record<Lead, number>,
    decl: Object.fromEntries(rows.map((r) => [r, of(theirs, r)])) as Record<Lead, number>,
    unseen: unseen.length,
  }
}

const key = (row: Lead, col: 'out' | 'decl'): string => `${row}${col}`
const NUMBERS = [0, 1, 2, 3, 4, 5, 6, 7]

export const RebuildGrid = component(() => {
  const n = shallowRef(0)
  return () => {
    const p = PUZZLES[n.value]!
    return glossed(
      <div class="rb">
        <div class="seg" role="group" aria-label="Choose a position">
          {PUZZLES.map((x, i) => (
            <button
              type="button"
              key={x.id}
              aria-pressed={i === n.value}
              onClick={() => {
                n.value = i
              }}
            >
              {i + 1}
              <span class="rb-long">
                : <Both en={x.title} de={x.titleDe} side />
              </span>
            </button>
          ))}
        </div>
        <Rebuild key={p.id} p={p} />
      </div>,
    )
  }
})

const Rebuild = component(
  (props: { p: RebuildPuzzle }) => {
    const g = computed(() => countGrid(props.p))
    const k = shallowRef(0)
    /** Wrong numbers tried for the open question. */
    const tried = shallowRef<number[]>([])
    return () => {
      const { p } = props
      const step = p.steps[k.value]
      const last = k.value > 0 ? p.steps[k.value - 1]! : null
      const filled = new Set(p.steps.slice(0, k.value).map((s) => key(s.row, s.col)))
      const complete = !step
      const show = (row: Lead, col: 'out' | 'decl'): string =>
        complete || filled.has(key(row, col)) ? String(g.value[col][row]) : ''
      const answer = (x: number): void => {
        if (!step) return
        if (x === step.answer) {
          k.value = k.value + 1
          tried.value = []
        } else tried.value = [...tried.value, x]
      }
      return glossed(
        <div class="rb-in">
          <div class="table rb-table">
            <p>
              <b>
                {p.title}
                {p.title.endsWith('?') ? '' : '.'}
              </b>{' '}
              {rich(p.intro)}
            </p>
            <TrickSheet
              tricks={puzzleTricks(p)}
              declarer={p.declarer}
              mark={step?.mark ? parseCards(step.mark) : []}
            />
            <p class="xray-mine">
              <span>You still hold</span>{' '}
              <Tags
                cards={g.value.mine}
                mark={step?.mark ? parseCards(step.mark) : []}
                label="Your cards"
              />
            </p>
          </div>
          <div class="rb-work">
            <table class="rb-grid num">
              <thead>
                <tr>
                  <th scope="col">
                    <span class="vh">Suit</span>
                  </th>
                  <th scope="col">
                    <Both en="Still out" de="Noch draußen" />
                  </th>
                  <th scope="col">
                    <Label en="Declarer" />
                  </th>
                  <th scope="col">
                    <Both en="Partner, skat" de="Partner, Skat" />
                  </th>
                </tr>
              </thead>
              <tbody>
                {g.value.rows.map((r) => {
                  const both = show(r, 'out') !== '' && show(r, 'decl') !== ''
                  return (
                    <tr key={r}>
                      <th scope="row">
                        {r === TRUMP ? (
                          <>
                            <SuitIcon suit={p.game} /> <Label en="Trumps" />
                          </>
                        ) : (
                          <SuitName suit={r as Suit} />
                        )}
                      </th>
                      {(['out', 'decl'] as const).map((c) => (
                        <td
                          key={c}
                          class={step && step.row === r && step.col === c ? 'open' : undefined}
                        >
                          {step && step.row === r && step.col === c ? '?' : show(r, c)}
                        </td>
                      ))}
                      <td class="rest">{both ? g.value.out[r] - g.value.decl[r] : ''}</td>
                    </tr>
                  )
                })}
              </tbody>
              <tfoot>
                <tr>
                  <th scope="row">
                    <Both en="Cards" de="Karten" />
                  </th>
                  <td>{g.value.unseen}</td>
                  <td>{g.value.theirs.length}</td>
                  <td>{g.value.unseen - g.value.theirs.length}</td>
                </tr>
              </tfoot>
            </table>
            <div aria-live="polite" class="rb-talk">
              {last && tried.value.length === 0 && (
                <p class="fb">
                  <b>Yes.</b> {rich(last.why)}
                </p>
              )}
              {step ? (
                <>
                  <p class="q">{rich(step.q)}</p>
                  {tried.value.length > 0 && (
                    <p class="fb">
                      <b class="no">Not {tried.value.at(-1)}.</b> {rich(step.hint)}
                    </p>
                  )}
                </>
              ) : (
                <>
                  <p class="fb">{rich(p.done)}</p>
                  <Hand
                    cards={g.value.theirs}
                    size="clamp(46px, 14vw, 62px)"
                    align="left"
                    label="The declarer holds"
                  />
                </>
              )}
            </div>
            {step && (
              <div class="rb-keys" role="group" aria-label="Your number">
                {NUMBERS.map((x) => (
                  <button
                    type="button"
                    key={x}
                    class="num"
                    disabled={tried.value.includes(x)}
                    onClick={() => answer(x)}
                  >
                    {x}
                  </button>
                ))}
              </div>
            )}
          </div>
          {complete && (
            <div class="rb-ask">
              <PickCard
                prompt={rich(p.ask)}
                hand={cardsCode(g.value.mine)}
                answers={p.answers}
                otherwise={p.otherwise}
              />
            </div>
          )}
        </div>,
      )
    }
  },
  ['p'],
)
