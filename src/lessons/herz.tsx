import { LISTENING } from '../content/games/herz.ts'
import { saying } from '../content/sayings.ts'
import { contract, type Game, matadors, parseCards } from '../engine/index.ts'
import { Both } from '../ui/both.tsx'
import { Hand, SuitIcon } from '../ui/cards.tsx'
import { GameStepper } from '../ui/GameStepper.tsx'
import { rich, T } from '../ui/rich.tsx'
import { SpeakButton } from '../ui/speak.tsx'
import { AuctionTrainer } from '../ui/widgets/AuctionTrainer.tsx'
import { BidLadder } from '../ui/widgets/BidLadder.tsx'
import { MatadorDrill, RunPicture } from '../ui/widgets/MatadorDrill.tsx'
import { SkatTrap } from '../ui/widgets/SkatTrap.tsx'
import { chant, ValueCalculator } from '../ui/widgets/ValueCalculator.tsx'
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
  Table,
  Think,
} from './kit.tsx'

export const page = {
  title: 'Skat level 2: bidding',
  description:
    'Second of eight Skat lessons in English. Work out what a game is worth with a calculator that counts aloud in German, practice matadors, sit in all three chairs of an auction, find your limit on real hands, and follow an annotated game in which one "ja" gives a player away. Red page with drawn playing cards.',
}

/** The hand that explains the formula. */
export const EXAMPLE = 'CJ SJ HA HK H9 H7 CA C8 S9 D7'
const EXAMPLE_CHANT = chant(parseCards(EXAMPLE), contract(1))

/** Runs of matadors shown side by side: trumps held (hearts), and what to notice. */
export const RUNS: [string, string][] = [
  ['CJ HJ DJ', 'Three jacks, but ♠J is missing. The run ends at the gap.'],
  ['SJ HJ DJ', 'Only ♣J is missing: three jacks again, and again just one matador.'],
  ['DJ HA', 'Three missing until your first one. Worth as much as with three.'],
]

export const LIMITS: Question[] = [
  {
    q: 'You want to play hearts. How high may you go?',
    cards: 'CJ HJ HA HK H9 H8 SA S7 C10 C9',
    options: ['18', '20', '30', '40'],
    answer: 1,
    why: '♣J yes, ♠J no: the run stops after one. With one, game two, times ten: **20**. The second jack makes the hand stronger, not dearer.',
  },
  {
    q: 'Seven spades with the jacks. How high?',
    cards: 'HJ DJ SA SK SQ S9 S8 CA C10 D8',
    options: ['22', '30', '33', '44'],
    answer: 2,
    why: '♣J and ♠J are missing, ♥J is your first: without two, game three, times eleven: **33**. Missing jacks count like held ones. There is a catch, and the next section is about it.',
  },
  {
    q: 'With two. How high?',
    cards: 'CJ SJ DA D10 DQ D9 D7 H7 S8 C9',
    options: ['18', '27', '36', '72'],
    answer: 1,
    why: 'Your game is diamonds: with two, game three, times nine: **27**. The same jacks would make clubs worth 36 and a Grand 72, but you hold one club and one ace. Bid the game you are going to play.',
  },
  {
    q: 'On paper this is diamonds without one, worth 18. You speak first. What do you say?',
    cards: 'SJ CK CQ S10 S8 HK H9 DA D8 D7',
    options: [
      '*Achtzehn*, it is the cheapest game',
      '*Weg*',
      '*Achtzehn*, and higher if I am asked',
    ],
    answer: 1,
    why: 'Every hand is worth at least 18 on paper: you are always with one or without one. That says nothing about winning. Four trumps and no ace outside do not make 61. A limit is the value of a game you can win. If you have no such game, your limit is zero.',
  },
]

const VOICES: Question[] = [
  {
    q: 'You are rearhand. Right calls 18, 20 and 22, and Left says *ja* every time. Then Right says *weg*. What did Right want to play?',
    options: ['♥ hearts', '♠ spades', '♣ clubs', 'a Null'],
    answer: 1,
    why: 'His last number was 22, and that is spades in two steps. For a Null he would have said 23, with clubs he could have gone on to 24.',
  },
  {
    q: 'You are middlehand. You call 18, forehand says *ja*. You call 20, he says *weg*. What did he want to play?',
    options: ['♦ diamonds', '♥ hearts', 'Impossible to say'],
    answer: 0,
    why: 'Eighteen was fine, twenty was too much: diamonds in two steps. What counts is the last number he was good for, not the one at which he gave up.',
  },
  {
    q: 'Middlehand says 18. Forehand and rearhand pass at once, and middlehand plays. What was his suit when he said 18?',
    options: [
      '♦ diamonds, because of the 18',
      'Impossible to say',
      '♣ clubs, because he sounded sure',
    ],
    answer: 1,
    why: 'He never had to show more than 18; he may be good for 48. The winner of an auction tells you the least. The ones who give up tell you where they stand.',
  },
]

export const QUESTIONS: Question[] = [
  {
    q: 'Somebody says *zwanzig*. What has he promised?',
    options: [
      'To take 20 card points',
      'A game worth at least 20 on the score sheet',
      'To win by 20 points',
      'To play hearts',
    ],
    answer: 1,
    why: 'A bid is about the value of the game. Winning it still takes 61 card points. He may be thinking of hearts, but 20 is also a stop on the way to something dearer.',
  },
  {
    q: 'You are going to play clubs. What is the game worth?',
    cards: 'CJ HJ DJ CA CK C9 SA S10 D10 H7',
    options: ['24', '36', '48', '60'],
    answer: 0,
    why: '♠J is missing, so it is with one, game two, times twelve. Only the unbroken run from ♣J down counts.',
  },
  {
    q: 'Diamonds, and you leave the skat closed. How high can you go?',
    cards: 'SJ HJ DA D10 DK D9 D8 SA S10 CA',
    options: ['18', '27', '36', '45'],
    answer: 1,
    why: 'Without one, game two, hand three, times nine: 27. The hand step counts from the start, because you decide on it. Schneider does not: you only know at the end.',
  },
  {
    q: 'You are forehand and your limit is 24. Middlehand says 24. Your answer?',
    options: ['*Ja*', '*Weg*', '27'],
    answer: 0,
    why: 'The listener only has to match. To beat you he needs 27.',
  },
  {
    q: 'You are middlehand and your limit is 22. You have said 22 and heard *ja*. What now?',
    options: ['23, he must be close to his limit', '*Weg*', '*Ja*'],
    answer: 1,
    why: 'The next number is 23, and your game is worth 22. Hoping that he gives up one number later is how games are lost before the first card.',
  },
  {
    q: 'You bid spades without two and got the game for 30. In the skat lies ♠J. What is the sensible next thought?',
    options: [
      'Spades as planned, 61 points are enough',
      'I need a game worth 30: a Grand, or spades with Schneider',
      'Put ♠J back into the skat, then it does not count',
    ],
    answer: 1,
    why: 'Without one, spades are worth 22. Schneider would lift them to 33, and a Grand without one is worth 48. Putting the jack back changes nothing: the skat always counts for the matadors.',
  },
  {
    q: 'Hearts with one, bid 20. You finish with 58 points. What goes on the sheet?',
    options: ['−20', '−40', '0', '+20'],
    answer: 1,
    why: 'Lost, and a loss counts double: two times twenty.',
  },
  {
    q: 'Forehand has said *ja* to 18, 20, 22 and 23 and is gone at 24. What was he most likely going to play?',
    options: ['♠ spades', '♥ hearts', 'a Null', '♣ clubs'],
    answer: 2,
    why: 'Twenty-three is the value of a Null and of nothing else. Spades would have ended at 22, clubs would have held 24.',
  },
  {
    q: 'Clubs with one or hearts with one, both look equally strong. What is your limit?',
    options: ['20', '22', '24'],
    answer: 2,
    why: 'Same steps, higher base: clubs are worth 24. If the strength is the same, take the dearer suit.',
  },
  {
    q: 'Spades are trumps. You hold ♣J ♠J ♥J, and ♦J is missing. Say it in one breath.',
    options: [
      '*Mit drei, Spiel vier, mal Pik elf: vierundvierzig*',
      '*Mit drei, mal Pik elf: dreiunddreißig*',
      '*Ohne einen, Spiel zwei, mal Pik elf: zweiundzwanzig*',
    ],
    answer: 0,
    why: 'Three matadors and one step for the game: four times eleven is 44. The step for the game is the one people forget.',
  },
]

const BIDS_AND_SUITS: [string, Game | null, string][] = [
  ['18', 0, 'diamonds, two steps'],
  ['20', 1, 'hearts, two steps'],
  ['22', 2, 'spades, two steps'],
  ['23', null, 'a Null'],
  ['24', 3, 'clubs, two steps'],
]

/** Word, meaning, and a rough respelling for English mouths ("kh" as in Scottish loch, "ch" as in huge). */
const WORDS: [string, string, string][] = [
  ['Ich höre.', 'I am listening. Forehand is ready', 'ich HER-uh'],
  ['Ja', 'yes, my game is worth that too', 'yah'],
  ['Weg', 'gone, I pass. Some say *passe*', 'vek'],
  ['Achtzehn', '18, where every auction starts', 'AHKH-tsayn'],
  ['Zwanzig', '20', 'TSVAHN-tsich'],
  ['Zwo', '22. Rarely “zwei”, because it sounds like “drei”', 'tsvoh'],
  ['Null', '23, the value of a Null', 'nool, short as in “full”'],
  ['Vier, sieben', '24, 27. The twenty is left out', 'feer, ZEE-ben'],
  ['Dreißig, drei', '30, 33', 'DRY-sich, dry'],
  ['Fünf, sechs', '35, 36', 'feenf with rounded lips, zeks'],
  ['Vierzig', '40, and then it starts again: 44 is *vier*', 'FEER-tsich'],
]

const NAMING: [Game, string][] = [
  [0, 'wer-nicht-weiss'],
  [2, 'waldspecht'],
  [3, 'kreuz-hat-jeder'],
]

/** Two wins pay for one loss, drawn to scale. */
const Balance = () => (
  <div
    class="balance num"
    role="img"
    aria-label="Three games worth 22 each: two wins bring 22 each, one loss costs 44. The sum is zero."
  >
    {[22, 22, -44].map((v, i) => (
      <div key={i} class={v < 0 ? 'down' : 'up'}>
        <span style={{ height: `${Math.abs(v) * 1.7}px` }}>{v < 0 ? `−${-v}` : `+${v}`}</span>
      </div>
    ))}
    <p>= 0</p>
  </div>
)

export default function Herz() {
  return (
    <Lesson
      id="herz"
      lead="Three people want to play alone and only one can. After this page you can work out what your game is worth, say it in German and stop at the right number."
      hero={<ValueCalculator />}
      toc={[
        ['idea', 'The idea', 'Worum es geht'],
        ['value', 'Value', 'Spielwert'],
        ['matadors', 'With, without', 'Mit, ohne'],
        ['ladder', 'The ladder', 'Reizwerte'],
        ['talk', 'Say it', 'So sagt man es'],
        ['auction', 'The auction', 'Das Reizen'],
        ['limit', 'Your limit', 'Deine Grenze'],
        ['trap', 'The trap', 'Die Falle'],
        ['cost', 'What it costs', 'Was es kostet'],
        ['listen', 'Listening', 'Hinhören'],
        ['game', 'A whole game', 'Ein ganzes Spiel'],
        ['mat', 'Beer mat', 'Bierdeckel'],
        ['quiz', 'Quiz'],
      ]}
    >
      <Section id="idea" title="You bid value, not points">
        <p>
          Only one player can play alone, so every deal starts with a short auction. Whoever
          promises the most valuable game gets the skat and names the trump suit.
        </p>
        <p>
          The numbers you hear have nothing to do with card points. <i lang="de">Zwanzig</i> does
          not mean “I will take twenty”. It means: let me play, and my game will be worth at least
          20 on the score sheet. To win it you still need 61.
        </p>
        <table class="facts">
          <thead>
            <tr>
              <th>
                <Both en="Compared" de="Vergleich" />
              </th>
              <th>
                <Both en="Bid and value" de="Reizwert, Spielwert" />
              </th>
              <th>
                <Both en="Card points" de="Augen" />
              </th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>
                <b>Range</b>
              </td>
              <td class="num">18 to 264</td>
              <td class="num">0 to 120</td>
            </tr>
            <tr>
              <td>
                <b>Comes from</b>
              </td>
              <td>jacks, trump suit, extras</td>
              <td>the tricks you take</td>
            </tr>
            <tr>
              <td>
                <b>Asks</b>
              </td>
              <td>Is my game worth that much?</td>
              <td>Did I get to 61?</td>
            </tr>
          </tbody>
        </table>
        <p>
          A bid is a promise. If the game turns out to be worth less than the number you said, it is
          lost, even if you took 61 points or more.
        </p>
      </Section>

      <Section id="value" title="Count the steps, multiply by the suit">
        <p>
          The calculator at the top does what your friends do in their heads while they sort their
          cards. Every suit has a <b>base value</b>: {rich('♦ **9**, ♥ **10**, ♠ **11**, ♣ **12**')}
          . Grand, where only the jacks are trumps, has <b>24</b>. You count steps and multiply.
        </p>
        <Table caption="Two top jacks in a row, called matadors, and one step for the game: three steps, times 10, the base value of hearts.">
          <Hand cards={parseCards(EXAMPLE)} size="clamp(58px, 17vw, 78px)" align="left" />
          <p class="aloud">
            <span lang="de">{EXAMPLE_CHANT.spoken}</span>
            <SpeakButton text={EXAMPLE_CHANT.spoken} />
          </p>
        </Table>
        <h3>What adds a step</h3>
        <table class="facts">
          <tbody>
            <tr>
              <td>
                <b>Matadors</b>, <i lang="de">Spitzen</i>
              </td>
              <td>One each, and there is always at least one. The next section is about them.</td>
            </tr>
            <tr>
              <td>
                <b>Game</b>, <i lang="de">Spiel</i>
              </td>
              <td>Always one. It comes free, and beginners forget it.</td>
            </tr>
            <tr>
              <td>
                <b lang="de">Hand</b>
              </td>
              <td>You never look at the skat.</td>
            </tr>
            <tr>
              <td>
                <b lang="de">Schneider</b>
              </td>
              <td>
                The losing side ends with 30 points or fewer. If it has no trick at all,{' '}
                <i lang="de">Schwarz</i> adds one more.
              </td>
            </tr>
            <tr>
              <td>
                <b>Announced</b>, <i lang="de">angesagt</i>
              </td>
              <td>
                One more each if you promise Schneider or Schwarz before the first card. Only in a
                hand game.
              </td>
            </tr>
          </tbody>
        </table>
        <Say id="hand-allerhand" />
        <p>
          The cheapest game there is: diamonds with or without one. Two steps times nine is 18, and
          that is why every auction starts at <i lang="de">achtzehn</i>.
        </p>
        <p>
          When you bid, count only what is certain: matadors, game, and hand if you mean it.
          Schneider is known when the last trick is on the table, and by then the auction is long
          over. Null, the game without trumps, has fixed values and waits in level 6.
        </p>
      </Section>

      <Section id="matadors" title="With or without: look at the top and count">
        <p>
          Matadors are the unbroken run at the top of the trumps. Start at <T>♣J</T> and go down.
        </p>
        <ul>
          <li>
            <b>
              You hold <T>♣J</T>: you are with.
            </b>{' '}
            Count how many top trumps you hold until the first one is missing.
          </li>
          <li>
            <b>You do not: you are without.</b> Count how many are missing until the first one you
            hold.
          </li>
        </ul>
        <p>
          Both count the same. <i lang="de">Ohne zwei</i> pays exactly as much as{' '}
          <i lang="de">mit zwei</i>. Call it hazard pay: the top trumps are against you.
        </p>
        <Table
          wide
          caption="Pale cards are not in your hand. The circles show what is counted: jacks you hold, or jacks you are missing."
        >
          <div class="runs">
            {RUNS.map(([held, note]) => {
              const trumps = parseCards(held)
              const m = matadors(trumps, 1)
              return (
                <div key={held}>
                  <div class="run-line">
                    <RunPicture trumps={trumps} game={1} show={4} />
                    <h3>
                      <Both
                        en={`${m.with ? 'with' : 'without'} ${m.count}`}
                        de={`${m.with ? 'mit' : 'ohne'} ${m.count}`}
                        side
                      />
                    </h3>
                  </div>
                  <p>{rich(note)}</p>
                </div>
              )
            })}
          </div>
        </Table>
        <p>
          With all four jacks the run goes on into the suit: ace, ten, king and so on. All four and
          the ace of trumps is with five. The same holds for a hand without a single jack.
        </p>
        <MatadorDrill first={2} />
      </Section>

      <Section id="ladder" title="Every bid is the value of some game">
        <p>
          Why 18, 20, 22, 23, 24 and never 19 or 21? Because 19 is not the value of any game. The
          legal bids are the times tables of 9, 10, 11, 12 and 24, from two steps up, plus the four
          fixed numbers of Null. Sort them, and you have the ladder.
        </p>
        <div class="wide">
          <BidLadder />
        </div>
        <p>
          Read it both ways. Hearts with two are worth 30, so you may say or hold everything up to
          30. And somebody who stops at 33 was thinking of spades in three steps.
        </p>
      </Section>

      <Section id="talk" title="Fourteen words, and you can bid in German">
        <p>
          You will need these words in a minute, and nobody expects them to sound perfect. Between
          the round numbers only the last digit is said: 22 is <i lang="de">zwo</i> and not{' '}
          <i lang="de">zweiundzwanzig</i>. The line in grey is a crutch for English mouths.{' '}
          <i>kh</i> is the end of the Scottish <i>loch</i>, <i>ch</i> is softer, like the first
          sound in <i>huge</i>.
        </p>
        <table class="facts words">
          <tbody>
            {WORDS.map(([de, en, sound]) => (
              <tr key={de}>
                <td lang="de">
                  <b>{de}</b>
                </td>
                <td>
                  {rich(en)}
                  <small>{sound}</small>
                </td>
                <td class="r">
                  <SpeakButton text={de} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Section>

      <Section id="auction" title="One asks, one answers">
        <p>
          Nobody shouts. The auction is two short conversations, one after the other. You know the
          rule from level 1: <i lang="de">Geben, Hören, Sagen.</i>
        </p>
        <ol>
          <li>
            <b>Middlehand speaks to forehand.</b> He names the numbers of the ladder, one after the
            other. <i lang="de">Ja</i> means: my game is worth that too. <i lang="de">Weg</i> means:
            I pass. The caller may say <i lang="de">weg</i> as well, when the next number is too
            high for him. One <i lang="de">weg</i>, and the talk is over.
          </li>
          <li>
            <b>Rearhand takes on the survivor</b>, in the same way, from the next number up.
          </li>
          <li>
            <b>Whoever is left plays alone</b>, for the last number that was said. If nobody has
            said one, forehand may play for 18 or pass too. Then the next player deals.
          </li>
        </ol>
        <p>
          Take each of the three chairs once with the same cards. The white words are numbers, the
          grey ones answers.
        </p>
        <div class="wide">
          <AuctionTrainer />
        </div>
        <p>
          The listener has the better chair. He only has to match, the other one has to go higher.
          Forehand always listens, so with equal hands forehand plays.
        </p>
        <h3>One word, and somebody comments</h3>
        <p>
          The winner picks up the skat, puts two cards away and names his game:{' '}
          <i lang="de">Herz.</i> Or <i lang="de">Kreuz.</i> Or <i lang="de">Grand.</i> If he leaves
          the skat closed, he says <i lang="de">Herz Hand</i>. Then somebody comments:
        </p>
        <Say id="herz-hat-jeder" />
        <ul class="naming">
          {NAMING.map(([g, id]) => {
            const s = saying(id)
            return (
              <li key={id}>
                <SuitIcon suit={g as 0 | 1 | 2 | 3} />
                <div>
                  <q lang="de">{s.de}</q>
                  <p>{s.en}</p>
                </div>
                <SpeakButton text={s.de} />
              </li>
            )
          })}
        </ul>
      </Section>

      <Section id="limit" title="Know your number before the first word">
        <p>
          Bidding under pressure is hard, so do not. Everything is decided while you sort your
          cards, with three questions: Which game would I really play? What is it worth? Can I win
          it? The third one is the subject of level 3; the first three hands here are good enough to
          play.
        </p>
        <Quiz questions={LIMITS} title="Hand" />
        <Say id="fahrradklingel" />
        <Think title="How a player thinks while sorting">
          <ol>
            <li>
              <b>Where are my trumps?</b> Hearts, six with the jacks.
            </li>
            <li>
              <b>
                <T>♣J</T> yes, <T>♠J</T> no.
              </b>{' '}
              With one, game two, twenty.
            </li>
            <li>
              <b>Would I play it?</b> An ace outside, the ace of trumps. Yes.
            </li>
          </ol>
          <p style={{ marginTop: '12px' }}>
            Hearts, up to twenty. Now I can stop calculating and listen to the other two.
          </p>
        </Think>
        <Keep title="Keep one sentence: suit and number">
          <p>
            Learn four numbers, one for each suit: <b>9, 10, 11, 12</b>. One more step is one more
            base value: hearts 20, 30, 40; spades 22, 33, 44; clubs 24, 36, 48.
          </p>
          <p>
            Do the sum once, before the auction, and put it into a sentence: “Hearts, up to thirty.”
            After that you only compare two numbers. When somebody says 33, the answer is already
            there.
          </p>
          <p>
            Add the number from level 1, trumps out, and you have all you need to carry into the
            first trick.
          </p>
        </Keep>
        <Pause id="herz" title="That is enough for your first evening">
          You know what your game is worth, how the talk goes and where to stop. The rest of this
          page saves you money later: the trap in the skat, what a loss costs, and what the others
          give away.
        </Pause>
      </Section>

      <Section id="trap" title="Without two, and then a jack lies in the skat">
        <p>
          The two cards in the skat count for the matadors, whether you like it or not. If you hold{' '}
          <T>♣J</T>, that is harmless: a run can only get longer. If you play without two, one of
          the missing jacks in the skat cuts the run short. Try it:
        </p>
        <div class="wide">
          <SkatTrap />
        </div>
        <p>
          If the skat makes your game worth less than your bid, it is <i lang="de">überreizt</i>,
          overbid. Hold neither black jack, and in one deal out of six (17.3%) exactly one of them
          lies in the skat. People bid such hands anyway. But they know where the exit is before
          they go above 22:
        </p>
        <ul>
          <li>
            another game that still covers the bid, usually a Grand: without one it is worth 48;
          </li>
          <li>90 points, because Schneider adds the missing step.</li>
        </ul>
        <p>
          If you see neither, stop at the number that is safe with a jack in the skat. In a hand
          game it is worse still: you find out when the game is over.
        </p>
      </Section>

      <Section id="cost" title="Losing costs double">
        <p>
          If you win, the value goes on the sheet. The value, not the bid: if you got the game for
          18 and your clubs are worth 24, you write 24. If you lose, twice the value comes off. So
          two won games pay for one lost game of the same size:
        </p>
        <Balance />
        <p>
          That is the most useful number in bidding: <b>two out of three</b>. A game you win less
          often than that costs you money in a pub, however pretty it looks.
        </p>
        <Fold title={<Both en="And in a tournament?" de="Und im Turnier?" side />}>
          <table class="facts">
            <thead>
              <tr>
                <th>
                  <Both en="Spades with one, 22" de="Pik mit einem, 22" />
                </th>
                <th class="r">
                  <Both en="In the pub" de="In der Kneipe" />
                </th>
                <th class="r">
                  <Both en="In a tournament" de="Im Turnier" />
                </th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>You win</td>
                <td class="r">+22</td>
                <td class="r">+72</td>
              </tr>
              <tr>
                <td>You lose</td>
                <td class="r">−44</td>
                <td class="r">−94, and +40 for each opponent (+30 each at a table of four)</td>
              </tr>
            </tbody>
          </table>
          <p>
            Tournaments pay 50 extra for every won game and take 50 for a lost one, and the
            defenders get something for beating you. Against the average of your two opponents the
            line is at about 65%, so almost the same.
          </p>
        </Fold>
        <Say id="wer-schreibt" />
      </Section>

      <Section id="listen" title="Listen to where they stop">
        <p>
          The auction is the only time anybody may talk about cards, so listen. What counts is the
          last number a player was good for. From 27 on the row starts again, one step higher.
        </p>
        <table class="facts">
          <thead>
            <tr>
              <th>Last number</th>
              <th>Most likely his game</th>
            </tr>
          </thead>
          <tbody>
            {BIDS_AND_SUITS.map(([n, s, text]) => (
              <tr key={n}>
                <td class="num">
                  <b>{n}</b>
                </td>
                <td>
                  {s !== null && <SuitIcon suit={s as 0 | 1 | 2 | 3} />} {text}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <Quiz questions={VOICES} title="Auction" />
        <p>
          It is a hint, not a fact. A careful player gives up early, a wild one goes on without a
          reason, and 22 can hide a long club suit. Level 7 comes back to this with numbers.
        </p>
        <Think title="How a player thinks when the talking stops">
          <p>
            Left passed at once: nothing there. Right went to 20 and gave up at 22. That is hearts
            in two steps. I hold <T>♣J</T> myself, so he must be without one, and <T>♠J</T> is with
            him.
          </p>
          <p>
            He is forehand and leads first, and it will be a heart. If I can get rid of my hearts in
            the skat, I trump it. And I will not offer an ace to his jack.
          </p>
        </Think>
      </Section>

      <Section id="game" title="One yes gives him away">
        <p>
          You bid, listen, and use what you heard. Four times the game stops and asks you first.
        </p>
        <div class="wide">
          <GameStepper game={LISTENING} />
        </div>
      </Section>

      <Mat
        title="Achtzehn, zwanzig, zwo"
        en="Eighteen, twenty, twenty-two"
        lines={[
          'A bid promises **value**. To win you still need 61 points',
          'Base values: ♦ **9**, ♥ **10**, ♠ **11**, ♣ **12**, Grand **24**',
          'Value = (matadors + 1 for the game + extras) × base',
          '♣J in hand: with, count what you hold. ♣J missing: without, count what is missing',
          'Ladder: 18 20 22 23 24 27 30 33 35 36 40',
          'Middlehand calls, forehand answers, rearhand takes on the survivor. In a tie the listener wins',
          'Suit and number before the first word. Above it: *weg*',
          'Without black jacks: know the exit before you go up',
          'The value goes on the sheet, not the bid, and a loss counts double. Win **two out of three**',
        ]}
      />

      <Section id="quiz" title="Check yourself">
        <Quiz questions={QUESTIONS} />
      </Section>
    </Lesson>
  )
}
