import { LAST_JACK, SEVEN_OF_SPADES } from '../content/games/grand.ts'
import { parseCards } from '../engine/cards.ts'
import { Both } from '../ui/both.tsx'
import { Hand } from '../ui/cards.tsx'
import { GameStepper } from '../ui/GameStepper.tsx'
import { PickCard } from '../ui/PickCard.tsx'
import { rich, T } from '../ui/rich.tsx'
import { CounterSuit } from '../ui/widgets/CounterSuit.tsx'
import {
  ACE_LEAD,
  CountBars,
  FIVE_PARTS,
  grandWin,
  JackAceTable,
  LEAD_IN_GRAND,
  per100,
} from '../ui/widgets/GrandOdds.tsx'
import { HOLE_ROWS, HoleCost } from '../ui/widgets/HoleCost.tsx'
import { NullDiscard } from '../ui/widgets/NullDiscard.tsx'
import { RuleOfFive } from '../ui/widgets/RuleOfFive.tsx'
import { SeatRace } from '../ui/widgets/SeatRace.tsx'
import { SuitTester } from '../ui/widgets/SuitTester.tsx'
import { ThreeReadings } from '../ui/widgets/ThreeReadings.tsx'
import {
  Keep,
  Lesson,
  Mat,
  Pause,
  type Question,
  Quiz,
  Say,
  Section,
  Table,
  Think,
  TrainerLink,
} from './kit.tsx'

export const page = {
  title: 'Skat level 6: Grand and Null',
  description:
    'Sixth of eight Skat lessons in English. When only the jacks are trumps and when nothing is: how to spot a Grand or a Null in a hand, how to play them and how to break them, with playable examples, two annotated games and a quiz.',
}

export const QUESTIONS: Question[] = [
  {
    q: 'You are in forehand and hold a good Grand with one. The other player has just said 44. May you still say *ja*?',
    options: [
      'No, a Grand is worth 24',
      'Yes, up to 48',
      'Only if the skat helps',
      'Yes, up to 72',
    ],
    answer: 1,
    why: 'With one, game two, times 24 is 48. Saying *ja* to anything up to 48 is covered.',
  },
  {
    q: 'You lead. What does the rule of five say about this hand?',
    cards: 'SJ HJ CA C10 C9 SA HA H8 D9 D7',
    options: ['4, leave it', '5, think about it', '6, play it', '7, play it'],
    answer: 2,
    why: 'Two jacks, three aces and the lead make six. ♣J, which would count double, is missing.',
  },
  {
    q: 'You are playing a Grand. ♣J has caught one of the two missing jacks, ♠J is still out and ♦J is your last one. You hold ♥A, ♥10, ♥K and ♥9. What now?',
    options: ['♦J, to get ♠J out of the way', '♥A, and keep ♦J', '♥9, to see who has what'],
    answer: 1,
    why: '♠J takes one trick whatever happens. ♦J brings you back in after that, so it is the last card you give up.',
  },
  {
    q: 'Your Grand has five losing tricks. What does that tell you?',
    options: [
      'Nothing, Grands are always close',
      'Fine, there are ten tricks',
      'Five times fourteen is 70, so there has to be a better plan or a different game',
    ],
    answer: 2,
    why: 'Every losing trick attracts a full. Four of them cost about 56 and fit under 60, five do not.',
  },
  {
    q: 'You defend a Grand. The declarer runs clubs and your partner’s first discard is ♥8. You get in with ♠A. What do you lead?',
    options: ['A heart', 'A diamond', 'A club', 'Another spade'],
    answer: 1,
    why: '♥ asks for the other red suit. At a table without the counter-suit convention, ask your partner after the deal what ♥8 was meant to say.',
  },
  {
    q: 'You defend a Grand. The declarer runs diamonds, you have none left and hold these cards. What goes first?',
    cards: 'H10 H7 S9 S8 CK CQ',
    options: ['♥7', '♠9', '♣K', '♥10'],
    answer: 1,
    why: 'The two spades protect nothing. ♥7 is the card you give to the declarer’s ♥A so that ♥10 survives.',
  },
  {
    q: 'Null. Which of these spade holdings is watertight?',
    options: ['8 9 10', '7 9 J', '7 10 J', '9 alone'],
    answer: 1,
    why: 'Lowest card a seven, second at most a nine, third at most a jack. The others fail at the first or the second round.',
  },
  {
    q: 'You are in forehand and play Null. Everything is tight except a lone ♣8. What do you lead?',
    options: ['A seven, that is always safe', '♣8', 'Your longest suit'],
    answer: 1,
    why: 'Out with it. It loses to anything but ♣7, and the hole is gone before anybody can use it.',
  },
  {
    q: 'The bidding stopped at 24 and you are the declarer. After the skat your hand is a perfect Null. What can you announce?',
    options: ['Null, 23', 'Null open, 46', 'Either of them'],
    answer: 1,
    why: 'Null is worth 23 and does not cover 24. With open cards it is worth 46. Those are fixed values, and nothing adds to them.',
  },
  {
    q: 'Null. Your partner leads ♣8, the declarer plays ♣7. You hold ♣A, ♣Q and ♣9. Which one do you play?',
    options: ['♣9, it is enough', '♣A or ♣Q'],
    answer: 1,
    why: 'Win with a high card and keep ♣9. It is the one that gets under what the declarer still has.',
  },
]

const NULL_VALUES: [string, string, number][] = [
  ['Null', 'after the skat, cards hidden', 23],
  ['Null Hand', 'without the skat', 35],
  ['Null ouvert', 'after the skat, cards on the table', 46],
  ['Null ouvert Hand', 'without the skat, cards on the table', 59],
]

/** Shares of won games when ♣J has caught only one jack; see the test for the method. */
export const KEEP_JACK = { deals: 500, split: 233, keep: 187, force: 13 } as const
const pct = (n: number): number => Math.round((100 * n) / KEEP_JACK.split)

/** The most frequent weak spot of a Null, measured with hidden and with open cards. */
export const EIGHT = HOLE_ROWS.find((r) => r.label === 'lone 8')!
/** Points per deal in the long run: the value for a win, twice the value for a loss. */
export const onAverage = (value: number, lost: number): number =>
  Math.round((value * (100 - lost) - 2 * value * lost) / 100)

export default function Grand() {
  return (
    <Lesson
      id="grand"
      lead="In Grand only the four jacks are trumps. In Null there are no trumps, and you win by taking no trick at all. After this page you see both in hands that used to look like a mediocre suit game."
      hero={
        <>
          <ThreeReadings />
          <p class="tr-cap">
            Ten cards, the skat unseen, and you lead. Per deal: what the game pays if it is won,
            minus twice that if it is lost, on average over 1,000 simulated deals. Schneider counts
            one step more, so the average can be higher than the value.
          </p>
        </>
      }
      toc={[
        ['jacks', 'Tempo'],
        ['five', 'Grand or not', 'Grand oder nicht'],
        ['play', 'Playing a Grand', 'Einen Grand spielen'],
        ['aces', 'Against a Grand', 'Gegen einen Grand'],
        ['null', 'Null'],
        ['wall', 'Watertight', 'Sicher'],
        ['holes', 'Holes', 'Lücken'],
        ['attack', 'Against a Null', 'Gegen einen Null'],
        ['open', 'Open cards', 'Offene Karten'],
        ['mat', 'Beer mat', 'Bierdeckel'],
        ['quiz', 'Quiz'],
      ]}
    >
      <Section id="jacks" title="Four trumps, and then the long suits run">
        <p>
          In a suit game eleven trumps keep everybody busy. In a Grand there are four, and they are
          gone after two or three tricks. From then on the highest card of a suit wins, then the
          next one, then the next.
        </p>
        <p>
          A long suit from the top is called a <i lang="de">Flöte</i>, a flute. You play it note by
          note, and the others can only listen and throw their cards away. It needs one thing: you
          have to be on lead when the jacks are gone.
        </p>
        <figure class="wide">
          <SeatRace />
          <figcaption style={{ marginTop: '10px' }}>
            One deal, two leads. After the first card everybody plays as well as possible, with open
            cards.
          </figcaption>
        </figure>
        <p>
          Players call this tempo. In a suit game you have trumps to spare and can win back later
          what you lose now. Here the side that gets to play its suit first plays it to the end. If
          everybody could see all the cards, the lead alone would add about {LEAD_IN_GRAND} wins in
          100 to an even Grand. So count the cards that bring you back on lead, jacks and aces, as
          carefully as you count points.
        </p>
        <p>
          The base value is 24, and the cheapest Grand, with or without one, is worth 48. For the
          same money you would have to play clubs with three.
        </p>
      </Section>

      <Section id="five" title="The rule of five finds the candidates">
        <p>
          Count what wins tricks by itself: every jack one, every ace one, {rich('♣J')} one more,
          and one for the lead if you are in forehand. <b>Five</b>: think about it.{' '}
          <b>Six or more</b>: play it.
        </p>
        <Say id="oma-blatt">
          {rich(
            'For the hands where the question does not come up: ♣J, ♠J, three aces and the lead. Put it down and say thank you.',
          )}
        </Say>
        <RuleOfFive />
        <p>How good is the rule? We dealt a few thousand hands and let the computer play them:</p>
        <CountBars />
        <p>
          Good, and best at the ends. Six is a game, seven a very good one. Five needs a second
          look: with four or more jacks and aces it won {FIVE_PARTS[0]} of 100. Where {rich('♣J')}{' '}
          and the lead have to make up the number, we estimate about {FIVE_PARTS[1]}, hardly better
          than a coin toss. So split the count into what you hold:
        </p>
        <JackAceTable />
        <p>
          Aces beat jacks. Two jacks and three aces win {per100(grandWin(2, 3, true))} of 100, four
          jacks without an ace only {per100(grandWin(4, 0, true))}, because after the jacks there is
          nothing left to play.
        </p>
        <p>
          The lead helps the hands with few jacks: with one jack and four aces it is the difference
          between {per100(grandWin(1, 4, true))} and {per100(grandWin(1, 4, false))}. With three
          jacks or four you get in whenever you like, and the lead gains you nothing. The computer
          picks its first card from a handful of imagined deals and probably makes too little of the
          lead, so trust it a bit more than these numbers do.
        </p>
        <p>
          The rule does not see length. Five cards from the top fill half a Grand, and the count
          does not mention them. Let it find the hand, and then ask what you are going to lead in
          tricks four to eight.
        </p>
        <p>
          All these numbers are for Grands with the skat picked up. From the hand the game pays{' '}
          <b class="num">72</b> instead of <b class="num">48</b>, but you play with what you have.
          So leave the skat only if nothing in the hand needs repair: no bare ten, no suit in which
          you lose two tricks.
        </p>
      </Section>

      <Section id="play" title="Your last jack is the way back in">
        <p>Four situations cover most of what you do with jacks:</p>
        <ul>
          <li>
            <b>You hold {rich('♣J')} and one lower jack.</b> Lead {rich('♣J')} once. In 52.6% of all
            deals each defender has one of the two missing jacks, and both fall. If only one falls,
            stop, and keep your last jack.
          </li>
          <li>
            <b>You hold {rich('♣J and ♠J')}.</b> Pull. If one round does not take both missing
            jacks, the second one does.
          </li>
          <li>
            <b>A jack that beats your last one is out.</b> Leave it alone. It takes one trick
            whatever you do. What matters is how many fulls you have home by then.
          </li>
          <li>
            <b>You have a single jack.</b> Play your suits and keep it.
          </li>
        </ul>
        <p>
          The third case is where Grands are given away, because it feels like drawing trumps. We
          took the hand from the game below and dealt the other cards {KEEP_JACK.deals} times. In{' '}
          {KEEP_JACK.split} deals one defender had both missing jacks, so {rich('♣J')} caught only
          one of them. This is how those deals ended:
        </p>
        <figure>
          <ul class="bars" style={{ '--label': '9.5rem' }} aria-label="Share of Grands won">
            <li>
              <span>{rich('Keep ♦J, run spades')}</span>
              <span class="track">
                <span class="fill" style={{ width: `${pct(KEEP_JACK.keep) * 0.8}%` }} />
                <span class="val num">{pct(KEEP_JACK.keep)}% won</span>
              </span>
            </li>
            <li class="low">
              <span>{rich('Lead ♦J to drive ♠J out')}</span>
              <span class="track">
                <span class="fill" style={{ width: `${pct(KEEP_JACK.force) * 0.8}%` }} />
                <span class="val num">{pct(KEEP_JACK.force)}% won</span>
              </span>
            </li>
          </ul>
          <figcaption style={{ marginTop: '12px' }}>
            Open cards, best play by everybody after that decision. Exact splits would give 47.4% of
            all deals.
          </figcaption>
        </figure>
        <p>
          Then count what you are going to lose. In a Grand you count losing <b>tricks</b>, because
          they all cost about the same: somebody always has a full to add. Regulars reckon fourteen
          points each. Four of them make 56 and fit under 60. Five make 70 and do not.
        </p>
        <Think title="Thinking before the first card">
          <p>
            <T>
              Which cards bring me back in? ♣J, ♥A, and ♦J once the higher ones are gone. What do
              they lead when they get in? Clubs or diamonds, and I have one club and no diamond. So
              they can hurt me once in clubs, and in diamonds only my jack helps.
            </T>
          </p>
          <p>
            <T>That settles it: ♦J is not for attack. It stays until a fat diamond trick comes.</T>
          </p>
        </Think>
        <h3>
          <Both en={LAST_JACK.title} de={LAST_JACK.titleDe} side />
        </h3>
        <p>{LAST_JACK.intro}</p>
        <div class="wide">
          <GameStepper game={LAST_JACK} />
        </div>
      </Section>

      <Section id="aces" title="Against a Grand, the table expects an ace">
        <p>
          Now you defend. The declarer has a long suit and wants the lead. In a suit game a side ace
          can wait for its moment. Here the moment may never come: once the flute plays, you do not
          get in again, and the ace ends up under a card you do not like.
        </p>
        <Say id="grand-aesse" />
        <PickCard
          prompt={rich(
            'The declarer plays a Grand and sits on your right. You lead, your partner plays next. Which card?',
          )}
          hand="DJ HA H10 HQ S10 S8 C9 C8 D9 D7"
          answers={{
            HA: {
              best: true,
              text: 'Eleven points at once, and ♥10 right after it. Your partner sees that you own the suit and can put points on it.',
            },
            H10: {
              fine: true,
              text: 'It wins as well, but your partner does not know that you hold ♥A and will be afraid to put points on it. Ace first, then the ten.',
            },
            S8: {
              text: 'Short to the friend is for suit games, where you want to trump later. Here you would give up the lead and wait for your hearts to be useful.',
            },
            DJ: {
              text: 'You would be pulling jacks for the declarer. ♦J can still catch a fat trick if it is left alone.',
            },
            HQ: {
              text: 'Your partner could use a trick, but you do not know who wins this one. ♥A is much safer.',
            },
          }}
          otherwise="That gives the lead away before you have cashed anything. You hold ♥A and ♥10: 21 points that may never come again."
        />
        <p>
          Does the saying hold? We let a defender with an ace lead it, went back, let the same
          defender lead the best other card, and did that {ACE_LEAD.n} times. The Grand went down{' '}
          {per100(ACE_LEAD.first)} times out of 100 with the ace and {per100(ACE_LEAD.second)} times
          without it. That is no measurable difference. An ace with nothing behind it is a matter of
          taste, an ace with its ten is a good lead, and nobody at the table will blame you for
          either.
        </p>
        <p>No ace? Lead your strongest suit and hope that the ace sits with your partner.</p>

        <h3>Leave a small card beside every ten</h3>
        <p>
          While the declarer plays the long suit, you keep throwing cards away, and every one of
          them is a decision. Throw duds from suits in which you have nothing. The small card beside
          a ten is no dud: it goes under the declarer’s ace, so that the ten can win the next round.
        </p>
        <PickCard
          prompt={rich(
            'Against a Grand. The declarer has pulled one round of jacks and is running diamonds: ♦A, ♦7, now ♦8. Nobody can follow any more, your partner has just thrown ♥K. You play last. What do you throw?',
          )}
          hand="SJ CA CQ C7 S8 H10 H8"
          answers={{
            S8: {
              best: true,
              text: 'The one card that protects nothing. ♥10 keeps its small companion, and ♣A keeps the suit together.',
            },
            C7: {
              fine: true,
              text: 'But ♣7 is the card you give away when clubs are led and you do not want to spend ♣Q. ♠8 has no job at all.',
            },
            H8: {
              text: 'Now ♥10 stands alone and falls to ♥A. Over many layouts of the hidden cards you beat the Grand only about half as often this way as with ♠8.',
            },
            CQ: { text: 'Three points for the declarer, when a card without points was at hand.' },
            SJ: {
              text: 'It would win this trick, but there are only six points in it. ♣J is gone, so nothing beats ♠J any more, and it takes a trick whenever you like. Wait for a fatter one.',
            },
            CA: { text: 'Eleven points for the declarer.' },
            H10: { text: 'Ten points for the declarer. Tens go on your partner’s tricks.' },
          }}
          otherwise="Look for the card that protects nothing."
        />

        <h3>The first card you throw is a letter to your partner</h3>
        <p>
          In a Grand many tables play <i lang="de">Gegenfarbe</i>, the counter-suit. The first suit
          you throw asks for the other suit of the same color:{' '}
          {rich('♦ asks for ♥, ♥ for ♦, ♠ for ♣ and ♣ for ♠')}. You part with what you do not need
          and ask for what you have. It is a convention and nobody is obliged to play it, so ask
          before the first Grand of the evening: <i lang="de">Spielt ihr Gegenfarbe?</i>
        </p>
        <CounterSuit />
        <Pause id="grand" title="That was the Grand">
          A good place to stop for today. The drill{' '}
          <TrainerLink to="drill-grand-or-suit">Which game is it?</TrainerLink> is about what you
          have read so far. The second half of this page is another game altogether: Null.
        </Pause>
      </Section>

      <Section id="null" title="In Null you win by losing every trick">
        <p>
          <i lang="de">Null</i> has no trumps and no points. The declarer must not take a single
          trick. The jacks go home to their suits, and the ten drops to its natural place between
          nine and jack.
        </p>
        <Say id="null-ist-gut" />
        <Table>
          <div class="no">
            <p>Spades in Null, high to low</p>
            <Hand
              cards={parseCards('SA SK SQ SJ S10 S9 S8 S7')}
              size="clamp(54px, 16vw, 76px)"
              align="left"
            />
            <p>Spades in every other game, without the jack</p>
            <Hand
              cards={parseCards('SA S10 SK SQ S9 S8 S7')}
              size="clamp(54px, 16vw, 76px)"
              align="left"
            />
          </div>
        </Table>
        <table class="facts">
          <tbody>
            {NULL_VALUES.map(([de, en, v]) => (
              <tr key={de}>
                <td lang="de">
                  <b>{de}</b>
                </td>
                <td>{en}</td>
                <td class="r">{v}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p>
          The values are fixed, and nothing multiplies them. A plain Null covers a bid of 23 and no
          more, a Null from the hand 35, an open one 46, an open one from the hand 59.
        </p>
        <p>
          When do you leave the skat? If all four suits are watertight you do not need it, and you
          will see in a moment how to check that. Then it is 35 from the hand, or 59 with open
          cards. With one hole pick it up: you may put the hole away.
        </p>
        <p>
          That makes Null a way out. You have bid 20 on something small, the skat brings two more
          sevens instead of a jack, and the game you had in mind is dead. Before you play it anyway,
          read the hand once more from below. The second hand at the top of this page is the classic
          case.
        </p>
      </Section>

      <Section id="wall" title="Seven, nine and jack cannot be broken">
        <p>
          You are safe in a suit if you can always go under what is led, however often they lead it.
          Try a few holdings and watch what the defenders do:
        </p>
        <figure class="wide">
          <SuitTester />
        </figure>
        <Say id="mauer" />
        <p>
          The rule behind it: the lowest card is the seven, the second at most a nine, the third at
          most a jack, the fourth at most a king, and a fifth may be anything. Every round costs the
          defenders one low card and you one card. As long as yours is the lower one each time,
          nothing happens.
        </p>
        <p>
          So length protects you. An ace on top of four small spades is harmless. A nine on its own
          is a real problem, although it looks so much friendlier.
        </p>
      </Section>

      <Section id="holes" title="Know the price of a hole">
        <p>
          Perfect Nulls are rare. Most have one weak spot, and the question is how weak. These are
          the holes you meet most often, everything else being tight:
        </p>
        <HoleCost />
        <p>
          The lone eight falls only to the seven, and only while the other defender has no card of
          the suit to put on top. That is why it is worth so little to them. The lone nine is lower
          than most cards and still a coin toss.
        </p>
        <Say id="acht-alleine">
          In forehand you lead the lone eight to the first trick and it is gone. That goes wrong 3
          times in 1,000: only if one defender holds the other seven cards of the suit.
        </Say>
        <h3>What goes into the skat</h3>
        <p>High cards of short suits. The sevens stay, and long suits look after themselves.</p>
        <NullDiscard />
      </Section>

      <Section id="attack" title="Breaking a Null takes two">
        <p>
          Forget the points. Somewhere the declarer has a hole. One of you holds the low card that
          fits into it, and the other one has to get out of the way.
        </p>
        <ul>
          <li>
            <b>Lead a single card</b> at once: you have none of the suit left when your partner
            attacks it. If you have no single card, lead the smallest of your shortest suit. The
            exception in both cases is the seven. It gets under everything, so it waits until your
            partner has run out of the suit.
          </li>
          <li>
            <b>Win with high cards</b> and keep the low ones. They are the weapon.
          </li>
          <li>
            <b>When you cannot follow</b>, throw cards of the declarer’s weak suit, the highest
            first.
          </li>
          <li>
            <b>Return what your partner started</b>, if you have no better idea.
          </li>
        </ul>
        <PickCard
          prompt="You defend a Null and lead to the first trick. What do you play?"
          hand="CK CQ C9 SA SJ S9 HK H10 H8 D8"
          answers={{
            D8: {
              best: true,
              text: 'The single card. From now on you cannot get in the way when your partner leads a low diamond, and you can throw cards of the other suits.',
            },
            C9: {
              fine: true,
              text: 'But you stay in clubs for two more rounds, and as long as you do, you may have to go over the very card that should have hurt.',
            },
            S9: {
              fine: true,
              text: 'But ♠A and ♠J will then have to be played on your partner’s low spades. Get rid of a whole suit first.',
            },
            H8: {
              fine: true,
              text: 'But you keep ♥K and ♥10, and they will go over your partner’s small hearts later. The single card has no such problem.',
            },
          }}
          otherwise="A high card asks nothing. The declarer slips a middling card under it and is better off than before."
        />
        <PickCard
          prompt={rich(
            'Null again. Your partner leads ♦8, the declarer goes under with ♦7. You play last. Which card?',
          )}
          hand="C10 C9 SA SQ HQ DA DK DQ DJ D9"
          answers={{
            DA: {
              best: true,
              text: 'Or any of the four high ones. The trick is yours, and ♦9 is still there. The declarer had to go down to the seven, so every other diamond over there is higher than ♦9.',
            },
            DK: {
              best: true,
              text: 'High and gone. ♦9 is the card to keep: it gets under whatever the declarer has left.',
            },
            DQ: {
              best: true,
              text: 'High and gone. ♦9 is the card to keep: it gets under whatever the declarer has left.',
            },
            DJ: {
              best: true,
              text: 'Good enough to win, and ♦9 stays: it gets under whatever the declarer has left.',
            },
            D9: {
              text: 'That is your only weapon. After ♦7 every diamond the declarer has left is higher than ♦9. Win with a high one and keep it.',
            },
          }}
          otherwise="Diamonds were led and you hold five of them, so you have to follow."
        />
        <Think title="After one trick of a Null">
          <p>
            <T>
              Partner led ♣Q, the declarer went under with ♣9. A declarer always gives the highest
              card that still loses. With ♣J or ♣10 over there, I would have seen it.
            </T>
          </p>
          <p>
            <T>
              ♣A and ♣K are mine. ♣J and ♣10 are not, so those two are with my partner, or in the
              skat. Whatever clubs the declarer has left are lower than ♣9. Clubs are not the hole.
              Next suit.
            </T>
          </p>
        </Think>
        <h3>
          <Both en={SEVEN_OF_SPADES.title} de={SEVEN_OF_SPADES.titleDe} side />
        </h3>
        <p>{SEVEN_OF_SPADES.intro}</p>
        <div class="wide">
          <GameStepper game={SEVEN_OF_SPADES} />
        </div>
        <Keep title="Grand and Null: two other things to count">
          <p>
            <b>In a Grand</b> forget the eleven. Count the four jacks down, then follow one suit:
            the longest one in the declarer’s hand. It has seven cards. How many are still out, and
            who can follow?
          </p>
          <p>
            <b>In a Null</b> stop adding. Points mean nothing. Pick the suit in which the declarer
            looks weak and watch that one alone: which low cards are gone, who has the next one, and
            can your partner still get in its way?
          </p>
        </Keep>
      </Section>

      <Section id="open" title="With open cards everybody can count">
        <p>
          <i lang="de">Null ouvert</i> means that the declarer’s cards lie on the table for all to
          see. The defenders may look as long as they like and still may not talk. It pays 46, or 59
          without the skat.
        </p>
        <p>
          Open them only if all four suits are watertight. With a hole, hidden cards bring more: the
          lone eight loses <b class="num">{EIGHT.played}</b> games in 100 when nobody sees it, and{' '}
          <b class="num">{EIGHT.open}</b> when everybody does. That is{' '}
          <b class="num">{onAverage(23, EIGHT.played)}</b> points per deal at 23 against{' '}
          <b class="num">{onAverage(46, EIGHT.open)}</b> at 46.
        </p>
        <Say id="hosen-runter" />
        <PickCard
          prompt={
            <>
              Null ouvert, four cards each, and you lead. One of your cards breaks it.
              <div class="openhands">
                <div>
                  <p>The declarer’s cards on the table</p>
                  <Hand
                    cards={parseCards('C9 C8 S7 DJ')}
                    size={52}
                    align="left"
                    label="The declarer holds"
                  />
                </div>
                <div>
                  <p>Your partner has what is left</p>
                  <Hand
                    cards={parseCards('CK CQ HA DK')}
                    size={52}
                    align="left"
                    label="Your partner holds"
                  />
                </div>
                <p>You</p>
              </div>
            </>
          }
          hand="SA HQ D10 D7"
          answers={{
            SA: {
              best: true,
              text: 'The declarer has to follow with ♠7. Your partner has no spade and throws ♦K. Now ♦7 or ♦10, and ♦J has to take it.',
            },
            D7: {
              text: 'The right suit, one trick too early. Your partner still has ♦K and must play it, ♦J slips under, and the hole is closed.',
            },
            D10: {
              text: 'The right suit, one trick too early. Your partner still has ♦K and must play it, ♦J slips under, and the hole is closed.',
            },
            HQ: {
              text: 'The declarer has no heart and throws ♦J. You have just solved the problem on the other side of the table.',
            },
          }}
          otherwise=""
        />
      </Section>

      <Mat
        title="Grand und Null"
        en="Grand and Null"
        lines={[
          'Grand: four trumps, base value **24**, never worth less than **48**',
          'Jacks, aces, the lead, and ♣J twice. **Five**: think. **Six**: play',
          'Run the long suit. The last jack stays: it is the way back in',
          'Losing tricks times **14** has to stay under 60',
          'Against a Grand: aces first. Keep a small card beside a ten',
          'Counter-suit: ♦ asks for ♥, ♥ for ♦, ♠ for ♣, ♣ for ♠',
          'Null, **23**: A K Q J 10 9 8 7. Seven, nine, jack is a wall',
          'Into the skat: high cards of short suits. A lone 9 is worse than a long ace',
          'Against a Null: a single card first, but not a seven. Win high, keep the low card',
        ]}
      />

      <Section id="quiz" title="Check yourself">
        <Quiz questions={QUESTIONS} />
      </Section>
    </Lesson>
  )
}
