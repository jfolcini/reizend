import { KONTRA_SPOTS, SEVENS_LINES, SHARP_LINES, SIXTY_GAME } from '../content/games/kontra.ts';
import { GameStepper } from '../ui/GameStepper.tsx';
import { rich, T } from '../ui/rich.tsx';
import { SpeakButton } from '../ui/speak.tsx';
import { DeadSuit } from '../ui/widgets/DeadSuit.tsx';
import { outOf, rule, wins } from '../ui/widgets/defense-lab.ts';
import { FirstCards, type Holding } from '../ui/widgets/FirstCards.tsx';
import { LeadBySeat } from '../ui/widgets/LeadBySeat.tsx';
import { BothWays, SpotPick } from '../ui/widgets/Spot.tsx';
import { VoidDrill, type VoidRound } from '../ui/widgets/VoidDrill.tsx';
import { Keep, Lesson, LevelLink, Mat, type Question, Quiz, Say, Section, Think } from './kit.tsx';

export const page = {
  title: 'Skat level 5: defending together',
  description:
    'Fifth of eight Skat lessons in English for people who play with German friends. How two defenders beat the declarer: what to lead and why the seat matters, when to put fulls on your partner’s trick, what to throw away, how to count to 60 as a pair. With positions to solve, an annotated game and a quiz.',
};

/** What a first card is about: the one to look for, the ones that depend on the seat, the ones to leave alone. */
export const HOLDINGS: readonly Holding[] = [
  {
    lead: 'single card',
    what: 'A single card',
    why: 'Your partner may have the ace, and next time you trump.',
  },
  {
    lead: 'small from a long suit',
    what: 'A small card from a long suit',
    why: 'The standard when he plays next. A king or queen without the ten asks the same question and gives points away.',
  },
  {
    lead: 'king with the ten',
    what: 'The king from king and ten',
    why: 'It drives out the ace, and your ten becomes the best card.',
  },
  {
    lead: 'ace from one or two cards',
    what: 'An ace, alone or with one small card',
    why: 'For when he plays last. If he has none of the suit, it costs him a trump.',
  },
  {
    lead: 'small from two',
    what: 'A small card from two',
    why: 'You are soon out of the suit and can trump.',
  },
  {
    lead: 'ace from three or four',
    what: 'An ace with more cards beside it',
    why: 'The more you have, the fewer he has.',
  },
  {
    lead: 'small beside an ace or a ten',
    what: 'The small card beside an ace or a ten',
    why: 'He wins it cheaply. Next time he trumps your ace, or he catches your ten, which is bare now: alone, without another card of its suit.',
  },
  {
    lead: 'ten without the ace',
    what: 'A ten without its ace',
    why: 'Somebody has the ace, and it may well be the declarer.',
  },
  {
    lead: 'trump',
    what: 'A trump',
    why: 'You draw two trumps for him, your own and your partner’s. People name two exceptions: many trumps in your hand, or few in his. We tested both, and it was worse even then.',
  },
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

/** Said after the last trick: the German, what it means, and a rough respelling with the signs of level 1. */
const AFTERWARDS: [string, string, string][] = [
  [
    'Warum hast du nicht Herz gespielt?',
    'Why did you not play hearts?',
    'vah-ROOM hahst doo nicht hairts guh-SHPEELT',
  ],
  ['Ich hatte kein Herz mehr.', 'I had no hearts left.', 'ich HAHT-tuh kine hairts mair'],
  ['Ich dachte, du hast das Ass.', 'I thought you had the ace.', 'ich DAHKH-tuh, doo hahst dahss ahss'],
  ['Was hätte ich spielen sollen?', 'What should I have played?', 'vahss HET-tuh ich SHPEE-len ZOLL-en'],
  ['Das war mein Fehler.', 'That was my mistake.', 'dahss vahr mine FAY-ler'],
];

export const QUESTIONS: Question[] = [
  {
    q: 'Hearts are trumps and you lead to the first trick. The declarer plays next. What do you lead?',
    cards: 'HQ H8 SK SQ S9 S7 C9 DA D8 D7',
    options: ['♠K, from the long suit', '♣9, the single card', '♥8, a trump', '♦7'],
    answer: 1,
    why: 'First look for a single card, then for his seat. If your partner has ♣A, he takes it and brings clubs back, and you trump.',
  },
  {
    q: 'Hearts are trumps, the declarer plays next, and you have no single card. What do you lead?',
    cards: 'H8 H7 SA S9 C10 C8 DK DQ D9 D7',
    options: ['♠A', '♦7, from four', '♣8, to keep the ten'],
    answer: 1,
    why: 'He plays next, so it is the long suit, and a small card of it. ♣8 leaves your ten bare in front of him: the next club catches it.',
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
    q: 'Hearts are trumps. The declarer leads ♠7, you have no spades, and your partner plays last. What do you play?',
    cards: 'HJ C10 C9 D8',
    options: ['♥J, to win it', '♣9, and wait', '♣10, before my partner has played'],
    answer: 2,
    why: 'Who leads a seven does not expect to win. Your partner will probably take this trick, so give him the ten in advance. The jack is too good for an empty trick.',
  },
  {
    q: 'Hearts are trumps. You won a trick and have to lead. Your partner opened spades at the start and won with the ace. ♣A and ♣10 are gone, and the declarer, who plays last, has no clubs left. What now?',
    cards: 'CK S9 DQ H8',
    options: ['♠9, back to my partner', '♣K, it is the highest club', '♦Q, something new', '♥8'],
    answer: 0,
    why: 'When you know nothing better, bring your partner’s suit back. ♣K is a present for a declarer in last seat: he trumps it or throws a loser on it. A new suit helps somebody and you do not know whom, and a trump helps the declarer.',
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
    q: 'You lead and hold ♠K ♠Q ♠9. The declarer has no spades, and neither has your partner. The declarer plays next. What is the plan?',
    options: [
      'Spades, again and again',
      'Any suit but spades, he would only trump them',
      'Trumps, while I still have some',
    ],
    answer: 0,
    why: 'He has to decide before your partner does. If he trumps, your partner can trump higher. If he throws something away, the trick is yours. In last seat he would like your spades much better.',
  },
];

/** A suit the declarer is out of, against another suit; and two habits of the second seat. */
const LEFT_ALONE = rule('void', 'he plays last');
const PARTNER_OUT = rule('void', 'he plays next, partner out of the suit too');
const PARTNER_FOLLOWS = rule('void', 'he plays next, partner not known to be out');
const JACK = rule('jack');
const ADVANCE = rule('advance', 'he led a small card');

export default function Kontra() {
  return (
    <Lesson
      id="kontra"
      lead="In two deals out of three you have a partner and may not say a word to him. This page is about the cards that say it for you. Its title is the one word that many tables allow: Kontra means that you do not believe in his game, and it then counts double."
      hero={<LeadBySeat />}
      toc={[
        ['lead', 'What to lead', 'Was ausspielen?'],
        ['seat', 'His seat', 'Sein Platz'],
        ['smear', 'Smearing', 'Schmieren'],
        ['partner', 'Whose trick?', 'Wessen Stich?'],
        ['work', 'His work', 'Seine Arbeit'],
        ['force', 'Go on?', 'Weiterspielen?'],
        ['throw', 'Discards', 'Abwerfen'],
        ['read', 'Reading him', 'Sein Blatt lesen'],
        ['sixty', 'Sixty', 'Sechzig'],
        ['game', 'A whole game', 'Ein ganzes Spiel'],
        ['manners', 'Manners', 'Benehmen'],
        ['kontra-re', 'Kontra and Re', 'Kontra und Re'],
        ['mat', 'Beer mat', 'Bierdeckel'],
        ['quiz', 'Quiz'],
      ]}
    >
      <Section id="lead" title="First the card, then the seat">
        <p>Somebody has to begin, and nobody has shown anything yet. Go through your hand in this order:</p>
        <ol>
          <li>
            <b>A single card.</b> Look for it first, wherever the declarer sits.
          </li>
          <li>
            <b>None? Then his seat decides.</b> He plays next: a small card from your long suit. He plays
            last: your short suit, and if you hold its ace, the ace.
          </li>
          <li>
            <b>Leave alone what helps him:</b> a trump, a ten without its ace, the small card beside an ace or
            a ten.
          </li>
        </ol>
        <FirstCards holdings={HOLDINGS} />
        <p>
          <b>An ace is played early or not at all.</b> Declarers get rid of the suits in which they miss the
          ace. With up to three cards of the suit in your hand, he had none of it in {outOf('trick 1')} of a
          hundred first tricks, and in {outOf('trick 3 or later')} from the third trick on.
        </p>
        <Say id="neun-aufmachen">
          Do not open a suit only because you do not know what else to do. A single nine is different, as you
          saw at the top.
        </Say>
      </Section>

      <Section id="seat" title="Where does the declarer sit?">
        <p>
          If he plays next, he has to choose a card before your partner does, and your partner can still
          answer it, with a higher trump or with points. If he plays last, your partner has to commit himself
          first, and the declarer has the last word.
        </p>
        <p>
          The deal at the top shows it. When he plays next, every card of yours beats him, the long diamonds
          most clearly. When he plays last, the same ♦7 gives him the game, and ♣9 still beats him.
        </p>
        <Say id="freunde-kurz" />
        <p>
          In your <b>long suit</b> he is probably short, and when he plays next he has to decide first. The{' '}
          <b>short suit</b> is for when he plays last: you run out of it, your partner brings it back, and you
          trump.
        </p>
        <p>
          In our simulation only the first half of the saying was worth something. Learn both anyway. Your
          partner knows them, and from your seat and your first card he concludes whether you are short or
          long.
        </p>
      </Section>

      <Section id="smear" title="Smear the safe trick">
        <p>
          {rich(
            'Your partner wins the trick, and you put a ten on it. That is smearing, *schmieren* in German, and some say *buttern*. This is how two hands with few trumps get to 60.',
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
            <b>A bare ten</b> whose ace has not been seen. Level 3 called it lonely.
          </li>
          <li>
            <b>The ace from ace and ten.</b> One point more, and the ten is the best card of the suit from
            then on.
          </li>
          <li>
            <b>The ace of a suit he is out of.</b> He would trump it later.
          </li>
          <li>
            <b>A ten whose ace is gone</b>, unless he has led the suit himself. Then he has more of it, your
            ten can still win a trick, and a smaller card is enough today.
          </li>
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
          can hurt you, and your partner sees at once that the trick is safe. High means high in the suit, and
          only as high as you need: if the king is enough, the ace stays for another trick.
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
        <p>
          <b>And if you have none of the suit?</b> Your partner still plays. Do not spend a jack on an empty
          trick; in our simulation that cost {wins(JACK.diff)} games of a hundred. A small card is a card he
          expects to lose, so your partner will probably win it: put points on it in advance. That brought{' '}
          {wins(ADVANCE.diff)}.
        </p>
      </Section>

      <Section id="work" title="Do not do his work for him">
        <p>You won a trick and have to lead again. Three suits are good for you two:</p>
        <ul>
          <li>
            <b>The one your partner can trump</b> while the declarer has to follow. Go back to it at once.
          </li>
          <li>
            <b>The one your partner opened.</b> A new suit helps somebody, and you do not know whom.
          </li>
          <li>
            <b>A quiet one.</b> You hold only sevens, eights and nines there, so nothing of yours can be
            caught.
          </li>
        </ul>
        <p>And two things the declarer would love to see:</p>
        <ul>
          <li>
            <b>Trumps.</b> He wants them gone. Let him spend his own lead on it.
          </li>
          <li>
            <b>The suit he keeps.</b> If he throws clubs on diamonds, he is strong in spades. Do not open
            them.
          </li>
        </ul>
      </Section>

      <Section id="force" title="He is out of a suit: go on or leave it?">
        <p>
          Two rules seem to contradict each other. Leave a suit when its ace and ten are gone, says the one.
          Make him trump, says the other. Both are right, and the question is once more where he sits.
        </p>
        <ul>
          <li>
            <b>He plays last: leave it.</b> He sees both cards first. Then he trumps, or he throws a loser on
            it, whichever suits him.
          </li>
          <li>
            <b>He plays next: a close call.</b> Go on if a trump hurts him more than a loser helps him. It
            hurts when your partner is out of the suit as well and can trump higher.
          </li>
        </ul>
        <Say id="ass-und-zehn">
          With ace and ten gone there are few points left in the suit, and he throws a loser on it for
          nothing. True above all when he plays last.
        </Say>
        <p>Play the same cards twice, once with him in last seat and once with him next:</p>
        <DeadSuit />
        <p class="cap">
          After your first card everybody plays as well as possible. In {LEFT_ALONE.n.toLocaleString('en-US')}{' '}
          positions of our simulation his empty suit cost you two {wins(LEFT_ALONE.diff)} games of a hundred
          when he played last. When he played next, it brought {wins(PARTNER_OUT.diff)} if your partner was
          out of it as well, and cost {wins(PARTNER_FOLLOWS.diff)} if not.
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
        <p>Three habits:</p>
        <ul>
          <li>
            <b>Clear the short suit.</b> A last single card only forces you to follow. Without it you can
            trump or smear the next time that suit is led, and your partner has seen it go.
          </li>
          <li>
            <b>Keep the small card beside a ten or an ace</b>, as long as the ace or the ten of that suit is
            out. A bare one has to fall on the next small card.
          </li>
          <li>
            <b>No points on his trick.</b> A seven, not a king. Only if the seven is the last card beside your
            ace or ten, three points are cheaper.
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
        <Keep title="One tick per player and suit">
          <p>
            For each of the other two, remember what he is <b>out of</b>. It is a yes or a no, and it costs
            nothing: somebody does not follow, and you tick a box. With these few ticks you know before you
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
        <table class="facts words">
          <tbody>
            {AFTERWARDS.map(([de, en, sound]) => (
              <tr key={de}>
                <td lang="de">
                  <b>{de}</b>
                </td>
                <td>
                  {en}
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

      <Section id="kontra-re" title="The word you may say">
        <p>
          <T>
            At many tables a defender who does not believe in the game may say *Kontra*. It then counts
            double. The declarer can answer *Re*, and it counts double once more. He still needs 61, no more
            and no less.
          </T>
        </p>
        <p>
          Say it before you play your first card. At many tables you also need to have bid yourself. It counts
          for both of you, and it tells him where the trumps are, so keep quiet when it is close.
        </p>
        <p>
          Official tournaments know neither word. Ask before the first deal:{' '}
          <i lang="de">Spielt ihr mit Kontra und Re?</i> What makes a hand good enough, and what it costs if
          you are wrong, is in <LevelLink to="ramsch">level 8</LevelLink>.
        </p>
      </Section>

      <Mat
        title="Kontra, zu zweit"
        en="Kontra, the two of you"
        lines={[
          'First a single card. Never a trump or a ten without its ace',
          'None? He plays next: **long** suit. He plays last: **short** suit, its ace early',
          'Smear only when the declarer has played or cannot beat it',
          'Bare ten first, then the ace from ace-ten. A ten without its ace: can it still win?',
          'Your partner’s trick is your trick. Leave it alone and put points on it',
          'He leads small: second hand high. None of the suit: points, no jack',
          'Ace and ten gone, and he plays last: leave the suit. No idea: your partner’s suit',
          'Remember who is out of what. One tick per player and suit',
          'You need **60** together. Always know how much is missing',
        ]}
      />

      <Section id="quiz" title="Check yourself">
        <Quiz questions={QUESTIONS} />
      </Section>
    </Lesson>
  );
}
