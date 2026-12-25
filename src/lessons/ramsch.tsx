/** Level 8: the rules of the pub. */

import kontra from '../../data/lab/kontra.json' with { type: 'json' };
import hands from '../../data/lab/ramsch-hands.json' with { type: 'json' };
import lab from '../../data/lab/ramsch-lesson.json' with { type: 'json' };
import { OUT_IN_TIME } from '../content/games/ramsch.ts';
import { SAID, TABLE_TALK } from '../content/house.ts';
import { cardText, parseCards } from '../engine/index.ts';
import { Both } from '../ui/both.tsx';
import { GameStepper } from '../ui/GameStepper.tsx';
import { Glossed, Plain } from '../ui/gloss.tsx';
import { PickCard } from '../ui/PickCard.tsx';
import { rich, T } from '../ui/rich.tsx';
import { SpeakButton } from '../ui/speak.tsx';
import { EvenPoint } from '../ui/widgets/EvenPoint.tsx';
import { holding, KontraOdds } from '../ui/widgets/KontraOdds.tsx';
import { PushPick } from '../ui/widgets/PushPick.tsx';
import {
  CardOdds,
  DudOdds,
  FortyBars,
  HotPotato,
  type MaximLine,
  Maxims,
  per100,
} from '../ui/widgets/RamschOdds.tsx';
import { SayIt } from '../ui/widgets/SayIt.tsx';
import { SitDown } from '../ui/widgets/SitDown.tsx';
import { WhichHand } from '../ui/widgets/WhichHand.tsx';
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
} from './kit.tsx';

export const page = {
  title: 'Skat level 8: the rules of the pub',
  description:
    'Level 8 of a Skat course in English: Kontra and Re, Ramsch and Schieberamsch, Bock rounds, and the questions to ask before the first deal.',
};

const course = lab.course;
/** Suit games in which our players would have said Kontra. */
const ours = kontra.ours.suit[0]!;
const shape = (name: string): number =>
  per100(lab.hands.shapes.find((s) => s.shape === name)?.pays ?? Number.NaN);
/** How often a hand with so many jacks or tens pays, out of 100. */
const having = (kind: 'jacks' | 'tens', count: number): number =>
  per100(lab.hands[kind].find((r) => r.count === count)?.pays ?? Number.NaN);
const passing = (i: number): number => per100(hands.passing[i]?.pays ?? Number.NaN);
/** How often somebody pays who hands cards on by this rule, over all three seats. */
const handedOn = (rule: string): number => {
  const rows = hands.rules.bySeat.filter((r) => r.rule === rule);
  return per100(rows.reduce((sum, r) => sum + r.pays, 0) / rows.length);
};
/** How often a seat pays when everybody looks and hands on what the computer would. Forehand exchanges first, the dealer last. */
const seatPays = (seat: number): number =>
  per100(hands.rules.bySeat.find((r) => r.seat === seat && r.rule === 'computer')?.pays ?? Number.NaN);
/** What it is worth to look at the skat with so many things in the hand that take tricks. */
const looking = (danger: number): number =>
  Math.round(hands.rules.byDanger.find((r) => r.danger === danger)?.lookIsAhead ?? Number.NaN);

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
);

/** What a game worth 24 does to the declarer's sheet. */
export const BILL: readonly { said: string; won: number; lost: number }[] = [
  { said: 'Nobody says a word', won: 24, lost: -48 },
  { said: '*Kontra*', won: 48, lost: -96 },
  { said: '*Kontra* and *Re*', won: 96, lost: -192 },
];
const minus = (x: number): string => (x < 0 ? `−${-x}` : `+${x}`);

/** Trumps in a game of hearts, and how many tricks they are worth against anything. */
export const SURE: readonly (readonly [cards: string, tricks: number])[] = [
  ['CJ', 1],
  ['SJ', 0],
  ['SJ H7', 1],
  ['SJ HJ H7', 2],
  ['HJ H9 H8', 1],
  ['HA H10 HK H9', 0],
];

export const MAXIMS: readonly MaximLine[] = [
  {
    id: 'throw-full',
    verdict: 'true',
    says: 'Aces and tens go on other people’s tricks.',
    text: 'As soon as you cannot follow suit, an ace or a ten goes on the table, first the one that has no small card beside it. Do not save it for the player who is ahead: on the other pile it is worth nearly as much.',
  },
  {
    id: 'lead-dud-late',
    verdict: 'true',
    says: 'Keep a small card for the end.',
    text: 'Before the last two tricks it decides the game. A seven or eight hands the lead to somebody else, a king keeps it.',
  },
  {
    id: 'lead-dud-early',
    verdict: 'wrong',
    says: 'Lead your smallest card first.',
    text: 'In the first three tricks this wastes what you need at the end. Lead a middle card from a short suit. If you win the trick with it, one dangerous card is gone.',
  },
  {
    id: 'jack-early',
    verdict: 'wrong',
    says: 'Get rid of the jacks early.',
    text: '♣J always wins the trick, ♠J every other time, and whoever has no jack throws what hurts. Over ♥J and ♦J somebody else nearly always has to go, but that way off lead you need at the end. ♦J is the worst of them all to lead early. Wait until a higher jack is on the table.',
  },
  {
    id: 'duck-thin-early',
    verdict: 'half',
    says: 'Always stay under the trick.',
    text: 'If a trick holds four points or less, taking it costs almost nothing in the first three rounds, and it takes a dangerous card off your hand. Later staying under is better, and with a full in it always.',
  },
  {
    id: 'must-take-last',
    verdict: 'half',
    says: 'If you have to take it, take it with your highest card.',
    text: 'As last player, yes, if nothing that is still out beats it: it would take a trick anyway, so let it be this one. If all your cards of the suit would win, take the cheapest. If a higher card is out, keep yours, it may still get under. And if somebody plays after you, take the lowest: perhaps they have to go over it.',
  },
  {
    id: 'lead-short',
    verdict: 'true',
    says: 'Lead from a short suit.',
    text: 'One or two cards, and the suit is gone. From then on you throw away what you like whenever it is led.',
  },
  {
    id: 'jack-in',
    verdict: 'wrong',
    says: 'A cheap trick can be taken with a jack.',
    text: 'You pay with the trick and lose the chance to throw something away. In two cases out of three throwing was better.',
  },
];

/** Three tricks to go, you are on lead. The other cards are all played, except for eight you cannot see. */
export const WAY_OUT = {
  hand: 'H8 SK D9',
  /** Still out: six in two hands, two in the skat. */
  out: 'HA H10 HK HQ D8 D7 SQ S9',
};

/** One reason per hand of the exercise. The numbers beside it come from the measurement. */
export const PUSH_WHY: readonly string[] = [
  '♥A has nothing small beside it and ♠10 only ♠8, so one of each goes. With both hearts away you still sit on ♠10. The two aces look like the most expensive pair, but ♦A has ♦9 and ♦7 under it and could have waited.',
  '♣A and ♥10 both have nothing small beside them. Ace and king together empty the clubs, and that is just as good. ♠A has ♠9 and ♠7 and can wait.',
];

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
    why: 'Hearts are gone after this trick, and next time somebody leads a heart, ♣10 goes on it. The seven is your way out at the end. And whoever led a jack this early paid for it in our deals, about five points on the sheet each time.',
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
];

export default function Ramsch() {
  return (
    <Lesson
      id="ramsch"
      lead={
        <>
          What your friends play when no referee is in the room. <i lang="de">Kontra</i> doubles a game,{' '}
          <i lang="de">Re</i> doubles it again, and when everybody passes, the player with the most points
          pays. None of it is official. All of it is normal.
        </>
      }
      hero={
        <WhichHand
          hands={[
            { name: 'Kings and queens, no ace', cards: hands.passing[0]!.cards, pays: passing(0) },
            { name: 'Three aces, seven small cards', cards: hands.passing[1]!.cards, pays: passing(1) },
          ]}
          why="Kings and queens win tricks they do not want. The three aces look worse and are harmless: beside each of them lies a small card to follow with, and as soon as you run out of a suit you throw them on somebody else’s trick. In a Ramsch small cards are the good ones."
        />
      }
      toc={[
        ['ask', 'Ask first', 'Erst fragen'],
        ['kontra', 'Kontra and Re', 'Kontra und Re'],
        ['pays', 'When it pays', 'Wann es sich lohnt'],
        ['re', 'Partner and Re', 'Partner und Re'],
        ['ramsch', 'Ramsch'],
        ['game', 'A whole Ramsch', 'Ein ganzer Ramsch'],
        ['gold', 'What is gold', 'Was Gold wert ist'],
        ['lead', 'The lead', 'Das Ausspiel'],
        ['maxims', 'True or not', 'Wahr oder nicht'],
        ['march', 'All ten tricks', 'Alle zehn Stiche'],
        ['weg', 'The price of passing', 'Was Passen kostet'],
        ['push', 'Schieberamsch'],
        ['bock', 'Bock rounds', 'Bockrunden'],
        ['talk', 'What they say', 'Was man hört'],
        ['mat', 'Beer mat', 'Bierdeckel'],
        ['quiz', 'Quiz'],
      ]}
    >
      <Section id="ask" title="Ask before the first deal">
        <p>
          Nothing on this page is in the official rules. Every table has its own version, and everybody at it
          takes theirs for the normal one. So ask before the first deal. Nobody minds, and you sound like
          somebody who has played before.
        </p>
        <p>If you remember one question, take this one:</p>
        <Words
          rows={[['Spielt ihr mit Kontra, Ramsch und Bock?', 'Do you play with Kontra, Ramsch and Bock?']]}
        />
        <p>
          The long version has seven. Tap a question to see what they may answer, and what it changes for you.
        </p>
        <SitDown />
        <p>And when something comes up that nobody has mentioned:</p>
        <Words rows={[['Wie spielt ihr das?', 'How do you play this?']]} />
        <p>
          Then play it their way. From here on this page uses the most common version. The{' '}
          <TrainerLink to="play">trainer</TrainerLink> plays by it too, if you set the rules to “Pub”.
        </p>
      </Section>

      <Section id="kontra" title="Kontra doubles the bill, not the task">
        <p>
          The declarer has named the game. A defender thinks it will be lost and says <i lang="de">Kontra</i>.
          From now on it counts double. Nothing else changes: the declarer needs 61, trumps are trumps, and
          you still play two against one.
        </p>
        <p>
          The declarer may think that the defender is wrong. Then the answer is <i lang="de">Re</i>, and it
          counts double again. Whichever defender says Kontra, it counts for both.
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
          A lost game costs twice its value, that is nothing new. With Kontra it costs four times the value,
          with Re eight times. This is the declarer’s line on the sheet. A defender writes nothing, won or
          lost. If your Kontra was wrong, the declarer gets 48 instead of 24, and you pay for it when the
          sheet is settled.
        </p>
        <h3>Who, and until when</h3>
        <p>
          <b>Who.</b> At many tables only a defender who has bid. Whoever said <i lang="de">weg</i> to 18 has
          given up the right to double as well, so that nobody passes with a strong hand and lies in wait.
          Rearhand may still double if somebody else had already said 18: nobody has asked for it.
        </p>
        <p>
          <b>Until when.</b> As long as the defender still holds all ten cards. With your first card on the
          table it is too late. <i lang="de">Re</i> is said at once or not at all.
        </p>
        <p>
          So whoever plays alone and leads waits for a breath before the first card. When it is you: name the
          game, look up, then lead.
        </p>
        <Fold title={<Both en="What else you may meet" de="Was dir sonst noch begegnet" side />}>
          <p>
            Some tables go on after Re, with words like <i lang="de">Supra</i> or <i lang="de">Hirsch</i>, and
            each of them doubles once more. Ask what the word costs before you nod.
          </p>
          <p>
            Many tables treat a <i lang="de">Null</i> like any other game, some allow no Kontra against it.
          </p>
          <p>
            In a <i lang="de">Ramsch</i> nobody says Kontra. There is no declarer to doubt.
          </p>
        </Fold>
      </Section>

      <Section id="pays" title="Two out of three, and then a margin">
        <p>
          A lost game costs the declarer twice its value, so two wins pay for one loss. Whoever wins two of
          three such games comes out even, and then doubling changes nothing. Below that line it is money for
          the defenders. Above it, for the declarer.
        </p>
        <EvenPoint />
        <p>
          The question before you open your mouth: with the ten cards I am looking at, does this game win less
          than two times in three?
        </p>
        <h3>Count trumps, not tricks</h3>
        <p>
          What in your hand tells you that? We had whole evenings bid and played, and looked at what the
          defenders had held:
        </p>
        <KontraOdds />
        <p>
          <b>Four trumps are the line, five are a Kontra.</b> With two or three the declarer wins more often
          than on average, because then the missing ones are split the way one hopes for. If you have none at
          all, somebody else has them, and often it is your partner.
        </p>
        <Think title="Why the number counts more than the strength">
          <p>
            <T>
              The declarer can see that ♣J and ♠J are missing, and has bid all the same. That is priced in.
              What nobody can see is how the missing trumps are split. Four or five of them in my hand, that
              is the news. A Kontra lives on what the declarer does not know.
            </T>
          </p>
        </Think>
        <p>
          At most tables you will hear something else: count your sure tricks. We counted them too. With four
          trumps, one of them a sure trick, the declarer won{' '}
          <b class="num">{holding('4 trumps, 1 sure trick')}</b> of 100, with two sure tricks{' '}
          <b class="num">{holding('4 trumps, 2 sure tricks')}</b>. It makes no difference. High cards among
          the four do help a little: with at most one jack, ace or ten the declarer won{' '}
          <b class="num">{holding('4 trumps, at most 1 top one')}</b>, with three or more{' '}
          <b class="num">{holding('4 trumps, 3 or more top ones')}</b>.{' '}
        </p>{' '}
        <p>
          {' '}
          And aces outside? With none the declarer wins <b class="num">{holding('0 aces outside')}</b>, with
          one <b class="num">{holding('1 ace outside')}</b>, with two{' '}
          <b class="num">{holding('2 aces outside')}</b>. The declarer knew about those as well.
        </p>
        <p>
          What does help beside four trumps, and turns them into a Kontra, is a suit you do not have:{' '}
          <b class="num">{holding('4 trumps and an empty side suit')}</b> instead of{' '}
          <b class="num">{holding('4 trumps, no empty side suit')}</b>. You trump early, and your partner
          leads it again.
        </p>
        <p>
          In a <b>Grand</b> two jacks are the line, and it is the aces beside them that count. Without an ace
          the declarer still wins <b class="num">{holding('2 jacks, no ace')}</b>, with one{' '}
          <b class="num">{holding('2 jacks and an ace')}</b>, with two or more{' '}
          <b class="num">{holding('2 jacks and two or more aces')}</b>. With one jack or none you say nothing,
          however many aces there are.
        </p>
        <Fold title={<Both en="What they mean by a sure trick" de="Was ein sicherer Stich ist" side />}>
          <p>
            A trump is a sure trick if you hold as many smaller ones beside it as there are higher ones out.
            Each higher one costs you a small card, and then yours is the highest.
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
        </Fold>
        <h3>Why you want a margin</h3>
        <p>
          Between 60 and 67 a Kontra earns next to nothing, and a declarer who is stronger than you thought
          says <i lang="de">Re</i>. Then the bill is yours. So keep quiet when it is close.
        </p>
        <p>
          Our computer players speak only if they give the declarer less than{' '}
          <b class="num">{per100(kontra.ours.line)}</b> of 100. In suit games that is a rare hand,{' '}
          <b class="num">{per100(ours.share)}</b> in 100, and it was right: those games were won{' '}
          <b class="num">{per100(ours.declarerWins)}</b> times in 100.{' '}
        </p>{' '}
        <p>
          {' '}
          People will tell you that the word also gives something away, because now the declarer knows where
          the trumps are. We had 159 such games played twice. In silence the declarer won 43 of 100, after the
          Kontra 45. Nobody could measure a difference there.
        </p>
        <h3>Would you say it?</h3>{' '}
        <p>
          {' '}
          Take it that you are allowed to speak: the bidding was past 18 before you were asked, or your table
          lets everybody.{' '}
        </p>{' '}
        <SayIt
          hands={SAID}
          source="Each hand was dealt again and again, with other cards around it, bid and played by three computer players."
        />
      </Section>

      <Section id="re" title="Your partner’s Kontra, and your own Re">
        <p>
          When your partner says it, you have learned something too: the trumps are over there. From now on
          you play for that hand.
        </p>
        <ul>
          {' '}
          <li>
            {' '}
            <b>Make the declarer trump.</b> Lead the suit the declarer has run out of. Every trump that goes
            there is missing later against the long trumps of your partner.{' '}
          </li>{' '}
          <li>
            {' '}
            <b>Smear.</b> What your partner wins, wins for you. Your fulls go on those tricks, and with a
            Kontra there will be some.
          </li>
          <li>
            <b>Bring them in.</b> If you are on lead, look for the suit in which your partner can win or
            trump.
          </li>
          <li>
            <b>Drop your own plan.</b> Two hands that pull in different directions help the declarer.
          </li>
        </ul>
        <h3>
          <Glossed>When you play alone and hear it</Glossed>
        </h3>
        <Think title="Before I say Re">
          <p>
            Somebody has looked at ten cards and thinks that I lose. What do they hold? I give them every
            trump I am missing, all in one hand, and play the game through in my head. If it still stands, I
            say <i lang="de">Re</i>. If it only stands when the trumps are split, I say nothing and play.
          </p>
        </Think>
        <Say id="hochmut" />
        <p>
          And in the auction: at a table with Kontra a thin game costs more. You will hear the word when the
          trumps lie badly, and not when they lie well. If every game you lose were doubled and none of those
          you win, you would have to win four out of five instead of two out of three. It is never that bad,
          but leave the last number to somebody else.
        </p>
        <Pause id="ramsch" title="That was Kontra">
          A good place to stop for today. The drill{' '}
          <TrainerLink to="drill-kontra-or-not">Kontra or not?</TrainerLink> is about what you have read so
          far. The rest of this page is about the deals that nobody wants to play: Ramsch.
        </Pause>
      </Section>

      <Section id="ramsch" title="Ramsch: the most points pay">
        <p>
          Everybody has said <i lang="de">weg</i>. By the official rules the cards are thrown in and the next
          player deals. Here you play them as a <i lang="de">Ramsch</i>, which means junk.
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
              <td>Whoever has the most card points writes them down as minus. The others write nothing</td>
            </tr>
          </tbody>
        </table>
        <p>If two are level at the top, both pay. With 40 each nobody does.</p>
        <p>
          <b lang="de">Jungfrau</b>, a maiden: a player who has not won a single trick. The loser then pays
          double. In our deals that was {per100(course.maiden)} of 100.
        </p>
        <p>
          <b lang="de">Durchmarsch</b>, a march through: a player who wins all ten tricks. That is plus 120,
          and nobody pays. In {lab.about.n.toLocaleString('en-US')} deals it did not happen once. Whoever
          could do it would have bid.
        </p>
        <Say id="rette-sich" />
        <h3>Forty is safe</h3>
        <p>
          There are 120 points. If you have 40 or fewer, the others share at least 80, so one of them has as
          many as you or more. You never pay. With 60 or more you always do. In between it depends on how the
          others share the rest.
        </p>
        <FortyBars />
        <p>So you do not need an empty pile. Three cheap tricks are allowed, as long as you stop in time.</p>
      </Section>

      <Section id="game" title="A whole Ramsch, card by card">
        <p>{OUT_IN_TIME.intro}</p>
        <div class="wide">
          <GameStepper game={OUT_IN_TIME} />
        </div>
      </Section>

      <Section id="gold" title="The seven is gold, the jack is trouble">
        <p>
          What makes a hand good is upside down. High cards win tricks, and tricks cost. A small card does two
          things for you: it stays under what others play, and at the end it hands the lead to somebody else.
        </p>
        <p>People say that sevens, eights and nines are gold. We asked every card:</p>
        <CardOdds />
        <p>
          The seven is worth more than any other card, and an eight or a nine as such is hardly better than a
          queen. The worst card is the jack, although its bar does not show it, because people pass with a
          jack only if the rest is weak. Without a jack a hand pays in <b class="num">{having('jacks', 0)}</b>{' '}
          of 100, with one in <b class="num">{having('jacks', 1)}</b>, with two in{' '}
          <b class="num">{having('jacks', 2)}</b>. Tens cost about half as much:{' '}
          <b class="num">{having('tens', 0)}</b>, <b class="num">{having('tens', 1)}</b> and{' '}
          <b class="num">{having('tens', 2)}</b>.
        </p>
        <p>
          Eights and nines help when there are many of them. So count your duds, your <i lang="de">Luschen</i>
          , as you would count trumps in another game:
        </p>
        <DudOdds />
        <h3>Look at suits, not at single cards</h3>
        <table class="facts num">
          <thead>
            <tr>
              <th scope="col">In your hand</th>
              <th scope="col" class="r">
                pays in 100
              </th>
            </tr>
          </thead>
          <tbody>
            {[
              ['Four or more of a suit, with its seven', 'four or more with the seven'],
              ['Four or more without it', 'four or more without the seven'],
              ['A single dud', 'single dud'],
              ['An ace with a dud beside it', 'ace with a dud'],
              ['An ace with other high cards only', 'ace without a dud'],
              ['A ten with a dud beside it', 'ten with a dud'],
              ['A ten with other high cards only', 'ten without a dud'],
            ].map(([label, key]) => (
              <tr key={key}>
                <th scope="row">{label}</th>
                <td class="r">{shape(key!)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <Think title={<Glossed>Ten cards, nobody has bid</Glossed>}>
          <p>
            {rich(
              '♠10 ♠K ♠Q: nothing underneath. When spades are led I win, with whatever the others throw on it. That is my problem suit. ♥9 ♥8 ♥7: nobody can make me win a heart. And ♦K is alone. One round of diamonds, and after that I throw spades on it.',
            )}
          </p>
        </Think>
      </Section>

      <Section id="lead" title="The lead is a hot potato">
        <p>
          In a Ramsch nobody wants to be on lead. We counted who leads to each trick, and who pays in the end.
          At first it hardly matters. Then it does.
        </p>
        <HotPotato />
        <p>
          A trick holds about ten points, the first as well as the eighth. The last one holds{' '}
          <b class="num">{Math.round(course.trickPoints[9]!)}</b>, because that is where the cards end up that
          nobody could get rid of, and the skat brings another{' '}
          <b class="num">{Math.round(course.skatPoints)}</b>. Whoever wins it pays in{' '}
          <b class="num">{per100(course.lastTakerPays)}</b> of 100 deals.
        </p>
        <Say id="letzten-hunde" />
        <h3>Three stages</h3>
        <ol>
          <li>
            <b>Tricks 1 to 3, clear up.</b> Everybody still has every suit. Lead from a short suit, and not
            the smallest card. If a trick with few points comes your way, take it with a card you want to be
            rid of.
          </li>
          <li>
            <b>Tricks 4 to 7, throw.</b> Suits run out. Whenever you cannot follow, an ace or a ten goes on
            somebody else’s trick. Do not trump in with a jack: then the trick is yours.
          </li>
          <li>
            <b>Tricks 8 to 10, get out.</b> Now only one thing counts, that somebody else leads. This is what
            you have kept the small card for.
          </li>
        </ol>
        <h3>A way out you can count on</h3>
        <p>
          A card gives the lead away for certain if nothing smaller of its suit is out and at least three
          bigger ones are. Two of them may lie in the skat, and then somebody still has to go over yours. It
          need not be a seven.
        </p>
        <PickCard
          prompt={
            <T>
              Three tricks to go, you lead, and all jacks are gone. ♥7 and ♥9 have been played, ♠A and ♠10
              too. In diamonds only ♦7 and ♦8 are still out. Which card gets you off lead for certain?
            </T>
          }
          hand={WAY_OUT.hand}
          answers={{
            H8: {
              best: true,
              text: '♥7 is gone, so every heart that is still out is higher. Four are out and only two cards can lie in the skat, so somebody has to take the trick.',
            },
            SK: { text: 'Ace and ten are gone. ♠K is the highest spade now, and the trick is yours.' },
            D9: {
              text: 'Both diamonds that are out are smaller. Here a nine wins, and that is what makes a Ramsch hard.',
            },
          }}
          otherwise=""
        />
        <Keep title="One line after every trick">
          <p>
            Four things are enough to keep in mind. Say them to yourself while somebody collects the cards:
          </p>
          <ul>
            <li>who has how much, in tens,</li>
            <li>how many jacks are still out,</li>
            <li>which small cards are gone in the suits you still hold,</li>
            <li>and your way out.</li>
          </ul>
          <p>
            <T>“Left thirty, me ten, two jacks, out with ♥8.” That is the whole state of play in one line.</T>
          </p>
        </Keep>
      </Section>

      <Section id="maxims" title="What they will tell you, and what is true">
        <p>
          Everybody at the table knows how a Ramsch is played. We let the computer players try each piece of
          advice and its opposite in the same positions, hundreds of times. The number says what following it
          was worth: points on your own sheet, each time.
        </p>
        <Maxims lines={MAXIMS} />
        <p>Card players argue about these things for whole evenings. Now you have something to add.</p>
      </Section>

      <Section id="march" title="If one player takes everything">
        <p>
          Five tricks are over, and all five lie in front of the same player. Now that player is no longer the
          one who pays. A <i lang="de">Durchmarsch</i> is in the air, plus 120.
        </p>
        <p>
          One trick stops it. Somebody has to take it, and you should not wait for the other one to do it. It
          may even be a fat one: with 30 points you are far from the top. The player with all the others goes
          from plus 120 to minus 180, because the third one has no trick at all and that doubles it.
        </p>
        <Say id="einer-muss" />
        <p>
          Should you try it yourself? After a plain deal, never: a hand that can win ten tricks would have
          bid. In a <i lang="de">Schieberamsch</i> the cards move, and now and then it happens:{' '}
          <b class="num">{hands.rules.marches.n}</b> times in{' '}
          {hands.rules.marches.deals.toLocaleString('en-US')} deals. People talk about them for years. What
          they do not talk about are the times when it was nine tricks, and those are the most expensive ones
          a Ramsch has.
        </p>
      </Section>

      <Section id="weg" title="Passing has a price now">
        <p>
          At the official table <i lang="de">weg</i> costs nothing. Here it can be the start of a Ramsch. That
          matters most in forehand, when the two others have passed. You have the last word: play for 18, or
          let the junk begin.
        </p>
        <p>
          We gave that choice to <b class="num">{hands.price.deals.toLocaleString('en-US')}</b> forehands that
          would pass at the official table. In <b class="num">{per100(hands.price.gameIsBetter)}</b> of 100
          the thin game for 18 was the better choice, by <b class="num">{Math.round(hands.price.gain)}</b>{' '}
          points per deal. Those are the hands that are bad at both: too weak for a real game, and full of
          cards that win tricks.
        </p>
        <Think title="Forehand, two have passed">
          <p>
            Would I win a game for 18 four times in ten? Then it costs me about 14 points per deal. And the
            Ramsch? I count my duds. With one or two it costs more than that, so I say 18. And nobody can say
            Kontra: at this table both have given that up.
          </p>
        </Think>
      </Section>

      <Section id="push" title="Schieberamsch: the skat goes round first">
        <p>
          <i lang="de">Schieben</i> is to push. Before the first card forehand picks up the skat, looks at it,
          and hands two cards on to the next player. Middlehand does the same with those two, then the dealer.
          What the dealer puts down is the skat, and it goes with the last trick as before.
        </p>
        <p>
          Jacks may not be handed on. And whoever does not want to look says <i lang="de">Ich schiebe</i> and
          hands the skat on unseen. That doubles the deal, and the next one who does it doubles it again.
        </p>
        <h3>What to hand on</h3>
        <ol>
          <li>
            <T>
              **Aces and tens, and first of all those with nothing small beside them.** With ♠A ♠9 ♠7 you can
              stay under twice before it hurts. With ♥A ♥K you cannot do it once.
            </T>
          </li>
          <li>
            <T>
              **Never the small ones.** A seven looks like nothing, and at the end it is the card that gets
              you off lead.
            </T>
          </li>
        </ol>
        <p>
          If you do not want to think at all, hand on the two most expensive cards. Whoever did that paid{' '}
          <b class="num">{handedOn('expensive')}</b> times in 100. The computer with all its calculations paid{' '}
          <b class="num">{handedOn('computer')}</b> times, and whoever did not look at all{' '}
          <b class="num">{handedOn('unseen')}</b>.
        </p>
        <PushPick why={PUSH_WHY} />
        <h3>When not to look</h3>
        <p>
          A deal that counts double is good for whoever pays less often than the others. But whoever does not
          look keeps their two worst cards as well. So count what takes tricks in your hand: every jack, and
          every suit with an ace or a ten and nothing small.
        </p>
        <p>
          With none of these it made no difference in our deals, so say <i lang="de">Ich schiebe</i> if you
          like. With one of them looking was worth <b class="num">{looking(1)}</b> points on the sheet, with
          two <b class="num">{looking(2)}</b>, with three <b class="num">{looking(3)}</b>.
        </p>
        <h3>What you know afterwards</h3>
        <p>
          You know two cards that you no longer have. Where they are now is another question, because the next
          player may have handed them on again. The two cards the dealer puts down are the skat. If you are
          the dealer, you know what the last trick is worth, and nobody else does. Whoever exchanges last is
          better off anyway: the dealer paid in <b class="num">{seatPays(2)}</b> of 100 deals, forehand in{' '}
          <b class="num">{seatPays(0)}</b>.
        </p>
      </Section>

      <Section id="bock" title="Bock rounds, in five sentences">
        <p>
          In a <i lang="de">Bockrunde</i> every game counts double. It lasts one round, until everybody has
          dealt once. It starts after something rare, for example a game that ends 60 to 60 or a lost Kontra,
          and every table has its own list. Often a round of Ramsch follows, and in it anybody may announce a{' '}
          <i lang="de">Grand Hand</i> instead. You play as always, two in three is still the line, and only
          the bill is bigger.
        </p>
      </Section>

      <Section id="talk" title="What you will hear">
        <Words rows={TABLE_TALK.slice(1)} />
      </Section>

      <Mat
        title="Kneipenregeln"
        en="The rules of the pub"
        lines={[
          'Ask first: Kontra, Ramsch, *Schieben*, who gets the skat',
          'Kontra with **five** trumps, or with four and an empty suit. Before your first card',
          'Re: only if it stands with all missing trumps in one hand',
          'Ramsch: up to **40** you are safe, from **60** you pay',
          'Fulls go on other people’s tricks, duds stay for the end',
          'Do not lead jacks. Keep one way out',
          'The last trick is the fattest, and the skat comes on top',
          'One player takes everything: take one trick, whatever is in it',
        ]}
      />
      <Section id="quiz" title="Check yourself">
        <Quiz questions={QUESTIONS} />
      </Section>
    </Lesson>
  );
}
