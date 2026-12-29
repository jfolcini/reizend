import type { Scenario } from '../scenario.ts'

export const KONTRA_SCENARIOS: Scenario[] = [
  {
    id: 'a-ten-from-your-partner',
    level: 'kontra',
    title: 'A ten from your partner',
    titleDe: 'Eine Zehn vom Partner',
    kind: 'play',
    dealer: 0,
    hands: [
      'HJ SA S7 C10 CK C9 HK H9 H8 H7',
      'CJ DJ SQ S9 S8 CA C7 H10 HQ DA',
      'SJ S10 CQ C8 HA D10 DK DQ D8 D7',
    ],
    skat: 'SK D9',
    before:
      'bid 18; hold; pass; pass; pickup; declare S H10 HQ; CJ SJ S7; S8 S10 SA; H8 C7 HA; C8 CK CA; DJ DK HJ; H9 S9 D7; D9 D10',
    situation:
      'The declarer on your left plays spades. You and your partner have 40 points. The declarer has led ♦9, your partner has put ♦10 on it, and you play last. You have no diamonds and no trumps left.',
    question: 'Which card goes on the trick?',
    options: [
      {
        pick: 'C10',
        verdict: 'best',
        why: 'The trick is safe, because the declarer has already played. 40 so far, ten on the table and ten from you make 60. With 60 for the defenders the declarer has lost.',
      },
      {
        pick: 'HK',
        verdict: 'bad',
        why: 'Right idea, wrong amount. Four points take you to 54, and there you stay: the declarer’s last three cards are ♠K ♠Q ♦A, and all of them win.',
      },
      {
        pick: 'C9',
        verdict: 'bad',
        why: 'You are saving ♣10 for later, but there is no later. The declarer wins the last three tricks, and your ten falls into one of them.',
      },
    ],
    otherwise:
      'The trick belongs to you two. This is the moment for points, and only ♣10 is enough.',
    think: [
      'Who is winning? My partner, with ♦10. The declarer has played and I am last, so nothing can happen to this trick.',
      'What do we have? 21 from the trick with ♠A and ♠10, 11 from ♥A, 8 from the one with ♥J. That is 40.',
      'With the ten on the table it is 50. Ten are missing, and I hold a ten.',
    ],
    say: 'gut-schmiert',
    takeaway: 'On a safe trick, first count what is missing to 60. Then choose the card.',
    after: 'C10; CQ C9 SQ; DA D8 H7; SK DQ HK',
  },
  {
    id: 'your-partner-plays-next',
    level: 'kontra',
    title: 'The declarer plays last',
    titleDe: 'Der Alleinspieler kommt zuletzt',
    kind: 'play',
    dealer: 2,
    hands: [
      'H10 H9 H7 CA CQ C9 C8 C7 SK D8',
      'HJ DJ HK S10 SQ S9 DA DQ D9 D7',
      'CJ SJ HA SA S8 S7 D10 DK C10 CK',
    ],
    skat: 'H8 HQ',
    before: 'pass; bid 18; pass; pickup; declare H C10 CK',
    situation:
      'The declarer on your right plays hearts. You lead, your partner plays next, and the declarer comes last. You hold ♥10 ♥9 ♥7, five clubs with the ace, and two single cards: ♠K and ♦8.',
    question: 'What do you lead to the first trick?',
    options: [
      {
        pick: 'D8',
        verdict: 'best',
        why: 'Your partner may well have something in diamonds, and from the second round on you have none. Here ♦A wins, your partner leads diamonds again, and ♥10 trumps ♦10: 38 points in two tricks.',
      },
      {
        pick: 'SK',
        verdict: 'fine',
        why: 'Also a single card, so the idea is the same. But four points are gone if the declarer has ♠A behind it. Here that is so, and the declarer ends with 66. ♦8 is the cheaper try.',
      },
      {
        pick: 'C7',
        verdict: 'bad',
        why: 'A long suit is right when the declarer has to play next. Here the declarer comes last, sees both cards and then trumps or throws a loser away, whichever is cheaper. In this deal that brings the declarer 66 points.',
      },
      {
        pick: 'CA',
        verdict: 'bad',
        why: 'You hold five of the seven clubs, so it is quite likely that the declarer has none. Here ♣10 and ♣K went into the skat, a small trump is enough for your ace, and the declarer ends with 70.',
      },
    ],
    otherwise:
      'A trump does the declarer’s work, and a club lets the last player decide in peace. Look at your two single cards.',
    think: [
      'Who plays next? My partner. The declarer has the last word.',
      'So I want a suit in which my partner can win and I am soon out. I have three trumps to use then.',
      'There are two such suits. ♠K is worth four points if it goes wrong, ♦8 is worth nothing.',
    ],
    say: 'freunde-kurz',
    takeaway: 'The declarer plays last: lead your short suit, best of all a single card.',
    after:
      'D8 DA DK; DQ D10 H10; SK S9 SA; CJ H9 HJ; SJ H7 HK; S8 CQ S10; SQ S7 CA; D9 H8 C9; HQ C8 DJ; D7 HA C7',
  },
  {
    id: 'the-declarer-plays-next',
    level: 'kontra',
    title: 'The declarer plays next',
    titleDe: 'Der Alleinspieler kommt als Nächster',
    kind: 'play',
    dealer: 2,
    hands: [
      'DJ C8 HK HQ H9 H8 S10 S7 D10 D7',
      'CJ HJ CK C7 SA HA H10 H7 SK D8',
      'SJ CA C10 CQ S9 S8 DA DK DQ D9',
    ],
    skat: 'SQ C9',
    before: 'bid 18; pass; pass; pickup; declare C SK D8',
    situation:
      'The declarer on your left plays clubs and sits between you and your partner. You hold two trumps, ♦J and ♣8, four hearts from the king down, and twice a ten with its seven: ♠10 ♠7 and ♦10 ♦7.',
    question: 'What do you lead to the first trick?',
    options: [
      {
        pick: 'H8',
        verdict: 'best',
        why: 'The long suit, and a small one. The declarer has to choose before your partner does. Here the declarer plays ♥A, and your partner, who has no hearts, trumps it with ♣A: 22 points in the first trick.',
      },
      {
        pick: 'HK',
        verdict: 'fine',
        why: 'The same suit and nearly the same result. It costs four points when the declarer has ♥A and your partner has to follow.',
      },
      {
        pick: 'HQ',
        verdict: 'fine',
        why: 'The right suit, and here the same result. But it costs three points when ♥A or ♥10 takes it, and most players do not lead a queen into the declarer. A small card asks the same question for nothing.',
      },
      {
        pick: 'S7',
        verdict: 'bad',
        why: 'Now ♠10 is alone, and the declarer plays right after you. The next spade can catch it. In this deal the declarer comes to 63.',
      },
      {
        pick: 'D7',
        verdict: 'bad',
        why: 'The same mistake in the other suit: ♦10 is alone afterwards. In this deal you would get away with it, because your partner has ♦A and the declarer has no diamonds. But you cannot see that.',
      },
    ],
    otherwise:
      'Hearts are the right suit, and a small one is enough. A ten loses to its ace, and trumps are the declarer’s business.',
    think: [
      'The declarer plays next and has to decide without knowing what my partner has.',
      'Where is that hardest? In my long suit. I have four hearts, so only three are left for the others and the skat.',
      'The other two suits are ten and seven. If I lead the seven, the ten stands there alone.',
      'So hearts, and the smallest one is enough to ask the question.',
    ],
    say: 'kurzer-weg',
    takeaway: 'The declarer plays next: lead your long suit, and not the small card beside a ten.',
    after:
      'H8 HA CA; DA D7 C7; CJ CQ C8; C9 C10 DJ; HK H7 DK; HQ H10 SJ; D9 D10 HJ; SA S8 S7; CK S9 H9; SQ DQ S10',
  },
  {
    id: 'the-queen-of-diamonds',
    level: 'kontra',
    title: 'The declarer leads a queen',
    titleDe: 'Der Alleinspieler spielt eine Dame aus',
    kind: 'play',
    dealer: 2,
    hands: [
      'SJ C9 S10 SQ HQ H9 D10 DK D9 D8',
      'CA CK CQ SA SK S9 HA HK H8 D7',
      'CJ HJ DJ C10 C8 C7 H10 H7 DA DQ',
    ],
    skat: 'S8 S7',
    before:
      'pass; bid 18; pass; pickup; declare C H10 H7; HQ HK C10; S7 SQ SA; SK S8 S10; DK D7 DA; CJ C9 CQ; DQ',
    situation:
      'Clubs are trumps. The declarer on your right leads ♦Q, you play second, your partner last. ♦A and ♦K are gone. Your side has 28 points.',
    question: 'Which of your three diamonds do you play?',
    options: [
      {
        pick: 'D10',
        verdict: 'best',
        why: 'With ♦A and ♦K gone, the ten is the highest diamond. The declarer has already played, so the trick is yours, and your partner can put a full on it. Here it is ♥A: 24 points.',
      },
      {
        pick: 'D9',
        verdict: 'bad',
        why: 'Now your partner has to do it, with a big trump or not at all. And ♦10 stays in your hand until the declarer trumps it. In this deal that turns 55 points for the declarer into 72.',
      },
    ],
    otherwise:
      'A small diamond wins nothing and saves nothing. The ten will not find a better trick.',
    think: [
      'Which diamonds are higher than ♦10? Only the ace, and it is gone.',
      'The declarer’s card is on the table. Only my partner plays after me, so nobody will hurt my ten.',
      'If I take the trick, my partner can add something big. If I do not, my partner has to spend a trump on it.',
    ],
    say: 'zweiter-mann',
    takeaway: 'The declarer leads a card you can beat: beat it, and your partner can smear.',
    after: 'D10 HA; H9 H8 C8; C7 SJ CA; D9 S9 HJ; DJ D8 CK',
  },
  {
    id: 'your-first-trick',
    level: 'kontra',
    title: 'The first trick for your side',
    titleDe: 'Der erste Stich für euch',
    kind: 'play',
    dealer: 2,
    hands: [
      'CA CK CQ C7 S10 SK SQ S9 DA D9',
      'SJ HJ H10 HQ H9 H8 SA D10 DK D7',
      'CJ DJ HA HK H7 C10 C9 S8 S7 D8',
    ],
    skat: 'C8 DQ',
    before: 'bid 18; pass; pass; pickup; declare H C8 D10; CA H8 C9; SA S7 S9; SJ CJ',
    situation:
      'Hearts are trumps. The declarer on your left trumped your ♣A and cashed ♠A, so your side has nothing yet. Now ♠J was led, your partner has taken it with ♣J, and you play last. You have no trumps. You hold ♣K ♣Q ♣7, ♠10 ♠K ♠Q and ♦A ♦9.',
    question: 'What do you put on it?',
    options: [
      {
        pick: 'S10',
        verdict: 'best',
        why: 'The trick is safe, and ten points go home with it. The declarer cashed ♠A at once and may well have no more spades. Later your ten would be trumped.',
      },
      {
        pick: 'CK',
        verdict: 'fine',
        why: 'Points are right, and the clubs have no future either. But that is four points, and you could have given ten.',
      },
      {
        pick: 'SK',
        verdict: 'fine',
        why: 'The right suit, the wrong card. The ten beside it is worth six points more, and it is the one in danger.',
      },
      {
        pick: 'CQ',
        verdict: 'fine',
        why: 'Three points are better than none. But this trick can carry your ten home, and the next one perhaps not.',
      },
      {
        pick: 'SQ',
        verdict: 'fine',
        why: 'Three points, and ♠10 stays in your hand, where the declarer will probably trump it later.',
      },
      {
        pick: 'DA',
        verdict: 'bad',
        why: 'One point more than the ten, and one trick less. Nobody has played a diamond yet, so your ace should win a trick by itself. Without it the declarer gets to 66 in this deal.',
      },
      {
        pick: 'C7',
        verdict: 'bad',
        why: 'An empty card on a trick that is yours. Your side has no points at all, and safe tricks are rare.',
      },
    ],
    otherwise:
      'The trick is safe, so smear. ♠10 is the most you can give without losing a trick for it.',
    think: [
      'My partner has the trick, and nobody plays after me. So points.',
      'I have two fulls, ♠10 and ♦A. Which one is in danger at home?',
      'The declarer cashed ♠A and then stopped. Only ♠8 is still out. So the next spade gets trumped, or the one after it.',
      'Diamonds have not been touched. There ♦A should win as soon as they are led. So it stays, and the ten goes.',
    ],
    takeaway:
      'First smear the full that would be lost at home. An ace that will win a trick by itself stays there.',
    after: 'S10; S8 SQ HQ; D7 D8 D9; SK DQ C10; CK DK HK; H7 C7 H10; H9 HA DA; DJ CQ HJ',
  },
  {
    id: 'the-seven-of-spades',
    level: 'kontra',
    title: 'The declarer leads a seven',
    titleDe: 'Der Alleinspieler spielt eine Sieben aus',
    kind: 'play',
    dealer: 0,
    hands: [
      'SJ HJ DJ CQ S9 HA H10 D10 DK D9',
      'CA S10 SQ S8 HQ H9 H8 DA D8 D7',
      'CJ C10 CK C9 C8 C7 SA SK S7 HK',
    ],
    skat: 'H7 DQ',
    before:
      'bid 18; pass; bid 20; hold; bid 22; hold; bid 23; hold; bid 24; hold; pass; pickup; declare C HK DQ; DA C7 D9; CJ CQ CA; SA S9 S8; S7',
    situation:
      'Clubs are trumps. The declarer on your right has 38 points in tricks, your side has none. After ♠A comes ♠7. You have no more spades, and your partner plays last. You hold ♠J ♥J ♦J, ♥A ♥10 and ♦10 ♦K.',
    question: 'What do you do?',
    options: [
      {
        pick: 'HA',
        verdict: 'best',
        why: 'Your partner can probably win this trick, so put your points on it. Whoever plays the seven after the ace will hardly have ♠10. Your jacks are the three highest trumps now, and they win their tricks later, when there is more in them.',
      },
      {
        pick: 'H10',
        verdict: 'fine',
        why: 'The same idea. From ace and ten the ace goes first: one point more, and the ten is then the highest heart.',
      },
      {
        pick: 'D10',
        verdict: 'fine',
        why: 'Just as good. The declarer trumped the first diamond, so this ten would hardly have won a trick later. ♥A is one point more, and ♥10 takes its place.',
      },
      {
        pick: 'DK',
        verdict: 'fine',
        why: 'You leave the trick to your partner, that is the main thing. But there was room for a full.',
      },
      {
        pick: 'DJ',
        verdict: 'bad',
        why: 'You can win a trick with this jack at any time, and that is why you need not do it now. Your partner would have won this one without help. You pay a top trump for it, and the declarer ends with 79 points.',
      },
    ],
    otherwise:
      'Every jack of yours is too much for this trick. Your partner can win it without help.',
    think: [
      'What is in this trick? Nothing so far. Do I want to pay a jack for that?',
      '♣J is gone. ♠J ♥J ♦J are the three highest trumps now, three tricks whenever I want them.',
      'Who can win this one? With ♠10 in hand the declarer would have led it after the ace. So it is probably with my partner.',
      'I leave the trick alone and put a full on it. From ace and ten the ace goes first.',
    ],
    takeaway: 'Do not trump a trick your partner can win. High trumps do not run away.',
    after: 'HA SQ; S10 SK D10; H9 H7 H10; SJ HQ C9; HJ H8 C8; DJ D8 CK; DK D7 C10',
  },
  {
    id: 'fifty-one-points',
    level: 'kontra',
    title: 'Fifty-one points and another ten',
    titleDe: 'Einundfünfzig Augen und noch eine Zehn',
    kind: 'play',
    dealer: 2,
    hands: [
      'CA C9 SK S9 S7 H9 H7 DA D10 DQ',
      'CJ HJ DJ CQ S10 SQ HK DK D9 D7',
      'SJ C10 CK C7 S8 HA H10 HQ H8 D8',
    ],
    skat: 'C8 SA',
    before:
      'bid 18; pass; bid 20; hold; pass; pickup; declare C SQ HK; DA D7 D8; S7 S10 S8; CJ C7 C9; DJ SJ CA; HA H7 CQ; HJ CK H9; SA C10 SK; H10',
    situation:
      'Clubs are trumps, and your side has 51 points. Your partner on the right leads ♥10. The declarer on your left plays after you, has no hearts, and may still hold ♣8, the last trump. You hold ♠9 ♦10 ♦Q.',
    question: 'What do you put on the ten?',
    options: [
      {
        pick: 'S9',
        verdict: 'best',
        why: 'If the ten holds, you have 61 without any help. If ♣8 takes it, whatever you add is lost. Here it does take it, and ♦10 wins the last trick for you.',
      },
      {
        pick: 'DQ',
        verdict: 'fine',
        why: 'Three points are not enough to spoil anything here. But they are not needed either, and there is no reason to offer them.',
      },
      {
        pick: 'D10',
        verdict: 'bad',
        why: 'It feels like the moment to smear, but the declarer has not played yet. Here ♣8 comes down on both tens, and the declarer has 69 instead of 49.',
      },
    ],
    think: [
      'We have 51, and with ♥10 it would be 61. We need 60.',
      'So if this trick is ours, the game is won, whatever I play.',
      'And if ♣8 takes it? Then I am glad to have kept ♦10, because 51 and ten are still enough.',
    ],
    takeaway:
      'Smear only when the trick is safe. If it would win the game by itself, keep your points for the other case.',
    after: 'S9 C8; D9 H8 DQ; D10 DK HQ',
  },
  {
    id: 'what-is-left-to-lead',
    level: 'kontra',
    title: 'What is left to lead',
    titleDe: 'Was du noch ausspielen kannst',
    kind: 'play',
    dealer: 2,
    hands: [
      'CJ HJ S10 SQ S8 C9 H8 DQ D9 D8',
      'DJ SA SK S7 C10 CQ HA H10 H7 DA',
      'SJ CA CK C8 C7 HK H9 D10 DK D7',
    ],
    skat: 'S9 HQ',
    before:
      'bid 18; pass; pass; pickup; declare S C10 CQ; D8 DA D7; DJ SJ S10; D10 D9 S7; HA H9 H8; H10 HK SQ',
    situation:
      'Spades are trumps, and the declarer on your left plays next. You have just trumped ♥10 and have the lead. Your side has 31 points. You hold ♣J ♥J ♠8, ♣9 and ♦Q. The ace and the ten are gone in hearts and in diamonds.',
    question: 'What do you lead?',
    options: [
      {
        pick: 'C9',
        verdict: 'best',
        why: 'Clubs are the only suit nobody has touched. If the declarer has one, it is probably a loser. If not, a trump or a heart has to go, and ♣J and ♥J are still waiting. In this deal the declarer ends with 59.',
      },
      {
        pick: 'CJ',
        verdict: 'fine',
        why: 'You hold the two highest trumps, and only three more are out. That works too. But the jacks win their tricks later just as well.',
      },
      {
        pick: 'DQ',
        verdict: 'bad',
        why: 'The declarer plays next and has to trump before your partner, so the idea is not bad. But this trump does not hurt: your partner still has ♦K and must follow, so nobody can go over it. The trump ace comes home with seven points on top, and the declarer gets to 63.',
      },
    ],
    otherwise:
      'That gives the declarer the lead without asking for anything. Clubs have not been played yet.',
    think: [
      'Diamonds: ♦A and ♦10 are gone, and the declarer has no more of them. But the declarer plays next and would have to trump before my partner does.',
      'Would that hurt? Only if my partner could trump higher. But ♦K is still out, and whoever holds it has to follow. If that is my partner, a big trump comes home for nothing.',
      'Clubs: nobody has played one. If the declarer has a club, it is probably a loser. If not, something useful has to go.',
      'My jacks do not run away. So ♣9.',
    ],
    say: 'ass-und-zehn',
    takeaway:
      'Leave a suit once ace and ten are gone and the declarer is out of it, unless the declarer plays next and a trump would hurt.',
    after: 'C9 H7 CA; C8 DQ SA; S9 CK CJ; HJ SK DK; S8 HQ C7',
  },
  {
    id: 'your-partner-leads-a-queen',
    level: 'kontra',
    title: 'Your partner leads a queen',
    titleDe: 'Dein Partner spielt eine Dame aus',
    kind: 'play',
    dealer: 1,
    hands: [
      'CJ SA CK C8 HA H10 H7 D10 DK D9',
      'SJ DJ SK SQ C9 C7 HQ H9 D8 D7',
      'HJ S10 S9 CA C10 CQ HK H8 DA DQ',
    ],
    skat: 'S8 S7',
    before:
      'pass; pass; bid 18; pickup; declare S HK H8; S8 SA SK; C8 C9 CA; S7 CJ SQ; CK C7 C10; S9 HA DJ; HQ DQ',
    situation:
      'Spades are trumps, and your side has 33 points. Your partner on the left leads ♥Q, the declarer throws ♦Q away, and you play last. You have two hearts, ♥10 and ♥7. ♥A is gone.',
    question: 'Ten or seven?',
    options: [
      {
        pick: 'H10',
        verdict: 'best',
        why: 'You beat your own partner, and you are right to. The declarer has no hearts and still has trumps, so the next heart will be trumped. In this trick your ten is safe: 16 points.',
      },
      {
        pick: 'H7',
        verdict: 'bad',
        why: 'Polite, and expensive. The trick is yours either way, but ♥10 will not get another one. In this deal the declarer ends with 67 instead of 57.',
      },
    ],
    think: [
      'My partner’s queen is winning. Normally I would leave it alone.',
      'But what becomes of ♥10? It is the highest heart now. Only, the declarer has none and will trump the next one.',
      'So this is the last trick in which my ten is safe. I bring it home here.',
    ],
    say: 'einen-mitnehmen',
    takeaway: 'Leave your partner’s trick alone, unless it is the last safe place for your ten.',
    after: 'H10; DK D7 DA; HJ D10 SJ; D8 S10 D9; CQ H7 H9',
  },
  {
    id: 'one-card-has-to-go',
    level: 'kontra',
    title: 'One card has to go',
    titleDe: 'Eine Karte muss weg',
    kind: 'play',
    dealer: 0,
    hands: [
      'DA CA CK CQ SA S7 HA HK HQ H7',
      'SJ HJ DJ DQ D9 D8 D7 C8 S8 H8',
      'CJ D10 DK C9 C7 SK SQ S9 H10 H9',
    ],
    skat: 'C10 S10',
    before: 'pass; pass; bid 18; pickup; declare D C10 C8; SJ CJ DA; C7 CA D7; HJ DK H7; DJ D10',
    situation:
      'Diamonds are trumps. The declarer on your left leads ♦J, and your partner has to put ♦10 under it. The trick is lost. You have no trumps, so you may throw any card. Earlier the declarer trumped your ♣A. You hold ♣K ♣Q, ♠A ♠7 and ♥A ♥K ♥Q. Your side has 15 points.',
    question: 'Which of your seven cards do you throw?',
    options: [
      {
        pick: 'CQ',
        verdict: 'best',
        why: 'Three points, and well spent. The declarer has no clubs, so your queen was never going to win anything. ♠7 stays beside the ace and goes on the first spade. Here ♠10 then falls under your ace in the second round.',
      },
      {
        pick: 'HQ',
        verdict: 'fine',
        why: 'Just as good here. ♥A and ♥K stay behind, and ♠A keeps its small companion.',
      },
      {
        pick: 'CK',
        verdict: 'fine',
        why: 'The right suit, one point more than necessary.',
      },
      {
        pick: 'HK',
        verdict: 'fine',
        why: 'It works as well, for one point more than a queen.',
      },
      {
        pick: 'S7',
        verdict: 'bad',
        why: 'It costs nothing now and the game later. Here the next small spade forces out your lone ace, and then nobody can stop ♠10. The declarer gets 69 points instead of 56.',
      },
      {
        pick: 'SA',
        verdict: 'bad',
        why: 'Eleven points on a trick the declarer has already won, and away goes the only card that beats ♠10.',
      },
      {
        pick: 'HA',
        verdict: 'bad',
        why: 'Eleven points for nothing. In this deal that alone is enough for the declarer: 63.',
      },
    ],
    think: [
      'The trick is lost, so I want to give as little as possible. ♠7 would be free.',
      'But what is still to come? Clubs are finished, the declarer trumps them. ♣K and ♣Q will not win anything any more.',
      '♠A wins one trick, no more. What matters is what falls into it. If ♠7 goes on the first spade, the ace is still there in case the declarer has ♠10.',
      'So ♠7 is worth more to me than three points.',
    ],
    takeaway:
      'Do not bare your ace while the ten is still out. The small card beside it lets you wait.',
    after: 'CQ; H8 H10 HA; HK D9 H9; S8 SK S7; SQ SA S10; HQ D8 S9; DQ C9 CK',
  },
  {
    id: 'a-nine-from-your-partner',
    level: 'kontra',
    title: 'A nine from your partner',
    titleDe: 'Eine Neun vom Partner',
    kind: 'play',
    dealer: 1,
    hands: [
      'CA C10 C7 S9 SQ HA H7 D10 DK D7',
      'CJ CK SA S10 SK S7 H10 HK H8 D9',
      'SJ HJ DJ C9 C8 HQ S8 H9 DA DQ',
    ],
    skat: 'CQ D8',
    before:
      'pass; bid 18; hold; bid 20; hold; bid 22; hold; pass; pickup; declare C HQ H9; SJ C7 CJ; SA S8 SQ; SK D8 S9; D9 DQ D10',
    situation:
      'Clubs are trumps, and your side already has 35 points. Your partner on the left led ♦9, the declarer on your right put ♦Q on it, and your ♦10 won. ♦8 was thrown away earlier. You hold ♦K ♦7, ♥A ♥7 and ♣A ♣10.',
    question: 'What do you lead now?',
    options: [
      {
        pick: 'DK',
        verdict: 'best',
        why: 'Only ♦A is still out, and with it in hand your partner would hardly have led the nine. So your partner trumps, and if the declarer has ♦A, it has to fall. Here it does: 19 points in one trick.',
      },
      {
        pick: 'D7',
        verdict: 'fine',
        why: 'The same plan with four points less in it. ♦K will not find a better trick than this one.',
      },
      {
        pick: 'HA',
        verdict: 'fine',
        why: 'It may well hold. But the declarer has put two cards away, and here they were hearts: ♥A is trumped, and your side wins nothing more. The diamond is the better bet, so play it first.',
      },
      {
        pick: 'CA',
        verdict: 'bad',
        why: '♥J and ♦J are still out, and both beat your ace. Do not draw trumps for the declarer. ♣A and ♣10 are worth more when somebody else leads.',
      },
    ],
    otherwise:
      'Diamonds are the suit in which your partner can trump and the declarer cannot. Go back to them.',
    think: [
      'Diamonds: ♦10 ♦Q ♦9 ♦8 are gone, ♦K and ♦7 are mine. Only ♦A is missing.',
      'Would my partner have led ♦9 with ♦A in hand? Hardly. So it was a single card, and the ace is with the declarer or in the skat.',
      'If I lead a diamond, my partner can trump, and the declarer has to follow if ♦A is there.',
      'Then ♦K should go along too. That trick is ours.',
    ],
    takeaway:
      'Look for the suit your partner can trump and the declarer has to follow. Go back to it at once.',
    after: 'DK CK DA; S10 DJ D7; HJ C10 S7; C9 CA H10; HA H8 CQ; C8 H7 HK',
  },
  {
    id: 'the-highest-trump',
    level: 'kontra',
    title: 'You hold the highest trump',
    titleDe: 'Du hast den höchsten Trumpf',
    kind: 'play',
    dealer: 0,
    hands: [
      'CJ HA H10 HQ CA C7 SK D10 DQ D8',
      'HJ H7 C10 CK CQ C9 S8 S7 DK D7',
      'SJ DJ HK H9 H8 C8 SA S10 SQ DA',
    ],
    skat: 'S9 D9',
    before:
      'bid 18; pass; bid 20; hold; pass; pickup; declare H C8 SQ; CK H9 C7; SA SK S8; DJ HQ HJ; D7 D9 D10; D8 DK DA; S10 H10 S7',
    situation:
      'Hearts are trumps. You have just trumped ♠10 of the declarer on your right. Now you lead, and the declarer plays last. Your side has 37 points. Your last four cards are ♣J and ♥A, the lone ♣A, and ♦Q, the last diamond in play. Four trumps are still out: ♠J ♥K ♥8 ♥7.',
    question: 'What do you lead?',
    options: [
      {
        pick: 'DQ',
        verdict: 'best',
        why: 'A declarer who plays last likes to see such a suit, so you normally leave it. But clubs would be no better, and a trump does the declarer’s work. So the cheaper card goes. It costs a trump, or the trick is yours, and ♣J and ♥A wait for the trumps to come to them. In this deal the declarer ends with 52.',
      },
      {
        pick: 'CA',
        verdict: 'fine',
        why: 'The same plan at a higher price. The declarer trumped the first club, so your eleven points are likely to go. Here you can afford it.',
      },
      {
        pick: 'CJ',
        verdict: 'bad',
        why: 'It wins two small trumps, and then ♥A is alone with ♠J still out. The declarer ends with 81. ♣J gets its trick in any case, and a better one if you wait.',
      },
      {
        pick: 'HA',
        verdict: 'bad',
        why: '♠J is higher. You give eleven points away and draw trumps for the wrong side: 71 for the declarer.',
      },
    ],
    think: [
      'The declarer plays last and has neither diamonds nor clubs. I would rather lead another suit, but besides those two I have only trumps.',
      'Five trumps have been played and I hold two, so four are out: ♠J ♥K ♥8 ♥7.',
      '♣J beats them all. ♥A loses only to ♠J.',
      'If I lead trumps, ♠J gets my ace. If the others lead, the declarer mostly plays before me, and I choose what to put on top.',
      'So I lead something cheap that nobody can follow: ♦Q.',
    ],
    takeaway:
      'Do not lead trumps for the declarer, not even the highest one. Let them come to you.',
    after: 'DQ CQ S9; CA C9 HK; H8 HA H7; CJ C10 SJ',
  },
  {
    id: 'twenty-one-points-missing',
    level: 'kontra',
    title: 'Twenty-one points are missing',
    titleDe: 'Einundzwanzig Augen fehlen',
    kind: 'play',
    dealer: 0,
    hands: [
      'SQ CA CQ C7 H10 HK HQ D10 DK D9',
      'SJ HJ DJ S10 S9 S7 C10 CK C8 H7',
      'CJ SA SK S8 C9 HA H9 H8 DA D8',
    ],
    skat: 'DQ D7',
    before:
      'bid 18; hold; bid 20; hold; bid 22; hold; pass; pass; pickup; declare S DQ D7; SJ CJ SQ; C9 CQ C10; HJ S8 C7; DJ SK D9; S9 SA D10; DA DK S10; C8 D8 CA',
    situation:
      'Spades are trumps, and your side has 39 points. Three cards are left. You lead and hold ♥10 ♥K ♥Q. The declarer plays next, then your partner. No heart has been played yet, and ♠7 is still out. (In trick two ♣A on your partner’s ♣9 would have been better than ♣Q, but that is past.)',
    question: 'Which heart do you lead?',
    options: [
      {
        pick: 'H10',
        verdict: 'best',
        why: 'Only one heart trick can still be yours, because the next one will be trumped. It has to bring 21, and only ace and ten together make 21. If your partner has ♥A, you end with exactly 60, and here you do.',
      },
      {
        pick: 'HK',
        verdict: 'bad',
        why: 'The careful card, and too small. King and ace make 15. That is 54, and then the declarer trumps.',
      },
      {
        pick: 'HQ',
        verdict: 'bad',
        why: 'You keep the ten for later, but later there is ♠7. Queen and ace make 14, and you end with 53.',
      },
    ],
    think: [
      'We have 39 and need 21 more. Three tricks are left.',
      'Who has ♠7? My partner gave ♠K away on a jack earlier. With the seven in hand that would have been the card to play. So I expect it with the declarer.',
      'Then hearts will go round once at best. What can one trick bring? King and ace 15, queen and ace 14, ten and ace 21.',
      'If the declarer has ♥A, we lose anyway. If my partner has it, only the ten is enough.',
    ],
    takeaway:
      'When one trick has to decide, lead the ten and hope for your partner’s ace. Germans call it *die scharfe Zehn*, the sharp ten.',
    after: 'H10 H7 HA; H9 HQ S7; CK H8 HK',
  },
]
