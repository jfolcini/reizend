/** What the table expects: every branch by role and place in the trick, each with one hand. Look it up or test yourself. */
import { shallowRef } from 'vue'

import handcount from '../../../data/lab/handcount.json' with { type: 'json' }
import lab from '../../../data/lab/sayings.json' with { type: 'json' }
import { saying } from '../../content/sayings.ts'
import {
  type Card,
  type Game,
  GRAND,
  NULL,
  parseCards,
  type Suit,
  sortHand,
  whyIllegal,
} from '../../engine/index.ts'
import { Both, Label, SuitName } from '../both.tsx'
import { Hand } from '../cards.tsx'
import { component } from '../component.ts'
import { glossed } from '../gloss.tsx'
import { rich } from '../rich.tsx'
import { SpeakButton } from '../speak.tsx'
import { Tags } from './TrickSheet.tsx'

export type Role = 'alone' | 'defend'
export type Moment = 'before' | 'lead' | 'middle' | 'last' | 'first' | 'later' | 'second' | 'fourth'

export const MOMENTS: Record<Role, { id: Moment; label: string; de: string }[]> = {
  alone: [
    { id: 'before', label: 'Before the game', de: 'Vor dem Spiel' },
    { id: 'lead', label: 'I lead', de: 'Ich spiele aus' },
    { id: 'middle', label: 'I play second', de: 'Ich sitze in der Mitte' },
    { id: 'last', label: 'I play last', de: 'Ich sitze hinten' },
  ],
  defend: [
    { id: 'first', label: 'The first lead', de: 'Das erste Ausspiel' },
    { id: 'later', label: 'I lead later', de: 'Später ausspielen' },
    { id: 'second', label: 'I play second', de: 'Ich sitze in der Mitte' },
    { id: 'fourth', label: 'I play last', de: 'Ich sitze hinten' },
  ],
}

export interface Entry {
  id: string
  role: Role
  at: Moment
  /** The situation. */
  when: string
  game: Game
  hand: string
  /** Every card that does what `play` says. With hidden answers all of them count as right. */
  pick?: string
  /** Cards on the table, in the order played. */
  table?: string
  /** The advice in a few words. */
  play: string
  why: string
  /** Regulars do not agree on this one. */
  differ?: boolean
  /** What our simulation says. */
  note?: string
  say?: string
}

const test = (id: string) =>
  lab.tests.find((t) => t.id === id)!.played as { diff: number; n: number }
/** Games out of 100, without the sign. */
const games = (x: number): number => Math.abs(Math.round(x * 100))
const count = (points: number): number => games(handcount.suit.find((r) => r.count === points)!.win)

export const BOOK: readonly Entry[] = [
  // ------------------------------------------------------------------ alone, before the first card
  {
    id: 'bid',
    role: 'alone',
    at: 'before',
    when: 'Eight and a half or more in the club count',
    game: 3,
    hand: 'CJ CA C10 CQ C9 C7 S10 SK H9 D8',
    play: 'Bid up to the value of your game, not one number further.',
    why: 'This hand counts ten. Clubs with one are worth 24, so 24 is the last number you say *ja* to.',
    note: `Hands with exactly 8½ won ${count(8.5)} of 100, with 9 it was ${count(9)}.`,
  },
  {
    id: 'two-bidders',
    role: 'alone',
    at: 'before',
    when: 'Both others are bidding too',
    game: 3,
    hand: 'SJ CA CK C9 C8 C7 DA D9 S10 H8',
    play: 'Give up one number sooner than you planned.',
    why: 'It counts eight and a half, and clubs without one are worth 24. Stop at 23: the trumps will probably split badly, and somebody may trump your ace.',
    say: 'keine-drei-spiele',
  },
  {
    id: 'discard',
    role: 'alone',
    at: 'before',
    when: 'Two of twelve cards have to go',
    game: 1,
    hand: 'CJ HJ HA HK H9 H7 SA SQ S9 S8 D10 D8',
    pick: 'D10 D8',
    play: 'A badly guarded ten, or a short suit without its ace.',
    why: 'Here it is both: ♦10 is safe, and you have no diamonds any more. Never a trump, hardly ever an ace.',
    note: `The ten in the skat won ${games(test('ten').diff)} games in 100 more than the ten kept in the hand.`,
    say: 'soldat',
  },
  // ------------------------------------------------------------------ alone, on lead
  {
    id: 'top',
    role: 'alone',
    at: 'lead',
    when: 'You hold ♣J and ♠J',
    game: 1,
    hand: 'CJ SJ HA HK H9 H8 H7 SA C9 D8',
    pick: 'CJ SJ',
    play: 'Trumps, from the top.',
    why: 'Each of yours pulls two of theirs, and ♣J and ♠J do it equally well. When they have none left, nobody can trump ♠A.',
    note: `Trump first won ${games(test('draw-trumps').diff)} games in 100 more than an ace first.`,
    say: 'trumpf-seele',
  },
  {
    id: 'below',
    role: 'alone',
    at: 'lead',
    when: 'The jacks are with the others',
    game: 3,
    hand: 'CA C10 CK C9 C8 C7 HA H8 SA S8',
    pick: 'C9 C8 C7',
    play: 'A small trump.',
    why: 'The jacks have to come out, and they should fall on nothing. ♣A and ♣10 wait until they are gone.',
  },
  {
    id: 'villages',
    role: 'alone',
    at: 'lead',
    when: 'Weak trumps, two or three aces',
    game: 2,
    hand: 'DJ SA SQ S8 S7 HA H10 CA C9 D8',
    pick: 'HA',
    play: 'Aces first, and the one with its ten before the others.',
    why: 'You cannot win the fight for the trumps. ♥A goes round most easily while everybody still has hearts, and ♥10 comes right behind it.',
    differ: true,
    note: 'With two or three aces, trumps first or aces first made no measurable difference on average. In this hand ♥A beat a small trump, and ♣A was worse than both.',
    say: 'doerfer',
  },
  {
    id: 'king-ten',
    role: 'alone',
    at: 'lead',
    when: 'Trumps are drawn, you have 40, and you hold ♠K and ♠10 without the ace',
    game: 1,
    hand: 'H9 H8 SK S10 D7',
    pick: 'SK',
    play: 'The king.',
    why: 'It drives out ♠A for four points, and then ♠10 is the highest spade.',
  },
  {
    id: 'develop',
    role: 'alone',
    at: 'lead',
    when: 'Trumps are drawn, you have 30, and your ♠10 has neither ace nor king beside it',
    game: 1,
    hand: 'HA H9 H8 S10 S7',
    pick: 'S7',
    play: 'A small card of that suit.',
    why: 'Let the high spades fall on ♠7. You still have trumps to come back, and the ten is worth more later.',
  },
  {
    id: 'enough',
    role: 'alone',
    at: 'lead',
    when: 'You have 47, and ♥J is the last trump out',
    game: 1,
    hand: 'CJ SA D9',
    pick: 'CJ',
    play: 'First the last trump, then the ace.',
    why: '♣J catches ♥J, and nobody can trump ♠A any more: 51, then 62. No need to be clever.',
    say: 'gewonnen-verloren',
  },
  // ------------------------------------------------------------------ alone, second to play
  {
    id: 'high-enough',
    role: 'alone',
    at: 'middle',
    when: 'A fat card is led, and you have none of the suit',
    game: 2,
    hand: 'CJ HJ S10 SK SQ S8 HA H9 C8 C7',
    pick: 'S10 SK SQ',
    table: 'DA',
    play: 'Trump it high enough, but not with a jack.',
    why: 'Somebody still plays after you and may go over a small one. ♠10, ♠K and ♠Q are equally high here: only ♠J, ♦J and ♠A beat them. The ten brings the most home if it holds. You need the jacks to pull trumps.',
  },
  {
    id: 'middle-king',
    role: 'alone',
    at: 'middle',
    when: 'You hold ace and king, the ten is out',
    game: 1,
    hand: 'CJ SJ HA H10 H9 H8 SA SK C10 C8',
    pick: 'SA SK',
    table: 'S9',
    play: '♠A is safe, ♠K is a gamble for the ten.',
    why: 'In last seat the king would be free. Here ♠10 may sit behind you. Ask yourself whether you need it.',
    differ: true,
    note: 'The king was ahead by two or three games in 100.',
  },
  // ------------------------------------------------------------------ alone, last to play
  {
    id: 'fulls-home',
    role: 'alone',
    at: 'last',
    when: 'You have none of the suit, and the trick is fat',
    game: 1,
    hand: 'CJ DJ HA H10 H9 H8 SA SQ C9 C8',
    pick: 'HA H10',
    table: 'DA DK',
    play: 'Trump with the ace or the ten.',
    why: 'Nobody plays after you. Fifteen points on the table, and your own full comes home with them.',
    say: 'einen-mitnehmen',
  },
  {
    id: 'thin',
    role: 'alone',
    at: 'last',
    when: 'You have none of the suit, and the trick is empty',
    game: 1,
    hand: 'CJ SJ HA H10 H9 H8 SA SK S8 C8',
    pick: 'C8 S8',
    table: 'D8 D9',
    play: 'Throw a loser on it.',
    why: 'The trick is worth nothing, and the loser would have cost you a fat one later. ♣8 is a little better than ♠8: after it you have no clubs and can trump them.',
  },
  {
    id: 'finesse',
    role: 'alone',
    at: 'last',
    when: 'You hold ace and king, the ten is out',
    game: 1,
    hand: 'CJ SJ HA H10 H9 H8 SA SK C10 C8',
    pick: 'SK',
    table: 'S9 S7',
    play: 'Take it with the king.',
    why: 'It is enough, nobody plays after you, and ♠A waits for the ten.',
  },
  // ------------------------------------------------------------------ defending, first lead
  {
    id: 'long',
    role: 'defend',
    at: 'first',
    when: 'The declarer plays next',
    game: 1,
    hand: 'DJ H8 SK SQ S9 S8 C10 C7 DA D9',
    pick: 'SK SQ S9 S8',
    play: 'Your long suit.',
    why: 'The declarer is probably short in it and has to decide before your partner plays. Beating ♠K costs a full or a trump.',
    note: `Long or short made no measurable difference in ${test('suit-length').n.toLocaleString('en-US')} deals, and which spade you take makes none here. The suit is what your partner expects.`,
    say: 'freunde-kurz',
  },
  {
    id: 'short',
    role: 'defend',
    at: 'first',
    when: 'Your partner plays next',
    game: 1,
    hand: 'H9 H7 SQ S9 S8 C8 DA DK D9 D7',
    pick: 'C8',
    play: 'Your short suit, best a single card.',
    why: 'Your partner may have ♣A and brings clubs back. Then you trump.',
    note: 'The seat made no measurable difference. The kind of card did: a single card and an ace were the best openings.',
    say: 'kurzer-weg',
  },
  {
    id: 'under-ace',
    role: 'defend',
    at: 'first',
    when: 'The ace of your long suit is yours',
    game: 3,
    hand: 'C9 C8 DA DQ D9 D7 SK SQ HK H8',
    pick: 'SK SQ HK H8',
    play: 'No small card under your own ace. Take another side suit.',
    why: 'On ♦7 the declarer wins the round cheaply and trumps ♦A in the next one. Only with five or more of the suit can it be right, see level 5.',
    note: 'The costliest habit of all in our deals.',
  },
  {
    id: 'grand',
    role: 'defend',
    at: 'first',
    when: 'The declarer plays a Grand',
    game: GRAND,
    hand: 'SA S10 S8 HK HQ C9 C7 D10 D9 D8',
    pick: 'SA',
    play: 'An ace, best one with its ten.',
    why: 'Later the declarer runs a long suit, and you do not get in any more.',
    note: 'On average the ace was neither better nor worse than the best other card.',
    say: 'grand-aesse',
  },
  {
    id: 'null',
    role: 'defend',
    at: 'first',
    when: 'The declarer plays Null',
    game: NULL,
    hand: 'CK CQ C9 SA SJ S9 HK H10 H8 D8',
    pick: 'D8',
    play: 'A single card, otherwise the smallest of your shortest suit. Not a seven, though: it waits.',
    why: 'Once you are out of diamonds, your partner can attack there and you cannot get in the way.',
  },
  // ------------------------------------------------------------------ defending, on lead later
  {
    id: 'back',
    role: 'defend',
    at: 'later',
    when: 'Your partner opened clubs, you won, and you have no better idea',
    game: 1,
    hand: 'H9 H8 CQ C7 SK S9 S8 DQ D9',
    pick: 'CQ C7',
    play: 'Bring your partner’s suit back.',
    why: 'There was a reason for the first club. A new suit helps somebody, and you do not know whom.',
  },
  {
    id: 'partner-void',
    role: 'defend',
    at: 'later',
    when: 'Your partner has no clubs, you do, and the declarer plays next',
    game: 1,
    hand: 'H8 CQ C8 SK S9 DQ D8',
    pick: 'CQ C8',
    play: 'Clubs again.',
    why: 'The declarer has to decide first. Then your partner trumps it or puts a full on it.',
  },
  {
    id: 'third-suit',
    role: 'defend',
    at: 'later',
    when: 'On a diamond the declarer threw a club',
    game: 1,
    hand: 'H8 CQ SQ S9 S7 D10 D9 D7',
    pick: 'CQ D9 D7',
    play: 'Your partner expects you to leave the third suit alone. Here that is spades, so lead the club or a small diamond.',
    why: 'No diamonds, clubs to spare: what the declarer wants to keep should be in spades.',
    note: 'No measurable effect. It is a habit your partner counts on, not a law.',
  },
  {
    id: 'dead',
    role: 'defend',
    at: 'later',
    when: '♠A and ♠10 are gone, ♠K is the highest spade',
    game: 1,
    hand: 'H9 H8 CA C10 C7 SK D7',
    pick: 'CA C10',
    play: 'Leave the suit. An ace that can still win comes first.',
    why: 'Little is left in spades, and the declarer trumps ♠K or throws a loser on it. Clubs are alive, and ♣10 is as high as ♣A here.',
    note: `Going on with such a suit did ${games(test('leave-suit').diff)} games in 100 worse. That is a hint, not a proof.`,
    say: 'ass-und-zehn',
  },
  {
    id: 'only-trumps',
    role: 'defend',
    at: 'later',
    when: 'The declarer has nothing but trumps left',
    game: 2,
    hand: 'CJ S10 S7 CK CQ HK',
    pick: 'CK CQ HK',
    play: 'Any side suit, no trump.',
    why: 'It has to be trumped, and the next lead comes from over there, into your ♣J and ♠10.',
  },
  {
    id: 'best-trump',
    role: 'defend',
    at: 'later',
    when: 'You hold the best trump, and only the declarer has others',
    game: 0,
    hand: 'DA CK HQ',
    pick: 'DA',
    play: 'Lead it.',
    why: 'The exception to the rule that defenders do not lead trumps. The declarer has to follow, and your partner puts a full on it.',
  },
  // ------------------------------------------------------------------ defending, second to play
  {
    id: 'second-high',
    role: 'defend',
    at: 'second',
    when: 'The declarer leads something small',
    game: 1,
    hand: 'DJ H8 SK S8 C10 CQ C7 DQ D9 D8',
    pick: 'SK',
    table: 'S9',
    play: 'Go high, if you can take it.',
    why: 'The declarer has played already. The trick is yours, and your partner can put a full on it.',
    say: 'zweiter-mann',
  },
  {
    id: 'partner-takes',
    role: 'defend',
    at: 'second',
    when: 'The declarer leads, and you have neither spades nor trumps',
    game: 1,
    hand: 'CA C10 C9 C8 C7 D10 DQ D9 D8 D7',
    pick: 'CA C10 D10',
    table: 'S8',
    play: 'Put a full on it before your partner takes it.',
    why: 'Five spades and every trump beat ♠8, so your partner probably can. From ace and ten most people give the ace: the ten is then the best club.',
  },
  {
    id: 'not-yet',
    role: 'defend',
    at: 'second',
    when: 'Your partner leads, the declarer still has to play',
    game: 1,
    hand: 'SA S10 SQ S8 S7 D10 DQ D9 D8 D7',
    pick: 'S8 S7 D9 D8 D7',
    table: 'CQ',
    play: 'No full yet. Give a card without points.',
    why: '♣Q can be beaten or trumped, and your ten would go with it.',
  },
  {
    id: 'lift',
    role: 'defend',
    at: 'second',
    when: 'Your partner’s card can be beaten, yours only by a trump',
    game: 1,
    hand: 'H8 H7 SA S9 CK CQ C7 DK D9 D8',
    pick: 'SA',
    table: 'SK',
    play: 'Go over your partner.',
    why: 'Behind you ♠10 would take the king. With ♠A on top it takes a trump.',
  },
  {
    id: 'trump-in',
    role: 'defend',
    at: 'second',
    when: 'The declarer leads a full of a suit you do not have',
    game: 1,
    hand: 'H9 H8 CA CK C9 D10 DQ D9 D8 D7',
    pick: 'H9 H8',
    table: 'S10',
    play: 'Trump it.',
    why: 'The declarer has played already, so the ten is yours, and your partner can put another full on it.',
    note: 'Trumping won 24 games out of 100 more. On a king or a queen it made no difference.',
  },
  {
    id: 'keep-jack',
    role: 'defend',
    at: 'second',
    when: 'The declarer leads something small, and only your jack could take it',
    game: 1,
    hand: 'SJ CK CQ C9 C8 C7 DK D9 D8 D7',
    pick: 'CK CQ C9 C8 C7 DK D9 D8 D7',
    table: 'S7',
    play: 'Keep the jack and throw something away.',
    why: 'There is nothing in the trick, and your partner still plays. The fat ones come later.',
    note: 'Spending the jack cost 20 games out of 100.',
  },
  // ------------------------------------------------------------------ defending, last to play
  {
    id: 'smear',
    role: 'defend',
    at: 'fourth',
    when: 'Your partner is winning the trick',
    game: 1,
    hand: 'S10 CA CK C9 C8 DK DQ D9 D8 D7',
    pick: 'S10',
    table: 'DJ SJ',
    play: 'Put a full on it, the bare ten first.',
    why: '♠10 on its own falls to the first ♠A. ♣A may still win a trick by itself. A ten whose ace has been played is another matter: it is a winner now, so keep it if it can still win a trick.',
    say: 'gut-schmiert',
  },
  {
    id: 'take',
    role: 'defend',
    at: 'fourth',
    when: 'The declarer is winning, and you can take it',
    game: 1,
    hand: 'DJ H8 CA CK C8 S9 S7 DK D10 D7',
    pick: 'CA CK',
    table: 'CQ C7',
    play: 'Take it. Many players use the ace.',
    why: 'Eleven points are home before anybody can trump them. ♣K wins as well and keeps ♣A for ♣10, unless ♣A gets trumped by then.',
    differ: true,
    note: 'The king did better in this hand.',
  },
  {
    id: 'lost',
    role: 'defend',
    at: 'fourth',
    when: 'The declarer is winning, and you cannot beat it',
    game: 1,
    hand: 'DJ H8 SK SQ S8 CA C9 C7 D10 D7',
    pick: 'S8',
    table: 'SA S7',
    play: 'The smallest card, no points.',
    why: '♠K would cost four points. It would also tell the whole table that it was your last spade.',
  },
  {
    id: 'throw',
    role: 'defend',
    at: 'fourth',
    when: 'You cannot follow, and the trick is lost',
    game: 1,
    hand: 'S7 CA C10 CQ C9 C8 DK DQ D9 D8',
    pick: 'S7',
    table: 'CJ H7',
    play: 'Throw the last card of a suit.',
    why: 'Without ♠7 you are free the next time spades are led, and can put a full on your partner’s trick.',
  },
]

const NAMES: Record<Role, string> = { alone: 'I play alone', defend: 'I defend' }
const NAMES_DE: Record<Role, string> = {
  alone: 'Ich spiele allein',
  defend: 'Ich bin Gegenspieler',
}

export const Playbook = component(() => {
  const role = shallowRef<Role | 'all'>('defend')
  const at = shallowRef<Moment>('first')
  const hide = shallowRef(false)
  const top = shallowRef<HTMLDivElement | null>(null)
  return () => {
    const choose = (r: Role | 'all'): void => {
      role.value = r
      if (r !== 'all') at.value = MOMENTS[r][r === 'alone' ? 1 : 0]!.id
    }
    const groups = (role.value === 'all' ? (['alone', 'defend'] as const) : [role.value]).flatMap(
      (r) =>
        MOMENTS[r]
          .filter((m) => role.value === 'all' || m.id === at.value)
          .map((m) => ({ role: r, ...m })),
    )
    return glossed(
      <div class="pb" ref={top}>
        <div class="pb-bar">
          <div class="seg" role="group" aria-label="Your role">
            {(['alone', 'defend'] as const).map((r) => (
              <button
                type="button"
                key={r}
                aria-pressed={role.value === r}
                onClick={() => choose(r)}
              >
                <Both en={NAMES[r]} de={NAMES_DE[r]} />
              </button>
            ))}
            <button type="button" aria-pressed={role.value === 'all'} onClick={() => choose('all')}>
              <Both en={`All ${BOOK.length}`} de="Alle" />
            </button>
          </div>
          {role.value !== 'all' && (
            <div class="seg" role="group" aria-label="Your place in the trick">
              {MOMENTS[role.value].map((m) => (
                <button
                  type="button"
                  key={m.id}
                  aria-pressed={at.value === m.id}
                  onClick={() => {
                    at.value = m.id
                  }}
                >
                  <Both en={m.label} de={m.de} />
                </button>
              ))}
            </div>
          )}
          <label class="gs-toggle">
            <input
              type="checkbox"
              checked={hide.value}
              onChange={(e) => {
                hide.value = (e.currentTarget as HTMLInputElement).checked
              }}
            />{' '}
            hide the answers, I want to choose myself
          </label>
        </div>
        {groups.map((g) => (
          <section
            key={`${g.role}-${g.id}`}
            class="pb-group"
            aria-label={`${NAMES[g.role]}: ${g.label}`}
          >
            {role.value === 'all' && (
              <h3>
                {NAMES[g.role]}. {g.label}
              </h3>
            )}
            <ul>
              {BOOK.filter((e) => e.role === g.role && e.at === g.id).map((e) => (
                <Row key={`${e.id}${hide.value}`} e={e} hide={hide.value} />
              ))}
            </ul>
          </section>
        ))}
        {role.value === 'all' && (
          <p class="pb-back">
            <button
              type="button"
              class="btn"
              onClick={() => {
                top.value?.scrollIntoView({ block: 'start' })
                top.value?.querySelector('button')?.focus({ preventScroll: true })
              }}
            >
              Back to the choice
            </button>
          </p>
        )}
      </div>,
    )
  }
})

const Trump = ({ game }: { game: Game }) =>
  game === GRAND ? <>Grand</> : game === NULL ? <>Null</> : <SuitName suit={game as Suit} side />

/** What the table expects, why, and what the simulation or a saying adds. */
function Advice({
  e,
  right,
}: {
  e: Entry /** Was it the card that was tapped? Null if nobody was asked. */
  right: boolean | null
}) {
  const s = e.say ? saying(e.say) : null
  return (
    <>
      <p class="pb-play">
        {right !== null && (
          <b class={right ? 'yes' : 'no'}>
            <Label en={right ? 'Yes.' : 'Not quite.'} side />{' '}
          </b>
        )}
        {rich(e.play)}
      </p>
      <p class="pb-why">{rich(e.why)}</p>
      {(e.differ === true || e.note !== undefined) && (
        <p class="pb-note">
          {e.differ && <b>Tables differ. </b>}
          {e.note && <>Simulation: {rich(e.note)}</>}
        </p>
      )}
      {s && (
        <p class="pb-say">
          <SpeakButton text={s.de} />
          <span>
            <q lang="de">{s.de}</q> <small>{s.en}</small>
          </span>
        </p>
      )}
    </>
  )
}

const Row = component(
  (props: { e: Entry; hide: boolean }) => {
    const tapped = shallowRef<Card | null>(null)
    /** Advice without a card to tap, such as how far to bid, is only covered. */
    const shown = shallowRef(false)
    return () => {
      const { e, hide } = props
      const hand = sortHand(parseCards(e.hand), e.game)
      const table = e.table ? parseCards(e.table) : []
      const picks = e.pick ? parseCards(e.pick) : []
      const asking = hide && picks.length > 0
      const covered = hide && picks.length === 0 && !shown.value
      /** A card that may not be played is no answer. The question stays open. */
      const illegal = tapped.value === null ? null : whyIllegal(tapped.value, hand, table, e.game)
      const chosen = illegal ? null : tapped.value
      const open = !covered && (!asking || chosen !== null)
      const right = chosen !== null && picks.includes(chosen)
      // Ten cards in one row leave a thumb too little of each, so a hand to choose from lies in two.
      const half = Math.ceil(hand.length / 2)
      const rows = asking && hand.length > 7 ? [hand.slice(0, half), hand.slice(half)] : [hand]
      return glossed(
        <li class="pb-row">
          <p class="pb-when">{rich(e.when)}</p>
          <p class="pb-trump">
            <span>
              {e.game < 4 && 'Trump: '}
              <Trump game={e.game} />
            </span>
            {table.length > 0 && (
              <span class="pb-on">
                on the table <Tags cards={table} label="On the table" />
              </span>
            )}
          </p>
          {rows.map((cards, k) => (
            <Hand
              key={k}
              cards={cards}
              size="clamp(50px, 14.5vw, 58px)"
              align="left"
              picked={open ? picks : []}
              dim={asking && chosen !== null && !right ? [chosen] : []}
              onPick={
                asking && chosen === null
                  ? (next) => {
                      tapped.value = next
                    }
                  : undefined
              }
              {...(rows.length > 1
                ? { label: k === 0 ? 'your cards, first row' : 'your cards, second row' }
                : {})}
            />
          ))}
          <div aria-live="polite">
            {open && <Advice e={e} right={asking ? right : null} />}
            {covered && (
              <button
                type="button"
                class="btn"
                onClick={() => {
                  shown.value = true
                }}
              >
                What would you do? Show it
              </button>
            )}
            {!open && !covered && (
              <p class="cap">
                {illegal ? (
                  <>
                    <b class="no">Not allowed.</b> {illegal}
                  </>
                ) : e.id === 'discard' ? (
                  'Tap one of the two you would put away.'
                ) : (
                  'Tap the card you would play.'
                )}
              </p>
            )}
          </div>
        </li>,
      )
    }
  },
  ['e', 'hide'],
)
