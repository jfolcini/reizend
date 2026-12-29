/** Level 8: the rules of the pub. */

import hands from '../../data/lab/ramsch-hands.json' with { type: 'json' }
import lab from '../../data/lab/ramsch-lesson.json' with { type: 'json' }
import { OUT_IN_TIME } from '../content/games/ramsch.ts'
import { SAID, TABLE_TALK } from '../content/house.ts'
import { JACKS_IN_A_RAMSCH } from '../content/said-alike.ts'
import { cardText, parseCards, per100 } from '../engine/index.ts'
import { Both } from '../ui/both.tsx'
import { GameStepper } from '../ui/GameStepper.tsx'
import { Plain } from '../ui/gloss.tsx'
import { PickCard } from '../ui/PickCard.tsx'
import { rich, T } from '../ui/rich.tsx'
import { SpeakButton } from '../ui/speak.tsx'
import { EvenPoint } from '../ui/widgets/EvenPoint.tsx'
import { holding, KontraOdds } from '../ui/widgets/KontraOdds.tsx'
import { PushPick } from '../ui/widgets/PushPick.tsx'
import { CardOdds, FortyBars, type MaximLine, Maxims } from '../ui/widgets/RamschOdds.tsx'
import { SayIt } from '../ui/widgets/SayIt.tsx'
import { SitDown } from '../ui/widgets/SitDown.tsx'
import { WhichHand } from '../ui/widgets/WhichHand.tsx'
import {
  Fold,
  Keep,
  Lesson,
  Mat,
  Pause,
  type Question,
  Quiz,
  Say,
  Section,
  Think,
  TrainerLink,
} from './kit.tsx'

export const page = {
  title: 'Skat level 8: the rules of the pub',
  description:
    'Level 8 of a Skat course in English: Kontra and Re, Ramsch and Schieberamsch, Bock rounds, and the questions to ask before the first deal.',
}

const course = lab.course
/** How often a hand with so many jacks or tens pays, out of 100. */
const having = (kind: 'jacks' | 'tens', count: number): number =>
  per100(lab.hands[kind].find((r) => r.count === count)?.pays ?? Number.NaN)
/** How often a hand with so many duds pays, and how often whoever leads to this trick does. */
const duds = (count: number): number =>
  per100(lab.hands.duds.find((r) => r.count === count)?.pays ?? Number.NaN)
const leading = (trick: number): number => per100(course.leaderPays[trick - 1] ?? Number.NaN)
const passing = (i: number): number => per100(hands.passing[i]?.pays ?? Number.NaN)
/** How often somebody pays who hands cards on by this rule, over all three seats. */
const handedOn = (rule: string): number => {
  const rows = hands.rules.bySeat.filter((r) => r.rule === rule)
  return per100(rows.reduce((sum, r) => sum + r.pays, 0) / rows.length)
}
/** How often a seat pays when everybody looks and hands on what the computer would. Forehand exchanges first, the dealer last. */
const seatPays = (seat: number): number =>
  per100(
    hands.rules.bySeat.find((r) => r.seat === seat && r.rule === 'computer')?.pays ?? Number.NaN,
  )
/** What it is worth to look at the skat with so many things in the hand that take tricks. */
const looking = (danger: number): number =>
  Math.round(hands.rules.byDanger.find((r) => r.danger === danger)?.lookIsAhead ?? Number.NaN)

/** German words with what they mean and how they sound. */
const Words = ({ rows }: { rows: readonly (readonly [de: string, en: string])[] }) => (
  <table class="facts words">
    <tbody>
      {rows.map(([de, en]) => (
        <tr key={de}>
          <td lang="de">{de}</td>
          <td>
            <Plain>{rich(en)}</Plain>
          </td>
          <td>
            <SpeakButton text={de} />
          </td>
        </tr>
      ))}
    </tbody>
  </table>
)

/** What a game worth 24 does to the declarer's sheet. */
export const BILL: readonly { said: string; won: number; lost: number }[] = [
  { said: 'Nobody says a word', won: 24, lost: -48 },
  { said: '*Kontra*', won: 48, lost: -96 },
  { said: '*Kontra* and *Re*', won: 96, lost: -192 },
]
const minus = (x: number): string => (x < 0 ? `−${-x}` : `+${x}`)

/** Trumps in a game of hearts, and how many tricks they are worth against anything. */
export const SURE: readonly (readonly [cards: string, tricks: number])[] = [
  ['CJ', 1],
  ['SJ', 0],
  ['SJ H7', 1],
  ['SJ HJ H7', 2],
  ['HJ H9 H8', 1],
  ['HA H10 HK H9', 0],
]

/** What they tell you at the table, in the order of the game. */
export const MAXIMS: Readonly<Record<'early' | 'middle' | 'end', readonly MaximLine[]>> = {
  early: [
    {
      id: 'lead-dud-early',
      verdict: 'wrong',
      says: 'Lead your smallest card first.',
      text: 'You need it at the end. Lead a middle card from a short suit. If you win the trick with it, one dangerous card is gone.',
    },
    {
      id: 'duck-thin-early',
      verdict: 'half',
      says: 'Always stay under the trick.',
      text: 'With four points or less in it, taking the trick costs almost nothing now, and it takes a dangerous card off your hand. Later staying under is better, and with a full in the trick always.',
    },
    {
      id: 'jack-early',
      verdict: 'wrong',
      says: 'Get rid of the jacks early.',
      text: '♣J always wins the trick, ♠J every other time, and whoever has no jack throws what hurts.',
    },
  ],
  middle: [
    {
      id: 'throw-full',
      verdict: 'true',
      says: 'Aces and tens go on other people’s tricks.',
      text: 'As soon as you cannot follow suit, and first the one that has no small card beside it. Whose trick it is hardly matters.',
    },
    {
      id: 'must-take-last',
      verdict: 'half',
      says: 'If you have to take it, take it with your highest card.',
      text: 'As last player, yes, if nothing that is still out beats it. If all your cards of the suit would win, take the cheapest. And if somebody plays after you, take the lowest: perhaps they have to go over it.',
    },
  ],
  end: [
    {
      id: 'lead-dud-late',
      verdict: 'true',
      says: 'Keep a small card for the end.',
      text: 'Before the last two tricks it decides the game. A seven or eight hands the lead to somebody else, a king keeps it.',
    },
  ],
}

/** Three tricks to go, you are on lead. The other cards are all played, except for eight you cannot see. */
export const WAY_OUT = {
  hand: 'H8 SK D9',
  /** Still out: six in two hands, two in the skat. */
  out: 'HA H10 HK HQ D8 D7 SQ S9',
}

/** One reason per hand of the exercise. The numbers beside it come from the measurement. */
export const PUSH_WHY: readonly string[] = [
  '♥A has nothing small beside it and ♠10 only ♠8, so one of each goes. With both hearts away you still sit on ♠10. The two aces look like the most expensive pair, but ♦A has ♦9 and ♦7 under it and could have waited.',
  '♣A and ♥10 both have nothing small beside them. Ace and king together empty the clubs, and that is just as good. ♠A has ♠9 and ♠7 and can wait.',
]

export const QUESTIONS: readonly Question[] = [
  {
    q: 'You play spades, worth 22, and lose. A defender had said *Kontra*, you had said nothing. What goes on your sheet?',
    options: ['Minus 44', 'Minus 88', 'Minus 176'],
    answer: 1,
    why: 'Lost counts twice, and Kontra doubles that: 4 times 22.',
  },
  {
    q: 'What does the declarer need after a *Kontra*?',
    options: ['61 points, as always', '90 points', 'One trick more than before'],
    answer: 0,
    why: 'Kontra changes the bill. The game stays the same.',
  },
  {
    q: 'You think the declarer wins this game in 75 of 100 cases. Kontra?',
    options: ['Yes, a quarter of the time I win a lot', 'No'],
    answer: 1,
    why: 'Even is two in three. Above it every Kontra is a present for the declarer.',
  },
  {
    q: 'A *Ramsch* is over. You have 38 points. What do you write?',
    options: ['Minus 38', 'It depends on the others', 'Nothing'],
    answer: 2,
    why: 'With 40 or less somebody else always has more, or all three are level. You do not pay.',
  },
  {
    q: 'Ramsch, first trick, you are on lead. Which card?',
    cards: 'HJ CK CQ C10 S9 S8 S7 HQ D8 D7',
    options: ['♥J, to get rid of it', '♦7, the smallest', '♥Q, the single card'],
    answer: 2,
    why: 'Hearts are gone after this trick, and next time somebody leads a heart, ♣10 goes on it. The seven is your way out at the end. And ♥J waits until a higher jack falls.',
  },
  {
    q: 'Ramsch. Clubs are led, and you have none. The trick belongs to somebody else for certain. What do you throw?',
    cards: 'DJ S10 S7 H9 H8',
    options: ['♠10', '♦J, before it takes a trick', '♥9'],
    answer: 0,
    why: '♠10 puts ten points on somebody else’s pile, and ♠7 stays, which is harmless. ♦J is a trump and would take this very trick.',
  },
  {
    q: 'Ramsch, trick nine. You are on lead with ♥8 and ♠K. ♥7 has been played, two higher hearts are still out. What now?',
    options: ['♠K, get it over with', '♥8'],
    answer: 1,
    why: 'Nothing smaller is out, something bigger is: whoever has a heart must take it. Then they lead to the last trick, and the skat goes with it.',
  },
  {
    q: 'One player has won the first eight tricks of a Ramsch. You can take the ninth, with 24 points in it. Do you?',
    options: ['No, 24 points are a lot', 'Yes'],
    answer: 1,
    why: 'One trick stops the *Durchmarsch*. With 24 points you are far from paying, and the other one turns plus 120 into a big minus.',
  },
  {
    q: '*Schieberamsch*. You have looked at the skat and hold two jacks. May you hand one of them on?',
    options: ['No, jacks stay', 'Yes, one of them'],
    answer: 0,
    why: 'That is the usual rule. From the rest an ace or a ten goes, first the one that has no small card beside it.',
  },
]

export default function Ramsch() {
  return (
    <Lesson
      id="ramsch"
      lead={
        <>
          What your friends play when no referee is in the room. <i lang="de">Kontra</i> doubles a
          game, <i lang="de">Re</i> doubles it again, and when everybody passes, the player with the
          most points pays. None of it is official. All of it is normal.
        </>
      }
      hero={
        <WhichHand
          hands={[
            { name: 'Kings and queens, no ace', cards: hands.passing[0]!.cards, pays: passing(0) },
            {
              name: 'Three aces, seven small cards',
              cards: hands.passing[1]!.cards,
              pays: passing(1),
            },
          ]}
          why="Kings and queens win tricks they do not want. The three aces look worse and are harmless: beside each of them lies a small card to follow with, and as soon as you run out of a suit you throw them on somebody else’s trick. In a Ramsch small cards are the good ones."
        />
      }
      toc={[
        ['ask', 'Ask first', 'Erst fragen'],
        ['kontra', 'Kontra and Re'],
        ['pays', 'When it pays', 'Wann es sich lohnt'],
        ['re', 'Partner and Re'],
        ['ramsch', 'Ramsch'],
        ['game', 'A whole Ramsch', 'Ein ganzer Ramsch'],
        ['gold', 'What is gold', 'Was Gold wert ist'],
        ['lead', 'Early, middle, end', 'Anfang, Mitte, Schluss'],
        ['out', 'The way out', 'Vom Spiel kommen'],
        ['push', 'Schieberamsch'],
        ['bock', 'Bock rounds', 'Bockrunden'],
        ['mat', 'Beer mat', 'Bierdeckel'],
        ['quiz', 'Quiz'],
      ]}
    >
      <Section id="ask" title="Ask before the first deal">
        <p>
          Nothing on this page is in the official rules. Every table has its own version and takes
          it for the normal one. So ask before the first deal. Nobody minds, and you sound like
          somebody who has played before. Two questions get you through the evening:
        </p>
        <Words
          rows={[
            [
              'Spielt ihr mit Kontra, Ramsch und Bock?',
              'Do you play with Kontra, Ramsch and Bock?',
            ],
            ['Wie spielt ihr das?', 'How do you play this? For everything nobody has mentioned'],
          ]}
        />
        <p class="cap">
          Roughly: shpeelt eer mitt KON-trah, rahmsh oont bock? Vee shpeelt eer dahss?
        </p>
        <p>
          The long version has seven. Tap a question to see what they may answer, and what it
          changes for you.
        </p>
        <SitDown />
        <p>
          Then play it their way. From here on this page uses the most common version. The{' '}
          <TrainerLink to="play">trainer</TrainerLink> plays by it too, if you set the rules to
          “Pub”.
        </p>
      </Section>

      <Section id="kontra" title="Kontra doubles the bill, not the task">
        <p>
          The declarer has named the game. A defender thinks it will be lost and says{' '}
          <i lang="de">Kontra</i>. From now on it counts double, for both defenders. Nothing else
          changes: the declarer needs 61, trumps are trumps, and you still play two against one.
        </p>
        <p>
          The declarer may think that the defender is wrong. Then the answer is <i lang="de">Re</i>,
          and it counts double again.
        </p>
        <Say id="wers-glaubt" />
        <table class="facts num">
          <thead>
            <tr>
              <th scope="col">A game worth 24</th>
              <th scope="col" class="r">
                won
              </th>
              <th scope="col" class="r">
                lost
              </th>
            </tr>
          </thead>
          <tbody>
            {BILL.map((b) => (
              <tr key={b.said}>
                <th scope="row">{rich(b.said)}</th>
                <td class="r">{minus(b.won)}</td>
                <td class="r">
                  <b>{minus(b.lost)}</b>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <p>
          This is the declarer’s line on the sheet. Lost counts twice, as always, and the words
          double that. A defender writes nothing, won or lost. If your Kontra was wrong, the
          declarer gets 48 instead of 24, and you pay for it when the sheet is settled.
        </p>
        <h3>Who, and until when</h3>
        <p>
          <b>Who.</b> At many tables only a defender who has bid. Whoever said <i lang="de">weg</i>{' '}
          to 18 has given up the right to double as well, so that nobody passes with a strong hand
          and lies in wait. Rearhand may still double if somebody else had already said 18: nobody
          has asked for it.
        </p>
        <p>
          <b>Until when.</b> As long as the defender still holds all ten cards. With your first card
          on the table it is too late. <i lang="de">Re</i> is said at once or not at all. So when
          you play alone and lead: name the game, look up, and then play the card.
        </p>
        <Fold title={<Both en="What else you may meet" de="Was dir sonst noch begegnet" side />}>
          <p>
            Some tables go on after Re, with words like <i lang="de">Supra</i> or{' '}
            <i lang="de">Hirsch</i>, and each of them doubles once more. Ask what the word costs
            before you nod.
          </p>
          <p>
            Many tables treat a <i lang="de">Null</i> like any other game, some allow no Kontra
            against it.
          </p>
          <p>
            In a <i lang="de">Ramsch</i> nobody says Kontra. There is no declarer to doubt.
          </p>
        </Fold>
      </Section>

      <Section id="pays" title="Two out of three">
        <p>
          A lost game costs twice its value, so two wins pay for one loss. A declarer who wins two
          of three such games comes out even, and then doubling changes nothing. So the question
          before you open your mouth: with the ten cards I am looking at, does this game win less
          than two times in three?
        </p>
        <EvenPoint />
        <h3>Count trumps, not tricks</h3>
        <p>
          What in your hand tells you that? We had whole evenings bid and played, and looked at what
          one defender had held:
        </p>
        <KontraOdds />
        <p>
          <b>Four trumps are the line, five are a Kontra.</b> With two or three the missing ones are
          split, and that is what the declarer hopes for. If you have none at all, somebody else has
          them, and often it is your partner.
        </p>
        <p>
          What turns four trumps into a Kontra is a suit you do not have:{' '}
          <b class="num">{holding('4 trumps and an empty side suit')}</b> instead of{' '}
          <b class="num">{holding('4 trumps, no empty side suit')}</b>. You trump early, and your
          partner leads it again.
        </p>
        <p>
          In a <b>Grand</b> two jacks are the line, and the aces beside them decide: without one the
          declarer wins <b class="num">{holding('2 jacks, no ace')}</b>, with one{' '}
          <b class="num">{holding('2 jacks and an ace')}</b>, with two or more{' '}
          <b class="num">{holding('2 jacks and two or more aces')}</b>. With one jack or none you
          say nothing.
        </p>
        <Think title="Why the number counts more than the strength">
          <p>
            <T>
              The declarer can see that ♣J and ♠J are missing, and has bid all the same. That is
              priced in. What nobody can see is how the missing trumps are split. Four or five of
              them in my hand, that is the news.
            </T>
          </p>
        </Think>
        <Fold
          title={
            <Both
              en="What people say, and what we counted"
              de="Was man so sagt, und was wir gezählt haben"
              side
            />
          }
        >
          <p>
            <b>“Count your sure tricks.”</b> A trump is a sure trick if you hold as many smaller
            ones beside it as there are higher ones out. Each higher one costs you a small card, and
            then yours is the highest.
          </p>
          <table class="facts num">
            <thead>
              <tr>
                <th scope="col">Hearts are trumps, you hold</th>
                <th scope="col" class="r">
                  sure tricks
                </th>
              </tr>
            </thead>
            <tbody>
              {SURE.map(([cards, tricks]) => (
                <tr key={cards}>
                  <th scope="row">
                    {rich(
                      parseCards(cards)
                        .map((c) => cardText(c))
                        .join(' '),
                    )}
                  </th>
                  <td class="r">{tricks}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p>
            It hardly matters. With four trumps, one of them a sure trick, the declarer won{' '}
            <b class="num">{holding('4 trumps, 1 sure trick')}</b> of 100, with two sure tricks{' '}
            <b class="num">{holding('4 trumps, 2 sure tricks')}</b>. High cards among the four do
            help a little: with at most one jack, ace or ten the declarer won{' '}
            <b class="num">{holding('4 trumps, at most 1 top one')}</b>, with three or more{' '}
            <b class="num">{holding('4 trumps, 3 or more top ones')}</b>.
          </p>
          <p>
            <b>“I have two aces.”</b> The declarer knows. With no ace against it the game wins{' '}
            <b class="num">{holding('0 aces outside')}</b>, with one{' '}
            <b class="num">{holding('1 ace outside')}</b>, with two{' '}
            <b class="num">{holding('2 aces outside')}</b>.
          </p>
          <p>
            <b>“The word gives your trumps away.”</b> We had 188 such games played twice. In silence
            the declarer won 46 of 100, after the Kontra 50. That is too small a difference to be
            sure of.
          </p>
        </Fold>
        <h3>Would you say it?</h3>
        <p>
          Between 60 and 67 a Kontra earns next to nothing, and a declarer who is stronger than you
          thought says <i lang="de">Re</i>. So keep quiet when it is close. In these hands you are
          allowed to speak: the bidding was past 18 before you were asked, or your table lets
          everybody.
        </p>
        <SayIt
          hands={SAID}
          source="Each hand was dealt again and again, with other cards around it, bid and played by three computer players."
        />
      </Section>

      <Section id="re" title="Your partner’s Kontra, and your own Re">
        <p>
          When your partner says it, you have learned something too: the trumps are over there. From
          now on you play for that hand.
        </p>
        <ul>
          <li>
            <b>Make the declarer trump.</b> Lead the suit the declarer has run out of. Every trump
            that goes there is missing later against your partner.
          </li>
          <li>
            <b>Smear.</b> Your fulls go on your partner’s tricks, and with a Kontra there will be
            some.
          </li>
          <li>
            <b>Bring them in.</b> On lead, look for the suit in which your partner can win or trump.
          </li>
        </ul>
        <h3>When you play alone and hear it</h3>
        <Think title="Before I say Re">
          <p>
            Somebody has looked at ten cards and thinks that I lose. What do they hold? I give them
            every trump I am missing, all in one hand, and play the game through in my head. If it
            still stands, I say <i lang="de">Re</i>. If it only stands when the trumps are split, I
            say nothing and play.
          </p>
        </Think>
        <p>
          In the auction a thin game costs more now. You will hear the word when the trumps lie
          badly, and not when they lie well. If only your lost games were doubled, you would have to
          win four out of five. It is never that bad, but leave the last number to somebody else.
        </p>
        <Pause id="ramsch" title="That was Kontra">
          A good place to stop for today. The drill{' '}
          <TrainerLink to="drill-kontra-or-not">Kontra or not?</TrainerLink> is about what you have
          read so far. The rest of this page is about the deals that nobody wants to play: Ramsch.
        </Pause>
      </Section>

      <Section id="ramsch" title="Ramsch: the most points pay">
        <p>
          Everybody has said <i lang="de">weg</i>. By the official rules the cards are thrown in and
          the next player deals. Here you play them as a <i lang="de">Ramsch</i>, which means junk.
        </p>
        <table class="facts">
          <tbody>
            <tr>
              <th scope="row">Trumps</th>
              <td>Only the four jacks, as in Grand</td>
            </tr>
            <tr>
              <th scope="row">Partner</th>
              <td>None. Everybody plays alone</td>
            </tr>
            <tr>
              <th scope="row">Play</th>
              <td>Forehand leads, and you follow suit, as always</td>
            </tr>
            <tr>
              <th scope="row">Skat</th>
              <td>Nobody looks. It goes to whoever wins the last trick</td>
            </tr>
            <tr>
              <th scope="row">Score</th>
              <td>
                Whoever has the most card points writes them down as minus. The others write nothing
              </td>
            </tr>
          </tbody>
        </table>
        <p>
          If two are level at the top, both pay. With 40 each nobody does. If somebody has not won a
          single trick, the loser pays double. That player is the <b lang="de">Jungfrau</b>, the
          maiden, and there was one in {per100(course.maiden)} of 100 deals.
        </p>
        <h3>Forty is safe</h3>
        <p>
          There are 120 points. If you have 40 or fewer, the others share at least 80, so one of
          them has as many as you or more. You never pay. With 60 or more you always do.
        </p>
        <FortyBars />
        <p>
          So you do not need an empty pile. Three cheap tricks are allowed, as long as you stop in
          time.
        </p>
        <h3>If one player takes everything</h3>
        <p>
          All ten tricks for one player are a <b lang="de">Durchmarsch</b>, a march through: plus
          120, and nobody pays. So when five tricks are over and all five lie in front of the same
          player, somebody has to take one, even a fat one.
        </p>
        <Say id="einer-muss" />
        <p>
          With 30 points you are far from the top, and the other one goes from plus 120 to minus
          180, because the third player has no trick at all.
        </p>
      </Section>

      <Section id="game" title="A whole Ramsch, card by card">
        <p>{OUT_IN_TIME.intro}</p>
        <div class="wide">
          <GameStepper game={OUT_IN_TIME} />
        </div>
      </Section>

      <Section id="gold" title="The seven is gold, the jack is trouble">
        <p>
          High cards win tricks, and here tricks cost. A small card stays under what others play,
          and at the end it hands the lead to somebody else. People say that sevens, eights and
          nines are gold. We asked every card:
        </p>
        <CardOdds />
        <p>
          The seven is worth more than any other card. The worst is the jack, although its bar does
          not show it, because people pass with a jack only if the rest is weak. Without a jack a
          hand pays in <b class="num">{having('jacks', 0)}</b> of 100, with one in{' '}
          <b class="num">{having('jacks', 1)}</b>, with two in{' '}
          <b class="num">{having('jacks', 2)}</b>.
        </p>
        <p>
          Eights and nines count by their number. With one dud, one <i lang="de">Lusche</i>, a hand
          pays in <b class="num">{duds(1)}</b> of 100, with three in <b class="num">{duds(3)}</b>,
          with six in <b class="num">{duds(6)}</b>.
        </p>
        <Think title="Ten cards, nobody has bid">
          <p>
            {rich(
              '♠10 ♠K ♠Q: nothing underneath. When spades are led I win, with whatever the others throw on it. That is my problem suit. ♥9 ♥8 ♥7: nobody can make me win a heart. And ♦K is alone. One round of diamonds, and after that I throw spades on it.',
            )}
          </p>
        </Think>
        <Fold title={<Both en="The price of passing" de="Was Passen kostet" side />}>
          <p>
            At the official table <i lang="de">weg</i> costs nothing. Here it can be the start of a
            Ramsch. When the two others have passed, forehand decides: play for 18, or let the junk
            begin. We gave that choice to{' '}
            <b class="num">{hands.price.deals.toLocaleString('en-US')}</b> forehands that would pass
            at the official table. In <b class="num">{per100(hands.price.gameIsBetter)}</b> of 100
            the thin game was better, by <b class="num">{Math.round(hands.price.gain)}</b> points
            per deal.
          </p>
          <p>
            So I ask myself: would I win a game for 18 four times in ten? Then it costs me about 14
            points per deal. And the Ramsch? With one dud or two it costs more than that, so I say
            18. And nobody can say Kontra: at this table both have given that up.
          </p>
        </Fold>
      </Section>

      <Section id="lead" title="The lead is a hot potato">
        <p>
          In a Ramsch nobody wants to be on lead. At first it hardly matters: whoever leads to the
          third trick pays in <b class="num">{leading(3)}</b> of 100 deals. Whoever leads to the
          last one pays in <b class="num">{leading(10)}</b>. Most tricks hold about ten points, the
          last one <b class="num">{Math.round(course.trickPoints[9]!)}</b>, and the skat brings
          another <b class="num">{Math.round(course.skatPoints)}</b>.
        </p>
        <Say id="letzten-hunde" />
        <p>
          Everybody at the table has advice for that. We had each piece and its opposite played in
          the same positions, hundreds of times. The number is what following it was worth on your
          sheet, each time.
        </p>
        <h3>Tricks 1 to 3: clear up</h3>
        <Maxims lines={MAXIMS.early} />
        <Keep title="Your jacks">
          <p>{JACKS_IN_A_RAMSCH}</p>
        </Keep>
        <h3>Tricks 4 to 7: throw</h3>
        <Maxims lines={MAXIMS.middle} />
        <h3>Tricks 8 to 10: get out</h3>
        <Maxims lines={MAXIMS.end} />
      </Section>

      <Section id="out" title="A way out you can count on">
        <p>
          A card gives the lead away for certain if nothing smaller of its suit is out and at least
          three bigger ones are. Two of them may lie in the skat, and then somebody still has to go
          over yours.
        </p>
        <PickCard
          prompt={
            <T>
              Three tricks to go, you lead, and all jacks are gone. ♥7 and ♥9 have been played, ♠A
              and ♠10 too. In diamonds only ♦7 and ♦8 are still out. Which card gets you off lead
              for certain?
            </T>
          }
          hand={WAY_OUT.hand}
          answers={{
            H8: {
              best: true,
              text: '♥7 is gone, so every heart that is still out is higher. Four are out and only two cards can lie in the skat, so somebody has to take the trick.',
            },
            SK: {
              text: 'Ace and ten are gone. ♠K is the highest spade now, and the trick is yours.',
            },
            D9: {
              text: 'Both diamonds that are out are smaller. Here a nine wins, and that is what makes a Ramsch hard.',
            },
          }}
          otherwise=""
        />
        <Keep title="One line after every trick">
          <p>
            <T>
              Say four things to yourself while somebody collects the cards: roughly how many points
              each has, how many jacks are still out, which small cards are gone in your suits, and
              your way out. “Left thirty, me ten, two jacks, ♠7 gone, out with ♥8.”
            </T>
          </p>
        </Keep>
      </Section>

      <Section id="push" title="Schieberamsch: the skat goes round first">
        <p>
          <i lang="de">Schieben</i> is to push. Before the first card forehand picks up the skat,
          looks at it, and hands two cards on to the next player. Middlehand does the same with
          those two, then the dealer. What the dealer puts down is the skat. Jacks may not be handed
          on.
        </p>
        <p>
          Whoever does not want to look says <i lang="de">Ich schiebe</i> and hands the skat on
          unseen. That doubles the deal, and the next one who does it doubles it again.
        </p>
        <h3>What to hand on</h3>
        <p>
          <T>
            **Aces and tens, and first of all those with nothing small beside them.** With ♠A ♠9 ♠7
            you can stay under twice before it hurts. With ♥A ♥K you cannot do it once. **Never the
            small ones:** at the end a seven is the card that gets you off lead.
          </T>
        </p>
        <PushPick why={PUSH_WHY} />
        <p>
          If you do not want to think at all, hand on the two most expensive cards. Whoever did that
          paid <b class="num">{handedOn('expensive')}</b> times in 100. The computer with all its
          calculations paid <b class="num">{handedOn('computer')}</b> times, and whoever did not
          look at all <b class="num">{handedOn('unseen')}</b>.
        </p>
        <h3>When not to look</h3>
        <p>
          A deal that counts double is good for whoever pays less often than the others. But unseen
          you keep your two worst cards as well. So count what takes tricks in your hand: every
          jack, and every suit with an ace or a ten and nothing small. With none of these it made no
          difference in our deals. With one of them looking was worth{' '}
          <b class="num">{looking(1)}</b> points on the sheet, with two{' '}
          <b class="num">{looking(2)}</b>, with three <b class="num">{looking(3)}</b>.
        </p>
        <p>
          Whoever exchanges last is better off: the dealer paid in <b class="num">{seatPays(2)}</b>{' '}
          of 100 deals, forehand in <b class="num">{seatPays(0)}</b>. And only the dealer knows the
          skat, and so what the last trick is worth.
        </p>
      </Section>

      <Section id="bock" title="Bock rounds, in five sentences">
        <p>
          In a <i lang="de">Bockrunde</i> every game counts double. It lasts one round, until
          everybody has dealt once. It starts after something rare, for example a game that ends 60
          to 60 or a lost Kontra, and every table has its own list. Often a round of Ramsch follows,
          and in it anybody may announce a <i lang="de">Grand Hand</i> instead. You play as always,
          two in three is still the line, and only the bill is bigger.
        </p>
        <Fold
          title={
            <Both
              en="What you will hear at such a table"
              de="Was du an so einem Tisch hörst"
              side
            />
          }
        >
          <Words rows={TABLE_TALK.slice(1)} />
        </Fold>
      </Section>

      <Mat
        title="Kneipenregeln"
        en="The rules of the pub"
        lines={[
          'Ask first: Kontra, Ramsch, *Schieben*, who gets the skat',
          'Kontra with **five** trumps, or with four and an empty suit. Before your first card',
          'Re: only if it stands with all missing trumps in one hand',
          'Ramsch: up to **40** you are safe, from **60** you pay',
          'Fulls go on other people’s tricks',
          'The highest jack goes on an empty trick, the others wait',
          'The last trick is the fattest: keep a small card to get out',
          'One player takes everything: take one trick, whatever is in it',
        ]}
      />
      <Section id="quiz" title="Check yourself">
        <Quiz questions={QUESTIONS} />
      </Section>
    </Lesson>
  )
}
