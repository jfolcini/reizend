import type { ComponentChildren } from 'preact'

import handcount from '../../data/lab/handcount.json' with { type: 'json' }
import sayingsLab from '../../data/lab/sayings.json' with { type: 'json' }
import seats from '../../data/lab/seats.json' with { type: 'json' }
import worth from '../../data/lab/worth.json' with { type: 'json' }
import { FORTY_FIVE } from '../content/games/pik.ts'
import { saying } from '../content/sayings.ts'
import { parseCards, per100, SPADES } from '../engine/index.ts'
import { Both } from '../ui/both.tsx'
import { Hand } from '../ui/cards.tsx'
import { GameStepper } from '../ui/GameStepper.tsx'
import { glossed } from '../ui/gloss.tsx'
import { rich } from '../ui/rich.tsx'
import { SpeakButton } from '../ui/speak.tsx'
import { type DiscardHand, DiscardTable } from '../ui/widgets/DiscardTable.tsx'
import { CountedHand, HandJudge, type JudgeHand } from '../ui/widgets/HandJudge.tsx'
import { CountChart, cellGames, countGames, TrumpsAces } from '../ui/widgets/LabHands.tsx'
import { type LookHand, LookOrLeave } from '../ui/widgets/LookOrLeave.tsx'
import { type Preset, SkatOdds } from '../ui/widgets/SkatOdds.tsx'
import { Fold, Keep, Lesson, Mat, type Question, Quiz, Say, Section, Table, Think } from './kit.tsx'

export const page = {
  title: 'Skat level 3: your hand and the skat',
  description:
    'Third of eight Skat lessons in English. Judge a hand the way club players count it, see what two unknown cards can do for you, and practice which two of twelve cards to put away. With win rates from thousands of simulated games, an annotated game and a quiz. Green page with drawn playing cards.',
}

/**
 * The hands at the top of the page. `won` = games won out of 100, played out by the lab's three players with random
 * skats, 460 to 540 games each (the last one with open cards, 400 deals).
 */
export const HANDS: (JudgeHand & { won: number })[] = [
  {
    cards: 'HJ SA SQ CK CQ C7 HK H9 D10 D8',
    game: 3,
    forehand: false,
    play: false,
    won: 21,
    verdict:
      'An ace, a ten, kings and queens: 37 card points in ten cards, and no game. There is no suit with more than four trumps. It won 21 of 100.',
  },
  {
    cards: 'DJ C10 CK CQ C9 C8 C7 SA S10 H7',
    game: 3,
    forehand: false,
    play: true,
    won: 99,
    verdict:
      'One jack, the lowest, and still one of the best hands you will see this month. Seven trumps leave four for two opponents. It won 99 of 100.',
  },
  {
    cards: 'CJ SJ HJ DK D8 S9 S7 HQ H8 C9',
    game: 2,
    forehand: false,
    play: false,
    won: 63,
    verdict:
      'Three top jacks look like a gift, but five trumps and nothing outside is thin. It won 63 of 100, and since a loss counts double you need 67. Careful people pass, brave ones look at the skat.',
  },
  {
    cards: 'CJ SA SK S9 S7 HA H8 CA C9 D8',
    game: 2,
    forehand: true,
    play: true,
    won: 86,
    verdict:
      'Only five trumps, but two aces outside. Aces make up for length: each one is a trick that needs no help. It won 86 of 100.',
  },
  {
    cards: 'CJ SJ HJ SA S10 SK S9 HA H10 DA',
    game: 2,
    forehand: true,
    play: true,
    won: 100,
    verdict: 'There is a name for this one further down. Your grandmother would win it.',
  },
]

/** Exactly on the mark of the club count. */
export const MARK = 'CJ DJ SA SQ S7 CA CQ H10 H8 D8'

/** Two suits to choose from; `won` = games out of 100 with diamonds and with clubs as trumps, 120 to 540 games each. */
export const SUITS: (Question & { won: [number, number] })[] = [
  {
    q: 'Diamonds with ace and ten, or clubs?',
    cards: 'CJ HJ CK CQ C9 C8 C7 DA D10 D8',
    options: ['♦ diamonds: ace and ten are trumps', '♣ clubs'],
    answer: 1,
    won: [62, 99],
    why: 'Seven trumps against five. ♦A and ♦10 are not lost, they win their tricks as side cards.',
  },
  {
    q: 'Three clubs, three diamonds: five trumps either way. Which suit?',
    cards: 'CJ DJ CK C9 C8 SA HK DA D10 DK',
    options: ['♣ clubs: king, nine, eight', '♦ diamonds: ace, ten, king'],
    answer: 0,
    won: [79, 91],
    why: 'Outside the trump suit ♦A, ♦10 and ♦K are tricks of their own. Inside it they are three more trumps, and small trumps do that job just as well.',
  },
]

/**
 * Two equally long suits, one with the ace (a third of them with the ten too), the other with neither: how many more
 * games in a hundred the poorer one wins as trumps. Played out by the lab's three players, both suits on the same deal.
 */
export const TWO_SUITS = { hands: 700, gain: 14, se: 2 }

/** Eight points by the club count: which cards in the skat would help? */
export const ODDS_HAND = 'CJ S10 SQ S9 S8 C10 HK DK DQ D7'
export const PRESETS: Preset[] = [
  { label: 'Trumps and aces', de: 'Trümpfe und Asse', cards: 'SJ HJ DJ SA SK S7 CA HA DA' },
  { label: 'Only an ace', de: 'Nur ein Ass', cards: 'CA HA DA' },
  { label: 'Only ♠A', de: 'Nur das Pik-Ass', cards: 'SA' },
]
/** Wins out of 100 with none, one or two of the nine useful cards in the skat, from `ODDS_GAMES` played deals. */
export const ODDS_WINS = [9, 51, 82]
export const ODDS_GAMES = 900

/**
 * Picking up against a hand game by club count, `perCount` random hands each, played out both ways: wins out of 100
 * and average score per game, always [pick up, hand]. Matadors and doubled losses included, no other extras.
 */
export const HAND_OR_SKAT = {
  hands: 2250,
  perCount: 250,
  rows: [
    { count: 8.5, wins: [60, 44], average: [-8.1, -29.9] },
    { count: 9, wins: [75, 63], average: [5.0, -5.3] },
    { count: 9.5, wins: [80, 68], average: [10.7, 1.2] },
    { count: 10, wins: [90, 79], average: [20.3, 16.5] },
    { count: 10.5, wins: [92, 88], average: [22.9, 26.2] },
    { count: 11, wins: [98, 95], average: [29.1, 35.9] },
    { count: 11.5, wins: [98, 96], average: [32.0, 37.7] },
    { count: 12, wins: [99, 98], average: [37.4, 46.3] },
    { count: 12.5, wins: [100, 99], average: [47.6, 56.8] },
  ],
} as const

/** Win rates of the two ways, at least `LOOK_GAMES` games each, played out by the lab's three players. */
export const LOOK_GAMES = 300
export const LOOK: LookHand[] = [
  {
    cards: 'CJ HJ SK S9 S8 S7 CA C8 H10 D10',
    game: 2,
    pickup: 0.91,
    hand: 0.727,
    why: 'Six trumps and an ace, but two lonely tens want to be put away, and the skat is the only place for them. The extra step does not pay for eighteen lost games in a hundred.',
  },
  {
    cards: 'DJ C10 CK CQ C9 C8 C7 SA S10 H7',
    game: 3,
    pickup: 0.988,
    hand: 0.988,
    why: 'There is one loser outside and nothing to repair. The skat can hardly improve this hand, so you take the extra step: sixty instead of forty-eight.',
  },
]

const ACE_AWAY =
  'It wins all the same, because seven trumps win almost everything. But an ace is a trick, and you have just put one away.'
/** Won out of 100, every pair played out by the lab's three players on the same 200 deals (random hands around it). */
export const DISCARDS: DiscardHand[] = [
  {
    id: 'two-tens',
    title: 'Two tens and one ace',
    seat: 'rearhand',
    cards: 'SJ HJ S10 SQ S8 S7 CA C9 H10 H9 H7 D10',
    games: [2],
    played: {
      2: 'H10 D10 90, C9 D10 82, H9 D10 80, H7 D10 80, C9 H10 76, H10 H9 76, H10 H7 76, CA D10 71, C9 H9 64, C9 H7 64, CA H10 63, H9 H7 57, CA C9 56',
    },
    deals: 200,
    notes: {
      'H10 D10':
        'Twenty points are safe before the first card is played, a third of what you need.',
      'C9 D10':
        '♦10 is right, and ♣9 was a loser. But ♥10 is still out in the rain: its ace is not with you.',
      'H9 H7':
        'Tidy, but both tens stay behind without their aces. The others will come and get them.',
      'CA D10': 'The ten, yes. But ♣A would have won a trick and brought two of their clubs along.',
    },
    point:
      'A ten needs its ace beside it, or at least the king and some company. Without them it belongs in the skat.',
  },
  {
    id: 'twenty-one',
    title: 'Clubs are long, and there is an ace-ten',
    seat: 'forehand',
    cards: 'DJ CA C10 CK C9 C7 S10 SQ H9 H7 DA D10',
    games: [3],
    played: {
      3: 'S10 SQ 94, S10 H9 92, S10 H7 92, H9 H7 87, S10 D10 83, SQ H9 80, SQ H7 80, H9 D10 67, H7 D10 67, SQ D10 61, DA D10 53',
    },
    deals: 200,
    notes: {
      'DA D10':
        'Twenty-one points in the skat look like a third of the way. But ace and ten would have won two tricks and brought the cards of the others with them.',
      'S10 SQ': 'Thirteen points, and spades are closed.',
      'S10 H9':
        '♠10 is the card that matters. Which one goes with it makes no difference you could be sure of.',
      'S10 H7':
        '♠10 is the card that matters. Which one goes with it makes no difference you could be sure of.',
      'H9 H7': 'Hearts are closed, and that is good. But ♠10 stays behind without its ace.',
    },
    point:
      'Put away what would lose, not what is worth much. ♦A ♦10 win on their own, ♠10 does not.',
  },
  {
    id: 'king-and-ten',
    title: 'Six trumps and nothing outside',
    seat: 'middlehand',
    cards: 'HJ DJ HA H10 HK H7 CK CQ C8 C7 S10 S9',
    games: [1],
    played: {
      1: 'CK S10 68, CQ S10 65, CK CQ 55, C8 S10 55, C7 S10 55, CK C8 48, CK C7 48, S10 S9 48, CQ S9 42, CQ C8 42, CQ C7 42, CK S9 40, C8 C7 35, C8 S9 33, C7 S9 33',
    },
    deals: 200,
    notes: {
      'C8 C7':
        'The usual reflex: away with the small stuff. But duds lose no points, and now ♠10, ♣K and ♣Q wait to be collected.',
      'S10 S9':
        'Spades are closed and ten points safe, a sound idea. But four weak clubs remain, and ♣K will fall into one of their tricks.',
      'CK S10': 'Fourteen points away. What can still lose is worth three.',
      'CQ S10': 'Thirteen points away, and nearly the same as ♣K with ♠10.',
    },
    point:
      'If a trick is lost anyway, it should be a cheap one. Points go into the skat, duds onto their tricks.',
  },
  {
    id: 'weak-pairs',
    title: 'Two weak pairs',
    seat: 'rearhand',
    cards: 'SJ HJ SA SK S9 S7 CA C7 HQ H8 DQ D9',
    games: [2],
    played: {
      2: 'HQ H8 73, HQ DQ 73, H8 DQ 69, C7 HQ 68, DQ D9 68, C7 DQ 67, HQ D9 64, C7 H8 62, H8 D9 62, C7 D9 57, CA C7 43',
    },
    deals: 200,
    notes: {
      'HQ DQ': 'Six points are safe, and only duds are left to lose.',
      'DQ D9':
        'Diamonds are closed, always a sound idea. The other two weak cards sit together in hearts.',
      'HQ H8':
        'Hearts are closed, always a sound idea. The other two weak cards sit together in diamonds.',
      'CA C7': 'Clubs are closed, but you have buried a trick to do it.',
    },
    point:
      'With two weak pairs there is no automatic answer: closing a suit and saving the queens win about equally often. The big mistake is to bury the ace.',
  },
  {
    id: 'which-suit',
    title: 'First the suit, then the cards',
    seat: 'rearhand',
    cards: 'CJ HJ CK CQ C9 C8 C7 DA D10 D8 SA H8',
    games: [3, 0],
    played: {
      3: 'H8 D10 100, H8 D8 100, H8 DA 100, SA H8 99, DA D10 99, D10 D8 98, SA D8 98, DA D8 98',
      0: 'CK CQ 72, CQ H8 62, CK H8 61, CK C9 59, CK C8 59, CK C7 59, CQ C9 53, CQ C8 53, CQ C7 53, C9 H8 52, C8 H8 52, C7 H8 52, C9 C8 50, C9 C7 50, C8 C7 50',
    },
    deals: 200,
    notes: {
      'C H8 D8': 'Seven trumps, and outside only ♠A, ♦A and ♦10. There is no loser left outside.',
      'C H8 D10': 'Hearts are closed, ten points are safe, and outside only ♦8 can still lose.',
      'C DA D10':
        'It wins all the same. But ♦A and ♦10 would have brought their tricks home anyway.',
      'C H8 DA': ACE_AWAY,
      'C SA H8': ACE_AWAY,
      'C SA D8': ACE_AWAY,
      'C DA D8': ACE_AWAY,
    },
    point:
      'You have seen these ten cards above. A good discard does not repair the wrong suit: seven trumps full of duds beat five with ace and ten.',
  },
  {
    id: 'seven-trumps',
    title: 'Seven trumps and three open suits',
    seat: 'forehand',
    cards: 'SJ DJ S10 SQ S9 S8 S7 CA C8 HQ H9 DK',
    games: [2],
    played: {
      2: 'HQ DK 84, H9 DK 84, HQ H9 82, C8 DK 81, C8 H9 76, C8 HQ 74, CA C8 50, S9 S8 35, S9 S7 35, S8 S7 35',
    },
    deals: 200,
    notes: {
      'H9 DK': 'Diamonds are closed, and one heart is easier to lose than two.',
      'HQ DK': 'Diamonds are closed, seven points are safe, and only two duds can lose.',
      'HQ H9': 'Hearts are closed. ♦K will be lost, but it is only one card.',
      'S9 S8':
        'They look like nothing. But four losers stay outside, and you have two trumps fewer to deal with them.',
      'S9 S7':
        'They look like nothing. But four losers stay outside, and you have two trumps fewer to deal with them.',
      'S8 S7':
        'They look like nothing. But four losers stay outside, and you have two trumps fewer to deal with them.',
    },
    point: 'Never a trump, however small. Seven of them win this game, five do not.',
  },
]

export const QUESTIONS: Question[] = [
  {
    q: 'You are middlehand. What do you do with this?',
    cards: 'SJ CA C9 HK HQ S10 S8 DK DQ D9',
    options: ['Play diamonds', 'Play spades', '*Weg*'],
    answer: 2,
    why: 'Four trumps at best, in diamonds, and one ace. An ace, a ten, two kings and two queens look good and are no game.',
  },
  {
    q: 'Hearts, and you are not forehand. What is the count?',
    cards: 'CJ SJ HA HK H8 H7 SA C10 C9 D8',
    options: ['8½', '9½', '10½', '12'],
    answer: 2,
    why: 'Six trumps, one more for ♥A, two sure jack tricks: nine. Outside ♠A one and ♣10 a half. Ten and a half: play.',
  },
  {
    q: 'Which would you rather hold?',
    options: ['Five trumps and one ace outside', 'Six trumps and no ace outside', 'No difference'],
    answer: 1,
    why: 'Six trumps without an ace won 81 of 100, five with one ace 66. One more trump helps more than one more ace.',
  },
  {
    q: 'Which suit do you make trump?',
    cards: 'SJ HJ S9 S8 S7 CA C10 C7 HK D9',
    options: ['♠ spades', '♣ clubs'],
    answer: 0,
    why: 'Five trumps either way. ♣A and ♣10 win tricks outside; among the trumps they would only be two more trumps.',
  },
  {
    q: 'One more good card would make your hand a game, and four cards would do. How often is at least one of them in the skat?',
    options: ['One time in ten', 'One time in five', 'One time in three', 'Every other time'],
    answer: 2,
    why: 'Exactly 33.8%. For seven useful cards it is a little more than every other time.',
  },
  {
    q: 'You need two good cards from the skat, and nine cards would help. Do you bid?',
    options: ['Yes, nine is a lot', '*Weg*', 'Only as rearhand'],
    answer: 1,
    why: 'One of those nine cards turns up two times in three, but two of them only in one deal out of six. If you need two, you need another hand.',
  },
  {
    q: 'You are rearhand and count eight. Both others have been bidding, and your clubs are worth 24. The next number would be 24. What do you say?',
    options: ['*Weg*', '*Vier*, my game is worth it'],
    answer: 0,
    why: 'Worth it, yes, but can you win it? Eight is below the edge even on a quiet day, and today two others have long suits. There are no three games.',
  },
  {
    q: 'You have put ♣10 and ♣K away and have three losers. To be on the safe side you count 15 points for each. Is that a plan?',
    options: [
      'Yes. That is 45, and they need 60',
      'No. 45 and the 14 in the skat make 59, too close',
      'Only with another ace',
    ],
    answer: 0,
    why: 'What lies in the skat is yours. Only what they take in tricks counts for them, and 45 leaves you 75.',
  },
  {
    q: 'You count nine and a half, and outside lies a lonely ♦10. Do you play a hand game?',
    options: ['Yes, the extra step is worth it', 'No, I pick up'],
    answer: 1,
    why: 'At nine and a half picking up won 80 of 100 games, the hand game 68. One more step does not pay for that. From about eleven on it does.',
  },
]

/** The four questions before two cards go into the skat; `away` is what the answer says. */
export const ORDER: { ask: string; text: string; cards: string; away: string }[] = [
  {
    ask: 'Is there a lonely ten?',
    text: 'Alone, or with one small card and no ace. Put it away; ten points are safe for good.',
    cards: 'C10 C8',
    away: 'C10',
  },
  {
    ask: 'Which suit can I close?',
    text: 'The last card of a suit, or both cards of a short one without the ace. From then on you trump it.',
    cards: 'HK H9',
    away: 'HK H9',
  },
  {
    ask: 'What stays?',
    text: 'Aces and what they protect: ace-ten, ace-king. Ten-king-queen stay together. And never a trump, not even the seven.',
    cards: 'DA D10',
    away: '',
  },
  {
    ask: 'What is still open?',
    text: 'Every open suit costs a trick, usually a fat one. If it is lost anyway, let your eight fall and not your queen.',
    cards: 'HQ H8',
    away: 'HQ',
  },
]

const NAMES: { id: string; cards: string; text: string }[] = [
  {
    id: 'bunter-hund',
    cards: 'HJ SA SQ CK CQ C7 HK H9 D10 D8',
    text: 'The first hand of this page. At least two cards of every suit: no void, and nothing that is long. Pass, however many pictures look at you.',
  },
  {
    id: 'von-jedem-dorf',
    cards: 'CK C9 C7 SQ S8 HQ H8 DK D9 D7',
    text: 'A bit of everything and nothing worth having: no jack, no ace, no ten. You will hear it from people who have just been dealt it, usually while they pass.',
  },
  {
    id: 'oma-blatt',
    cards: 'CJ SJ HJ SA S10 SK S9 HA H10 DA',
    text: 'Seven trumps from the top, three aces. The only mistake left is to bid too low, because this is worth more as a Grand. That is level 6.',
  },
]

const n1 = (x: number): string => Math.abs(x).toFixed(Math.abs(x) < 9.95 ? 1 : 0)
/** "+8 ± 3 games in 100" */
const effect = (id: string): { diff: number; se: number; n: number; clear: boolean } => {
  const t = sayingsLab.tests.find((x) => x.id === id)!.played as {
    diff: number
    se: number
    n: number
  }
  return { diff: 100 * t.diff, se: 100 * t.se, n: t.n, clear: Math.abs(t.diff) >= 2 * t.se }
}
const seat = (name: string) => seats.seats.find((s) => s.seat === name)!

const HowWeKnow = ({ children }: { children: ComponentChildren }) => (
  <Fold title={<Both en="How we know" de="Woher wir das wissen" side />}>{children}</Fold>
)

const Name = ({ id, cards, text }: { id: string; cards: string; text: string }) => {
  const s = saying(id)
  return glossed(
    <details class="name">
      <summary>
        <Hand as="span" cards={parseCards(cards)} size="clamp(56px, 16vw, 72px)" align="left" />
        <span class="name-ask">What do they call it?</span>
      </summary>
      <p class="name-de">
        <q lang="de">{s.de}</q>
        <SpeakButton text={s.de} />
      </p>
      <p>
        <b>{s.en}</b> {text}
      </p>
    </details>,
  )
}

export default function Pik() {
  const ten = effect('ten')
  const empty = effect('void')
  const at = (count: number) => handcount.suit.find((r) => r.count === count)!
  const from = (count: number) => handcount.suitFrom.find((r) => r.from === count)!
  return (
    <Lesson
      id="pik"
      lead="Regulars sort ten cards and know: game or no game, which one, and what goes into the skat. This page shows what they are looking at."
      hero={<HandJudge hands={HANDS} />}
      toc={[
        ['wins', 'What wins', 'Was gewinnt'],
        ['count', 'The count', 'Das Blatt bewerten'],
        ['suit', 'Which suit', 'Welche Farbe'],
        ['skat', 'The skat', 'Der Skat'],
        ['seat', 'Your chair', 'Dein Platz'],
        ['hand', 'Hand game', 'Handspiel'],
        ['discard', 'Two away', 'Drücken'],
        ['plan', 'The plan', 'Der Spielplan'],
        ['names', 'Names', 'Namen'],
        ['game', 'A whole game', 'Ein ganzes Spiel'],
        ['mat', 'Beer mat', 'Bierdeckel'],
        ['quiz', 'Quiz'],
      ]}
    >
      <Section id="wins" title="Length first, then aces and jacks">
        <p>
          The first hand at the top has 37 card points and loses. The second has the lowest jack and
          seven trumps, and it almost never does. Three things win a suit game:
        </p>
        <ol>
          <li>
            <b>Length in trumps.</b> There are eleven. Six in your hand leave five for two
            opponents, and one of yours pulls two of theirs.
          </li>
          <li>
            <b>Aces outside.</b> Each one is a trick that needs no help.
          </li>
          <li>
            <b>Jacks</b>, the black ones above all. They win tricks and decide who leads.
          </li>
        </ol>
        <TrumpsAces />
        <p class="cap">
          Suit games won out of 100, by trumps and side aces among the ten dealt cards. Bold: better
          than two out of three.
        </p>
        <p>
          Read it like a player. Six trumps are a game, even without an ace. Five need an ace,
          better two. Four are no suit game unless you hold a fistful of aces. And one more trump
          always helps more than one more ace.
        </p>
        <p>
          Pictures are missing from the table on purpose. They look nice, but king, queen and a
          small card win next to nothing. The one useful king is the one that guards a ten.
        </p>
        <HowWeKnow>
          <p>
            Three computer players, who do not see each other’s cards, played{' '}
            {cellGames.toLocaleString('en-US')} suit games for the table, with random hands and the
            skat picked up. Each of the five hands at the top was played about 500 times, with
            random cards around it. King, queen and a small card together were worth nothing that
            this could measure.
          </p>
        </HowWeKnow>
      </Section>

      <Section id="count" title="Count to eight and a half">
        <p>
          Club players turn this into one number. The rule goes back to Thomas Kinback. Make it a
          habit of two steps, always in the same order:
        </p>
        <table class="facts count">
          <tbody>
            <tr>
              <th scope="rowgroup" colSpan={2}>
                First the trumps
              </th>
            </tr>
            <tr>
              <td>every trump</td>
              <td class="r">1</td>
            </tr>
            <tr>
              <td>ace of trumps, ten of trumps: once more</td>
              <td class="r">1 each</td>
            </tr>
            <tr>
              <td>
                every sure jack trick.{' '}
                {rich(
                  '♣J alone: one. ♣J ♠J: two. ♠J ♥J: one, because one of them is spent on ♣J. ♥J ♦J: none',
                )}
              </td>
              <td class="r">1 each</td>
            </tr>
            <tr>
              <th scope="rowgroup" colSpan={2}>
                Then the outside
              </th>
            </tr>
            <tr>
              <td>ace; ace and ten; ace, ten and king</td>
              <td class="r">1; 2; 2½</td>
            </tr>
            <tr>
              <td>ten and king; ten without them</td>
              <td class="r">1; ½</td>
            </tr>
            <tr>
              <td>king, queen and a small card; being forehand</td>
              <td class="r">½ each</td>
            </tr>
          </tbody>
        </table>
        <Table caption="Five trumps, the ace once more, one sure jack trick, ♣A, and a half for ♥10: exactly 8½.">
          <CountedHand hand={parseCards(MARK)} game={SPADES} forehand={false} />
        </Table>
        <p>
          The rule says: from <b>8½</b> on it is a game. Seven and a half or eight is a gamble on
          the skat. This is how often each count won:
        </p>
        <CountChart />
        <p class="cap">
          Suit games won out of 100, by the count of the ten dealt cards. The line is two out of
          three. Below it a game costs you money.
        </p>
        <p>
          So what do you do with exactly 8½? It is a close call: it won {per100(at(8.5).win)} of 100
          and needs 67. Play it if the others have passed, say <i lang="de">weg</i> if both have
          been bidding. From 9 on it is a game, with {per100(at(9).win)} of 100. One more in the
          count is worth about twenty games in a hundred.
        </p>
        <Fold
          title={
            <Both
              en="Too much arithmetic? There is a shorter count"
              de="Es geht auch kürzer"
              side
            />
          }
        >
          <p>
            <b>One</b> for every trump and every side ace. <b>A half</b> for the ace of trumps, the
            ten of trumps, each sure jack trick, and a ten next to its ace or king. Play from{' '}
            <b>seven and a half</b> on.
          </p>
          <p>
            Exactly 7½ won {per100(worth.shortCount.exactly7half.win)} of 100, exactly seven{' '}
            {per100(worth.shortCount.exactly7.win)}. It sorts hands as well as the long count. We
            made it from our own games, so your friends will not know it. Use one of the two, not
            both.
          </p>
        </Fold>
        <HowWeKnow>
          <p>
            We dealt {countGames.toLocaleString('en-US')} hands, and three computer players played
            each of them out. Every bar is good to ± 2 to 5. All hands from 8½ up together won{' '}
            {per100(from(8.5).win)} of 100.
          </p>
        </HowWeKnow>
      </Section>

      <Section id="suit" title="The long suit is trump, and the poor one if two are equal">
        <Quiz questions={SUITS.map(withWins)} title="Hand" />
        <p>
          The second hand surprises everybody once. An ace outside is a trick. The same ace among
          the trumps is just one more trump. So with two equally long suits, make the one with the
          small cards trump, and let the ace and the ten work outside.
        </p>
        <p>
          That is not just these two hands. Over many deals the poorer suit won about{' '}
          {TWO_SUITS.gain} more games in a hundred.
        </p>
        <p>And if it is to be spades, the suit of this level, this is one way to say so:</p>
        <Say id="waldspecht" />
        <p>If the two suits are really equal, take the dearer one. Clubs pay more than hearts.</p>
        <HowWeKnow>
          <p>
            The computer played {TWO_SUITS.hands} random hands with two equally long suits, one with
            the ace, the other without ace and ten. It tried both suits on the same deals. The
            poorer one won {TWO_SUITS.gain} ± {TWO_SUITS.se} more games in a hundred.
          </p>
        </HowWeKnow>
      </Section>

      <Section id="skat" title="What two unknown cards can do for you">
        <p>
          This hand counts eight. Not a game yet, but a good card or two in the skat would make it
          one. How often do they lie there?
        </p>
        <div class="wide">
          <SkatOdds hand={ODDS_HAND} game={SPADES} presets={PRESETS} />
        </div>
        <p>
          Two times in three there is something useful. That sounds like a reason to bid, and here
          people go wrong. With none of the nine cards in the skat this hand won {ODDS_WINS[0]}{' '}
          games of 100, with one of them {ODDS_WINS[1]}, with two {ODDS_WINS[2]}. So it needs{' '}
          <b>two</b>, and two come in one deal out of six.
        </p>
        <Say id="nicht-auf-den-skat" />
        <p>
          So ask how many good cards you need. If one makes the hand a game, look round the table
          and decide. If it takes two, say <i lang="de">weg</i>.
        </p>
        <HowWeKnow>
          <p>
            The odds are exact. The hand was played {ODDS_GAMES} times by the computer, with random
            cards around it.
          </p>
        </HowWeKnow>
      </Section>

      <Section id="seat" title="Your chair, and what the others said">
        <table class="facts">
          <tbody>
            <tr>
              <td>
                <b>Forehand</b>
              </td>
              <td>
                Leads, so he can pull trumps at once. Listens in the auction and wins every tie.
                Hears nothing from rearhand before he has to commit.
              </td>
            </tr>
            <tr>
              <td>
                <b>Middlehand</b>
              </td>
              <td>
                Has to speak first, knowing nothing, and later plays the first trick between two
                opponents.
              </td>
            </tr>
            <tr>
              <td>
                <b>Rearhand</b>
              </td>
              <td>
                Has heard everything before he speaks and plays last to the first trick. Has to call
                every number.
              </td>
            </tr>
          </tbody>
        </table>
        <p>
          Players will tell you that 70% of lost games are lost from middlehand. We counted: it was{' '}
          {per100(seat('middlehand').shareOfLosses)}%, and middlehand had played{' '}
          {per100(seat('middlehand').shareOfGames)}% of the games. No chair is cursed.
        </p>
        <p>
          The bids matter more. A hand is strong when the missing cards are spread out. If both
          others have been bidding, they are not:
        </p>
        <Say id="keine-drei-spiele" />
        <Think title="How a player thinks when both others have bid">
          <p>
            I count eight and a half. But forehand has held 20, and middlehand said it. Both have
            something long.
          </p>
          <p>
            So my missing trumps probably sit together in one hand, and somebody will trump my ace.
            Eight and a half was a close call without that. <i lang="de">Weg.</i>
          </p>
        </Think>
        <HowWeKnow>
          <p>
            {seats.about.n.toLocaleString('en-US')} simulated deals, each with a whole auction. What
            the lead of forehand is worth stays open: with open cards about ten games in a hundred,
            in the games played out with closed cards nothing that we could measure. The half in the
            club count lies between the two.
          </p>
        </HowWeKnow>
      </Section>

      <Section id="hand" title="Look, or leave it closed">
        <p>
          A hand game is worth one step more. You pay for it three times: the two cards cannot
          improve your hand (their points still count for you), no ten can be put to bed, and no
          suit can be emptied.
        </p>
        <LookOrLeave hands={LOOK} />
        <p class="cap">
          Average is what one such game brings you: the value for a win, minus twice the value for a
          loss.
        </p>
        <p>
          Players say you may start thinking about it at a count of nine. Think, yes. But up to a
          count of ten picking up brought more on average. The hand game pays from about eleven on.
        </p>
        <p>
          What you miss most is a bed for a lonely ten. So ask yourself what you would put away. If
          the answer is a ten, pick up.
        </p>
        <HowWeKnow>
          <p>
            The two hands above were played out at least {LOOK_GAMES} times each way, with random
            cards around them. For the rule we dealt {HAND_OR_SKAT.hands.toLocaleString('en-US')}{' '}
            hands and played each of them both ways. Five hands with two lonely tens lost eight to
            eighteen more games in a hundred without the skat.
          </p>
        </HowWeKnow>
      </Section>

      <Section id="discard" title="Two cards away, in this order">
        <p>
          <i lang="de">Drücken</i>, to press, is where games are won quietly. Go through the same
          questions every time. The raised cards are the ones that go:
        </p>
        <ol class="order">
          {ORDER.map((x) => (
            <li key={x.ask}>
              <span>
                <b>{x.ask}</b> {x.text}
              </span>
              <Hand
                cards={parseCards(x.cards)}
                picked={parseCards(x.away)}
                size={46}
                align="left"
              />
            </li>
          ))}
        </ol>
        <div class="wide">
          <DiscardTable hands={DISCARDS} />
        </div>
        <p class="cap">
          The bars show games won out of 100. Gaps under six or seven can be chance.
        </p>
        <p>Whatever you choose, there is something to say while you put the two down:</p>
        <Say id="soldat" />
        <p>
          How much is a good discard worth? A badly guarded ten in the skat instead of the hand wins
          about {ten.diff.toFixed(0)} more games in a hundred. Emptying a suit brings less on
          average. On a single hand it can be the whole game.
        </p>
        <HowWeKnow>
          <p>
            Every pair you can choose above was played out in the same {DISCARDS[0]!.deals} random
            deals. Duds of the same suit share a number. Over many hands, the badly guarded ten in
            the skat brought {n1(ten.diff)} ± {n1(ten.se)} more wins in 100 games. Emptying a suit,
            instead of taking one card from each of two, brought {n1(empty.diff)} ± {n1(empty.se)}
            {empty.clear ? '' : ', which is less than we could measure for certain'}.
          </p>
        </HowWeKnow>
      </Section>

      <Section id="plan" title="From twelve cards to a plan">
        <p>
          Before the first card, three questions. They take ten seconds, and nobody at the table
          will mind.
        </p>
        <ol>
          <li>
            <b>Where are my losers?</b> Go suit by suit and count the cards that somebody will take.
          </li>
          <li>
            <b>What will they cost?</b> What is still out in that suit, plus something fat from the
            defender who cannot follow.
          </li>
          <li>
            <b>Does that stay under 60?</b> Then you have a plan: give away those tricks and no
            others.
          </li>
        </ol>
        <Table caption="Spades are trumps, ♣K and ♣10 are in the skat. The two shaded cards are the losers.">
          <Hand
            cards={parseCards('CJ SJ HJ SA S9 S8 HA H10 D9 D8')}
            size="clamp(58px, 17vw, 78px)"
            align="left"
            dim={parseCards('D9 D8')}
          />
        </Table>
        <Think title="How a player thinks before the first card">
          <p>
            Trumps: I have the top three, five are out. Three rounds and they are in, unless they
            sit four to one. Hearts: ace and ten, fine. Diamonds: two losers.
          </p>
          <p>
            The first one goes to ace and ten, 21. The second to king and queen, or to the king and
            something fat: call it 15. That is 36. They need 60. So I pull trumps and give them the
            diamonds.
          </p>
        </Think>
        <p>
          That is the careful way, card by card. If it has to go faster, count{' '}
          <b>ten for each lost trick</b>. That is the average, because some of them are thin. Level
          4 starts with this shortcut.
        </p>
        <Keep title="Say your skat before the first card">
          <p>
            One sentence, silently: <b>“Fourteen points away, no clubs.”</b> It tells you where your
            own count begins, at fourteen and not at zero, and which suit you are going to trump.
          </p>
          <p>
            Then the sentence from level 1: <b>“Six trumps, five are out.”</b> And one new one:{' '}
            <b>“Two losers, thirty-six.”</b>
          </p>
          <p>
            Three sentences, and you know more about this game than the other two will find out in
            five tricks.
          </p>
        </Keep>
      </Section>

      <Section id="names" title="Some hands have a name">
        <p>
          You will hear these when the cards are thrown in. Look at the hand first, then open it.
        </p>
        <div class="names">
          {NAMES.map((x) => (
            <Name key={x.id} {...x} />
          ))}
        </div>
      </Section>

      <Section id="game" title="The plan says forty-five">
        <p>
          A sound hand, a skat without a single useful card, and defenders who do everything right.
          You decide four times.
        </p>
        <div class="wide">
          <GameStepper game={FORTY_FIVE} />
        </div>
      </Section>

      <Mat
        title="Achteinhalb"
        en="Eight and a half"
        lines={[
          'Length in trumps, then aces outside, then jacks. Pictures do not count',
          'Trumps 1 each, trump ace and ten once more, every sure jack trick 1',
          'Outside: ace 1, ace-ten 2, lonely ten ½. Forehand ½',
          '**8½** is a close call: play it if the others have passed. From **9** on it is a game',
          'The longest suit is trump. If two are equal, the one without ace and ten',
          'One good card needed: look round the table. Two needed: *weg*',
          'Two away: save the lonely ten, close a suit, keep the aces, never a trump',
          'Where are my losers, what do they cost, does it stay under **60**?',
          'Say your skat: “fourteen points away, no clubs”',
        ]}
      />

      <Section id="quiz" title="Check yourself">
        <Quiz questions={QUESTIONS} />
      </Section>
    </Lesson>
  )
}

/** Adds what happened in the simulation to the reason. */
function withWins(q: (typeof SUITS)[number]): Question {
  const [diamonds, clubs] = q.won
  return { ...q, why: `${q.why} Clubs won ${clubs} of 100 simulated games, diamonds ${diamonds}.` }
}
