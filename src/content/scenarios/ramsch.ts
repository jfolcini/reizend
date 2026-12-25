import { PUB_RULES } from '../../engine/index.ts';
import type { Scenario } from '../scenario.ts';

export const RAMSCH_SCENARIOS: Scenario[] = [
  {
    id: 'four-aces',
    level: 'ramsch',
    title: 'Four aces',
    titleDe: 'Vier Asse',
    kind: 'play',
    rules: PUB_RULES,
    dealer: 0,
    hands: [
      'CA C7 SA SK SQ S9 HA H10 H7 DA',
      'CJ SJ CK CQ C8 S8 H9 H8 DQ D7',
      'HJ DJ C10 C9 S10 S7 HK D10 DK D8',
    ],
    skat: 'D9 HQ',
    before: 'pass; pass; pass; H8 HK H7; S7 SQ S8; SK SJ S10; CJ DJ',
    situation:
      'A Ramsch, the fourth trick. Left leads ♣J, Right has to follow with ♦J, and you play last. You have no jack, so any card may go. The points so far: you 3, Left 16, Right 4.',
    question: 'What do you throw on it?',
    options: [
      {
        pick: 'DA',
        verdict: 'best',
        why: 'The ace that stands alone. A single round of diamonds would have brought it down on your own trick. Now you have no diamond at all, and whenever somebody leads one, the next ace goes.',
      },
      {
        pick: 'HA',
        verdict: 'bad',
        why: 'A full is gone, that is good. But ♥10 stays behind without a small card, and ♦A is still alone. You have paid with your free throw and still have both problems.',
      },
      {
        pick: 'SA',
        verdict: 'bad',
        why: '♠A is in no danger. The others have no spade left, so nobody can lead one. For ♦A a single round of diamonds is enough.',
      },
      {
        pick: 'C7',
        verdict: 'bad',
        why: 'The most valuable card of your hand. It gets under every club, and without it ♣A stands alone as well.',
      },
    ],
    otherwise:
      'A card like that costs you nothing later. This is the moment for an ace, and one of them is in more danger than the others.',
    think: [
      'I cannot follow and I play last. A free throw: one card goes on somebody else’s pile.',
      'Which suit catches me first? In clubs I have ♣7 to stay under. Spades nobody else has. In diamonds I have only the ace.',
      'And without diamonds I can throw again as soon as somebody leads them.',
    ],
    say: 'rette-sich',
    takeaway: 'Of several fulls throw the one that has no small card beside it.',
    after: 'DA; DQ D8 CA; D7 D10 HA; C9 C7 C8; DK H10 CK; HJ SA H9; C10 S9 CQ',
  },
  {
    id: 'three-points-on-the-table',
    level: 'ramsch',
    title: 'Three points on the table',
    titleDe: 'Drei Augen auf dem Tisch',
    kind: 'play',
    rules: PUB_RULES,
    dealer: 2,
    hands: [
      'CJ C10 CK C9 SA S9 S8 S7 DK D7',
      'SJ C7 S10 H10 H9 H8 H7 DA DQ D9',
      'HJ CA CQ C8 SQ HA HK HQ D10 D8',
    ],
    skat: 'DJ SK',
    before: 'pass; pass; pass; C9 C7 CA; HK C10 H7; SQ S7 S10; DQ D8',
    situation:
      'A Ramsch, the fourth trick. Left leads ♦Q, Right gives ♦8, and you play last with ♦K and ♦7. You have no points yet, Left has 13, Right 25.',
    question: 'Which diamond?',
    options: [
      {
        pick: 'DK',
        verdict: 'best',
        why: 'You take seven points, and with none so far you can afford them. The king is gone, and ♦7 is still there for the end, when somebody has to give the lead away.',
      },
      {
        pick: 'D7',
        verdict: 'bad',
        why: 'It saves seven points now and spends the best card you have. The king stays, and it will win a trick later, when an ace or a ten may lie on it.',
      },
    ],
    think: [
      'What does the trick cost? Three for the queen, four for my king. Seven.',
      'What do I have? Nothing. Up to 40 nobody can make me pay.',
      'And what do I keep? With ♦7 a card that nobody can get under. With ♦K a card that wins whether I like it or not.',
    ],
    takeaway: 'While you have few points, a cheap trick is a fair price for getting rid of a high card.',
    after: 'DK; CJ SJ HJ; CK DA CQ; D7 D9 D10; C8 S8 H10; HQ SA H8; HA S9 H9',
  },
  {
    id: 'three-diamonds',
    level: 'ramsch',
    title: 'Three diamonds',
    titleDe: 'Drei Karo',
    kind: 'play',
    rules: PUB_RULES,
    dealer: 1,
    hands: [
      'CA C10 CK C8 S10 SQ H8 DA DQ D7',
      'DJ CQ SK S9 H10 HQ H9 H7 DK D8',
      'CJ C9 C7 SA S8 S7 HA HK D10 D9',
    ],
    skat: 'HJ SJ',
    before: 'pass; pass; pass; HK H8 HQ; D10',
    situation: 'A Ramsch, the second trick. Right leads ♦10, you play second, Left last. You hold ♦A ♦Q ♦7.',
    question: 'Which one do you give?',
    options: [
      {
        pick: 'DQ',
        verdict: 'best',
        why: 'The highest card that stays under the ten. It is off your hands for nothing, and ♦7 is still there when you need it.',
      },
      {
        pick: 'D7',
        verdict: 'bad',
        why: 'It stays under as well. But ♦A and ♦Q are left without a small card, and the next round of diamonds is yours.',
      },
      {
        pick: 'DA',
        verdict: 'bad',
        why: '21 points and more in the second trick, and you are on lead. There is no hurry with an ace that has two smaller cards beside it.',
      },
    ],
    think: [
      'There is a full in it, so I stay under. What fits? ♦Q and ♦7.',
      'Both cost me nothing now. Which of the two do I want to have in my hand at the end? The seven.',
    ],
    takeaway: 'Stay under with the highest card that fits, and keep the lowest.',
    after: 'DQ DK; CJ S10 DJ; D9 DA D8; SQ S9 S7; C8 CQ C9; H10 HA CA; C7 CK H7; D7 SK S8; C10 H9 SA',
  },
  {
    id: 'exactly-forty',
    level: 'ramsch',
    title: 'Exactly forty',
    titleDe: 'Genau vierzig',
    kind: 'play',
    rules: PUB_RULES,
    dealer: 1,
    hands: [
      'HJ DJ CK C9 C7 S10 H10 HK DK D7',
      'CJ SJ CQ SQ S9 S8 H9 H8 H7 D8',
      'CA C10 C8 SK S7 HA HQ DA D10 DQ',
    ],
    skat: 'D9 SA',
    before: 'pass; pass; pass; C10 CK CQ; C8 C7 SJ; SQ S7 S10; DK D8 DQ; DJ CJ HA; H7 HQ HK; HJ S8 DA',
    situation:
      'A Ramsch, three tricks to go, and you are on lead. You have exactly 40 points, the others 17 each. Still out are ♣A, ♠A ♠K ♠9, ♥9 ♥8 and ♦10 ♦9, two of them in the skat.',
    question: 'Which card do you lead?',
    options: [
      {
        pick: 'D7',
        verdict: 'best',
        why: 'Nothing smaller is out, and two diamonds are bigger. Only if both lie in the skat do you win the trick, and that is one case in 35.',
      },
      {
        pick: 'C9',
        verdict: 'bad',
        why: 'It looks just as small, but only ♣A can go over it. Left has no clubs since the second trick, so either Right has it or it lies in the skat, and that is so in two cases out of five. Then the trick is yours, and you are past 40.',
      },
      {
        pick: 'H10',
        verdict: 'bad',
        why: '♥A and ♥K are gone. The ten is the highest heart, and whatever they throw on it comes to you.',
      },
    ],
    think: [
      'Forty is safe, forty-one is not. So I must not win anything any more.',
      'For each card I ask two things: is anything smaller still out, and how many bigger ones are?',
      '♥10: nothing bigger. ♣9: one, the ace. ♦7: two. The seven it is.',
    ],
    say: 'letzten-hunde',
    takeaway: 'A way out needs two things: nothing smaller out, and more than one bigger.',
    after: 'D7 S9 D10; SK H10 H8; CA C9 H9',
  },
  {
    id: 'fifty-three-points',
    level: 'ramsch',
    title: 'Fifty-three points',
    titleDe: 'Dreiundfünfzig Augen',
    kind: 'play',
    rules: PUB_RULES,
    dealer: 0,
    hands: [
      'DJ C9 C7 SA SK SQ H10 HK DA DQ',
      'SJ CK S10 S9 S8 HA H9 H8 D9 D7',
      'HJ CA C10 CQ C8 S7 HQ H7 DK D8',
    ],
    skat: 'CJ D10',
    before:
      'pass; pass; pass; CK CQ C9; D9 D8 DA; HK H8 HQ; SQ S8 S7; H10 H9 H7; DQ D7 DK; C8 C7 SJ; S9 CA SA',
    situation:
      'A Ramsch, two tricks to go, and you are on lead with ♦J and ♠K. You have 53 points, Left 9, Right 7. ♣J and ♥J have not been seen, and of the spades only ♠10 is still out.',
    question: 'It looks lost. Which card gives you a chance?',
    options: [
      {
        pick: 'DJ',
        verdict: 'best',
        why: 'Whoever has a higher jack must go over it and leads to the last trick. 51 points are still to come, with the skat. If one player gets nearly all of them, you do not have the most any more.',
      },
      {
        pick: 'SK',
        verdict: 'bad',
        why: 'If ♠10 goes over it, you are off lead, but ♦J is your last card. A jack wins the last trick against everything except a higher jack, and the skat comes with it.',
      },
    ],
    think: [
      'I have 53. What is still to come? 120 less 53, 9 and 7 makes 51, the skat included.',
      'Somebody else can still get past me, but only if I win nothing more and one of them gets both tricks.',
      'Which of my two cards must not be the last? The jack, it beats every plain card. So it goes now, while two higher jacks can still go over it.',
    ],
    say: 'wer-hat-dem',
    takeaway:
      'A jack must not be your last card. And nothing is lost before the last trick, because the skat goes with it.',
    after: 'DJ S10 HJ; C10 SK HA',
  },
];
