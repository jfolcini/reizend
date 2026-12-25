import { SIX_TRICKS } from '../content/games/ouvert.ts';
import { Both } from '../ui/both.tsx';
import { GameStepper } from '../ui/GameStepper.tsx';
import { rich, T } from '../ui/rich.tsx';
import { SpeakButton } from '../ui/speak.tsx';
import { AssumeTable } from '../ui/widgets/AssumeTable.tsx';
import { BidTells, PASS_SHARE, TELLS_N } from '../ui/widgets/BidTells.tsx';
import { Playbook } from '../ui/widgets/Playbook.tsx';
import { RebuildGrid } from '../ui/widgets/RebuildGrid.tsx';
import { RiskDial, range } from '../ui/widgets/RiskDial.tsx';
import { XRay } from '../ui/widgets/XRay.tsx';
import { Keep, Lesson, Mat, type Question, Quiz, Say, Section, Think, TrainerLink } from './kit.tsx';

export const page = {
  title: 'Skat level 7: reading the table',
  description:
    'Last of seven Skat lessons in English. How to work out the cards you cannot see from bids, leads and discards, which card the table expects from every hand and seat, and when to break the rules. With positions to solve, a decision chart to look things up, an annotated game, a final exam and a practice plan.',
};

/** Where a hand shows through. The last word says how far to trust it. */
export const HINTS: readonly {
  title: string;
  de: string;
  lines: readonly [string, string, string][];
}[] = [
  {
    title: 'The bidding',
    de: 'Das Reizen',
    lines: [['Right goes along to 20 and drops out at 22.', 'Hearts, with one or without one.', 'likely']],
  },
  {
    title: 'The first lead',
    de: 'Das erste Ausspiel',
    lines: [
      ['The declarer opens with a small trump.', 'High jacks are missing.', 'likely'],
      ['Your partner leads ♣8, and you play next.', 'A short suit, perhaps the only club.', 'likely'],
    ],
  },
  {
    title: 'Who follows',
    de: 'Wer bedient',
    lines: [
      ['You lead a diamond, and the declarer trumps.', 'No diamonds.', 'certain'],
      ['The declarer’s ♦Q falls under your partner’s ♦10.', 'No smaller diamond over there.', 'likely'],
    ],
  },
  {
    title: 'What is thrown away',
    de: 'Was abgeworfen wird',
    lines: [['On your diamond the declarer throws a club.', 'Strong in the third suit.', 'players say']],
  },
  {
    title: 'Where the points fall',
    de: 'Wo die Augen hinfallen',
    lines: [
      ['Somebody gives a king to the other side.', 'There was no cheaper card.', 'likely'],
      ['The last player lets fourteen points go.', 'Could not take them.', 'likely'],
    ],
  },
];

export const ONE_TRICK: Question[] = [
  {
    q: 'Spades are trumps. You lead ♥A, and the declarer puts ♥K on it. What does that tell you?',
    options: [
      'The declarer has ♥10 as well',
      'The declarer has no smaller heart',
      'Nothing, hearts have to be followed',
    ],
    answer: 1,
    why: 'The king costs four points. With a seven, eight, nine or queen in the hand it would almost always have stayed there. ♥10 is still possible, because that would have cost even more.',
  },
  {
    q: 'Late in the game. Your partner’s ♣A holds the trick, with your ♣10 on it. The declarer plays last and throws ♦8. What do you conclude?',
    options: [
      'The declarer is saving a trump for later',
      'Diamonds are the declarer’s strong suit',
      'No clubs and no trumps left over there',
    ],
    answer: 2,
    why: 'Nobody who still has a trump watches 21 points go by. If any trumps are missing now, they are with your partner.',
  },
  {
    q: 'The declarer leads a trump. Your partner throws ♠10 on it before you have played. What does that tell you?',
    options: [
      'My partner has no trumps and hopes that I can take this',
      'My partner made a mistake',
      'My partner wants spades to be led',
    ],
    answer: 0,
    why: 'Trumps have to be followed, so there are none. All the trumps you miss are with the declarer now. The ten is a second message: take the trick if you can.',
  },
];

/** What a stop says once you look at your own jacks. */
export const JACK_QUESTIONS: Question[] = [
  {
    q: 'Left stops at 22. You hold ♠J. Who has ♣J?',
    options: ['Left, in all likelihood', 'Right or the skat', 'There is no way to tell'],
    answer: 0,
    why: '22 is spades with one or without one. Without one Left would need ♠J, and that is yours. So it is with one: ♣J is over there.',
  },
  {
    q: 'Right stops at 30. You hold ♥J. What do you expect on that side?',
    options: ['No jack at all', 'Both black jacks', '♠J, but not ♣J'],
    answer: 1,
    why: '30 is hearts with two or without two. Without two the highest jack would be ♥J, which you have. So it is with two: ♣J and ♠J.',
  },
  {
    q: 'Left stops at 36. You hold ♣J. Which black jacks do you expect over there?',
    options: ['♠J', 'None', '36 says nothing about jacks'],
    answer: 1,
    why: '36 is clubs with or without two, or diamonds with or without three. Everything “with” needs ♣J. So it is “without”, and then ♠J is missing over there as well.',
  },
];

const HABITS: readonly [string, string][] = [
  ['Trumps out', 'eleven minus yours, then count down'],
  ['Points', 'your own side only'],
  ['The eight fulls', 'which aces and tens are gone'],
  ['Side suits by sevens', 'one round leaves four, two rounds leave one'],
  ['Empty suits', 'who does not follow has none'],
  ['The declarer’s hand', 'count the places, then fill them'],
];

/** What a card says to the other defender. */
const MESSAGES: readonly [string, string][] = [
  ['A small card, and the declarer plays next', 'A long suit. Bring it back when you get in.'],
  ['A small card, and your partner plays next', 'A short suit. One more round, and it gets trumped.'],
  ['You smear an ace', 'The ten is there too, or the ace was going to be trumped.'],
  ['A full on a trick that is not safe', 'Please take it.'],
  ['Partner’s suit does not come back', 'There is a reason. It is dead, or you have none.'],
];

const HOUSE_RULES: readonly [string, string][] = [
  [
    'Kontra, Re',
    'A defender does not believe in the game and says so: it counts double. The declarer may answer with *Re*, and it doubles again.',
  ],
  [
    'Ramsch',
    'Everybody has passed. Now everybody plays alone, only the jacks are trumps, and whoever takes the most points loses.',
  ],
  ['Schieberamsch', 'The same, but first the skat is pushed round the table.'],
  ['Bock', 'A round in which everything counts double, for example after a 60 to 60 or a *Kontra*.'],
];

const EVENING: readonly [string, string][] = [
  ['Spielt ihr mit Kontra, Ramsch und Bock?', 'Do you play with Kontra, Ramsch and Bock?'],
  ['Ich lerne noch.', 'I am still learning.'],
  ['Was hätte ich spielen sollen?', 'What should I have played?'],
  ['Das war mein Fehler.', 'That was my mistake.'],
];

export const EXAM: Question[] = [
  {
    q: 'Spades are trumps, and somebody leads ♦K. You hold ♦J, ♦7 and ♠9. What may you play?',
    options: ['♦J or ♦7', 'Only ♦7', 'Any of the three'],
    answer: 1,
    why: '♦J is a trump and no diamond. You have a diamond, so you follow with it.',
  },
  {
    q: 'You play hearts from the hand, without looking at the skat, and win with 75 points. These were your trumps, and there was none in the skat. What is it worth?',
    cards: 'CJ SJ HJ HA HK H9',
    options: ['30', '40', '50', '60'],
    answer: 2,
    why: 'With three, game four, hand five, times ten: 50.',
  },
  {
    q: 'You have bid 33 for spades without two. In the skat you find ♠J. What does that mean?',
    options: [
      'Good news, a jack is a jack',
      'Nothing, the skat does not count for the matadors',
      'Spades are worth only 22 now, and 33 is not covered',
    ],
    answer: 2,
    why: 'With ♠J in your twelve cards you play without one: two times eleven. 61 points are no longer enough, you need Schneider or another game. That is the trap in every “without”.',
  },
  {
    q: 'You are in middlehand and speak first. What do you do with this hand?',
    cards: 'CJ HA H10 HQ H9 H7 S10 SK C9 D8',
    options: ['Pass', 'Bid, up to 20', 'Bid, up to 30'],
    answer: 1,
    why: 'Six trumps with ace and ten, a sure jack, and ten-king outside: ten in the club count. Hearts with one are worth 20, and there you stop.',
  },
  {
    q: 'You play clubs and hold these twelve cards. Which two go into the skat?',
    cards: 'CJ SJ CA CK C9 C8 SA S10 S7 H10 DK D8',
    options: ['♦K and ♦8', '♠7 and ♦8', '♥10 and ♦K', '♠A and ♥10'],
    answer: 2,
    why: 'Fourteen points are safe. ♥10 alone would fall to the first ♥A, and you have no hearts afterwards. ♦8 on its own costs one trick.',
  },
  {
    q: 'You play alone and play last. You have no clubs, ♠9 is your last loser, and on the table lie ♣8 and ♣9. What now?',
    options: ['Throw ♠9 on it', 'Trump it, a trick is a trick', 'Trump it with the ace'],
    answer: 0,
    why: 'An empty trick is the cheapest place to lose a loser. Trumps are for fat ones.',
  },
  {
    q: 'Clubs are trumps. You lead to the first trick, and your partner plays next. Which card?',
    cards: 'CQ C7 HK H10 H9 H8 S8 DA DQ D9',
    options: ['♥8, from the long suit', '♣7', '♥10', '♠8'],
    answer: 3,
    why: 'Short to the friend, and a single card is the best short suit. If your partner has ♠A, spades come back and you trump.',
  },
  {
    q: 'Hearts are trumps. The declarer leads ♦9, and you play second with ♦K and ♦7. Which one?',
    options: ['♦K', '♦7, my partner will take care of it'],
    answer: 0,
    why: 'Second hand high. The declarer has played already, so with ♦K the trick is yours, and your partner can put a full on it. With ♦7 your partner has to spend a high card on beating ♦9.',
  },
  {
    q: 'You are in forehand. Is this a Grand?',
    cards: 'CJ SJ CA C10 SA S7 HA H8 D9 D7',
    options: ['No, only two jacks', 'It counts five, a coin toss', 'Yes, it counts seven'],
    answer: 2,
    why: 'Two jacks, three aces, one more for ♣J and one for the lead: seven. From six on you play it.',
  },
  {
    q: 'The declarer plays Null and you lead. What goes first?',
    cards: 'CK C10 C8 SA SQ S9 HJ H9 DK D8',
    options: ['♦8, from the shortest suit', '♠A, to get the lead', '♣8'],
    answer: 0,
    why: 'The smallest card of the shortest suit. Hearts are just as short, but ♦8 is lower than ♥9. Then only ♦K is left, and once that is gone you cannot get in your partner’s way.',
  },
  {
    q: 'Clubs have been led twice, and everybody followed both times. You have none left. How many are still out?',
    options: ['One', 'Two', 'Four'],
    answer: 0,
    why: 'Seven without the jack, six are played. The third round will be trumped or thrown on.',
  },
  {
    q: 'You defend. In the last round of trumps your partner could not follow. Three trumps are still out, and the declarer has four cards. What do you know?',
    options: [
      'At most one of them is a trump',
      'Three of the four are trumps',
      'Nothing before the skat is turned over',
    ],
    answer: 1,
    why: 'Your partner has none, and nobody puts trumps away. Three places are filled. One card is left to find, and the empty suits will tell you which it is.',
  },
];

export interface Week {
  title: string;
  de: string;
  text: string;
  /** Exercises of the trainer: [id, title, German title]. */
  drills: readonly (readonly [string, string, string])[];
}
export const WEEKS: readonly Week[] = [
  {
    title: 'Trumps out',
    de: 'Trümpfe draußen',
    text: 'Say the number after every trump trick. Nothing else. Leave the memory aid at the table on “Shown” and check yourself.',
    drills: [['trump-countdown', 'Trump countdown', 'Trümpfe zählen']],
  },
  {
    title: 'Points, and a plan for 61',
    de: 'Augen, und ein Plan für 61',
    text: 'Ask for cards to play alone. Before the first lead: trumps out, points in the skat, losers, their price.',
    drills: [
      ['running-points', 'Keep the running count', 'Augen mitzählen'],
      ['plan-61', 'Make a plan for 61', 'Ein Plan für 61'],
    ],
  },
  {
    title: 'Fulls and empty suits',
    de: 'Volle und leere Farben',
    text: 'Set the memory aid to “Test me”. Twice a deal the table asks what you remember.',
    drills: [['who-is-void', 'Who has none left?', 'Wer hat keine mehr?']],
  },
  {
    title: 'Defending',
    de: 'Gegenspiel',
    text: 'Ask for cards to defend. Before every card: who is winning this trick, and who still has to play?',
    drills: [
      ['first-lead', 'Your first lead', 'Dein erstes Ausspiel'],
      ['smear-or-save', 'Smear or save?', 'Schmieren oder sparen?'],
    ],
  },
  {
    title: 'The declarer’s hand',
    de: 'Das Blatt des Alleinspielers',
    text: 'After every deal name the ten cards before you look. That is the whole week.',
    drills: [
      ['stops-at', 'What the bid gives away', 'Was das Reizen verrät'],
      ['rebuild-the-hand', 'Rebuild the hand', 'Das Blatt zusammensetzen'],
    ],
  },
  {
    title: 'Without a net',
    de: 'Ohne Netz',
    text: 'Memory aid hidden, the coach only when asked, and the two others on “Master”. Then go and lose to your friends in person.',
    drills: [['last-three', 'The last three cards', 'Die letzten drei Karten']],
  },
];

const pub = range('pub')[0];
const three = range('tournament3');
const four = range('tournament4');
const own = range('listOnly');

export default function Ouvert() {
  return (
    <Lesson
      id="ouvert"
      lead="Every bid, every lead and every card thrown away tells you something about the hands you cannot see. After this page you put the pieces together and play closed cards as if they were open."
      hero={<XRay />}
      toc={[
        ['hints', 'Five hints', 'Fünf Hinweise'],
        ['bids', 'Bids', 'Reizwerte'],
        ['places', 'Places', 'Plätze'],
        ['rebuild', 'Rebuild a hand', 'Ein Blatt zusammensetzen'],
        ['assume', 'Assume', 'Annehmen'],
        ['chart', 'What to play', 'Was man spielt'],
        ['partner', 'Partner'],
        ['risk', 'Risk', 'Risiko'],
        ['game', 'A game', 'Ein Spiel'],
        ['evening', 'Evening', 'Der Abend'],
        ['mat', 'Beer mat', 'Bierdeckel'],
        ['exam', 'Final exam', 'Abschlussprüfung'],
        ['plan', 'Six weeks', 'Sechs Wochen'],
      ]}
    >
      <Section id="hints" title="Five places where a hand shows through">
        <p>
          When the first card is led you see twelve of thirty-two cards if you play alone, and ten if you
          defend. The other hands come out bit by bit, and always in the same places.
        </p>
        <Say id="wer-spielt-was">
          The question that comes up around one in the morning. Good players ask it at every card, silently.
        </Say>
        <ol class="hints">
          {HINTS.map((h) => (
            <li key={h.title}>
              <h3>
                <Both en={h.title} de={h.de} side />
              </h3>
              {h.lines.map(([see, says, sure]) => (
                <p key={see}>
                  <span>{rich(see)}</span> <b>{rich(says)}</b>{' '}
                  <i class={sure === 'certain' ? sure : undefined}>{sure}</i>
                </p>
              ))}
            </li>
          ))}
        </ol>
        <p>
          Only one kind of hint is certain: whoever does not follow a suit has none of it. Most of the others
          rest on a simple idea. Nobody gives points away for fun, so a card that looks odd is usually the
          only one that was left. The one about the third suit is table wisdom. You will hear it everywhere,
          and it had no measurable effect in our simulation.
        </p>
        <Quiz questions={ONE_TRICK} title="Trick" />
      </Section>

      <Section id="bids" title="The number where somebody stops names a suit">
        <p>
          Level 2 gave you the table. This is how far you can trust it. We let the computer bid{' '}
          {TELLS_N.toLocaleString('en-US')} random hands, each one up to its limit, and then looked at the
          cards:
        </p>
        <BidTells />
        <p>
          What counts is the last number, not the ones on the way. Whoever says 22 on the way to 30 has told
          you nothing about spades. 36 is half a secret, and 48 says Grand without a word about suits.
        </p>
        <h3>Your own jacks finish the sentence</h3>
        <p>
          Take the last number apart. 27 is three times nine, so diamonds. One of the three steps is the game
          itself, which leaves with two or without two. Which of them it is you can often see from the jacks
          in your own hand. (Somebody who plans a hand game has one step more and one matador fewer. That is
          rare.)
        </p>
        <Quiz questions={JACK_QUESTIONS} title="Auction" />
        <Think title="Thinking when the auction is over">
          <p>
            <T>
              Left went along to 20 and I got the game with 22. Hearts are over there, five of them I guess. I
              hold ♥A and one more, so nothing much is left for Right.
            </T>
          </p>
          <p>
            <T>
              ♥A will not go round, Right is going to trump it. Trumps first, then. And the small heart goes
              into the skat.
            </T>
          </p>
        </Think>
        <p>
          All this assumes somebody who bids soberly. Our bidder goes to the limit every time and says nothing
          at all with {PASS_SHARE} hands out of 100. People stop early, jump, and fall in love with a Grand.
          Trust a careful player’s number more than a wild one’s, and keep a good plan even if a bid speaks
          against it.
        </p>
      </Section>

      <Section id="places" title="Count the places, then fill them">
        <p>
          A card you cannot see is in one of three places: with the declarer, with your partner or in the
          skat. Two of them can be closed. Your partner shows out of a suit, and the first door is shut. For
          the second there is a rule of thumb: nobody puts trumps into the skat, and hardly anybody an ace.
          Tens and small cards do end up there, so with those a doubt remains.
        </p>
        <p>
          {rich(
            'So the moment your partner cannot follow trumps, every trump you miss is with the declarer. And if your partner has no clubs, ♣A is there too. Four cards left over there, three trumps and an ace missing: you are done.',
          )}
        </p>
        <p>
          When you play alone it is easier still. You know the skat, so whatever is not on your left is on
          your right.
        </p>
        <Keep title="Six habits, one on top of the other">
          <ol class="stack">
            {HABITS.map(([what, how]) => (
              <li key={what}>
                <b>{what}</b>: {how}
              </li>
            ))}
          </ol>
          <p>
            Add the next one when the one before runs by itself. On a tired evening keep the first two and let
            the rest go.
          </p>
        </Keep>
      </Section>

      <Section id="rebuild" title="Three hands to rebuild">
        <p>
          Fill in the open cell and look at the tricks above it. Each position ends with the card to lead, and
          that card is easy once the hand is complete.
        </p>
        <div class="wide">
          <RebuildGrid />
        </div>
        <Say id="enten-fett">
          {rich('In the second position the eighth trick alone is worth 26 points. ♦A was kept for it.')}
        </Say>
        <p>
          Should a defender lead trumps? The first position says no, the second yes, with the highest one, the
          third yes, with the smallest. No rule can give you all three answers. The declarer’s cards can.
        </p>
        <p>
          Once every card has its place, do not go by feeling. Take your cards one after the other: my lead,
          their best answer, who leads next, how many points. With three or four cards left these are short
          stories, and only one of them has a good ending.
        </p>
      </Section>

      <Section id="assume" title="If one card decides, play as if it lies well">
        <p>
          Sometimes the hand stays incomplete, and one card makes all the difference. Then turn the question
          round. Do not ask where the card probably is. Ask what has to be true for you to win.
        </p>
        <AssumeTable />
        <Think title="Thinking with three cards to go">
          <p>
            <T>
              Thirty-four. ♣A and ♣10 are twenty-one more, and one of them gets trumped. So the normal way
              ends just under sixty, whoever has what. It feels safe, and it is lost.
            </T>
          </p>
          <p>
            <T>
              How could I still win? The last trump has to go, my clubs have to run, and somebody has to take
              a diamond from the declarer. That can only be ♦10 with my partner. Then that is where it is.
            </T>
          </p>
        </Think>
        <p>
          The same works when you play alone: if the game is lost against four trumps in one hand anyway, plan
          for three and one.
        </p>
      </Section>

      <Section id="chart" title="How you are supposed to play, given your cards">
        <p>
          This is what the regulars mean when they say it. For most positions there is a card the table
          expects. Choose your role and your place in the trick. The expected card is raised, and if there are
          several, each of them will do.
        </p>
        <div class="wide">
          <Playbook />
        </div>
        <p>
          All of it is for the moments when you know nothing better. As soon as you have counted out a hand,
          the count is right and the chart is not. And where it says that tables differ, ask your friends.
          They will differ too.
        </p>
      </Section>

      <Section id="partner" title="Break a rule only for a reason you can say in one sentence">
        <p>
          Your partner reads your cards with the same chart in mind. That is why the conventions are worth
          something even where the simulation finds no difference: they are a language.
        </p>
        <Say id="waldfee">
          Somebody played a card nobody expected. If you were that somebody, you should be able to explain it
          after the deal.
        </Say>
        <table class="facts">
          <thead>
            <tr>
              <th>You play</th>
              <th>Your partner understands</th>
            </tr>
          </thead>
          <tbody>
            {MESSAGES.map(([card, meaning]) => (
              <tr key={card}>
                <td>{card}</td>
                <td>{meaning}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p>So a clever exception tells a lie to the only person on your side. It is worth it when</p>
        <ul>
          <li>you have counted the hand, and the normal card loses,</li>
          <li>or your partner cannot be misled, because only one card is left to play,</li>
          <li>or you play alone. Then there is nobody to confuse but the right people.</li>
        </ul>
        <h3>Pauses talk too</h3>
        <p>
          {rich(
            'Whoever plays ♠7 without a thought usually had one spade. Whoever stops to think had a choice. You may use that. You may not act it: a pause for show is as bad as a word.',
          )}
        </p>
        <Say id="langsam-lang">
          For your own cards the advice is the opposite. Decide while the others play, and keep the same
          rhythm with one spade as with four.
        </Say>
      </Section>

      <Section id="risk" title="Two out of three, and sometimes a little less">
        <p>
          The last question before a close game is about money, not cards: how often does it have to work? Set
          your guess and look at a hundred games of that kind.
        </p>
        <RiskDial />
        <p>
          In the pub it is {pub} of 100, whatever the game is worth. In a tournament with three players{' '}
          {three[0]} to {three[1]}, with four {four[0]} to {four[1]}. There every win brings 50 points on top,
          and every loss costs 50 plus the bonus for the opponents. With two wins for one loss that is 100
          against 90, or against 80 with four players. If somebody only looks at their own column, say in the
          last round and far behind, {own[0]} to {own[1]} is enough. That is when good players bid thin.
        </p>
        <h3>The same sum inside a game</h3>
        <p>
          You can bring home 61 for certain. Or you go for Schneider and put the game at risk. In clubs with
          one, Schneider brings 12 more. If it goes wrong, the 24 points you had become 48 lost ones. That is
          12 against 72, so it has to work six times out of seven.
        </p>
        <Say id="schneider-leute">
          Said to the side that ended with 30 or fewer. Leaving them at 40 is no shame either.
        </Say>
      </Section>

      <Section id="game" title="A whole game: complete after six tricks">
        <p>{SIX_TRICKS.intro}</p>
        <div class="wide">
          <GameStepper game={SIX_TRICKS} />
        </div>
      </Section>

      <Section id="evening" title="House rules, and how to learn from an evening">
        <p>
          Tournaments know none of the following. Private tables like them, each in its own way, so ask before
          the first deal. Ask as well what a point costs, if you play for money.
        </p>
        <table class="facts">
          <tbody>
            {HOUSE_RULES.map(([de, en]) => (
              <tr key={de}>
                <td lang="de">
                  <b>{de}</b>
                </td>
                <td>{rich(en)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p>
          <i lang="de">Kontra</i> changes the arithmetic. If every game you lose gets doubled and none of
          those you win, two out of three becomes four out of five.
        </p>
        <h3>Ask after the last trick, not during it</h3>
        <p>
          Say early that you are learning. It buys patience, and people like to explain. The best question is
          not whether a card was wrong. It is: <b>in which trick could I have known?</b> Then you talk about
          the cards on the table and not about your mistake.
        </p>
        <table class="facts">
          <tbody>
            {EVENING.map(([de, en]) => (
              <tr key={de}>
                <td lang="de">
                  <b>{de}</b>
                </td>
                <td>{en}</td>
                <td class="r" style={{ paddingBlock: '0px', width: '44px' }}>
                  <SpeakButton text={de} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <Keep title="Name the ten cards">
          <p>
            The last trick is over, and nobody has touched the piles yet. Say the declarer’s ten cards to
            yourself, trumps first, then the two in the skat. Then turn them over and look.
          </p>
          <p>
            In the beginning some will be missing. It does not matter. No other exercise trains all six habits
            at once, and it costs ten seconds a deal.
          </p>
        </Keep>
      </Section>

      <Mat
        title="Ouvert"
        en="Cards on the table"
        lines={[
          'The number where somebody **stops** names the suit. Your own jacks say with or without',
          'Eleven trumps, **seven** cards in every side suit. Count what is missing',
          'Does not follow: has none. Remember it for the rest of the deal',
          'Nobody puts trumps away, hardly anybody an ace',
          'Count the places in the declarer’s hand, then fill them',
          'One card decides? Play as if it lies well',
          'Break a rule only for a reason you can say in one sentence',
          'Pub: two out of three. Tournament: about **65** of 100',
          'After the last trick, name the declarer’s ten cards',
        ]}
      />

      <Section id="exam" title="Final exam: twelve questions from all levels">
        <Quiz questions={EXAM} />
      </Section>

      <Section id="plan" title="Then six weeks, one habit at a time">
        <p>
          Knowing all this and doing it at the table with a beer in front of you are two things. Ten minutes a
          day in the trainer, one habit a week, and at least one real evening in between:
        </p>
        <ol class="weeks">
          {WEEKS.map((w) => (
            <li key={w.title}>
              <h3>
                <Both en={w.title} de={w.de} side />
              </h3>
              <p>{w.text}</p>
              <p class="weeks-go">
                {w.drills.map(([id, name, de]) => (
                  <TrainerLink key={id} to={`drill-${id}`}>
                    <Both en={name} de={de} />
                  </TrainerLink>
                ))}
              </p>
            </li>
          ))}
        </ol>
        <p>
          After that, <TrainerLink to="mixed">the mixed set</TrainerLink> once a week: puzzles from all levels
          in no particular order. At the table nobody tells you the topic either.
        </p>
      </Section>
    </Lesson>
  );
}
