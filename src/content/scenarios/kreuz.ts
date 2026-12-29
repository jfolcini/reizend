import type { Scenario } from '../scenario.ts'

export const KREUZ_SCENARIOS: Scenario[] = [
  {
    id: 'both-black-jacks',
    level: 'kreuz',
    title: 'The first lead is yours',
    titleDe: 'Das erste Ausspiel gehört dir',
    kind: 'play',
    dealer: 2,
    hands: [
      'CJ CA C7 SJ SK S7 H7 DA DQ D7',
      'CK C8 SA SQ S9 HA HQ D10 DK D9',
      'HJ DJ C10 CQ C9 S10 H10 H9 H8 D8',
    ],
    skat: 'S8 HK',
    before: 'pass; pass; bid 18; pickup; declare S HK H7',
    situation:
      'You are forehand and play spades with five trumps: ♣J ♠J ♠K ♠8 ♠7. Outside you hold ♣A ♣7 and ♦A ♦Q ♦7. Your hearts are in the skat.',
    question: 'What do you lead to the first trick?',
    options: [
      {
        pick: 'CJ',
        verdict: 'best',
        why: 'The two highest trumps are yours, so nobody can win this round or the next. Each of them pulls a trump from both defenders, and after two rounds hardly a trump is left that could spoil your aces.',
      },
      {
        pick: 'DA',
        verdict: 'bad',
        why: 'Not foolish, but early. Six trumps are still out, and with every round of diamonds it gets likelier that one of them falls on yours. In this deal it costs the game: 59 points.',
      },
      {
        pick: 'S7',
        verdict: 'bad',
        why: 'Drawing from below is right when the top jacks are missing. You have them. ♠7 gives the lead away in the very first trick, and you did not have to.',
      },
      {
        pick: 'SK',
        verdict: 'bad',
        why: 'Four points into ♠A, ♠10 or a red jack. If you want to lose a trump trick, lose it with a seven.',
      },
    ],
    otherwise:
      'With the two highest trumps in your hand there is no reason to wait. Start with them.',
    think: [
      'Eleven trumps, five are mine, so six are out.',
      'My two highest cannot be beaten. If everybody follows twice, only two trumps are left against me.',
      'First the trumps, then the aces. In that order nobody spoils ♣A and ♦A.',
    ],
    say: 'trumpf-seele',
    takeaway:
      'With the top jacks in a row, draw trumps from the top. One of yours pulls two of theirs.',
    after:
      'CJ S9 DJ; SJ SQ HJ; S7 SA S10; DK D8 D7; HA H8 S8; DA D9 H9; DQ D10 H10; HQ CQ C7; C8 C10 CA; SK CK C9',
  },
  {
    id: 'fifteen-on-the-table',
    level: 'kreuz',
    title: 'Fifteen points on the table',
    titleDe: 'Fünfzehn Augen auf dem Tisch',
    kind: 'play',
    dealer: 2,
    hands: [
      'CJ SA S10 SQ S7 HA HK H7 CK D10',
      'CA C10 SK S9 S8 HJ H10 H8 DK D9',
      'CQ C8 C7 SJ HQ H9 DJ DA DQ D8',
    ],
    skat: 'C9 D7',
    before:
      'pass; bid 18; hold; pass; pickup; declare S D10 D7; S7 SK DJ; C7 CK C10; CA C8 C9; DK DA',
    situation:
      'You play spades, and it went badly so far: the defenders have 31 points, you have the ten in the skat. Now ♦K and ♦A are on the table, you have no diamonds and play last. ♠J and ♥J are still out.',
    question: 'Which card do you play?',
    options: [
      {
        pick: 'SA',
        verdict: 'best',
        why: 'Nobody plays after you, so the ace is safe now and brings 26 points home in one trick. Later ♠J or ♥J would be waiting for it.',
      },
      {
        pick: 'S10',
        verdict: 'fine',
        why: 'The same idea, one point cheaper. The ace is a shade better: it is worth more, and ♠10 takes its place in your hand.',
      },
      {
        pick: 'SQ',
        verdict: 'bad',
        why: 'You win the trick, but ♠A and ♠10 stay behind, and two jacks are hunting them. In this deal you end at 57.',
      },
      {
        pick: 'CJ',
        verdict: 'bad',
        why: 'Far too strong for the job. ♣J wins a trick whenever you like. ♠A and ♠10 do not.',
      },
    ],
    otherwise:
      'Fifteen points are on the table and you can have them. Let them go, and the defenders have 46.',
    think: [
      'Fifteen points. I cannot afford to lose this trick.',
      'I play last. Whichever trump I take, nobody can beat it any more.',
      'Which of my trumps is worth a lot and in danger later? The ace and the ten. So one of them goes now.',
    ],
    say: 'gutes-pferd',
    takeaway: 'Playing last is the moment to bring your trump ace or ten home.',
    after: 'SA; HA H8 H9; H7 H10 HQ; S8 SJ CJ; SQ S9 D8; HK D9 DQ; S10 HJ CQ',
  },
  {
    id: 'last-trump-against-you',
    level: 'kreuz',
    title: 'One trump against you',
    titleDe: 'Ein Trumpf gegen dich',
    kind: 'play',
    dealer: 2,
    hands: [
      'HJ S10 SK S9 S8 CA HA DA H8 DQ',
      'CJ CK C9 C8 C7 SQ HK D10 D8 D7',
      'C10 CQ SJ SA S7 H10 HQ DJ DK D9',
    ],
    skat: 'H9 H7',
    before:
      'bid 18; hold; pass; pass; pickup; declare S H7 DQ; S8 SQ DJ; D9 DA D7; HJ CJ S7; CK C10 CA; S9 C7 SJ; CQ S10 C8',
    situation:
      'You play spades and have the lead. Four cards are left: ♠K, your last trump, and ♥A ♥9 ♥8. The only other trump still in play is ♠A, on your right. You have 52 points.',
    question: 'What do you lead?',
    options: [
      {
        pick: 'HA',
        verdict: 'best',
        why: '52 and 11 is 63, and whatever falls with it is extra. Hearts have not been led yet, so both defenders will probably have to follow. ♠A gets its trick anyway.',
      },
      {
        pick: 'SK',
        verdict: 'bad',
        why: '♠A takes your king, the lead and your last trump, and the left player adds something fat. In this deal you never get past 52.',
      },
      {
        pick: 'H9',
        verdict: 'bad',
        why: 'You are waiting for something, but for what? The defenders win the trick, and ♥A still has to get past ♠A, later and with fewer cards.',
      },
    ],
    otherwise: 'You need nine more points. One of your four cards brings eleven at once.',
    think: [
      'One trump is out, and it is higher than mine. It takes a trick whatever I do.',
      'So there is nothing left to draw. What do I need? 61 minus 52 is nine.',
      '♥A is worth eleven, and nobody has shown out of hearts. Now is the time.',
    ],
    takeaway:
      'Stop drawing trumps when only a higher one is left. Count what you need and cash it.',
    after: 'HA HK HQ; H8 C9 H10; SA SK D8; DK H9 D10',
  },
  {
    id: 'a-small-diamond',
    level: 'kreuz',
    title: 'A small diamond',
    titleDe: 'Ein kleines Karo',
    kind: 'play',
    dealer: 1,
    hands: [
      'CQ SJ SK S8 HA H10 H9 H8 DJ D7',
      'HJ CA C8 C7 S10 HK HQ H7 DA D9',
      'C10 CK SA SQ S9 S7 D10 DK DQ D8',
    ],
    skat: 'CJ C9',
    before: 'bid 18; pass; pass; pickup; declare H CQ D7; D8',
    situation:
      'You play hearts with seven trumps, ♣J ♠J at the top. Your last diamond is in the skat. The player on your right opens with ♦8. Outside the trumps you hold ♣9 and ♠K ♠8.',
    question: 'You play second, the left player comes last. What do you play?',
    options: [
      {
        pick: 'C9',
        verdict: 'best',
        why: 'There is nothing in this trick, and the left player can add an ace at most. For that price you lose ♣9, and with it your last club. When ♣A and ♣10 come, you trump them.',
      },
      {
        pick: 'H8',
        verdict: 'bad',
        why: 'You win the trick, but ♣9 is still in your hand, and one day ♣A will take it together with a ten. In this deal you end at 55, although you hold seven trumps.',
      },
      {
        pick: 'S8',
        verdict: 'bad',
        why: 'The right thought, the wrong loser. ♠K stays behind alone, and clubs are still open too. ♣9 would have closed a whole suit.',
      },
      {
        pick: 'CJ',
        verdict: 'bad',
        why: 'Your best trump for a trick without points. ♣J has better things to do.',
      },
    ],
    otherwise:
      'Your trumps are too good for an empty trick. Look for the card you would like to get rid of.',
    think: [
      'What is in the trick? Nothing. What can still come? At most an ace, eleven points.',
      'What would I lose anyway? ♣9 and two spades. ♣9 is a single card: throw it, and clubs are closed.',
      'Seven trumps win their tricks later. This is the cheapest moment to pay.',
    ],
    takeaway:
      'Do not trump everything. On an empty trick throw a loser, best of all the last card of a suit.',
    after:
      'C9 DA; CA C10 H8; S8 S10 SA; SQ SK HK; D9 DQ DJ; SJ H7 S7; CJ HQ S9; H9 HJ D10; C7 CK H10; HA C8 DK',
  },
  {
    id: 'five-trumps-one-jack',
    level: 'kreuz',
    title: 'Five trumps, one jack',
    titleDe: 'Fünf Trümpfe, ein Bube',
    kind: 'play',
    dealer: 2,
    hands: [
      'C10 C8 SJ S10 SK S8 S7 HK DA D10',
      'CA CK C9 SQ HJ H10 HQ H8 D9 D8',
      'CJ CQ C7 SA S9 H9 DJ DK DQ D7',
    ],
    skat: 'HA H7',
    before: 'bid 18; hold; pass; pass; pickup; declare S C10 C8',
    situation:
      'You are forehand and play spades with ♠J ♠10 ♠K ♠8 ♠7. Outside you hold ♥A ♥K ♥7 and ♦A ♦10. Against you are ♣J ♥J ♦J ♠A ♠Q ♠9.',
    question: 'What do you lead to the first trick?',
    options: [
      {
        pick: 'S7',
        verdict: 'best',
        why: 'Trumps have to fall, but it should cost nothing. ♠7 is worth no points, the defenders have to spend their trumps on it, and ♠J ♠10 ♠K are still there for the rounds that count.',
      },
      {
        pick: 'DA',
        verdict: 'fine',
        why: 'Playable. The ace will probably go round, and with five trumps some players do start in the villages. But six trumps stay out, and they do not get fewer by waiting.',
      },
      {
        pick: 'SJ',
        verdict: 'bad',
        why: 'It beats everything except ♣J, and ♣J is exactly what it meets. Your only high trump is gone in the first round.',
      },
      {
        pick: 'S10',
        verdict: 'bad',
        why: 'The most expensive way to draw trumps: ten points for any jack or ♠A, and the other defender may add something fat.',
      },
    ],
    otherwise:
      'Six trumps are out, among them three jacks and the ace. Make them fall with a card that costs you nothing.',
    think: [
      'Six trumps are out. If I leave them there, they will fall on my aces.',
      'From the top? I hold only one high trump, and ♣J beats it. So from below.',
      'This trick will be lost. Then it should be empty: ♠7.',
    ],
    takeaway:
      'Without the top jacks draw trumps from below: a small card, an empty trick, two of theirs.',
    after:
      'S7 SQ DJ; DK D10 D8; DA D9 D7; S8 HJ S9; HQ H9 HK; SJ C9 CJ; CQ S10 CK; HA H8 C7; H7 H10 DQ; CA SA SK',
  },
  {
    id: 'thirty-nine-points',
    level: 'kreuz',
    title: 'Thirty-nine points and weak trumps',
    titleDe: 'Neununddreißig Augen und schwache Trümpfe',
    kind: 'play',
    dealer: 0,
    hands: [
      'DJ HA HQ H9 H7 SA S10 S8 C10 D9',
      'CA C9 C7 SJ SQ S7 HK DA DQ D8',
      'CJ CK C8 HJ SK S9 H10 H8 D10 DK',
    ],
    skat: 'CQ D7',
    before: 'pass; bid 18; pass; pickup; declare H C10 CQ; CA CK HA',
    situation:
      'A fine start: ♣A and ♣K fell on the first trick, and you took both with ♥A. With the skat you have 39 points. Your other trumps are ♦J ♥Q ♥9 ♥7, and six are out, all three higher jacks among them. Beside them you hold ♠A ♠10 ♠8 and ♦9 ♦7.',
    question: 'It is your lead. Which card?',
    options: [
      {
        pick: 'SA',
        verdict: 'best',
        why: 'With these trumps you cannot draw anything. But spades have not been led yet: ♠A should go round now, and ♠10 has a good chance after it. 39 and 21 is 60, and any king or queen on top is enough.',
      },
      {
        pick: 'S10',
        verdict: 'fine',
        why: 'It wins just as surely, because you hold the ace yourself. The ace first is a habit worth having: if the second round gets trumped, you lose ten points and not eleven.',
      },
      {
        pick: 'H7',
        verdict: 'bad',
        why: 'The usual medicine, but it takes strong trumps. The defenders win this round and the next, throw spades away on the way, and then your ace gets trumped. In this deal you do not make another point.',
      },
      {
        pick: 'DJ',
        verdict: 'bad',
        why: 'Three jacks beat it. You lose your best trump, and most of theirs are still out.',
      },
    ],
    otherwise:
      'Your trumps are too weak to lead, and your small cards win nothing. What is left are the high spades.',
    think: [
      'I need 22 more points.',
      'Where could they come from? ♠A and ♠10 are 21. With one picture on top I am home.',
      'When do aces go round? Early, before anybody has thrown the suit away. So now, not after two rounds of trumps.',
    ],
    say: 'doerfer',
    takeaway:
      'If your aces and tens bring you to 61, cash them before you touch trumps. Weak trumps cannot protect them later.',
    after:
      'SA S7 S9; S10 SQ SK; D7 DQ D10; DK D9 DA; D8 HJ S8; C8 HQ C7; H7 HK H10; H8 H9 SJ; C9 CJ DJ',
  },
  {
    id: 'ace-and-king',
    level: 'kreuz',
    title: 'Ace and king',
    titleDe: 'Ass und König',
    kind: 'play',
    dealer: 1,
    hands: [
      'CJ HJ H10 HK H7 SA SK DA CK D7',
      'CA C10 C8 S10 SQ S9 HA DQ D9 D8',
      'CQ C9 SJ S8 S7 HQ H9 H8 DJ DK',
    ],
    skat: 'C7 D10',
    before:
      'bid 18; pass; pass; pickup; declare H CK C7; C9 HK C8; D10 D8 DK; HJ HA SJ; H8 H7 CA; H9 H10 D9; CJ DQ DJ; DA S9 HQ; CQ D7 C10; SQ S7',
    situation:
      'Two tricks to go, no trumps left anywhere. You have 39 points, the defenders 53. The left player leads ♠Q, ♠7 follows from the right, and you play last with ♠A and ♠K.',
    question: 'Which one do you play?',
    options: [
      {
        pick: 'SK',
        verdict: 'best',
        why: 'The king beats the queen, because ♠10 has not come. It is in the last two cards against you, together with ♠8, and your ace takes both of them in the last trick. That makes 67.',
      },
      {
        pick: 'SA',
        verdict: 'bad',
        why: 'Fourteen points now, and then your king runs into ♠10. You stay at 53. The left player led ♠Q and kept the ten for exactly this.',
      },
    ],
    think: [
      'What is still out? Two cards. I have seen everything except ♠10 and ♠8.',
      'What can the ace do in this trick that the king cannot? Nothing. Nobody plays after me.',
      'And in the last trick? The king loses to the ten, the ace catches it. So the ace waits.',
    ],
    takeaway:
      'Playing last with ace and king, take with the king while the ten is out. The ace is there to catch it.',
    after: 'SK; SA S10 S8',
  },
  {
    id: 'an-empty-trick',
    level: 'kreuz',
    title: 'An empty trick',
    titleDe: 'Ein leerer Stich',
    kind: 'play',
    dealer: 2,
    hands: [
      'CJ HJ H10 HK H9 SA S9 C10 CK D8',
      'CQ C9 SJ SQ S8 H8 DJ DA DQ D9',
      'CA C8 C7 S10 SK HA HQ H7 D10 D7',
    ],
    skat: 'S7 DK',
    before:
      'bid 18; hold; pass; pass; pickup; declare H C10 CK; HJ SJ HA; CQ CA H10; CJ H8 H7; HK DJ HQ; DA D7 D8; D9 D10 DK; C7',
    situation:
      'You play hearts and have 40 points, the defenders 49. Four cards are left: ♥9, the last trump in the game, and ♠A ♠9 ♠7. The right player leads ♣7. Of the clubs only ♣9 and ♣8 are still out.',
    question: 'You are second to play. Which card?',
    options: [
      {
        pick: 'S7',
        verdict: 'best',
        why: 'No club that is left is worth a point, so this trick will most likely stay empty. You get rid of ♠7, which would have cost you a ten or a king later, and you keep ♥9 to get in again.',
      },
      {
        pick: 'S9',
        verdict: 'fine',
        why: 'Just as good. Both small spades have to go, and the order does not matter.',
      },
      {
        pick: 'H9',
        verdict: 'bad',
        why: 'You win zero points and spend your last trump. Now you have to open spades yourself from ♠A ♠9 ♠7, and two of the three get lost. You end at 55.',
      },
    ],
    otherwise: '♠A wins a trick of its own later. It is far too good for a trick without points.',
    think: [
      'What is this trick worth? ♣7 now, most likely ♣8 or ♣9 to come, and one card from me. As good as nothing.',
      'Which cards hurt me? ♠9 and ♠7. If they lose a trick with ♠10 and ♠K in it, I am finished.',
      'The defenders have 49 and need eleven more. As long as I give them only empty tricks, they do not get there.',
    ],
    takeaway: 'Keep the last trump and pay with your losers. An empty trick costs nothing.',
    after: 'S7 C9; DQ C8 S9; SQ S10 SA; H9 S8 SK',
  },
  {
    id: 'two-jacks',
    level: 'kreuz',
    title: 'Two jacks, two tricks',
    titleDe: 'Zwei Buben, zwei Stiche',
    kind: 'play',
    dealer: 2,
    hands: [
      'CJ C10 CQ C7 SK HQ H7 DJ DA D9',
      'C8 SA SQ HJ HA H10 H9 DK D8 D7',
      'CA CK C9 SJ S9 S8 S7 HK D10 DQ',
    ],
    skat: 'S10 H8',
    before:
      'bid 18; hold; pass; pass; pickup; declare C S10 SK; H7 H10 HK; C8 CK C10; H8 HA D10; H9 S8 HQ; DA D7 DQ; D9 DK S7; SQ S9 CQ; C7 HJ CA; D8 C9',
    situation:
      'You play clubs and have 51 points. Your last two cards are ♣J and ♦J. The left player led ♦8, the right player trumped it with ♣9, and now it is your turn. ♠J is the only other trump still out.',
    question: 'You play last. Which jack?',
    options: [
      {
        pick: 'DJ',
        verdict: 'best',
        why: 'It beats ♣9, and that is all it has to do. ♣J then wins the last trick, whatever is in it. Here it is ♠A and ♠J, fifteen points with your own jack, and you finish with 68.',
      },
      {
        pick: 'CJ',
        verdict: 'bad',
        why: 'It wins the same two points. But then ♦J has to lead the last trick, and ♠J beats it. You stay at 53, eight points short.',
      },
    ],
    think: [
      'This trick is nearly empty, and either jack wins it.',
      'What is still out? ♠J. It beats ♦J and loses to ♣J.',
      'So the small one does the work now, and the old man waits for the last trick.',
    ],
    say: 'enten-fett',
    takeaway: 'Win with the lowest card that is good enough, and keep ♣J for the end.',
    after: 'DJ; CJ SA SJ',
  },
  {
    id: 'who-opens-spades',
    level: 'kreuz',
    title: 'Four cards, no trumps',
    titleDe: 'Vier Karten, kein Trumpf',
    kind: 'play',
    dealer: 2,
    hands: [
      'CJ DJ D10 DK D9 SA SQ HA CK HQ',
      'CA C10 SJ S10 S7 H10 H8 DA D8 D7',
      'C9 C8 C7 SK S9 HJ HK H9 H7 DQ',
    ],
    skat: 'S8 CQ',
    before:
      'bid 18; hold; pass; pass; pickup; declare D CK CQ; DJ SJ DQ; CA C7 D10; HA H8 H7; CJ D7 HJ; D9 DA HK; D8 C8 DK',
    situation:
      'You play diamonds. The left player has just led ♦8 to take away your last trump. Now all trumps are gone, and the lead is yours. You have 47 points and hold ♠A ♠Q ♠8 and ♥Q. Spades have not been led yet: ♠10 ♠K ♠9 ♠7 are out. So is ♥10.',
    question: 'What do you lead?',
    options: [
      {
        pick: 'HQ',
        verdict: 'best',
        why: 'You give this trick away on purpose. Now the defenders have to lead, and sooner or later they must open spades. Then you play after them, and ♠A can wait for ♠10.',
      },
      {
        pick: 'SA',
        verdict: 'bad',
        why: 'Eleven points and a small card or two. After that ♠Q and ♠8 are helpless against ♠10 and ♠K. In this deal you stop at 58.',
      },
      {
        pick: 'S8',
        verdict: 'bad',
        why: 'You open the suit yourself and play first in it. The defenders win cheaply behind you, and your ace catches nothing.',
      },
    ],
    otherwise:
      'Leave the spades alone. Whoever has to lead them first loses by it, so let that be somebody else.',
    think: [
      'I need fourteen more. ♠A alone is not enough, it has to catch something: ♠10 or ♠K.',
      'If I lead spades, they choose what to put under my ace. If they lead spades, I choose.',
      'So I need a way to hand over the lead. ♥Q loses to ♥10 and costs little.',
    ],
    takeaway:
      'Do not open a suit in which you wait for the ten. Give up a trick elsewhere and make them open it.',
    after: 'HQ H10 H9; C10 C9 S8; S7 SK SQ; S9 SA S10',
  },
  {
    id: 'ten-from-the-middle',
    level: 'kreuz',
    title: 'An ace, and one more to play',
    titleDe: 'Ein Ass, und einer kommt noch',
    kind: 'play',
    dealer: 1,
    hands: [
      'CJ SJ S10 S8 S7 HA H8 DA C8 D8',
      'HJ DJ SA SK CK H9 H7 D10 D9 D7',
      'CA C10 CQ C9 SQ S9 H10 HQ DK DQ',
    ],
    skat: 'HK C7',
    before: 'bid 18; pass; pass; pickup; declare S C8 C7; CA',
    situation:
      'You are middlehand and play spades with ♣J ♠J ♠10 ♠8 ♠7. Your clubs are in the skat. The player on your right opens with ♣A, and after you the left player still has a card to play. ♥J ♦J ♠A ♠K ♠Q ♠9 are out.',
    question: 'What do you play?',
    options: [
      {
        pick: 'S10',
        verdict: 'best',
        why: 'As a rule a ten has no business in the middle. But this is the first round of clubs, and the left player almost certainly has one and must follow. Now ♠10 is safe. Later ♠A and two jacks would be after it.',
      },
      {
        pick: 'S7',
        verdict: 'fine',
        why: 'It wins the trick as well. But ♠10 stays in your hand, and three trumps are waiting for it. You will not often get a better chance to bring it home.',
      },
      {
        pick: 'CJ',
        verdict: 'bad',
        why: 'Safe against everything and far too much. You spend your best trump on a danger that is hardly there, and you will miss it when you draw trumps.',
      },
      {
        pick: 'D8',
        verdict: 'bad',
        why: 'Throwing a loser is for empty tricks. Here eleven points are on the table, and you can have them.',
      },
    ],
    otherwise:
      'Eleven points are on the table and you have no clubs. Trump it, and think about which trump.',
    think: [
      'I want this trick. The question is only what the left player can do after me.',
      'Clubs: two are in my skat, one is on the table, four are out. The chance that the left player has none of them is about 3 percent.',
      'If the left player has to follow, any trump wins. Then it should be the one that needs help: ♠10.',
    ],
    takeaway:
      'In the first round of a suit the last player nearly always has to follow. Then even a trump ten is safe in the middle.',
    after:
      'S10 CK; CJ DJ S9; S7 SK SQ; D7 DQ D8; DK DA D9; HA H7 HQ; SJ HJ C9; S8 SA CQ; D10 C10 H8; H9 H10 HK',
  },
]
