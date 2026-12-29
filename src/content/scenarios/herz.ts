import type { Scenario } from '../scenario.ts'

export const HERZ_SCENARIOS: Scenario[] = [
  {
    id: 'first-word',
    level: 'herz',
    title: 'The first word is yours',
    titleDe: 'Du hast das erste Wort',
    kind: 'bid',
    dealer: 1,
    hands: [
      'CJ HA HK HQ H9 H7 SA S8 CK D9',
      'SJ DJ CA C8 SQ S7 H8 DA DK D7',
      'C10 CQ C7 SK S9 H10 HJ D10 DQ D8',
    ],
    skat: 'C9 S10',
    situation:
      'You sit in middlehand, so you open the auction. Hearts would give you six trumps with ♣J on top, and ♠A wins a trick outside. That is a game: with one, game two, times ten makes 20.',
    question: 'What do you say to forehand?',
    options: [
      {
        pick: '18',
        verdict: 'best',
        why: 'The lowest number there is. If the other two pass, the game is yours for 18. If somebody says yes, you still have 20 in reserve.',
      },
      {
        pick: '20',
        verdict: 'fine',
        why: 'Allowed, and it often ends the same way. But you have shown your limit without being asked, and the game you play now has to be worth 20. After 18, a diamond game would do as well.',
      },
      {
        pick: 'pass',
        verdict: 'bad',
        why: 'Six trumps, the highest card of the game and an ace: if you pass this, you will pass all evening. *Mauern*, stonewalling, is what your friends will call it.',
      },
    ],
    think: [
      'Which game would I play? Hearts: six trumps with ♣J, and an ace outside. Good enough.',
      'What is it worth? With one, game two, times ten: 20. That is my limit, and I fix it before I open my mouth.',
      'The auction starts at 18 and climbs by itself. I begin at the bottom and stop at 20.',
    ],
    say: 'geben-hoeren-sagen',
    takeaway: 'Know your limit before you speak, then start at 18 and let the others push you.',
    after: 'bid 18; pass; pass',
  },
  {
    id: 'twenty-against-twenty',
    level: 'herz',
    title: 'Twenty against twenty',
    titleDe: 'Zwanzig gegen zwanzig',
    kind: 'bid',
    dealer: 2,
    hands: [
      'CJ HA H10 HQ H8 H7 SA SK D8 C9',
      'SJ HJ S10 SQ S9 S8 S7 CA DA DK',
      'DJ HK H9 C10 CK CQ C7 D10 DQ D9',
    ],
    skat: 'C8 D7',
    before: 'bid 18; hold; bid 20',
    situation:
      'You are forehand and listen. The player on your left said 18, you said *ja*. Now comes 20. Your game would be hearts with one, and that is worth 20, not a point more.',
    question: 'What do you answer?',
    options: [
      {
        pick: 'hold',
        verdict: 'best',
        why: 'The listener only has to match the number. Hearts with one are worth 20, so your *ja* to 20 is covered. If the left player goes on to 22, you are out.',
      },
      {
        pick: 'pass',
        verdict: 'bad',
        why: 'One step too early. Going higher is the caller’s job, not yours. If the left player had nothing more to say after 20, you have just given a good heart hand away.',
      },
    ],
    think: [
      'My limit is 20: with one, game two, times ten.',
      'The number on the table is 20. My game covers it exactly, and as listener I need no more than that.',
      'The next number would be 22. That is where I pass.',
    ],
    takeaway: 'The listener may say yes up to and including the value of the game.',
    after: 'hold; bid 22; pass; pass',
  },
  {
    id: 'three-jacks',
    level: 'herz',
    title: 'Three jacks',
    titleDe: 'Drei Buben',
    kind: 'choice',
    dealer: 0,
    hands: [
      'SJ HJ DJ CA CK C8 C7 HA H9 D7',
      'CQ S10 S9 S7 H10 HQ H8 DA DK D9',
      'CJ C10 C9 SK SQ S8 HK H7 DQ D8',
    ],
    skat: 'SA D10',
    before: 'pass',
    situation:
      'You are rearhand, the player on your right has passed, and it is your turn to call. You would play clubs: ♠J ♥J ♦J ♣A ♣K ♣8 ♣7, seven trumps.',
    question: 'What is the highest number a simple club game with this hand covers?',
    options: [
      {
        pick: '24',
        verdict: 'best',
        why: '♣J is missing and ♠J is there, so you play without one. One, plus one for the game, times twelve.',
      },
      {
        pick: '36',
        verdict: 'bad',
        why: 'Three jacks times twelve. But nobody counts jacks. You count the unbroken run from ♣J down, held or missing, and then add one for the game.',
      },
      {
        pick: '48',
        verdict: 'bad',
        why: 'That would be with three, game four. The count starts at ♣J, and ♣J is exactly the one you do not have.',
      },
    ],
    think: [
      'I start at the top. ♣J: missing. ♠J: I have it, so the run of missing cards ends after one.',
      'Without one, game two, times clubs twelve: 24. That is how far I go.',
      'If ♣J happened to lie in the skat, the run would turn round and go on down to ♣A: with five, game six, 72. Pleasant, but nothing to bid on.',
    ],
    takeaway:
      'Count from ♣J down to the first change, held or missing. The number of jacks says nothing.',
  },
  {
    id: 'one-step-more',
    level: 'herz',
    title: 'One step more',
    titleDe: 'Noch eine Zahl',
    kind: 'bid',
    dealer: 0,
    hands: [
      'CJ H10 HK HQ H8 H7 SA S9 D8 C9',
      'SJ DJ S10 SK SQ S8 CA CK HA D9',
      'HJ H9 C10 CQ C8 S7 DA DK DQ D7',
    ],
    skat: 'C7 D10',
    before: 'pass; bid 18; hold; bid 20; hold',
    situation:
      'You are rearhand and call the numbers. The player on your left has said *ja* to 18 and to 20. You want to play hearts with one, worth 20.',
    question: 'The next number is yours. What do you say?',
    options: [
      {
        pick: 'pass',
        verdict: 'best',
        why: 'The caller has to go higher, and higher than 20 is more than hearts with one are worth. The left player may hold no more than you do and still stays in. That is the listener’s advantage, and this time it is not yours.',
      },
      {
        pick: '22',
        verdict: 'bad',
        why: 'Now hearts with one no longer cover the bid. You would need ♠J from the skat, and it lies there once in eleven deals. Without it 61 points are not enough: *überreizt*. Only 90 points, Schneider, would lift the game to 30 and save you.',
      },
    ],
    think: [
      'I hold ♣J, but ♠J is missing. With one, game two, times ten: 20.',
      '20 has been said and accepted. To stay in I would have to say 22.',
      'What would I play for 22? Nothing I hold. Two unknown cards would have to save me.',
    ],
    say: 'nicht-auf-den-skat',
    takeaway:
      'The caller has to go higher and runs out of numbers first. With equal hands the listener wins the auction.',
    after: 'pass',
  },
  {
    id: 'a-hand-for-nothing',
    level: 'herz',
    title: 'A good hand for nothing',
    titleDe: 'Ein gutes Blatt für Null',
    kind: 'bid',
    dealer: 1,
    hands: [
      'C7 C9 CK S7 S8 SQ H8 H10 D7 D9',
      'HJ DJ C10 CQ S10 S9 H7 D10 DK DQ',
      'CJ SJ HA HK HQ H9 SA SK DA CA',
    ],
    skat: 'C8 D8',
    before: 'bid 18; hold; bid 20; hold; bid 22; hold; bid 23; hold',
    situation:
      'You are middlehand with a hand full of small cards, and you want to play Null: no trumps, and you must not take a single trick. You have called up to 23, and forehand still says *ja*.',
    question: 'The next number would be 24. What now?',
    options: [
      {
        pick: 'pass',
        verdict: 'best',
        why: 'Null is worth 23, whatever you hold. That number has been said and accepted, so your auction is over.',
      },
      {
        pick: '24',
        verdict: 'bad',
        why: 'A simple Null does not cover 24. A Null from the hand, 35, or an open Null, 46, would. But ♥8 ♥10 without the seven, ♠Q and ♣K are weak spots: from the hand you keep all of them, and in an open game the defenders see what is left.',
      },
    ],
    think: [
      'I want to lose every trick. That is a Null, and a Null has a fixed price: 23.',
      'Forehand has said yes to 23. The next step is 24.',
      'Could I play it from the hand for 35, or open for 46? From the hand I keep every bad card. Open, two can go into the skat, but more than two are shaky. So the auction ends here for me.',
    ],
    takeaway:
      'A simple Null has one price, 23. Above that you need a Null from the hand, 35, or an open one, 46, and both ask for a nearly watertight hand.',
    after: 'pass; pass',
  },
  {
    id: 'stopped-at-22',
    level: 'herz',
    title: 'The voice on your left',
    titleDe: 'Die Stimme von links',
    kind: 'choice',
    dealer: 2,
    hands: [
      'CJ CA CK C9 C8 C7 DA D10 H9 S8',
      'SJ HJ SA S10 SK S9 S7 H10 H8 DQ',
      'DJ C10 CQ SQ HA HQ H7 DK D8 D7',
    ],
    skat: 'HK D9',
    before: 'bid 18; hold; bid 20; hold; bid 22; hold; pass; pass',
    situation:
      'You won the auction in forehand and are going to play clubs. The player on your left called 18, 20 and 22, and gave up when 23 was next.',
    question: 'What do you expect in that hand?',
    options: [
      {
        pick: 'Long spades',
        verdict: 'best',
        why: '22 is spades with one or without one, and no other common game ends there. You hold only ♠8 yourself, which fits.',
      },
      {
        pick: 'Long hearts',
        verdict: 'bad',
        why: 'Hearts end at 20 with or without one and at 30 with or without two. Somebody with hearts had no reason to say 22.',
      },
      {
        pick: 'A Null',
        verdict: 'bad',
        why: 'Null is worth 23. Whoever plans a Null says 23 and does not stop one number short of it.',
      },
      {
        pick: 'Nothing, a bid is only a number',
        verdict: 'bad',
        why: 'Some people do bid out of high spirits. Most of them stop where their game stops, and that is information you get for free.',
      },
    ],
    think: [
      'What matters is where somebody stops, not where they start. Everybody starts at 18.',
      'Which game is worth exactly 22? Spades with or without one.',
      'So I expect a long spade suit on my left. When spades are led, I will not count on ♠8 for anything.',
    ],
    takeaway: 'The number where somebody stops says more than all the numbers before it.',
  },
  {
    id: 'unwanted-jack',
    level: 'herz',
    title: 'A jack you did not order',
    titleDe: 'Ein Bube, den keiner bestellt hat',
    kind: 'choice',
    dealer: 2,
    hands: [
      'HJ DJ HA HK HQ H9 H7 SA S9 D8',
      'CJ CA CK CQ C9 C7 SK SQ DA D9',
      'C10 S10 S8 S7 H10 H8 D10 DK DQ D7',
    ],
    skat: 'SJ C8',
    before:
      'bid 18; hold; bid 20; hold; bid 22; hold; bid 23; hold; bid 24; hold; pass; pass; pickup',
    situation:
      'You said yes to 24 and thought of hearts without two: game three, times ten, 30. Now you pick up the skat, and there are ♠J and ♣8.',
    question: 'What is a simple heart game worth now?',
    options: [
      {
        pick: '20',
        verdict: 'best',
        why: '♣J is still missing, ♠J no longer is: without one, game two, times ten. That is less than the 24 you said, so with 61 points in hearts you would still lose.',
      },
      {
        pick: '30',
        verdict: 'bad',
        why: 'That was the plan, without two. But the skat belongs to your twelve cards, and ♠J has closed half of the gap. What you were dealt does not matter any more.',
      },
      {
        pick: '40',
        verdict: 'bad',
        why: 'With three, game four? You do hold three jacks, but "with" has to begin at ♣J, and that one is in somebody else’s hand.',
      },
    ],
    think: [
      'I count again, over all twelve cards. ♣J: missing. ♠J: here. The run of missing jacks ends after one.',
      'Without one, game two: 20. My bid was 24. A heart game is lost before the first card unless the defenders stay Schneider.',
      'With both black jacks missing, exactly one of them lies in the skat in 17.3 percent of deals. That is the price of bidding without two.',
      'So I need another game. Three jacks, five hearts from the ace down and ♠A look a lot like a Grand.',
    ],
    takeaway:
      'Bids "without" can shrink: a black jack in the skat counts, whether you like it or not.',
  },
]
