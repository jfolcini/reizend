import { PUB_RULES } from '../../engine/index.ts'
import type { Scenario } from '../scenario.ts'

/** Of three aces it makes no difference which one goes along with the spade ace. */
const ANOTHER_ACE =
  'Two aces less, 22 points that can no longer land on your sheet. We tried both pairs in the same deals, and you paid equally rarely, about 16 times in 100. But ♠K stays, and you still have to follow when spades are led.'

export const RAMSCH_SCENARIOS: Scenario[] = [
  {
    id: 'pushed-to-forty-eight',
    level: 'ramsch',
    title: 'Pushed to forty-eight',
    titleDe: 'Auf achtundvierzig getrieben',
    kind: 'kontra',
    rules: PUB_RULES,
    dealer: 0,
    hands: [
      'SJ HJ H9 H8 CA CK C8 S7 DA D10',
      'HA H7 C10 CQ SQ S9 S8 DQ D9 D8',
      'CJ DJ H10 HK HQ C7 SA S10 SK DK',
    ],
    skat: 'D7 C9',
    before:
      'bid 18; pass; bid 20; hold; bid 22; hold; bid 23; hold; bid 24; hold; bid 27; hold; bid 30; hold; bid 33; hold; bid 35; hold; bid 36; hold; bid 40; hold; bid 44; hold; bid 45; hold; bid 46; hold; bid 48; hold; pass; pickup; declare G DK H10',
    situation:
      'You have said 48, Right has held it, and you passed. Now Right picks up the skat and announces a Grand. You hold ♠J ♥J, ♣A ♣K ♣8, ♦A ♦10, ♥9 ♥8 and ♠7. No card has been played yet.',
    question: 'Do you say *Kontra*?',
    options: [
      {
        pick: 'kontra',
        verdict: 'best',
        why: 'Two of the four trumps and two aces. We dealt the other cards around your ten again and again, and of the Grands that somebody played against them only 36 in 100 were won. Even is 67.',
      },
      {
        pick: 'silent',
        verdict: 'bad',
        why: 'Then a lost Grand costs 96, and with the word it costs 192. If you do not say it with this hand, you will never say it.',
      },
    ],
    think: [
      'What does a Grand need? Jacks and aces. Right has two jacks at most.',
      'And two of the four aces are mine. ♥J may fall to ♣J, but then ♠J is the highest trump and brings me in.',
      'Do they win this two times in three? Far from it.',
    ],
    say: 'wers-glaubt',
    takeaway: 'Against a Grand two jacks and two aces are enough for a Kontra.',
    after:
      'kontra you; HA HQ H9; D8 D7 DA; CA CQ C7; D10 D9 DJ; SA S7 S8; S10 SJ SQ; CK C10 C9; H7 HK H8; CJ HJ S9; SK C8 DQ',
  },
  {
    id: 'two-aces-and-the-old-one',
    level: 'ramsch',
    title: 'Two aces and the old one',
    titleDe: 'Zwei Asse und der Alte',
    kind: 'kontra',
    rules: PUB_RULES,
    dealer: 0,
    hands: [
      'CJ HK H8 D9 D8 CA C10 SA S9 S7',
      'DJ H10 D10 DK C9 C8 C7 S10 SK S8',
      'SJ HJ HA HQ H7 DA DQ D7 CK CQ',
    ],
    skat: 'H9 SQ',
    before: 'bid 18; pass; pass; pickup; declare H CQ CK',
    situation:
      'Right has said 18, and nobody wanted more. Now Right plays hearts. You hold ♣J ♥K ♥8, ♣A ♣10, ♠A ♠9 ♠7 and ♦9 ♦8. You may double, because you never had the chance to refuse 18.',
    question: 'Do you say *Kontra*?',
    options: [
      {
        pick: 'silent',
        verdict: 'best',
        why: 'Three trumps, and then the other missing ones are most likely split as well. Against these ten cards 85 of 100 heart games are won. That ♣J and two aces are missing was known before the bid.',
      },
      {
        pick: 'kontra',
        verdict: 'bad',
        why: '♣J is one trick, and each ace is one if everybody follows. Even if all three come home, 60 points are far away. And when Right wins, the sheet says 40 instead of 20.',
      },
    ],
    think: [
      'It looks good: ♣J, two aces and a ten.',
      'But what does Right not know? That ♣J and the aces are missing, they can see for themselves.',
      'How many trumps do I have? Three. That is no surprise for anybody.',
    ],
    takeaway: 'Count your trumps. Three are not enough, even with two aces beside them.',
    after:
      'C7 SQ CA; C10 C9 HQ; SJ CJ H10; D8 DK DA; DQ D9 D10; DJ HJ H8; HA HK C8; D7 S9 S8; H7 S7 SK; H9 SA S10',
  },
  {
    id: 'right-does-not-believe-it',
    level: 'ramsch',
    title: 'Right does not believe it',
    titleDe: 'Rechts glaubt es nicht',
    kind: 'kontra',
    rules: PUB_RULES,
    dealer: 2,
    hands: [
      'SJ HJ HA HK H9 H8 S9 DA DK C10',
      'DJ SK SQ S7 DQ D9 D7 CK CQ C8',
      'CJ H10 HQ H7 SA S10 D10 D8 CA C9',
    ],
    skat: 'C7 S8',
    before: 'pass; bid 18; hold; bid 20; hold; pass; pickup; declare H S9 S8; kontra right',
    situation:
      'You have won the auction at 20, put ♠9 ♠8 away and play hearts. You hold ♠J ♥J ♥A ♥K ♥9 ♥8, ♦A ♦K and ♣10 ♣7. Before the first card Right says *Kontra*.',
    question: 'What do you say?',
    options: [
      {
        pick: 'silent',
        verdict: 'best',
        why: 'One doubling is enough. This hand wins 76 of 100 when nobody says a word, and 49 when four trumps or more are on one side. After a *Kontra* that is what you have to expect.',
      },
      {
        pick: 're',
        verdict: 'bad',
        why: 'You would be doubling a coin toss. Lost it costs eight times 20, and somebody has just told you why it may be lost.',
      },
    ],
    think: [
      'Is it a good hand? Six trumps, ♦A and ♦K. Without a *Kontra* I would be content.',
      'But why does Right say it? Five trumps are missing, and Right must have most of them.',
      'I give Right four of them and play it through. It may go well or not. That is no *Re*.',
    ],
    say: 'hochmut',
    takeaway: 'Say *Re* only if the game stands with all the missing trumps in one hand.',
    after:
      'DA D7 D8; SJ DJ H7; H9 CQ H10; SA HJ S7; HK DQ CJ; S10 HA SQ; H8 D9 HQ; C9 C10 C8; DK SK D10; CA C7 CK',
  },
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
        why: 'It saves seven points now and spends the best card you have. ♣J, ♣K and ♠A are the highest of their kind and keep you on lead, and ♦7 was the card to get out with.',
      },
    ],
    think: [
      'What does the trick cost? Three for the queen, four for my king. Seven.',
      'What do I have? Nothing. Up to 40 nobody can make me pay.',
      'And what do I keep? ♦7 goes under everything and gives the lead away at the end. ♦K can only hide under ♦A and ♦10.',
    ],
    takeaway:
      'While you have few points, a cheap trick is a fair price for getting rid of a high card.',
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
    situation:
      'A Ramsch, the second trick. Right leads ♦10, you play second, Left last. You hold ♦A ♦Q ♦7.',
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
    after:
      'DQ DK; CJ S10 DJ; D9 DA D8; SQ S9 S7; C8 CQ C9; H10 HA CA; C7 CK H7; D7 SK S8; C10 H9 SA',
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
    before:
      'pass; pass; pass; C10 CK CQ; C8 C7 SJ; SQ S7 S10; DK D8 DQ; DJ CJ HA; H7 HQ HK; HJ S8 DA',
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
        why: 'It looks just as small, but only ♣A can go over it. Left has been out of clubs since the second trick, so either Right has it or it lies in the skat, and that is so in two cases out of five. Then the trick is yours, and you are past 40.',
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
    id: 'nothing-in-it',
    level: 'ramsch',
    title: 'Nothing in it',
    titleDe: 'Nichts drin',
    kind: 'play',
    rules: PUB_RULES,
    dealer: 0,
    hands: [
      'CJ CA S10 S8 S7 HK H9 H7 DK D8',
      'HJ DJ CK C9 SA SK SQ H10 H8 D7',
      'SJ CQ C8 C7 S9 HQ DA D10 DQ D9',
    ],
    skat: 'HA C10',
    before: 'pass; pass; pass; SQ S9 S8; D7 D10 DK; D9 D8 DJ; CK CQ CA; H9 H10 HQ; C9 C7',
    situation:
      'A Ramsch, the sixth trick. Left has led ♣9, and Right has given ♣7. You play last, and you have no club. The points so far: you 18, Left 18, Right 14. Of the jacks only ♦J is gone.',
    question: 'You hold ♣J, ♠10 ♠7 and ♥K ♥7. Which card?',
    options: [
      {
        pick: 'CJ',
        verdict: 'best',
        why: 'It takes a trick in any case, and a cheaper one will not come: no points, and nobody plays after you. Then ♥7 gets you off lead, because ♥8 and ♥A are both higher.',
      },
      {
        pick: 'S10',
        verdict: 'bad',
        why: 'On most tricks that is right. But ♠10 has ♠7 under it and can wait. ♣J cannot: it takes one of the last four tricks, with whatever the others throw on it.',
      },
      {
        pick: 'HK',
        verdict: 'bad',
        why: 'With ♥7 beside it the king is not in danger yet. ♣J is.',
      },
    ],
    otherwise: 'The sevens are your two ways out. You need them after ♣J, not before.',
    think: [
      'An empty trick, and I may throw what I like. What do I want to be rid of?',
      '♠10 has ♠7 beside it, and ♥K has ♥7. In both suits I can stay under once more. ♣J has nothing beside it. It wins every trick it goes on.',
      'So which trick shall it be? One without points, and here it is. That costs me the two points of the jack.',
    ],
    say: 'einer-muss',
    takeaway:
      'The highest jack takes a trick in any case. Let it be an empty one, as long as you keep a small card to get out afterwards.',
    after: 'CJ; H7 H8 DA; SK SJ S7; C8 HK SA; DQ S10 HJ',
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
  {
    id: 'three-aces-to-choose-from',
    level: 'ramsch',
    title: 'Three aces to choose from',
    titleDe: 'Drei Asse zur Auswahl',
    kind: 'push',
    rules: { kontra: 'bidders', ramsch: 'push' },
    dealer: 2,
    hands: [
      'HJ DA D9 D8 CA C9 C7 SK H8 H7',
      'CJ DJ D10 DQ CK C8 S10 S9 S7 HK',
      'SJ DK D7 C10 CQ SQ S8 HA HQ H9',
    ],
    skat: 'SA H10',
    before: 'pass; pass; pass; pickup',
    situation:
      'A *Schieberamsch*. You are in forehand and have looked at the skat: ♠A and ♥10. Now you hold ♥J, ♣A ♣9 ♣7, ♠A ♠K, ♥10 ♥8 ♥7 and ♦A ♦9 ♦8.',
    question: 'Which two cards do you hand on to Left?',
    options: [
      {
        pick: 'SA SK',
        verdict: 'best',
        why: 'They are the two cards that cannot get under anything, and they are your only spades. Whenever somebody leads that suit from now on, an ace goes on it.',
      },
      { pick: 'SA DA', verdict: 'fine', why: ANOTHER_ACE },
      { pick: 'SA CA', verdict: 'fine', why: ANOTHER_ACE },
      {
        pick: 'DA CA',
        verdict: 'bad',
        why: 'Both have two small cards beside them and can wait. ♠A and ♠K cannot get under anything, and they stay with you.',
      },
      {
        pick: 'H8 H7',
        verdict: 'bad',
        why: 'The two best cards of the hand. Without them ♥10 stands alone, and at the end you have nothing to get off lead with.',
      },
    ],
    otherwise:
      'First of all the ace that has nothing small beside it, then its king or another ace. ♥10 has ♥8 and ♥7 beside it and can wait, and the small cards stay.',
    think: [
      'Three aces and a ten, and I may only hand on two cards.',
      'Clubs, diamonds, hearts: there I have two small ones each and can stay under for a while. In spades I have none.',
      'So ♠A goes for certain. And the second one? Another ace, or ♠K. The king is all that is left of the suit. Without it I throw something away whenever a spade is led, and that is how I get rid of the other two aces.',
    ],
    takeaway:
      'First the ace with nothing small beside it. If only its king is left in the suit, hand that on, too: an empty suit gets rid of the other aces.',
    after:
      'push SA SK; pickup; push D10 S10; pickup; push C10 CQ; D9 DQ D7; HK HQ H8; DJ SJ HJ; DK D8 CJ; CK HA C9; S9 S8 CA; S7 S10 DA; H9 H7 SA; SQ C7 SK; C8 D10 H10',
  },
]
