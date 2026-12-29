import { FIRST_GAME } from '../content/games/first-game.ts'
import { parseCard } from '../engine/cards.ts'
import { Both, Label } from '../ui/both.tsx'
import { Hand, SuitIcon, TrickRow } from '../ui/cards.tsx'
import { GameStepper } from '../ui/GameStepper.tsx'
import { glossed } from '../ui/gloss.tsx'
import { PickCard } from '../ui/PickCard.tsx'
import { rich } from '../ui/rich.tsx'
import { ScoreBar, TrumpLadder, WhoTakesIt } from '../ui/widgets/index.ts'
import {
  Keep,
  Lesson,
  LettersSwitch,
  Mat,
  type Question,
  Quiz,
  Say,
  Section,
  Sentences,
  Table,
  Think,
} from './kit.tsx'

export const page = {
  title: 'Skat level 1: the basics',
  description:
    'First of eight Skat lessons in English for people who play with German friends. Explains the deck, card points, trumps, tricks and the race to 61 with playable examples, a full annotated game and a quiz. Bright orange page with drawn playing cards.',
}

const C = parseCard

export const QUESTIONS: Question[] = [
  {
    q: 'Which card is the strongest in every suit game?',
    options: ['The ace of trumps', '♣J', 'The ten of trumps', 'The jack of the trump suit'],
    answer: 1,
    why: 'The jacks sit on top of the trumps, always in the order ♣ ♠ ♥ ♦, whatever suit is trump.',
  },
  {
    q: 'Spades are trumps. How many trumps are in the game?',
    options: ['8', '11', '12', '13'],
    answer: 1,
    why: 'Four jacks plus the seven other spades. ♠J is one of the four jacks, so do not count it twice.',
  },
  {
    q: 'How many points is this trick worth?',
    cards: 'HA H10 HK',
    options: ['19', '21', '24', '25'],
    answer: 3,
    why: 'Ace 11, ten 10, king 4. Ace and ten together are 21, a block worth remembering, and the king makes 25.',
  },
  {
    q: 'Clubs are trumps. Hearts are led and your only red cards are ♥J and ♦8. What may you play?',
    options: ['Only ♥J', 'Only ♦8', 'Any card you hold', 'You must trump'],
    answer: 2,
    why: '♥J is a trump, not a heart. You have no heart, so you are free to play anything. Nobody has to trump.',
  },
  {
    q: 'You are the declarer and finish with exactly 60 points. What now?',
    options: ['A draw, nobody scores', 'You win', 'You lose', 'The deal is replayed'],
    answer: 2,
    why: 'The declarer needs 61. Sixty each goes to the defenders.',
  },
  {
    q: 'Diamonds are trumps and you hold these six trumps. How many are out?',
    cards: 'CJ HJ DA DK D9 D7',
    options: ['5', '6', '7', '8'],
    answer: 0,
    why: 'Eleven minus six is five: ♠J ♦J ♦10 ♦Q ♦8. Count the jacks in, then the sum is always the same.',
  },
  {
    q: 'Who leads to the first trick?',
    options: [
      'The declarer',
      'The dealer',
      'Forehand, the player left of the dealer',
      'Whoever holds ♣J',
    ],
    answer: 2,
    why: 'Forehand (*Vorhand*) always leads first, whether declarer or defender.',
  },
  {
    q: 'What happens to the points in the skat?',
    options: [
      'They count for the declarer',
      'They count for the defenders',
      'Nobody gets them',
      'The last trick wins them',
    ],
    answer: 0,
    why: 'The skat always belongs to the declarer, even if it stays face down.',
  },
]

/** What to say, what it means, and a rough respelling for English mouths. Level 2 uses the same signs. */
const PHRASES: [string, string, string][] = [
  ['Wer gibt?', 'Who deals?', 'vair gipt'],
  ['Wer kommt raus?', 'Who leads?', 'vair komt rowss'],
  ['Du kommst raus.', 'You lead.', 'doo komst rowss'],
  [
    'Zeig noch mal den letzten Stich, bitte.',
    'Show me the last trick again, please.',
    'tsike nokh mahl dain LETS-ten shtich, BIT-tuh',
  ],
  ['Ich lerne noch.', 'I am still learning.', 'ich LAIR-nuh nokh'],
]

function SeatMap() {
  return (
    <svg
      class="seatmap"
      viewBox="0 0 400 290"
      role="img"
      aria-label="Three players round a table: the dealer is rearhand, the next player clockwise is forehand and leads, then comes middlehand."
    >
      <ellipse cx="200" cy="140" rx="90" ry="72" fill="#7a4a24" />
      <ellipse cx="200" cy="134" rx="90" ry="72" fill="#96602f" />
      <g transform="translate(184 100) rotate(-8)">
        <rect width="26" height="37" rx="4" fill="#1c4f9c" stroke="#fff" stroke-width="3" />
        <rect
          x="11"
          y="4"
          width="26"
          height="37"
          rx="4"
          fill="#1c4f9c"
          stroke="#fff"
          stroke-width="3"
        />
      </g>
      <text x="200" y="174" text-anchor="middle" font-size="15" class="on">
        skat
      </text>
      <g
        fill="none"
        stroke="var(--accent)"
        stroke-width="4"
        stroke-linecap="round"
        stroke-linejoin="round"
      >
        <path d="M134 232C98 220 72 196 62 166" />
        <path d="M53 178 61 163 74 173" />
        <path d="M74 84C104 34 296 34 326 84" />
        <path d="M310 78 327 87 330 68" />
      </g>
      <g font-size="17" font-weight="600">
        <text x="200" y="248" text-anchor="middle">
          Rearhand, the dealer
        </text>
        <text x="2" y="122">
          Forehand
        </text>
        <text x="398" y="122" text-anchor="end">
          Middlehand
        </text>
      </g>
      <g font-size="15" font-weight="600" class="de">
        <text x="200" y="269" text-anchor="middle">
          Hinterhand
        </text>
        <text x="2" y="142">
          Vorhand
          <tspan font-weight="400" class="en">
            , leads
          </tspan>
        </text>
        <text x="398" y="142" text-anchor="end">
          Mittelhand
        </text>
      </g>
    </svg>
  )
}

const DeckNames = () =>
  glossed(
    <figure>
      <div class="table">
        <Hand
          cards={['CA', 'CK', 'CQ', 'CJ', 'C10', 'C9', 'C8', 'C7'].map(C)}
          size="clamp(62px, 18vw, 88px)"
          align="left"
        />
        <div style={{ marginTop: '18px' }}>
          <LettersSwitch />
        </div>
      </div>
      <figcaption style={{ marginTop: '10px' }}>
        A German deck prints B for <i lang="de">Bube</i> (jack), D for <i lang="de">Dame</i>{' '}
        (queen), K for <i lang="de">König</i> and A for <i lang="de">Ass</i>. The switch changes
        every card on this page. You find it again at the end of each level.
      </figcaption>
    </figure>,
  )

const SUITS_TABLE: [0 | 1 | 2 | 3, string, string, string][] = [
  [3, 'clubs', 'Kreuz', 'Eichel'],
  [2, 'spades', 'Pik', 'Grün'],
  [1, 'hearts', 'Herz', 'Rot'],
  [0, 'diamonds', 'Karo', 'Schellen'],
]

export default function Karo() {
  return (
    <Lesson
      id="karo"
      lead="Three players, 32 cards, one against two. After this page you can sit down at a table, follow what happens and take your first tricks without breaking a rule."
      hero={<WhoTakesIt first={3} />}
      toc={[
        ['idea', 'The idea', 'Worum es geht'],
        ['cards', 'Cards', 'Karten'],
        ['points', 'Points', 'Augen'],
        ['trumps', 'Trumps', 'Trümpfe'],
        ['tricks', 'Tricks', 'Stiche'],
        ['goal', '61'],
        ['deal', 'A deal', 'Ein Spiel'],
        ['game', 'A whole game', 'Ein ganzes Spiel'],
        ['think', 'Thinking', 'Überlegen'],
        ['table', 'At the table', 'Am Tisch'],
        ['mat', 'Beer mat', 'Bierdeckel'],
        ['quiz', 'Quiz'],
      ]}
    >
      <Section id="idea" title="One player takes on the other two">
        <p>
          Skat is a game for three. In every deal one player, the <b>declarer</b>, plays alone
          against the other two, the <b>defenders</b>. Who that is gets settled by a short auction,
          so the sides change all evening. The friend who helped you win this deal may be the one
          you have to beat in the next.
        </p>
        <Say id="geben-hoeren-sagen">
          You will hear this before every game. The dealer deals, the next player listens, the one
          after that opens the auction.
        </Say>
        <p>
          Everybody gets ten cards. The remaining two lie face down in the middle. They are the{' '}
          <b>skat</b>, they give the game its name, and they belong to the declarer.
        </p>
        <p>
          Then you play ten tricks, and the points in the cards decide who won. That is the whole
          skeleton. The fun is in the details, and in level 2 you learn the auction. For now
          somebody else bids and you learn to play cards.
        </p>
      </Section>

      <Section id="cards" title="Thirty-two cards with two sets of names">
        <p>
          Take an ordinary pack and throw out everything from two to six. What is left runs from
          seven to ace in four suits.
        </p>
        <DeckNames />
        <table class="facts">
          <thead>
            <tr>
              <th>
                <Both en="Suit" de="Farbe" side />
              </th>
              <th>In German</th>
              <th>On German-suited cards</th>
            </tr>
          </thead>
          <tbody>
            {SUITS_TABLE.map(([s, en, de, alt]) => (
              <tr key={s}>
                <td class="nobr">
                  <SuitIcon suit={s} /> {en}
                </td>
                <td lang="de">{de}</td>
                <td lang="de">{alt}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p>
          The cards on these pages wear the four colors of the German tournament deck: black clubs,
          green spades, red hearts, orange diamonds. In parts of Germany people play with acorns,
          leaves, hearts and bells instead. The game is the same.
        </p>
      </Section>

      <Section id="points" title="The ten is a heavyweight">
        <p>
          Cards are worth points. Germans call them <i lang="de">Augen</i>, eyes. You win with
          points, not with the number of tricks, so this short list matters more than anything else
          on the page.
        </p>
        <ul class="values">
          {(
            [
              ['Ace', 'Ass', 11],
              ['Ten', 'Zehn', 10],
              ['King', 'König', 4],
              ['Queen', 'Dame', 3],
              ['Jack', 'Bube', 2],
              ['9 8 7', '', 0],
            ] as const
          ).map(([name, de, p]) => (
            <li key={name}>
              {de ? <Both en={name} de={de} side /> : <span>{name}</span>}
              <span
                class={`bar2 num${p === 0 ? ' zero' : ''}`}
                style={{ width: p === 0 ? '2.2rem' : `${(p / 11) * 100}%` }}
              >
                {p}
              </span>
            </li>
          ))}
        </ul>
        <p>
          Each suit adds up to 30, the whole deck to 120. An ace and a ten together are 21, more
          than a third of what you need to win. Regulars call aces and tens <i lang="de">Volle</i>,
          full ones. Sevens, eights and nines are <i lang="de">Luschen</i>, duds: worth nothing, and
          very useful when somebody else wins the trick.
        </p>
        <p>
          Two German words for one of ours: points are <i lang="de">Augen</i> in the tricks and{' '}
          <i lang="de">Punkte</i> on the score sheet. And one for two: <i lang="de">Spiel</i> is the
          game and also a single deal.
        </p>
        <p>
          The order of strength is {rich('**A 10 K Q 9 8 7**')}. The ten beats the king. Newcomers
          get this wrong for about an evening, and their friends enjoy it for longer.
        </p>
      </Section>

      <Section id="trumps" title="The four jacks leave home">
        <p>
          The declarer picks a trump suit, which beats all other suits. The surprise is the jacks.
          They leave their own suits and become the four highest trumps, always in the order{' '}
          {rich('♣J ♠J ♥J ♦J')}. With the seven other cards of the trump suit that makes{' '}
          <b>eleven trumps</b>.
        </p>
        <Table
          wide
          caption="Try another trump suit: the jacks stay on top, only the seven cards below them change."
        >
          <TrumpLadder />
        </Table>
        <p>
          {rich(
            'So ♥J is not a heart. If hearts are led as a side suit, it does not count as one: while you hold a real heart, you may not play ♥J. If trumps are led, it has to follow like any other trump. ',
          )}
          Read that twice. It is the second classic mistake, after the ten that beats the king.
        </p>
        <Say id="der-alte">
          {rich(
            'The jack of clubs. Nothing beats him, except in Null, a special game without trumps that waits in level 6.',
          )}
        </Say>
      </Section>

      <Section id="tricks" title="Follow if you can, otherwise do as you like">
        <ol>
          <li>One player leads any card. The other two add one each, clockwise.</li>
          <li>
            If you hold a card of the suit that was led, you have to play one. If trumps were led,
            you have to play a trump. This is called <i lang="de">bedienen</i>, to serve.
          </li>
          <li>
            If you cannot follow, you are free. Trump the trick, or throw away any card. You never
            have to trump and never have to beat anything.
          </li>
          <li>
            The highest trump wins. Without a trump, the highest card of the suit that was led wins.
          </li>
          <li>The winner takes the three cards and leads to the next trick.</li>
        </ol>
        <h3>Three tricks with hearts as trumps</h3>
        <Table caption="A small trump beats two full cards. Twenty-one points for the seven of hearts.">
          <TrickRow
            slots={[
              { c: C('CA'), who: <Label en="leads" /> },
              { c: C('C10'), who: <Label en="has to follow" /> },
              { c: C('H7'), who: <Both en="has no clubs" de="hat kein Kreuz" />, win: true },
            ]}
          />
        </Table>
        <Table
          caption={rich(
            '♣J looks like a club and is a trump. It was played by somebody without clubs.',
          )}
        >
          <TrickRow
            slots={[
              { c: C('C10'), who: <Label en="leads" /> },
              { c: C('C9'), who: <Label en="follows" /> },
              { c: C('CJ'), who: <Label en="trumps" />, win: true },
            ]}
          />
        </Table>
        <Table
          caption={rich(
            '♦A did not follow and is no trump, so it cannot win. Its eleven points go to the eight of clubs.',
          )}
        >
          <TrickRow
            slots={[
              { c: C('C7'), who: <Label en="leads" /> },
              { c: C('DA'), who: <Label en="throws away" /> },
              { c: C('C8'), who: <Label en="follows" />, win: true },
            ]}
          />
        </Table>
        <PickCard
          prompt={rich(
            'Hearts are trumps. The declarer leads ♠A. This is your hand. What do you play?',
          )}
          hand="SJ HA H8 SK S7 CA C9 D10 DQ D7"
          answers={{
            S7: {
              best: true,
              text: 'You have to follow with a spade, and the ace takes the trick whatever you do. So you give the card without points.',
            },
            SK: {
              text: 'Allowed, but it hands the declarer four points for nothing. ♠7 is worth zero.',
            },
            SJ: {
              text: '♠J is a trump here, not a spade. You still hold real spades, so you have to play one of them.',
            },
            HA: { text: 'You may only trump when you cannot follow. You hold ♠K and ♠7.' },
            H8: { text: 'You may only trump when you cannot follow. You hold ♠K and ♠7.' },
          }}
          otherwise="Spades were led and you hold two of them, ♠K and ♠7. You have to play one of those."
        />
        <h3>Two games are different</h3>
        <p>
          All of this is for the four suit games. There are two more games, and you will meet both
          of them on your first evening:
        </p>
        <ul>
          <li>
            <b>Grand.</b> Only the four jacks are trumps. All four suits have seven cards and run{' '}
            {rich('A 10 K Q 9 8 7')}. If a jack is led, you follow with a jack if you hold one. The
            declarer still needs 61 points.
          </li>
          <li>
            <b>Null.</b> No trumps at all. The jacks go home to their suits, and the order is{' '}
            {rich('A K Q J 10 9 8 7')}. Points do not matter: the declarer wins if he takes{' '}
            <b>no trick</b>, and has lost with the first one he gets.
          </li>
        </ul>
        <p>
          Level 6 teaches you both. Until then follow suit, and ask before the first card if you are
          not sure. Nobody minds.
        </p>
      </Section>

      <Section id="goal" title="Sixty-one wins, sixty loses">
        <p>
          The declarer needs <b>61</b> of the 120 points, and the two cards in the skat count. The
          defenders put their tricks together and need <b>60</b>. Move the slider:
        </p>
        <ScoreBar />
        <p>
          A side that ends with 30 or fewer is <i lang="de">Schneider</i>, tailor. A side without a
          single trick is <i lang="de">Schwarz</i>, black. Both make the game more expensive.
          Germans still say somebody is <i lang="de">aus dem Schneider</i>, out of the tailor, when
          he is over the worst.
        </p>
        <Say id="spaltarsch" />
      </Section>

      <Section id="deal" title="What happens in one deal">
        <SeatMap />
        <ol>
          <li>
            <b>Deal.</b> Clockwise, three cards each, two into the skat, four each, three each. The
            player to the dealer’s right cuts first.
          </li>
          <li>
            <b>Auction.</b> The players find out who is willing to risk most. Winner plays alone.
          </li>
          <li>
            <b>Skat.</b> The declarer usually picks up the two cards, puts any two away again and
            names the trump suit.
          </li>
          <li>
            <b>Ten tricks.</b> Forehand leads to the first one, no matter who plays alone.
          </li>
          <li>
            <b>Count.</b> 61 or not. The score goes on the sheet and the deal moves one seat on.
          </li>
        </ol>
        <p>
          With four at the table the dealer sits the deal out, fetches the drinks and is allowed to
          look but not to talk.
        </p>
        <Say id="totgemischt" />
      </Section>

      <Section id="game" title="Watch a whole game">
        <p>
          Read the thoughts more than the cards. In this game you are the declarer, diamonds are
          going to be trumps, and the numbers above the table are the ones a player keeps in mind.
        </p>
        <div class="wide">
          <GameStepper game={FIRST_GAME} />
        </div>
      </Section>

      <Section id="think" title="Three questions before every card">
        <p>
          Good players look as if they just know. What they really do is ask the same few questions
          every time, quickly. Ask them slowly for your first evenings:
        </p>
        <Think>
          <ol>
            <li>
              <b>Who is winning this trick right now?</b> Me, my partner, or the other side?
            </li>
            <li>
              <b>What is in it?</b> Nothing, a few points, or two full ones?
            </li>
            <li>
              <b>Who plays after me?</b> Somebody who can still change it, or nobody?
            </li>
          </ol>
          <p style={{ marginTop: '12px' }}>
            My side is winning and nobody plays after me: I put points on it. The other side is
            winning and I cannot beat it: I give the card with the fewest points. I play last and
            can win a fat trick: I take it.
          </p>
        </Think>
        <Keep title="Keep one number in your head: trumps out">
          <p>
            There are eleven. Count yours, and the rest is out there. Holding six means five are
            out. Every time a trump falls from another hand, count down: five, three, one, gone.
          </p>
          <p>
            Do only this for your first evenings. No points, no suits, no remembering who played
            what. When the countdown runs by itself, level 4 adds the next number.
          </p>
        </Keep>
      </Section>

      <Section id="table" title="Behaving like a regular">
        <ul>
          <li>
            Sort your hand the same way every time: trumps on the left, then suit by suit, high to
            low.
          </li>
          <li>
            No talk about cards during play. No sighing either. The auction and the cards are the
            only language allowed.
          </li>
          <li>
            At most tables you may ask to see the last trick until the next card is played. Older
            tricks stay closed.
          </li>
          <li>
            If somebody fails to follow suit although he could have, his side has lost on the spot.
            Everybody does it once. Pay and deal.
          </li>
        </ul>
        <Say id="stueck-holz" />
        <h3>Five sentences for the first evening</h3>
        <p>
          The line in grey is a crutch for English mouths. <i>kh</i> is the end of the Scottish{' '}
          <i>loch</i>, <i>ch</i> is softer, like the first sound in <i>huge</i>, and <i>rowss</i>{' '}
          rhymes with <i>house</i>.
        </p>
        <Sentences lines={PHRASES} />
        <Say id="was-liegt" />
      </Section>

      <Mat
        title="Karo einfach"
        en="Plain diamonds"
        lines={[
          'Trumps: ♣J ♠J ♥J ♦J, then A 10 K Q 9 8 7 of the trump suit. **Eleven** in all',
          'Points: ace **11**, ten **10**, king **4**, queen **3**, jack **2**. The deck has 120',
          'Follow suit if you can. If not: trump it or throw something away',
          'A jack is a trump, never its printed suit. Only in Null does it go home, between queen and ten',
          'Declarer needs **61**, defenders **60**. With 31 you are out of Schneider',
          'The skat belongs to the declarer and counts',
          'Who is winning, what is in it, who plays after me?',
          'Eleven minus my trumps are out. Count down',
        ]}
      />

      <Section id="quiz" title="Check yourself">
        <Quiz questions={QUESTIONS} />
      </Section>
    </Lesson>
  )
}
