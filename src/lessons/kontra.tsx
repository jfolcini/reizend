import { DEAD_LINES, KONTRA_SPOTS, SEVENS_LINES, SHARP_LINES, SIXTY_GAME } from '../content/games/kontra.ts';
import { Both } from '../ui/both.tsx';
import { GameStepper } from '../ui/GameStepper.tsx';
import { rich } from '../ui/rich.tsx';
import { SpeakButton } from '../ui/speak.tsx';
import { LabPairs, labGroup, labTest, pct } from '../ui/widgets/LabPairs.tsx';
import { LeadBySeat } from '../ui/widgets/LeadBySeat.tsx';
import { LeadChart } from '../ui/widgets/LeadChart.tsx';
import { BothWays, SpotPick } from '../ui/widgets/Spot.tsx';
import { VoidDrill, type VoidRound } from '../ui/widgets/VoidDrill.tsx';
import { Keep, Lesson, Mat, type Question, Quiz, Say, Section, Table, Think } from './kit.tsx';
import { KontraWord, WORD_LINE, WORD_QUESTION } from './kontra-word.tsx';

export const page = {
  title: 'Skat level 5: defending together',
  description:
    'Fifth of eight Skat lessons in English for people who play with German friends. How two defenders beat the declarer: what to lead and why the seat matters, when to put fulls on your partner’s trick, what to throw away, how to count to 60 as a pair. With positions to solve, an annotated game and a quiz.',
};

/** What an opening from this holding is about. Rules from docs/knowledge.md, section 6; the numbers are in the chart below it. */
export const HOLDINGS: readonly [string, string, string][] = [
  [
    'A single card',
    'yes',
    'Your partner may hold the ace, and next time you trump. Best when he plays next.',
  ],
  ['An ace', 'yes', 'If it holds, you keep the lead and have seen two cards.'],
  ['King or queen from a long suit', 'yes', 'But not the queen when the declarer plays next.'],
  ['A small one from a long suit', 'yes', 'The standard when the declarer plays next.'],
  [
    'A small one while you hold the ace',
    'no',
    'The declarer wins the round cheaply, and the next time he trumps your ace. The exception is at the top of this page: five of the suit. There he often has none, and the ace would be trumped at once.',
  ],
  ['The small one from ten-small', 'no', 'Your ten is bare afterwards, and the next round catches it.'],
  ['The ten without its ace', 'no', 'Somebody has the ace, and it may well be the declarer.'],
  [
    'A nine because nothing else comes to mind',
    'no',
    'A new suit without an idea helps the one who has a plan.',
  ],
  ['A trump', 'no', 'You draw two trumps for him, your own and your partner’s.'],
];

/** Openings from games between simulated players, seen from the chair of a defender. */
export const VOID_ROUNDS: readonly VoidRound[] = [
  {
    dealer: 2,
    hands: [
      'CK CQ SJ S8 H8 D10 DK DQ D8 D7',
      'C10 C7 S10 SQ S9 S7 HJ HK H9 DJ',
      'CJ CA C9 C8 SA HA H10 HQ H7 DA',
    ],
    skat: 'SK D9',
    play: 'pass; bid 18; pass; pickup; declare H SK D9; S8 S7 SA H7 H8 H9 S10 HQ SJ D7 HK DA',
    text: 'Now you know what happens before you lead: on a diamond your partner trumps, on a spade the declarer does.',
  },
  {
    dealer: 1,
    hands: [
      'CK C9 SA S10 HJ H10 DJ DA D8 D7',
      'CA SK SQ S9 S8 HK H9 H8 D10 DK',
      'CJ C10 CQ C8 C7 SJ S7 HA HQ H7',
    ],
    skat: 'DQ D9',
    play: 'pass; pass; bid 18; pickup; declare C DQ D9; S7 S10 SQ SA S8 CQ SJ C9 CA C7 CK D10',
    text: 'Your partner has no trump left. So the three trumps you have not seen, ♣J ♣10 ♣8, are with the declarer. Nobody puts trumps into the skat.',
  },
  {
    dealer: 1,
    hands: [
      'SA SQ S9 C9 C7 H10 H9 H8 DK D8',
      'CJ S10 S8 S7 SJ C8 HJ HK H7 DJ',
      'SK CA CK CQ HA HQ DA D10 DQ D9',
    ],
    skat: 'C10 D7',
    play: 'pass; bid 18; pass; pickup; declare S C10 D7; D10 D8 C8 HA H8 H7 HQ H10 HK H9 S7 SK',
    text: 'The declarer has neither hearts nor diamonds. All he can still hold are trumps and clubs. That is most of his hand, read from two tricks.',
  },
];

/** Said after the last trick. Plain German, with the English beside it. */
const AFTERWARDS: [string, string][] = [
  ['Warum hast du nicht Herz gespielt?', 'Why did you not play hearts?'],
  ['Ich hatte kein Herz mehr.', 'I had no hearts left.'],
  ['Ich dachte, du hast das Ass.', 'I thought you had the ace.'],
  ['Was hätte ich spielen sollen?', 'What should I have played?'],
  ['Das war mein Fehler.', 'That was my mistake.'],
];

export const QUESTIONS: Question[] = [
  {
    q: 'Hearts are trumps and you lead to the first trick. Your partner plays next, the declarer last. What do you lead?',
    cards: 'HQ H8 SK SQ S9 S7 C9 DA D8 D7',
    options: ['♠K, from the long suit', '♣9, the single card', '♥8, a trump', '♦7'],
    answer: 1,
    why: 'Short to the friend. If your partner has ♣A he takes it and brings clubs back, and you trump.',
  },
  {
    q: 'You lead and the declarer plays right after you. Which of these is the worst idea?',
    cards: 'H8 H7 SA SK S9 C10 C8 DQ D9 D7',
    options: ['♠A', '♦9, from three', '♣8, to keep the ten'],
    answer: 2,
    why: 'It leaves your ten bare, right in front of the declarer. The next club catches it.',
  },
  {
    q: 'Hearts are trumps. Your partner leads ♠K, and the declarer still has to play after you. You have no spades. What do you play?',
    cards: 'D10 D8 CA C9 C7',
    options: ['♦10, my partner is winning', '♣A, the most points', '♣9'],
    answer: 2,
    why: 'Nothing is safe yet. He may take it with ♠A or trump it, and your ten would go with it.',
  },
  {
    q: 'Hearts are trumps. Your partner’s ♣A holds the trick, the declarer has followed. You have no clubs. ♠A has not been seen. What goes on it?',
    cards: 'S10 DA D10 D8 HQ',
    options: ['♠10', '♦A', '♦10', '♥Q, to get the lead'],
    answer: 0,
    why: 'The bare ten is in danger as long as ♠A is out. Next time ♦A, and ♦10 is then the best diamond.',
  },
  {
    q: 'The declarer leads ♠9. You play second with ♠K and ♠8, your partner last. Which one?',
    options: ['♠8, partner will take it', '♠K'],
    answer: 1,
    why: 'Second hand high. The declarer has played already, so with the king the trick is yours, and your partner can put a full on it.',
  },
  {
    q: 'Hearts are trumps. You won a trick and have to lead. Your partner opened spades at the start and won with the ace. ♣A and ♣10 have been played. What now?',
    cards: 'CK S9 DQ H8',
    options: ['♠9, back to my partner', '♣K, it is the highest club', '♦Q, something new', '♥8'],
    answer: 0,
    why: 'When you know nothing better, bring your partner’s suit back. Clubs are dead, a new suit helps somebody and you do not know whom, and a trump helps the declarer.',
  },
  {
    q: 'You two have 39 points. All the declarer holds are high trumps and one diamond. You lead and hold ♦10 ♦8. Which one?',
    options: ['♦8, the ten may still win later', '♦10', 'It makes no difference'],
    answer: 1,
    why: 'There is one trick left to win. Ace and ten in it make 21, and 39 plus 21 is 60. With the eight it stays short.',
  },
  {
    q: 'Hearts are trumps. Diamonds were led, and the declarer threw a small club away. Which suit do you not open for him?',
    options: ['Clubs', 'Diamonds', 'Spades'],
    answer: 2,
    why: 'He has no diamonds, he parts with clubs. What he keeps is spades. Do not help him there.',
  },
  {
    q: 'The declarer has no spades. You hold ♠K ♠Q ♠9 and four trumps, and you are on lead. What is the plan?',
    options: [
      'Spades, again and again',
      'Trumps, while I still have some',
      'A new suit to find my partner’s ace',
    ],
    answer: 0,
    why: 'Each spade costs him a trump or a trick. If he has five trumps, you have the longer ones after two rounds.',
  },
  WORD_QUESTION,
];

const LENGTH = labTest('suit-length');
const TRUMP_LEAD = labTest('trump-lead');
const DEAD = labTest('leave-suit');

const Pips = ({ n, of }: { n: number; of: number }) => (
  <span class="pips" role="img" aria-label={`${n} trumps`}>
    {Array.from({ length: of }, (_, i) => (
      <i key={i} class={i < n ? '' : 'spent'} />
    ))}
  </span>
);

/** Trumps left after the declarer had to trump your suit. */
function Force() {
  return (
    <Table caption="You lead your long suit, he has none of it. Every time he trumps, he has one trump less, and you still have all of yours.">
      <div class="force num">
        <table>
          <thead>
            <tr>
              <th scope="col">
                <Both en="He trumped" de="Er hat gestochen" />
              </th>
              <th scope="col">
                <Both en="The declarer has" de="Der Alleinspieler hat" />
              </th>
              <th scope="col">
                <Both en="You have" de="Du hast" />
              </th>
            </tr>
          </thead>
          <tbody>
            {[0, 1, 2].map((k) => (
              <tr key={k}>
                <th scope="row">{['not yet', 'once', 'twice'][k]}</th>
                <td class={5 - k > 4 ? 'longer' : ''}>
                  <Pips n={5 - k} of={5} />
                </td>
                <td class={5 - k < 4 ? 'longer' : ''}>
                  <Pips n={4} of={4} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Table>
  );
}

export default function Kontra() {
  const next = labGroup(LENGTH.played, 'declarer plays next');
  const last = labGroup(LENGTH.played, 'partner plays next');
  return (
    <Lesson
      id="kontra"
      lead="You play alone in one deal out of three. In the other two you have a partner and may not say a word to him. This page is about the cards that say it for you."
      hero={<LeadBySeat />}
      toc={[
        ['seat', 'His seat', 'Sein Platz'],
        ['lead', 'What to lead', 'Was ausspielen?'],
        ['smear', 'Smearing', 'Schmieren'],
        ['partner', 'Whose trick?', 'Wessen Stich?'],
        ['work', 'His work', 'Seine Arbeit'],
        ['force', 'Forcing', 'Zum Stechen zwingen'],
        ['throw', 'Discards', 'Abwerfen'],
        ['read', 'Reading him', 'Sein Blatt lesen'],
        ['sixty', 'Sixty', 'Sechzig'],
        ['game', 'A whole game', 'Ein ganzes Spiel'],
        ['word', 'Kontra'],
        ['manners', 'Manners', 'Benehmen'],
        ['mat', 'Beer mat', 'Bierdeckel'],
        ['quiz', 'Quiz'],
      ]}
    >
      <Section id="seat" title="First question: where does he sit?">
        <p>
          If the declarer plays right after you, that is the short way. He has to choose a card before your
          partner does, and your partner can still answer it, with a higher trump or with points. If he plays
          last, the long way, your partner has to commit himself first, and the declarer has the last word.
        </p>
        <p>
          The deal at the top shows it. With him in the middle, any of your suits beats him, the long one most
          clearly. With him in last seat the same diamond gives him the game, and of the four leads only the
          single club still works.
        </p>
        <Say id="freunde-kurz" />
        <p>
          The <b>short</b> suit is good because you run out of it: your partner brings it back, and you trump.
          The <b>long</b> suit is good because the declarer is probably short in it and has to decide in the
          middle.
        </p>
        <h3>How much is the rule worth?</h3>
        <LabPairs
          rows={[
            { title: { en: 'Declarer plays next', de: 'Alleinspieler als Nächster' }, ...next },
            { title: { en: 'Partner plays next', de: 'Partner als Nächster' }, ...last },
          ]}
          first={{ en: 'long suit', de: 'lange Farbe' }}
          second={{ en: 'short suit', de: 'kurze Farbe' }}
        >
          Games won by the defenders out of 100. {LENGTH.played.n.toLocaleString('en-US')} deals, each played
          out with both leads by three simulated players who do not see each other’s cards. Differences below
          3 or 4 may be chance.
        </LabPairs>
        <p>
          Not much, says the simulation. The long suit was slightly better on the short way and no better on
          the long way, all of it within chance. Learn the rule anyway, because your partner knows it. From
          your seat and your first card he concludes whether you are short or long, and plans with it. A
          convention is worth something when both keep it.
        </p>
      </Section>

      <Section id="lead" title="What to lead from what">
        <p>
          The kind of card matters more than the length of the suit. A good short suit is a single card, not
          ten and small:
        </p>
        <LeadChart />
        <Say id="neun-aufmachen" />
        <table class="facts">
          <thead>
            <tr>
              <th>
                <Both en="You hold" de="Du hast" />
              </th>
              <th>
                <Both en="Lead it?" de="Ausspielen?" />
              </th>
              <th>
                <Both en="Why" de="Warum" />
              </th>
            </tr>
          </thead>
          <tbody>
            {HOLDINGS.map(([what, ok, why]) => (
              <tr key={what}>
                <td>{what}</td>
                <td>
                  <b>{ok}</b>
                </td>
                <td>{rich(why)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p>
          The trump lead has its own test, and it failed. Compared with the best side suit it cost the
          defenders {pct(-TRUMP_LEAD.played.diff)} games out of 100 when played out, and{' '}
          {pct(-TRUMP_LEAD.openCards.diff)} with open cards. There are exceptions: you hold so many trumps
          that he will run out, or he has few himself and lives on trumping small cards. On average it was
          worse even then: with four or more trumps in the leader’s hand, and against a declarer with only
          four or five. So have a reason you can say in one sentence.
        </p>
      </Section>

      <Section id="smear" title="Butter the safe trick">
        <p>
          {rich(
            'Your partner wins the trick, and you put a ten on it. Germans say *schmieren*, to grease, or *buttern*. This is how two hands with few trumps get to 60.',
          )}
        </p>
        <Say id="gut-schmiert" />
        <p>
          The trick has to be safe. That means one of two things: the declarer has already played, or he
          cannot beat what is lying there. A full on a trick he can still take is a present.
        </p>
        <h3>Safe trick: which full goes first?</h3>
        <SpotPick
          spot={KONTRA_SPOTS.whichFull}
          facts={[['You two', 10]]}
          answers={{
            D10: {
              best: true,
              text: 'The bare ten first. Nobody has seen ♦A. If the declarer holds it, your ten dies in the next diamond trick, and here he does.',
            },
            CA: {
              text: 'One point more today. But ♣A may still win a trick of its own, and ♦10 stays behind in danger.',
            },
            SK: { text: 'Four points where ten would fit.' },
          }}
          otherwise="An empty card on a trick that already belongs to you two. That is a present to the declarer."
        >
          <p>
            {rich('The declarer led ♦J and your partner took it with ♣J. You play last and have no trump.')}
          </p>
          <p>What goes on it?</p>
        </SpotPick>
        <ol>
          <li>
            <b>A bare ten</b> whose ace has not been seen.
          </li>
          <li>
            <b>The ace from ace and ten.</b> One point more, and the ten is the best card of the suit from
            then on.
          </li>
          <li>Last of all an ace that will take a trick by itself. Keep it.</li>
        </ol>
        <h3>Not safe yet</h3>
        <SpotPick
          spot={KONTRA_SPOTS.notYet}
          facts={[['You two', 29]]}
          answers={{
            C9: {
              best: true,
              text: 'Wait. Your partner’s queen is winning for the moment, but the man behind you has not played. Give a card that costs nothing.',
            },
            C8: {
              best: true,
              text: 'Wait. Your partner’s queen is winning for the moment, but the man behind you has not played. Give a card that costs nothing.',
            },
            D10: {
              text: 'He still has ♥10. He trumps, and your ten goes with it: 23 points in one trick for him.',
            },
            DQ: { text: 'Three points without any certainty, and your ten loses its cover.' },
          }}
          otherwise=""
        >
          <p>
            {rich('Your partner leads ♠Q. You have no spade and no trump. The declarer plays after you.')}
          </p>
          <p>Your card?</p>
        </SpotPick>
      </Section>

      <Section id="partner" title="Whose trick is it?">
        <p>
          The first question of level 1 is the most important one for defenders: who is winning this trick
          right now? If it is your partner and the declarer cannot change it any more, it is your trick too.
          You do not need to win it a second time.
        </p>
        <SpotPick
          spot={KONTRA_SPOTS.leaveIt}
          facts={[['You two', 31]]}
          answers={{
            SQ: {
              best: true,
              text: 'You have no full to give, so give the three points. The trick is safe, and your trumps stay at home for a trick that is not.',
            },
            HK: {
              text: 'A trump on a trick that is yours already. You win nothing, and you will miss ♥K when he draws trumps.',
            },
            HJ: { text: 'A jack on your partner’s trick. He will look at you over his cards.' },
            DJ: { text: 'A jack on your partner’s trick. He will look at you over his cards.' },
          }}
          otherwise="Safe, but empty. The trick is yours already, so put points on it, even if it is only a queen."
        >
          <p>
            {rich(
              'Your partner led ♣Q, the declarer threw ♠7 away. You play last, have no clubs and three trumps.',
            )}
          </p>
          <p>What do you do?</p>
        </SpotPick>
        <h3>Second hand high</h3>
        <p>
          When the declarer leads something small and you play second, go up. He has played already, so nobody
          can hurt you, and your partner sees at once that the trick is safe.
        </p>
        <Say id="zweiter-mann" />
        <SpotPick
          spot={KONTRA_SPOTS.second}
          facts={[['You two', 49]]}
          answers={{
            DK: {
              best: true,
              text: 'Four points, and your partner puts ♣10 on it: 49 and 14 make 63. He is beaten.',
            },
            D9: {
              text: 'It wins as well, and your partner adds ♣10. That makes 59, one point short. You had four more in your hand.',
            },
          }}
          otherwise="Diamonds were led and you hold two of them, ♦K and ♦9."
        >
          <p>{rich('The declarer leads ♦8. You play second, your partner last.')}</p>
          <p>Which one?</p>
        </SpotPick>
        <h3>Taking over on purpose</h3>
        <p>
          Sometimes you should take a trick your partner already owns. One reason is that you want to lead
          next. Another is a card that has no future:
        </p>
        <SpotPick
          spot={KONTRA_SPOTS.takeOver}
          facts={[['You two', 24]]}
          answers={{
            CA: {
              best: true,
              text: 'The declarer has just shown that he has no clubs. In the next round he would trump your ace. Here it is safe: 25 points in one trick.',
            },
            C9: {
              text: 'Polite, and expensive. ♣A will never win a trick again, because he has no clubs and still has a trump.',
            },
          }}
          otherwise="Clubs were led and you hold two of them, ♣A and ♣9."
        >
          <p>{rich('Your partner led ♣10, the declarer threw ♠K away. You play last.')}</p>
          <p>Ace or nine?</p>
        </SpotPick>
      </Section>

      <Section id="work" title="Do not do his work for him">
        <p>You won a trick and have to lead. Four things the declarer would love to see:</p>
        <ul>
          <li>
            <b>Trumps.</b> He wants them gone. Let him spend his own lead on it.
          </li>
          <li>
            <b>A new suit.</b> It helps somebody, and you do not know whom. If you have no better idea, go
            back to the suit your partner opened.
          </li>
          <li>
            <b>The suit he keeps.</b> If he throws clubs on diamonds, he is strong in spades. Do not open
            them.
          </li>
          <li>
            <b>A dead suit.</b> Ace and ten are gone, so the trick is thin, and he throws a loser on it.
          </li>
        </ul>
        <Say id="ass-und-zehn" />
        <p>The last one is hard to believe, because your card looks so good. Play it both ways:</p>
        <BothWays
          spot={KONTRA_SPOTS.dead}
          title={rich(
            'Three cards left. ♠A and ♠10 are gone, ♠Q is the highest spade. You two have 45. What do you lead?',
          )}
          lines={DEAD_LINES}
        />
        <p class="cap">
          After your first card everybody plays as well as possible. In the simulation, going on with a dead
          suit did {pct(-DEAD.played.diff)} games out of 100 worse than switching. With {DEAD.played.n} deals
          that is a hint, not a proof.
        </p>
      </Section>

      <Section id="force" title="Make him trump until it hurts">
        <p>
          You have a long suit and he has none of it. Lead it again and again. Each time he has two bad
          choices: spend a trump, or leave you the trick.
        </p>
        <Force />
        <p>
          After two rounds you have the longer trumps. He cannot draw them all any more, and at the end your
          small ones win. It works best with four trumps in your hand. With fewer it still costs him jacks, as
          you will see in the game below.
        </p>
      </Section>

      <Section id="throw" title="What you throw away talks">
        <p>He wins the trick, and you cannot follow. You may throw what you like. It is still a decision:</p>
        <BothWays
          spot={KONTRA_SPOTS.sevens}
          title={rich(
            'Four cards left. He has 55 and leads ♥8, your partner throws ♣9. You hold two sevens. Which one goes?',
          )}
          lines={SEVENS_LINES}
        />
        <p>Three habits, and one agreement:</p>
        <ul>
          <li>
            <b>Clear the short suit.</b> A last single card only forces you to follow. Without it you can
            trump or smear the next time that suit is led, and your partner has seen it go.
          </li>
          <li>
            <b>Keep the cover of a ten.</b> Ten and queen stay together until the ace is gone.
          </li>
          <li>
            <b>No points on his trick.</b> A seven, not a king.
          </li>
          <li>
            <b>The order of small cards.</b> Many club players throw them from high to low on the partner’s
            lead and from low to high on the declarer’s. That is a convention, not a rule. Ask before you rely
            on it.
          </li>
        </ul>
        <Say id="langsam-lang" />
        <p>
          Whatever you throw, throw it in the same rhythm. The declarer reads your cards as well as you read
          his.
        </p>
      </Section>

      <Section id="read" title="One trick, and you know half his hand">
        <p>
          {rich(
            'Take the deal from the top once more, with the declarer right after you. You led ♦7 from ♦A ♦10 ♦9 ♦8 ♦7. He trumped with ♥9, and your partner trumped higher with ♥10.',
          )}
        </p>
        <Think title="Thinking after the first trick">
          <p>
            {rich(
              'Neither of them has a diamond. I hold five of the seven cards. The other two, ♦K and ♦Q, can only lie in the skat. So he starts with seven points, and I know which cards they are.',
            )}
          </p>
          <p>
            {rich(
              'What is in his hand? No diamonds. Trumps, clubs and spades. For a heart game he will have five or six trumps, so four or five cards are left for clubs and spades.',
            )}
          </p>
          <p>{rich('I have one club and two spades myself. When clubs are led, I see the next piece.')}</p>
        </Think>
        <Keep title="One bit per player and suit">
          <p>
            For each of the other two, remember what he is <b>out of</b>. It is a yes or a no, and it costs
            nothing: somebody does not follow, and you tick a box. With these few bits you know before you
            lead who is going to trump.
          </p>
          <p>
            Arithmetic helps. Each side suit has seven cards. After one round in which everybody follows, four
            are left. After two it is one, and whoever leads that one gives the other two a chance to trump.
          </p>
        </Keep>
        <VoidDrill rounds={VOID_ROUNDS} />
      </Section>

      <Section id="sixty" title="Sixty is enough, and you count it together">
        <p>
          You need 60, not 61, and both piles count as one. Add up <b>your</b> side from the first trick on,
          as you did when you played alone. You do not know what lies in the skat, but you always know how
          much is missing.
        </p>
        <p>Near the end that number tells you which card to play:</p>
        <BothWays
          spot={KONTRA_SPOTS.sharp}
          title="Four cards left. You two have 40 and need 20 more. You lead, your partner plays next. What do you play?"
          lines={SHARP_LINES}
        />
        <Think title="Thinking with four cards left">
          <p>
            Forty, so twenty are missing. He has the last two trumps. From the moment he can use them he will
            only leave us tricks with nothing in them. So there is one real trick left for us, if any.
          </p>
          <p>
            {rich(
              'My ♦10 alone is not enough. Ace and ten together are 21, but only in the same trick. Whether my partner has ♦A I do not know. If he does not, the game was lost anyway.',
            )}
          </p>
        </Think>
        <p>
          {rich(
            'Germans call this *die scharfe Zehn*, the sharp ten. Behind it is a rule for every close game: when only one position of the cards defeats the declarer, play as if the cards lie that way.',
          )}
        </p>
      </Section>

      <Section id="game" title="A whole game: every point counts">
        <p>
          {rich(
            'You are in forehand, and a decent heart game sits on your left. With best play on both sides this deal ends 60 to 60, without a point to spare. Look at what your partner throws as closely as at your own cards.',
          )}
        </p>
        <div class="wide">
          <GameStepper game={SIXTY_GAME} />
        </div>
      </Section>

      <KontraWord />

      <Section id="manners" title="Not a word until the last trick">
        <p>
          During play the cards are the only language. No sigh when your partner leads, no “oh”, no looking at
          the ceiling, and nothing about what you hold. That goes for helpful remarks as well.
        </p>
        <p>
          After the last trick everybody talks at once. The post-mortem is part of the game, and nobody means
          it personally. You will hear “<i lang="de">Warum hast du nicht …?</i>”, why did you not. Answer with
          a reason, in one sentence, or ask back. People love to be asked.
        </p>
        <table class="facts">
          <tbody>
            {AFTERWARDS.map(([de, en]) => (
              <tr key={de}>
                <td lang="de">
                  <b>{de}</b>
                </td>
                <td>{en}</td>
                <td class="r" style={{ paddingBlock: '0', width: '44px' }}>
                  <SpeakButton text={de} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Section>

      <Mat
        title="Kontra, zu zweit"
        en="Kontra, the two of you"
        lines={[
          'Declarer next: **long** suit. Partner next: **short** suit',
          'Good first cards: a single card, an ace. Bad ones: a ten without its ace, a trump',
          'Smear only when the declarer has played or cannot beat it',
          'Bare ten first, then the ace from ace-ten',
          'Your partner’s trick is your trick. Leave it alone and pay in',
          'The declarer leads small: second hand high',
          'Ace and ten gone: leave the suit. No idea: your partner’s suit',
          'Remember who is out of what. One bit per player and suit',
          'You need **60** together. Always know how much is missing',
          WORD_LINE,
        ]}
      />

      <Section id="quiz" title="Check yourself">
        <Quiz questions={QUESTIONS} />
      </Section>
    </Lesson>
  );
}
