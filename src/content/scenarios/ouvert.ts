import type { Scenario } from '../scenario.ts'

export const OUVERT_SCENARIOS: Scenario[] = [
  {
    id: 'five-cards-and-the-lead',
    level: 'ouvert',
    title: 'Five cards and the lead',
    titleDe: 'Fünf Karten und das Ausspiel',
    kind: 'play',
    dealer: 1,
    hands: [
      'SJ DJ HK H9 SA S10 S9 D10 D8 D7',
      'HJ H10 C10 C9 C8 SQ S8 DK DQ D9',
      'CJ HA HQ H8 H7 CA CK C7 SK DA',
    ],
    skat: 'S7 CQ',
    before:
      'bid 18; hold; pass; pass; pickup; declare H SK S7; H8 H9 H10; S8 HQ S9; CJ HK HJ; H7 DJ C10; SJ DK HA',
    situation:
      'Hearts are trumps, the declarer sits on your right. You have just pulled ♥A with ♠J and lead again. The trumps so far: ♥8 ♥9 ♥10, ♥Q, ♣J ♥K ♥J, ♥7 ♦J, ♠J ♥A. Your side has 39 points. You hold ♠A ♠10 and ♦10 ♦8 ♦7.',
    question: 'What do you lead?',
    options: [
      {
        pick: 'SA',
        verdict: 'best',
        why: 'Count the trumps: that was number eleven. Nobody can trump any more, so ♠A and ♠10 are two certain tricks. 39 and 21 make 60, even if your partner has nothing to add.',
      },
      {
        pick: 'S10',
        verdict: 'fine',
        why: 'Also certain, since the ace is in your own hand. The ace first only makes it easier for your partner to pay in.',
      },
      {
        pick: 'D7',
        verdict: 'bad',
        why: 'You give the lead away, then clubs come, and you have none. ♠A and ♠10 are thrown on them instead of winning tricks. In this deal the declarer gets to 81.',
      },
      {
        pick: 'D10',
        verdict: 'bad',
        why: '♦A has not been seen. If the declarer has it, your ten is gone and the lead with it, and here that is the case.',
      },
    ],
    otherwise: 'That gives the lead away while you still have two certain tricks in your hand.',
    think: [
      'I count: three trumps, one, three, two, two. That makes eleven. None is left.',
      'From now on the highest card of the suit that is led wins, and nobody can interfere.',
      '♠A and ♠10 are the two highest spades. So I have two tricks, as long as I am the one who leads.',
      'We have 39. Those two bring 21, and that is 60. I take them now.',
    ],
    say: 'einen-mitnehmen',
    takeaway: 'When the eleventh trump has fallen, cash your highest cards at once.',
    after: 'SA SQ C7; S10 DQ CQ; D8 D9 DA; CK D7 C8; CA D10 C9',
  },
  {
    id: 'the-eleventh-trump',
    level: 'ouvert',
    title: 'The eleventh trump',
    titleDe: 'Der elfte Trumpf',
    kind: 'play',
    dealer: 1,
    hands: [
      'CJ HJ DJ D9 SA S10 S8 HQ H9 H8',
      'SJ DK C10 C9 C8 SK SQ S7 H10 H7',
      'DA D10 DQ D8 D7 CA CK C7 HA HK',
    ],
    skat: 'CQ S9',
    before:
      'bid 18; hold; bid 20; hold; bid 22; hold; pass; pass; pickup; declare D S9 HK; D7 D9 DK; C8 CQ H8; DQ DJ SJ; S7 D10 S8; D8 HJ C10',
    situation:
      'Diamonds are trumps, the declarer sits on your right. You have won ♦8 with ♥J, and your partner had no trump left and threw ♣10. Played so far: ♦7 ♦9 ♦K, ♦Q ♦J ♠J, ♦10 on a spade, ♦8 ♥J. You hold ♣J, ♠A ♠10 and ♥Q ♥9. Your side has 23 points.',
    question: 'What do you lead?',
    options: [
      {
        pick: 'CJ',
        verdict: 'best',
        why: 'Nine trumps are gone and you hold the tenth. The one that is missing is ♦A, and it is on your right. ♣J fetches it, and then ♠A and ♠10 are safe. The declarer ends with 42 in this deal.',
      },
      {
        pick: 'SA',
        verdict: 'bad',
        why: 'The declarer has already trumped a spade. ♦A takes your ace, and the game goes with it: 67.',
      },
      {
        pick: 'HQ',
        verdict: 'bad',
        why: 'You give the lead away. The declarer takes it with ♥A and plays clubs, you have none, and your spades are lost one after the other: 74 in this deal. ♣J was made for this moment.',
      },
    ],
    otherwise:
      'As long as ♦A is out, the declarer can trump one of your good cards. You hold the only card that beats it.',
    think: [
      'Eleven trumps. Nine have been played, and I have ♣J. That is ten.',
      'Which one is missing? I go through them: four jacks, ten, king, queen, nine, eight, seven. It is the ace.',
      'Where is it? My partner had no trump for ♦8, and nobody puts the ace of trumps into the skat. So the declarer has it.',
      'It is the last card that can hurt my spades. ♣J first, then the spades.',
    ],
    say: 'der-alte',
    takeaway:
      'Count to eleven. When one trump is missing, you can say which one it is, and usually who has it.',
    after: 'CJ H10 DA; S10 SK C7; SA SQ CK; H9 H7 HA; CA HQ C9',
  },
  {
    id: 'two-trumps-against-one',
    level: 'ouvert',
    title: 'Two trumps against one',
    titleDe: 'Zwei Trümpfe gegen einen',
    kind: 'play',
    dealer: 0,
    hands: [
      'CJ HJ DK DQ D9 CA SA SK H8 H7',
      'D10 D7 C10 CK C9 S9 S7 HA HK H9',
      'SJ DJ DA D8 CQ C7 SQ S8 H10 HQ',
    ],
    skat: 'C8 S10',
    before:
      'pass; bid 18; pass; pickup; declare D H8 H7; S7 SQ S10; CJ D7 D8; D9 D10 DA; S8 SK S9; HJ HK SJ; C7 CA C9',
    situation:
      'You play diamonds and have the lead. Four cards are left: ♦K ♦Q, ♣8 and ♠A, the last spade in play. The trumps so far: ♣J ♦7 ♦8, ♦9 ♦10 ♦A, ♥J ♠J. On ♥J the player on your left threw ♥K. You have 30 points, and there are none in the skat.',
    question: 'What do you lead?',
    options: [
      {
        pick: 'DQ',
        verdict: 'best',
        why: 'The only trump against you is ♦J. It wins one trick whatever you do, so give it your cheaper card. After that ♦K is the last trump, and ♠A comes home behind it. In this deal you end with 62.',
      },
      {
        pick: 'DK',
        verdict: 'bad',
        why: 'The right plan, but it costs one point more for the same job. Here you end with 61, which is just enough. In many other deals it is not.',
      },
      {
        pick: 'SA',
        verdict: 'bad',
        why: 'Nobody has to follow, so ♦J takes your ace at once. Here the left player adds ♥A to it, and you end with 54.',
      },
      {
        pick: 'C8',
        verdict: 'bad',
        why: 'You lose this card in any case, but not now: ♦J is still out. They lead a heart, one of your two trumps is gone, and in the end ♦J catches ♠A. In this deal you end with 54.',
      },
    ],
    think: [
      'Eight trumps have been played, and I hold two. The eleventh is ♦J, and it beats both of mine.',
      'Where is it? The left player threw ♥K on my ♥J. So it is on the right.',
      'I cannot catch it. But I have two trumps, so I can afford to lose one, and then mine is the last.',
      'King or queen, the job is the same. I have 30 and need 31 more, so every point counts. The queen.',
    ],
    say: 'trumpf-seele',
    takeaway:
      'One higher trump is out and you have two: drive it out with the small one and keep the last trump for yourself.',
    after: 'DQ C10 DJ; H10 DK H9; SA CK HQ; C8 HA CQ',
  },
  {
    id: 'one-trump-against-one',
    level: 'ouvert',
    title: 'One trump against one',
    titleDe: 'Trumpf gegen Trumpf',
    kind: 'play',
    dealer: 2,
    hands: [
      'DJ HA H10 H9 H8 C10 CQ C9 D10 D8',
      'CJ HK HQ C8 SA SK S8 DK DQ D7',
      'SJ HJ CA C7 S10 SQ S9 S7 DA D9',
    ],
    skat: 'H7 CK',
    before:
      'pass; bid 18; hold; bid 20; hold; bid 22; hold; pass; pickup; declare H D10 D8; H7 HQ HJ; DA H8 D7; CK C8 CA; S7 H9 S8; DJ HK SJ; S9 HA SK',
    situation:
      'You play hearts and have the lead. Four cards are left: ♥10, your last trump, and ♣10 ♣Q ♣9. The trumps so far: ♥7 ♥Q ♥J, ♥8, ♥9, ♦J ♥K ♠J, ♥A. In clubs ♣A ♣K ♣8 are gone. You have 36 points with the skat.',
    question: 'What do you lead?',
    options: [
      {
        pick: 'C9',
        verdict: 'best',
        why: 'Only ♣7 is still out, so all three of your clubs are winners. ♣J can trump one of them, and only one. Then ♥10 is the last trump and takes the end of the deal: 70 points.',
      },
      {
        pick: 'C10',
        verdict: 'fine',
        why: 'Any club is right. If ♣J comes down at once, it costs ten points instead of none, but you can afford that here.',
      },
      {
        pick: 'CQ',
        verdict: 'fine',
        why: 'Also right: ♥10 stays at home, and that is what counts. The nine is only the cheapest one to lose.',
      },
      {
        pick: 'H10',
        verdict: 'bad',
        why: 'This is the card ♣J has been waiting for. It takes the ten and your last trump, and then they play what you do not have. You stay at 36.',
      },
    ],
    think: [
      'Nine trumps have fallen, and I hold ♥10. The one that is missing is ♣J, and it beats mine.',
      'Clubs: ♣A ♣K ♣8 are gone, three are mine, so only ♣7 is out. All three of mine win.',
      'With a single trump I cannot fetch ♣J. So it has to come to me: I play clubs until it trumps one.',
      'After that ♥10 is the only trump left, and nobody can stop it.',
    ],
    takeaway:
      'One trump each, and theirs is higher: do not touch it. Play your good side cards and let it come out.',
    after: 'C9 DQ C7; CQ DK D9; C10 CJ S10; SA SQ H10',
  },
  {
    id: 'your-partner-trumps-an-ace',
    level: 'ouvert',
    title: 'Your partner trumps an ace',
    titleDe: 'Dein Partner sticht ein Ass',
    kind: 'play',
    dealer: 2,
    hands: [
      'CJ SA S10 S8 H10 HQ H9 D10 DQ D7',
      'SJ HJ CA CK C7 SK S9 S7 DA DK',
      'C10 CQ C9 C8 SQ HA HK H8 H7 D8',
    ],
    skat: 'DJ D9',
    before:
      'bid 18; hold; bid 20; hold; bid 22; hold; bid 23; pass; pass; pickup; declare C SK S9; SA S7 SQ; HQ C7 H7; SJ C9 CJ; S10 CA D8; HJ C8 S8; DA CQ',
    situation:
      'Clubs are trumps. The declarer on your left leads ♦A, your partner trumps it with ♣Q, and you play last. You have to follow and hold ♦10 ♦Q ♦7. Your side had 18 points before this trick.',
    question: 'Which diamond do you give?',
    options: [
      {
        pick: 'DQ',
        verdict: 'best',
        why: 'Three points on a safe trick, and ♦10 stays at home. With the ace gone it is the highest diamond, and the declarer still has to follow, so it will win a trick of its own. In this deal the declarer ends with 50.',
      },
      {
        pick: 'D7',
        verdict: 'fine',
        why: 'The ten stays at home, that is what matters. But the trick is safe, so the queen’s three points may go along.',
      },
      {
        pick: 'D10',
        verdict: 'bad',
        why: 'It looks like the moment for a full. But the reason to hurry a ten into safety is its ace, and the ace lies on the table. You give away a winner, and the declarer’s ♦K gets the next round: 64.',
      },
    ],
    think: [
      'The trick is ours, and I play last. The first idea is the ten.',
      'But why do I smear tens? Because the ace could catch them later. ♦A has just been trumped.',
      'So ♦10 is now the highest diamond. Where are ♠K and ♠9? The declarer trumped my ♠10, and my partner threw ♦8 on it. Nobody has a spade, so those two are the skat.',
      'Then ♦K and ♦9 are both on the left, for certain. The next diamond is mine. The queen goes, the ten stays.',
    ],
    takeaway:
      'A ten whose ace is out belongs on your partner’s trick. A ten whose ace is gone is a winner as long as the declarer still has the suit: keep it.',
    after: 'DQ; H8 H9 CK; D9 HA D10; D7 DK C10; HK H10 DJ',
  },
  {
    id: 'king-or-ace',
    level: 'ouvert',
    title: 'King or ace',
    titleDe: 'König oder Ass',
    kind: 'play',
    dealer: 2,
    hands: [
      'DJ DA DQ D8 D7 CA CK C9 S7 H8',
      'SJ D9 SA S10 SK SQ S9 S8 H10 H7',
      'CJ D10 DK C10 CQ C8 C7 HA HK HQ',
    ],
    skat: 'HJ H9',
    before:
      'bid 18; hold; bid 20; hold; bid 22; hold; pass; bid 23; hold; bid 24; hold; pass; pickup; declare D S7 H8; HJ D9 CJ; C7 C9 H7; H9 H10 HA; C8',
    situation:
      'You play diamonds. The player on your right leads ♣8, you play second. Clubs were led once before: ♣7 from the right, ♣9 from you, and the player on your left threw ♥7. You hold ♣A and ♣K. ♣10 and ♣Q have not been seen.',
    question: 'Which one do you play?',
    options: [
      {
        pick: 'CK',
        verdict: 'best',
        why: 'Only ♣10 could beat the king in clubs, and it has to be on your right, where a card is already on the table. So the king wins exactly as often as the ace. If it gets trumped, you lose four points and not eleven. If not, ♣A is still there to catch ♣10.',
      },
      {
        pick: 'CA',
        verdict: 'bad',
        why: 'It feels safer, but against a trump the ace is no better than the king. Here ♠J takes it, and eleven points are gone. You end with 58 in this deal.',
      },
    ],
    think: [
      'The left player had no club last time. So ♣10 and ♣Q are both on my right.',
      'From there ♣8 has just been played. ♣10 cannot come any more in this trick.',
      'After me only the player without clubs is left. Whether they can trump does not depend on my card, and an ace would only tempt them.',
      'If they do, I want to lose as little as possible. If they do not, I still have the ace for ♣10. So the king.',
    ],
    takeaway:
      'Before you play an ace, ask who could still beat the king. If nobody can, the king does the same job and risks less.',
    after: 'CK S8; DJ SJ D10; SA HQ D7; DA S9 DK; DQ SQ CQ; D8 SK HK; CA S10 C10',
  },
  {
    id: 'the-missing-jack',
    level: 'ouvert',
    title: 'The jack nobody has seen',
    titleDe: 'Der Bube, den keiner gesehen hat',
    kind: 'choice',
    dealer: 1,
    hands: [
      'SJ H10 H7 S8 C10 CQ C9 DK D9 D7',
      'CJ H8 CK SA S10 SQ S9 S7 DA DQ',
      'HJ DJ HA HK HQ H9 CA C7 SK D10',
    ],
    skat: 'C8 D8',
    before: 'pass; bid 18; hold; bid 20; hold; bid 22; hold; pass; pickup; declare H SK D10; HJ',
    situation:
      'Hearts are trumps. The declarer on your right opens with ♥J, you play second, and your partner comes last. In the auction your partner went to 22 and gave up when 23 was next. You hold ♠J ♥10 ♥7 and only one spade, ♠8.',
    question: 'Where do you expect ♣J?',
    options: [
      {
        pick: 'With my partner',
        verdict: 'best',
        why: 'Twenty-two is spades with one or without one. “Without one” means that ♣J is missing and ♠J is there, and ♠J is in your hand. So it should be “with one”, and that one is ♣J. The trick is yours before your partner has played, and you can put ♥10 on it.',
      },
      {
        pick: 'With the declarer',
        verdict: 'bad',
        why: 'Then your partner would have spades without two, worth 33. Only a very careful player stops at 22 with that. And a declarer with ♣J beside ♥J would have opened with ♣J. Both hints point the other way.',
      },
      {
        pick: 'In the skat',
        verdict: 'bad',
        why: 'The declarer has picked up the skat and knows what was in it. Nobody puts ♣J back.',
      },
      {
        pick: 'There is no way to tell',
        verdict: 'bad',
        why: 'Not for certain. But the bid names a game, and your own cards say which version of it is left. That is enough to play by.',
      },
    ],
    think: [
      'Where did my partner stop? At 22. So the plan was spades, with one or without one.',
      'Without one would mean ♠J but not ♣J. I have ♠J myself, so that is out.',
      'Without two would be worth 33, and hardly anybody gives up at 22 with that.',
      'And the declarer led ♥J. With ♣J beside it, that one would have come first.',
      'So I expect ♣J with my partner, who then wins this trick. ♥10 would fall to ♥A sooner or later. Here it is safe.',
    ],
    takeaway: 'A bid names the game. The jacks in your own hand tell you which jacks go with it.',
    after:
      'H10 CJ; DA D8 DK; CK CA C9; DJ H7 H8; H9 SJ SA; C10 S10 C7; CQ SQ C8; S8 S9 HQ; HK D7 S7; HA D9 DQ',
  },
  {
    id: 'the-first-two-tricks',
    level: 'ouvert',
    title: 'What the first two tricks said',
    titleDe: 'Was die ersten zwei Stiche verraten',
    kind: 'play',
    dealer: 1,
    hands: [
      'CJ H10 H9 CA CQ C8 S8 DK DQ D7',
      'DJ HK H8 C10 SA S10 DA D10 D9 D8',
      'SJ HJ H7 CK C9 C7 SK SQ S9 S7',
    ],
    skat: 'HA HQ',
    before:
      'pass; bid 18; pass; pickup; declare H C10 D8; C7 CA HA; D10 H7 DK; SK S8 SA; DJ SJ H10; SQ H9 S10',
    situation:
      'Hearts are trumps, the declarer sits on your left. Trick one: your partner led ♣7, you played ♣A, the declarer trumped with ♥A. Trick two: the declarer led ♦10, and your partner trumped with ♥7. Now you have the lead with ♣J, ♣Q ♣8 and ♦Q ♦7. Your side has 41 points.',
    question: 'What do you lead?',
    options: [
      {
        pick: 'DQ',
        verdict: 'best',
        why: 'The declarer has no clubs, your partner has no diamonds and sits behind the declarer. So a diamond hurts. Only ♦A beats the queen, and if it comes, your partner can trump it.',
      },
      {
        pick: 'D7',
        verdict: 'bad',
        why: 'The right suit, but too small. Here ♦9 is enough to beat it, your partner’s last trump wins only two points, and ♦A stays where it is. The declarer ends with 71 instead of 57.',
      },
      {
        pick: 'CJ',
        verdict: 'bad',
        why: 'You pull trumps for the declarer, and here your partner’s last one, ♥J, falls with them. That was the card you needed against ♦A.',
      },
      {
        pick: 'CQ',
        verdict: 'bad',
        why: 'The declarer trumped the first club and will be glad to trump the second. You learned that in trick one.',
      },
    ],
    otherwise: 'The declarer trumped the first club. Do not offer a second one.',
    think: [
      'What do I know for certain? The declarer has no clubs, my partner has no diamonds.',
      'Who sits where? The declarer plays right after me, my partner last.',
      'So a diamond comes to the declarer first, who must follow, and behind that waits a trump, if my partner still has one.',
      '♦10 and ♦K are gone. My queen loses only to ♦A. If the ace comes, it gets trumped. If not, the queen wins.',
    ],
    takeaway:
      'Remember who trumped what in the first tricks. The best suit is one the declarer has to follow and your partner can trump.',
    after: 'DQ D9 CK; D7 DA HJ; S9 C8 HQ; H8 C9 CJ; CQ HK S7',
  },
  {
    id: 'three-hidden-cards',
    level: 'ouvert',
    title: 'Three cards you have never seen',
    titleDe: 'Drei Karten, die du nie gesehen hast',
    kind: 'play',
    dealer: 1,
    hands: [
      'HJ CA C10 C9 C7 S8 HK H9 D10 DK',
      'SJ DJ CK CQ SA S10 SK SQ S9 D7',
      'C8 S7 H10 HQ H8 H7 DA DQ D9 D8',
    ],
    skat: 'CJ HA',
    before:
      'bid 18; pass; bid 20; hold; bid 22; hold; pass; pickup; declare C D10 DK; DA C7 D7; CJ CQ C8; HA CK HQ; SA S7 S8; SQ H8 C10; HJ SJ DQ; SK D8',
    situation:
      'You play clubs and have 43 points with the skat. The player on your left leads ♠K, the right one throws ♦8, and you have no spades. You hold ♣A ♣9 and ♥K ♥9. Still out are ♦J, ♠10 ♠9, ♥10 ♥7 and ♦9. On ♥J a moment ago the right player threw ♦Q, and on ♠Q before that ♥8.',
    question: 'What do you do?',
    options: [
      {
        pick: 'H9',
        verdict: 'best',
        why: 'Let the four points go. The three cards on your left are ♦J ♠10 ♠9, there is no other place for them. So ♠10 has to be led to you sooner or later, and ♣A takes it: 21 points in the last trick, 64 altogether.',
      },
      {
        pick: 'HK',
        verdict: 'fine',
        why: 'Right as well. It costs four points now, but the king would not win a trick later either.',
      },
      {
        pick: 'CA',
        verdict: 'bad',
        why: 'Fifteen points at once, and you stop at 58. Now you have to lead, ♣9 falls to ♦J, and your hearts fall to ♥10. ♠10 goes to the other side.',
      },
      {
        pick: 'C9',
        verdict: 'bad',
        why: 'A cheap trick, and the last one you win. Now you have to lead with ♦J still out against ♣A. You end with 47.',
      },
    ],
    think: [
      'Who has ♦J? The right player threw ♦Q on my ♥J, so there are no trumps on that side. It is on the left.',
      'Who has ♠10 and ♠9? The right player has no spades either. Left again. That makes three cards, and the left player has only three.',
      'I have 43 and need 18. ♣A and ♠10 in one trick are 21.',
      'If I trump now, I must lead, and the two never meet. If I throw a heart, the left hand has to lead to me until ♠10 comes.',
    ],
    say: 'enten-fett',
    takeaway:
      'With three cards left, name them. Then let the other side lead into what you have kept.',
    after: 'H9; S9 H7 HK; DJ H10 C9; S10 D9 CA',
  },
  {
    id: 'five-cards-on-a-safe-trick',
    level: 'ouvert',
    title: 'Five cards on a safe trick',
    titleDe: 'Fünf Karten für einen sicheren Stich',
    kind: 'play',
    dealer: 0,
    hands: [
      'CQ C9 SA S8 HK HQ H9 H8 DQ D8',
      'SJ HJ C8 C7 S10 SK S9 H7 DA D10',
      'CJ DJ CA CK SQ S7 HA DK D9 D7',
    ],
    skat: 'C10 H10',
    before:
      'bid 18; hold; pass; pass; pickup; declare C H10 H7; SJ CJ CQ; HA HQ C10; DA D7 D8; HJ DJ C9; C8 CK DQ; CA',
    situation:
      'Clubs are trumps, the declarer sits on your left. Your partner leads ♣A, the highest trump now that all jacks are gone. You have no trumps and hold ♠A ♠8 and ♥K ♥9 ♥8. The declarer trumped the first heart. Your side has only 14 points.',
    question: 'What do you play?',
    options: [
      {
        pick: 'S8',
        verdict: 'best',
        why: 'After ♣A there are no trumps left. ♠A wins, and the declarer has no hearts, so your three hearts win too. The only card in your hand that can still lose is ♠8. Throw it, and the declarer never gets another trick: 49.',
      },
      {
        pick: 'HK',
        verdict: 'fine',
        why: 'Four points on a safe trick, and here it is just enough. But a heart would have won later, and ♠8 will not. The declarer gets one more trick and ends with 59.',
      },
      {
        pick: 'H9',
        verdict: 'fine',
        why: 'It costs nothing now and a trick later: your hearts all win, ♠8 does not. The declarer ends with 59 and not with 49.',
      },
      {
        pick: 'SA',
        verdict: 'bad',
        why: 'A safe trick and a full, so what could be wrong? ♠A is the card that stops the declarer’s spades. Without it ♠10 ♠K ♠9 all win, and 49 points turn into 84.',
      },
    ],
    otherwise:
      'That heart would have won a trick of its own later. ♠8 is the only card of yours that cannot.',
    think: [
      'Trumps: ♣A is number ten. The last one is ♣7, and whoever has it must play it now. After this trick there are none.',
      'Hearts: the declarer trumped ♥A, so there are no hearts on the left. When I lead mine, nobody on that side can win.',
      '♠A wins a trick, ♠8 does not.',
      'We have 14 and need 46 more, almost all that is left. I cannot spare a winner. So the loser goes, even though it brings nothing.',
    ],
    takeaway:
      'Near the end a safe trick is also the place to get rid of a loser. Keep every card that will win.',
    after: 'S8 C7; S7 SA S9; H9 SK DK; H8 S10 SQ; HK D10 D9',
  },
]
