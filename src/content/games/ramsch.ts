import { PUB_RULES } from '../../engine/index.ts';
import type { Walkthrough } from '../walkthrough.ts';

/**
 * A whole Ramsch between players who see only their own cards. No card costs its player more than nine points on the sheet against
 * the best one (tests/ramsch-game.test.ts).
 */
export const OUT_IN_TIME: Walkthrough = {
  id: 'ramsch-out-in-time',
  level: 'ramsch',
  title: 'Out in time',
  titleDe: 'Rechtzeitig raus',
  intro:
    'Nobody wants to play, so everybody plays alone. You sit in forehand with a hand that looks harmless.',
  dealer: 2,
  rules: PUB_RULES,
  hands: [
    'CJ CA C8 C7 SK SQ S9 H7 DK D9',
    'HJ C10 CK S10 S7 H10 H9 DA D10 DQ',
    'DJ C9 SA S8 HA HK HQ H8 D8 D7',
  ],
  skat: 'SJ CQ',
  steps: [
    {
      text: 'Your ten cards. One jack and one ace: nobody bids on that. As a Ramsch hand it has a problem and a treasure. The problem is ♠K ♠Q ♠9, nothing small in it. The treasure is ♥7.',
    },
    {
      do: 'pass; pass; pass',
      text: 'Left says *weg*, Right says *weg*, and so do you. At this table that is a *Ramsch*.',
      think: 'I am in forehand, so I lead. In a Ramsch that is no present.',
    },
    {
      ask: {
        q: 'Which card do you lead?',
        options: [
          {
            text: '♦K, from the short suit',
            right: true,
            why: 'Yes. Two diamonds, and after two rounds you have none. The king goes first: now it wins a cheap trick at worst.',
          },
          {
            text: '♥7, nobody can get under it',
            fine: true,
            why: 'True, and that is why it is worth more at the end. Now you can still get off lead with other cards.',
          },
          {
            text: '♣A, to be rid of it',
            why: 'It wins for certain, with whatever the others throw on it, and you are on lead again.',
          },
        ],
      },
      do: 'DK DQ D7',
      text: 'Both stay under your king. Seven points for you.',
    },
    {
      do: 'D9 D10 D8',
      text: 'The second diamond. Left has to go over the nine and does it with ♦10. Ten points over there, and you have no diamond left.',
      think:
        'Six of the seven diamonds are gone, only ♦A is out. If somebody leads it, I may throw what I like.',
    },
    {
      do: 'CK C9 C7',
      text: 'Left leads ♣K. You have ♣8 and ♣7 to stay under it, and it does not matter which one you give.',
    },
    {
      do: 'C10 SA',
      text: 'Left goes on with ♣10. Right has no club left and throws ♠A on it. 21 points are on the table.',
    },
    {
      ask: {
        q: 'You hold ♣A and ♣8. Which one?',
        options: [
          {
            text: '♣8',
            right: true,
            why: 'Yes. With a full in it there is nothing to think about. Stay under.',
          },
          {
            text: '♣A, it has to go some time',
            why: 'It does, but not on 21 points. You would have 39 and six tricks still to come.',
          },
        ],
      },
      do: 'C8',
      text: 'Left takes the trick. That makes 35.',
      think:
        'Left thirty-five, I have seven, Right nothing. Three jacks are out besides mine. My way out is ♥7.',
    },
    {
      do: 'HJ DJ CJ',
      text: 'Left leads ♥J to get rid of it. That is a gamble, and this time it works: Right follows with ♦J, and your ♣J has to go over both. The highest jack takes a trick in any case, and six points are cheap. ♥7 is still there to get out with.',
    },
    {
      do: 'SK S10 S8',
      text: 'You lead from the problem suit as long as the others have spades to follow with. Left could stay under with ♠7, but takes the trick with ♠10. That costs 14 points now, 49 in all. But ♠7 is the card Left needs to get off lead, and the next trick shows it.',
      think: 'Left forty-nine, I have thirteen, Right still nothing.',
    },
    {
      do: 'S7 HA S9',
      text: 'Left leads ♠7. Right has no spade and throws ♥A, the most expensive card. Both your spades win, so you take it with the nine and not with the queen: 11 points instead of 14.',
    },
    {
      ask: {
        q: 'Three cards left, ♣A, ♠Q and ♥7, and you lead. You have 24, Left has 49. What now?',
        options: [
          {
            text: '♥7',
            right: true,
            why: 'Yes, now, and not only for the last trick. Nothing is lower than the seven, so whoever has a heart must go over it. And your ace and queen are free: nobody else has a spade, and only one club is still out. You throw them on what the others lead.',
          },
          {
            text: '♣A',
            why: 'They are waiting for it. ♦A and ♥K would land on your ace, 26 points, and that makes 50. Left has 49. And you would still be on lead, with a queen that wins as well.',
          },
          {
            text: '♠Q',
            why: 'All other spades are gone, so the queen wins, with whatever they throw on it. And you are on lead again, with the ace.',
          },
        ],
      },
      do: 'H7 H9 H8',
      text: 'Left has to go over it with ♥9, Right gets away with ♥8. There is nothing in this trick, and it decides the deal.',
    },
    {
      do: 'H10 HK CA',
      text: 'Left is on lead and stays there. On ♥10 Right gives ♥K, and your ♣A goes on top: 25 points.',
      say: 'wer-hat-dem',
    },
    {
      do: 'DA HQ SQ',
      text: 'The last trick is ♦A, ♥Q and your ♠Q, 17 more, and the skat brings five.',
      say: 'letzten-hunde',
    },
    {
      text: '96 for Left, 24 for you, nothing for Right. Right has not won a single trick, that is a *Jungfrau*, and so Left pays double: minus 192. You write nothing.',
    },
  ],
  takeaways: [
    'You had ♥7 from the first card on. It did nothing for seven tricks, and then it gave away three.',
    'As soon as Left was on lead, ♣A and ♠Q were harmless. Nobody had their suits left to lead.',
    'Count the others as well. That Left had 49 was half of the plan.',
  ],
};

export const RAMSCH_GAMES: Walkthrough[] = [OUT_IN_TIME];
