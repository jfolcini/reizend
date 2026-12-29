import lostTricks from '../../data/lab/lost-tricks.json' with { type: 'json' }
import { HELMSMAN_LINES, KREUZ_SPOTS, LIMIT_GAME } from '../content/games/kreuz.ts'
import { parseCard } from '../engine/cards.ts'
import { per100 } from '../engine/index.ts'
import { Label } from '../ui/both.tsx'
import { TrickRow } from '../ui/cards.tsx'
import { GameStepper } from '../ui/GameStepper.tsx'
import { glossed } from '../ui/gloss.tsx'
import { rich } from '../ui/rich.tsx'
import { AceOdds } from '../ui/widgets/AceOdds.tsx'
import { CountDrill, type Tape } from '../ui/widgets/CountDrill.tsx'
import { FirstTrump } from '../ui/widgets/FirstTrump.tsx'
import { LabPairs, labGroup, labTest } from '../ui/widgets/LabPairs.tsx'
import { PlanFirst } from '../ui/widgets/PlanFirst.tsx'
import { SeatSwitch } from '../ui/widgets/SeatSwitch.tsx'
import { Splits } from '../ui/widgets/Splits.tsx'
import { BothWays, SpotPick } from '../ui/widgets/Spot.tsx'
import { Keep, Lesson, Mat, type Question, Quiz, Say, Section, Table, Think } from './kit.tsx'

export const page = {
  title: 'Skat level 4: playing alone',
  description:
    'Fourth of eight Skat lessons in English for people who play with German friends. How the declarer plans for 61 before the first card, draws trumps, gets rid of losers and keeps the right cards for the end. With a planning exercise, exact odds, a counting drill, an annotated game and a quiz.',
}

const C = parseCard

/**
 * Suit games on hands with a club count of 8 or more, played to the last card by three sampling players who do not see
 * each other's cards: [tricks the declarer lost, games, games won].
 */
export const LOST_TRICKS: readonly [number, number, number][] = lostTricks.byLostTricks
  .filter((r) => r.lost >= 3 && r.lost <= 7)
  .map((r) => [r.lost, r.n, r.won])
export const LOST_GAMES = lostTricks.about.n

/** Holdings in one suit and how many tricks they lose. */
export const HOLDINGS: readonly [string, string, string][] = [
  ['♠A ♠10', '0', 'as long as nobody trumps'],
  ['♠A ♠8', '1', 'the ace wins, the eight does not'],
  ['♠A ♠K', '0 or 1', 'depends on where ♠10 is'],
  ['♠10 ♠8', '2', 'the ten falls to the ace, the eight to anything'],
  ['♠J ♥J', '1', 'as trumps: ♣J takes one of them'],
  ['♥J ♦J', '2', 'as trumps: one for each black jack'],
]

/** Openings of games between the same simulated players, for the counting drill. */
export const TAPES: readonly Tape[] = [
  {
    game: 3,
    hand: 'CJ CA C10 C9 C8 DJ SK S9 HA H8',
    skat: 'D10 DK',
    leader: 1,
    tricks: ['D7 DA C10', 'CJ C7 SJ', 'HA H9 H7'],
  },
  {
    game: 1,
    hand: 'CJ SJ DJ H10 H9 H7 CA CK S9 S8',
    skat: 'DQ D7',
    leader: 2,
    tricks: ['S10 S8 S7', 'SA S9 DA', 'SQ DJ C8', 'SJ HJ H8'],
  },
  {
    game: 3,
    hand: 'CJ SJ C10 CK C8 HJ SA S9 S7 H7',
    skat: 'DK DQ',
    leader: 1,
    tricks: ['H8 HA H7', 'H9 S7 H10', 'D10 D7 CK', 'SA CQ SK'],
  },
  {
    game: 0,
    hand: 'DJ D10 D9 D7 SJ SA S10 S7 C10 CK',
    skat: 'H10 H7',
    leader: 0,
    tricks: ['D7 D8 DA', 'C7 C10 CA', 'HA HK DJ', 'S10 S8 SQ', 'CK C8 C9'],
  },
]

export const QUESTIONS: Question[] = [
  {
    q: 'Clubs are trumps, ♦10 and ♦Q are put away. How many tricks do you have to give away with this hand?',
    cards: 'SJ HJ CA C10 C9 C7 HA H10 H8 S9',
    options: ['None', 'One', 'Three', 'Five'],
    answer: 2,
    why: 'One to ♣J, one with ♥8, one with ♠9. About thirty points, so there is room for a small accident.',
  },
  {
    q: 'You hold ♣J ♠J ♥J and ♣9 ♣8 ♣7. Clubs are trumps, you lead. Which card first?',
    options: ['♣J, from the top', '♣7, from below', '♥J, to save the best one'],
    answer: 0,
    why: 'Three jacks in a row go from the top. Each one pulls two, and none can be beaten.',
  },
  {
    q: 'You led ♣J, and the player on your right threw a diamond on it. What does that change?',
    options: [
      'Nothing. Keep drawing',
      'He did not follow suit, so the game is over',
      'All other trumps are on your left. Each further round costs you one and him only one',
    ],
    answer: 2,
    why: 'Drawing trumps is good business while one of yours pulls two. Now it is one for one. Get rid of your losers first.',
  },
  {
    q: 'You want to cash one ace before you draw trumps. Which one is safer?',
    cards: 'HA H9 H8 H7 SA S7',
    options: ['♥A', '♠A', 'Both the same'],
    answer: 1,
    why: 'With ♠A and one more card, both others can follow in 97 of 100 deals. With four hearts in your hand it is 79.',
  },
  {
    q: 'You play last. ♠A and ♠10 are on the table, you have no spades. Clubs are trumps, two jacks are still out. What do you play?',
    cards: 'CJ CA C8 H9',
    options: ['♣A', '♣8, it is enough', '♣J, to be safe', '♥9, throw a loser'],
    answer: 0,
    why: 'Twenty-one points are worth a trump, and nobody can beat your ace any more. Later a jack might.',
  },
  {
    q: 'Trumps are gone, and you have to give up a trick. The player on your left is out of spades, the one on your right is out of hearts. Which loser do you lead?',
    options: ['The spade', 'It makes no difference', 'The heart'],
    answer: 2,
    why: 'The heart goes to the left. He leads next, his partner plays second, and you play last.',
  },
  {
    q: 'You have 50 points and the lead with ♣J and ♠A. One trump is still out, ♥J. How do you finish?',
    options: ['♠A first, then ♣J', '♣J first, then ♠A', 'It makes no difference'],
    answer: 1,
    why: '♣J pulls ♥J: 54. Then nobody can trump the ace: 65. The other way round, ♥J may take your ace.',
  },
  {
    q: 'Trumps are gone except for your last one. Left leads ♦9, right follows with ♦7. You hold ♣8 ♠A ♥7 and no diamonds. What now?',
    options: ['Throw ♥7', 'Trump it with ♣8', 'Throw ♠A'],
    answer: 0,
    why: 'The trick is empty. Your loser goes away for nothing, and ♣8 waits for a fat one.',
  },
  {
    q: 'Left leads ♥8, right plays ♥9. You play last with ♥A and ♥K. ♥10 has not been seen. Which one?',
    options: ['♥A, eleven points are safe', '♥K'],
    answer: 1,
    why: 'Nobody can beat the king any more. The ace stays behind and is stronger than the ten.',
  },
]

const DRAW = labTest('draw-trumps')

/** Trump first against side ace first, by number of trumps. Everything shown comes from data/lab/sayings.json. */
function Villages() {
  const rows = (
    [
      ['5 trumps', '5 Trümpfe', '5 trumps'],
      ['6 trumps', '6 Trümpfe', '6 trumps'],
      ['7 or more trumps', '7 oder mehr Trümpfe', '7 or more'],
    ] as const
  ).map(([en, de, start]) => ({ title: { en, de }, ...labGroup(DRAW.played, start) }))
  return (
    <LabPairs
      rows={rows}
      first={{ en: 'trump first', de: 'erst Trumpf' }}
      second={{ en: 'ace first', de: 'erst das Ass' }}
    >
      Games won out of 100. {DRAW.played.n} deals with at least one side ace, declarer on lead, each
      played out both ways by three simulated players who do not see each other’s cards. Overall{' '}
      {per100(DRAW.played.first)} against {per100(DRAW.played.second)}; the single rows are rough
      (give or take 4 or 5). With open cards and {DRAW.openCards.n.toLocaleString('en-US')} deals
      the gap shrinks to {per100(DRAW.openCards.diff)}, and stays.
    </LabPairs>
  )
}

function LostBars() {
  return glossed(
    <figure>
      <ul class="lostbars num">
        {LOST_TRICKS.map(([k, n, w]) => {
          const p = Math.round((w / n) * 100)
          return (
            <li key={k}>
              <span>{k} tricks</span>
              <span class="track">
                <span style={{ width: `${p}%` }} />
                <b class={p >= 30 ? 'in' : ''}>{p}%</b>
              </span>
            </li>
          )
        })}
      </ul>
      <figcaption style={{ marginTop: '10px' }}>
        Games won, by number of tricks the declarer lost. {LOST_GAMES.toLocaleString('en-US')}{' '}
        simulated suit games on hands with a club count of 8 or more, three players who do not see
        each other’s cards. A lost trick was worth {Math.round(lostTricks.pointsInALostTrick)}{' '}
        points on average.
      </figcaption>
    </figure>,
  )
}

export default function Kreuz() {
  return (
    <Lesson
      id="kreuz"
      lead="You won the auction and put two cards away. Now two people work against you. Take ten seconds before the first card and count. This page shows what to count, and what to do with the answer."
      hero={<PlanFirst />}
      toc={[
        ['plan', 'The plan', 'Der Spielplan'],
        ['trumps', 'Trumps', 'Trümpfe'],
        ['splits', 'How trumps lie', 'Wie die Trümpfe sitzen'],
        ['villages', 'Aces first?', 'Erst die Asse?'],
        ['aces', 'Safe aces', 'Sichere Asse'],
        ['throw', 'Throwing losers', 'Abwerfen'],
        ['fulls', 'Aces and tens', 'Asse und Zehnen'],
        ['middle', 'Your seat', 'Dein Platz'],
        ['end', 'The end', 'Das Ende'],
        ['count', 'Counting', 'Mitzählen'],
        ['game', 'A whole game', 'Ein ganzes Spiel'],
        ['mat', 'Beer mat', 'Bierdeckel'],
        ['quiz', 'Quiz'],
      ]}
    >
      <Section id="plan" title="Count what you will lose, then play">
        <p>
          The four numbers above are the whole habit. Say them silently whenever you play alone:
        </p>
        <ol>
          <li>
            <b>Trumps out.</b> Eleven minus yours. A trump you put away counts as yours.
          </li>
          <li>
            <b>Points in the skat.</b> They are the first entry in your count.
          </li>
          <li>
            <b>Losers.</b> Tricks you will have to give away.
          </li>
          <li>
            <b>Their price.</b> About ten points each. Level 3 added them up card by card. In a
            hurry ten a trick is close enough, because some of them are thin.
          </li>
        </ol>
        <p>
          If what remains is 61 or more, you have a plan, and every later decision gets easier. You
          know whether you can afford the safe card or have to take a risk. If it is less, you know
          what to look for: a loser that can disappear somewhere.
        </p>
        <h3>What loses</h3>
        <table class="facts">
          <thead>
            <tr>
              <th scope="col">You hold</th>
              <th scope="col">Losers</th>
              <th scope="col">Why</th>
            </tr>
          </thead>
          <tbody>
            {HOLDINGS.map(([cards, n, why]) => (
              <tr key={cards}>
                <td class="nobr">{rich(cards)}</td>
                <td class="num nobr">
                  <b>{n}</b>
                </td>
                <td>{rich(why)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <h3>Four are fine, five are the limit</h3>
        <p>
          You may lose almost half of the ten tricks and still win. What counts is how thin they
          are.
        </p>
        <LostBars />
      </Section>

      <Section id="trumps" title="One of yours pulls two of theirs">
        <p>
          Lead a trump, and both others have to follow. You pay one, they pay two. No other lead
          gives you that exchange, and once their trumps are gone nobody can touch your aces.
        </p>
        <Table caption="Five trumps were out. After one lead it is three.">
          <TrickRow
            slots={[
              { c: C('CJ'), who: <Label en="you lead" />, win: true },
              { c: C('CQ'), who: <Label en="has to follow" /> },
              { c: C('C7'), who: <Label en="has to follow" /> },
            ]}
          />
        </Table>
        <Say id="trumpf-seele" />
        <h3>Which trump goes first?</h3>
        <p>That depends on the jacks you do not have. Choose a holding:</p>
        <FirstTrump />
        <p class="cap">
          {rich(
            'You lead, with ♥A ♥10 ♥8 ♠9 beside the trumps and ♦10 ♦Q put away. We tried three hundred random layouts and played them with open cards after your first one. (A layout is one way the cards you cannot see may lie.) Real games are harder; the order of the bars is what counts.',
          )}
        </p>
        <p>
          The pattern: with two or more jacks a jack goes first, the highest you have.{' '}
          {rich('With ♣J alone you may lead it or keep it.')} With one lower jack or none you lead
          small trumps and let the big ones fall on nothing. And the trump ace never goes looking
          for a jack.
        </p>
        <h3>When to stop</h3>
        <p>
          Count down: five, three, one. When the others have none left, stop. Every further trump
          you lead pulls nothing, and you will miss it in the last tricks. If the only trump left
          outside is higher than all of yours, you need not chase it. It takes one trick, now or
          later, and while you chase it the other defender puts a full on it.
        </p>
      </Section>

      <Section id="splits" title="Expect three on one side">
        <p>
          How often do you have to lead trumps until they are gone? As often as the longer of the
          two hands demands. Even splits are rarer than people think:
        </p>
        <Splits />
        <Think title="Thinking: the split is bad">
          <p>
            {rich(
              'I hold ♣J ♦J ♣A ♣10 ♣9 ♣8 ♣7, so four are out. I lead ♣J. Left follows with ♣Q, right throws ♦7. Then left has the other three: ♠J ♥J ♣K.',
            )}
          </p>
          <p>
            If I go on drawing, one of mine pulls one of his. That is a bad exchange, and my trump
            ace walks into his jacks.
          </p>
          <p>
            {rich(
              'So I change the plan. I have ♠9 on its own. That goes now. After that I have no spades, and my small trumps win tricks by trumping instead of dying one by one.',
            )}
          </p>
        </Think>
        <p>
          {rich(
            'We checked this one: with ♥A ♥8 ♠9 on the side, ♠9 wins in 89 of 100 random layouts, another small trump in 74, ♥A in 55.',
          )}
        </p>
      </Section>

      <Section id="villages" title="Trumps before aces, as a rule even with five">
        <p>
          There is another way to begin: leave the main road and cash the side aces first. Many
          players do it when their trumps are short, four or five without the top jacks. The
          argument sounds good, because an ace goes round most easily at the start.
        </p>
        <Say id="doerfer" />
        <p>
          So the lab played the same deals twice, once with a trump first and once with an ace
          first:
        </p>
        <Villages />
        <p>
          The main road comes out ahead. With five trumps the gap is small enough to be chance, and
          with two or three side aces the order made no measurable difference. In four deals out of
          five the first card changed nothing at all, so do not lose sleep over it. If the regulars
          at your table send you through the villages with a weak hand and two aces, go.
        </p>
      </Section>

      <Section id="aces" title="How safe is an ace?">
        <p>
          A side ace wins if both others still have a card of the suit. There are seven cards in it,
          so what matters is how many of them you hold. The more you have, the more dangerous it
          gets:
        </p>
        <AceOdds />
        <p class="cap">
          Exact odds before anybody has thrown cards away. A card of the suit that you put in the
          skat counts like one in your hand.
        </p>
        <p>
          {rich(
            'Two consequences. If you want to cash an ace early, take the one from your **shortest suit**. And a long side suit is a reason to draw trumps first, because it will be trumped sooner or later.',
          )}
        </p>
        <Say id="koenig-gewoehnlich" />
      </Section>

      <Section id="throw" title="Do not trump everything">
        <p>
          The beginner trumps whatever he can. The regular looks at the trick first and asks what is
          lying there and what his loser would cost him later. A thin trick in a suit you do not
          have is the moment to let a loser disappear. The same hand, two tricks. (The answers tell
          you how often a card wins if you try all layouts, that is, all ways the unseen cards can
          lie.)
        </p>
        <SpotPick
          spot={KREUZ_SPOTS.thin}
          facts={[
            ['You', 29],
            ['Trumps out', 0],
          ]}
          answers={{
            H8: {
              best: true,
              text: 'Nothing is lying there, so nothing is lost. Your last loser is gone, and when hearts are led you trump ace and ten. This wins in every possible layout.',
            },
            C8: {
              text: 'You win a trick worth zero and have to lead. ♥8 is still there and will cost you ace and ten, 21 points. This way the game is won in 37 of 100 layouts only.',
            },
            C9: {
              text: 'You win a trick worth zero and have to lead. ♥8 is still there and will cost you ace and ten, 21 points. This way the game is won in 37 of 100 layouts only.',
            },
            SK: {
              text: 'The right idea with the wrong card. ♠K is worth four points and will win a trick. ♥8 will not.',
            },
            SA: { text: 'Eleven points on their trick, and the loser is still in your hand.' },
          }}
          otherwise=""
        >
          <p>All trumps are gone except your two. You play last and have no diamonds.</p>
          <p>What do you play?</p>
        </SpotPick>
        <SpotPick
          spot={KREUZ_SPOTS.fat}
          facts={[
            ['You', 18],
            ['Trumps out', 0],
          ]}
          answers={{
            C8: {
              best: true,
              text: 'Twenty-one points for a small trump. ♥8 will never cost you more than that, so now you take the trick.',
            },
            C9: {
              best: true,
              text: 'Twenty-one points for a small trump. ♥8 will never cost you more than that, so now you take the trick.',
            },
            H8: {
              text: 'You would pay 21 points to save about fifteen. The game is won in 81 of 100 layouts if you trump, and in 29 if you do not.',
            },
            SK: { text: 'Twenty-five points for them, and the loser is still in your hand.' },
            SA: { text: 'Thirty-two points in one trick for the others. That would be all.' },
          }}
          otherwise=""
        >
          <p>Same cards, other trick: ace and ten this time, and you have only 18 points.</p>
          <p>And now?</p>
        </SpotPick>
        <p>
          The rule behind both: compare the trick on the table with the price of your loser. Under
          ten points, let it go. Near twenty, take it.
        </p>
        <Say id="einen-mitnehmen">
          The saying is about fat tricks. For thin ones the opposite is true.
        </Say>
      </Section>

      <Section id="fulls" title="Bring your fulls home">
        <p>
          Your own trump ace and ten are two fulls worth 21 points. They are safe only when they win
          a trick, and the safest moment is when you play last and nobody can overtrump.
        </p>
        <SpotPick
          spot={KREUZ_SPOTS.fulls}
          facts={[
            ['You', 18],
            ['Trumps out', 3],
          ]}
          answers={{
            C10: {
              best: true,
              text: 'Twenty-five points in one trick, and the ten is out of danger. This wins in 96 of 100 layouts.',
            },
            C8: {
              text: 'It wins the same trick. But ♣10 stays behind, with two jacks and ♣A waiting for it. Only 45 of 100 layouts are won this way.',
            },
            CJ: {
              text: 'The best card of the game for a job any trump can do. You lose the one card that always gets you back on lead, and with it nearly every layout.',
            },
            SA: { text: 'Twenty-six points for them, and your safest trick is gone.' },
          }}
          otherwise="Fifteen points are too many for getting rid of a small card. Take this one."
        >
          <p>{rich('You play last and have no diamonds. ♠J, ♥J and ♣A are still out.')}</p>
          <p>Which card?</p>
        </SpotPick>
        <h3>Ace and king, and the ten is out</h3>
        <p>
          {rich(
            'With ♠A and ♠K you would like to win two tricks and catch the ten. Germans call it *schneiden*, cutting: take the first round with the king while the ten is not on the table, and keep the ace for it. In last seat that is free.',
          )}
        </p>
        <h3>With a third, small card</h3>
        <SpotPick
          spot={KREUZ_SPOTS.low}
          facts={[
            ['You', 28],
            ['Trumps out', 0],
          ]}
          answers={{
            H7: {
              best: true,
              text: 'Everybody still has to follow, so the first round is cheap. Two or three hearts fall, and the ten has little company left when your ace comes. Won in 97 of 100 layouts.',
            },
            HA: {
              text: 'Natural, and too early. After the ace somebody is often out of hearts, and when ♥10 beats your king, he puts an ace on it. Won in 73 of 100 layouts.',
            },
            HK: {
              fine: true,
              text: 'Also gives the first round away, and wins as often as the seven. It costs four points more.',
            },
            C8: {
              text: 'Pulls nothing, because nobody has trumps any more. You need both to get back in. 82 of 100.',
            },
            C9: {
              text: 'Pulls nothing, because nobody has trumps any more. You need both to get back in. 82 of 100.',
            },
          }}
          otherwise=""
        >
          <p>
            {rich(
              'You lead. Four hearts are out: ♥10 ♥Q ♥9 ♥8. You have two trumps to stop them afterwards.',
            )}
          </p>
          <p>Which card first?</p>
        </SpotPick>
        <p>
          {rich('Germans call it playing *unter dem Ass weg*, out from under the ace. ')}It needs
          trumps in reserve, because you hand over the lead.
        </p>
      </Section>

      <Section id="middle" title="Stay out of the middle">
        <p>
          The worst seat in a trick is the one between the other two. You must decide before the
          last one plays. How much that costs you can see here: the same hand, the same suit led,
          two seats.
        </p>
        <SeatSwitch />
        <p class="cap">
          All possible layouts of the others’ cards, everybody playing with open cards afterwards.
          Three trumps are out.
        </p>
        <h3>Lose to the left</h3>
        <p>
          You cannot always choose your seat, but when you give up a trick, you can often choose who
          wins it. If the player on your <b>left</b> wins, he leads, his partner plays second, and
          you play last. If the player on your right wins, you sit in the middle. So look for the
          loser that goes to the left.
        </p>
        <SpotPick
          spot={KREUZ_SPOTS.loser}
          facts={[
            ['You', 40],
            ['Trumps out', 2],
          ]}
          answers={{
            H8: {
              best: true,
              text: 'The loser goes first. Whoever wins it has to lead, and you still have four trumps for whatever comes. If left wins it, you even play last. Won in 95 of 100 layouts.',
            },
            C8: {
              text: 'You pull a trump, and they choose what else goes on that trick. ♥8 stays with you until the end, when it is most expensive. Won in 71 of 100.',
            },
            C9: {
              text: 'You pull a trump, and they choose what else goes on that trick. ♥8 stays with you until the end, when it is most expensive. Won in 71 of 100.',
            },
            C10: { text: '♠J is still out and takes it. Won in 5 of 100.' },
            CA: { text: '♠J is still out and takes it. Not one layout is won after that.' },
          }}
          otherwise=""
        >
          <p>
            {rich(
              'Five cards left, and you lead. ♠J and ♣K are still out. The player on your left has no diamonds any more.',
            )}
          </p>
          <p>What goes first?</p>
        </SpotPick>
      </Section>

      <Section id="end" title="Keep a sure trump for the end">
        <p>
          {rich(
            'At the end nobody has small cards left, so the last tricks are the fat ones. Whoever still has a trump then collects. Best of all is a trump that nobody can beat, because it always gets you back on lead. That is ♣J, or whatever is highest once the jacks are gone. Play the last four tricks both ways:',
          )}
        </p>
        <BothWays
          spot={KREUZ_SPOTS.helmsman}
          title={rich('♣J is the last trump in the game. You lead. When do you play it?')}
          lines={HELMSMAN_LINES}
        />
        <p class="cap">After your first card everybody plays as well as possible.</p>
        <p>
          This does not contradict the rule for the first trump. With two or more jacks the others
          go to work early, and one sure trump stays at home.
        </p>
        <h3>Then count to 61 and stop</h3>
        <Think title="Thinking: three cards to go">
          <p>
            {rich(
              'I have 50. In my hand ♣J, ♠A and ♥9. One trump is out, ♥J. What do I still need? Eleven. Where are they?',
            )}
          </p>
          <p>
            {rich(
              '♣J pulls ♥J: two and two make 54. Nobody can trump my ace after that: 65. ♥9 may go to whoever wants it.',
            )}
          </p>
          <p>
            Could I make more by cashing the ace first and hoping? Perhaps. It would not be worth a
            cent more, and it can go wrong. So I do not even think about it.
          </p>
        </Think>
        <Say id="gewonnen-verloren" />
      </Section>

      <Section id="count" title="The second number in your head">
        <Keep title="Add up one side only: yours">
          <p>
            Since level 1 you count the trumps that are out. When that runs by itself, add one more
            number: your own points. Start with the skat and add trick by trick. Do not count theirs
            as well. You need 61, their number changes nothing about that, and nobody can keep two
            sums apart.
          </p>
          <p>Add blocks, not cards:</p>
          <ul>
            <li>
              ace and ten: <b>21</b>, with the king <b>25</b>
            </li>
            <li>
              two tens: <b>20</b>, two aces: <b>22</b>
            </li>
            <li>
              ace, king, queen: <b>18</b>
            </li>
            <li>
              ten, king, queen: <b>17</b>
            </li>
          </ul>
        </Keep>
        <Keep title="Then the eight fulls">
          <p>
            The fulls are the four aces and the four tens, and they hold 84 of the 120 points. If
            you remember nothing else, remember which of them are still out. Tick them off by suit:
            spades, ace gone, ten not.
          </p>
        </Keep>
        <p>Try all three together. The tricks come at your own pace, but you cannot go back:</p>
        <CountDrill tapes={TAPES} />
      </Section>

      <Section id="game" title="A whole game: 65 to 55">
        <p>
          {rich(
            'The second hand from the top of the page, card by card. Before the first trick the plan says: five losers, about fifty points, just enough. Four times the game stops and asks you.',
          )}
        </p>
        <div class="wide">
          <GameStepper game={LIMIT_GAME} />
        </div>
      </Section>

      <Mat
        title="Kreuz, allein"
        en="Clubs, on your own"
        lines={[
          'Before the first card: trumps out, points in the skat, losers, **ten points each**',
          'One of yours pulls two of theirs. Two jacks or more: lead a jack. One low jack or none: lead small',
          'The trump ace never goes looking for a jack',
          'Four missing trumps lie **3-1** more often than 2-2',
          'Thin trick, no card of the suit: throw a loser. Fat trick: take it',
          'You play last: bring a trump ten or ace home',
          'Give up tricks to the **left**, then you play last',
          'Keep one trump that nobody can beat for the end',
          'Count your own points from the skat on. At **61** stop being clever',
        ]}
      />

      <Section id="quiz" title="Check yourself">
        <Quiz questions={QUESTIONS} />
      </Section>
    </Lesson>
  )
}
