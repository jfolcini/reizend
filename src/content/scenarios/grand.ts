import type { Scenario } from '../scenario.ts'

export const GRAND_SCENARIOS: Scenario[] = [
  {
    id: 'first-lead-against-a-grand',
    level: 'grand',
    title: 'The first lead against a Grand',
    titleDe: 'Das erste Ausspiel gegen einen Grand',
    kind: 'play',
    dealer: 2,
    hands: [
      'SA S9 S8 S7 HA H10 H8 DK D9 D8',
      'C10 CQ C9 SQ HK H9 H7 DA D10 DQ',
      'CJ SJ HJ DJ CA CK C8 C7 S10 HQ',
    ],
    skat: 'SK D7',
    before: 'pass; bid 18; pass; pickup; declare G S10 SK',
    situation:
      'The declarer on your right plays a Grand: only the four jacks are trumps, and you have none of them. You lead to the first trick. You hold ♠A ♠9 ♠8 ♠7, ♥A ♥10 ♥8 and ♦K ♦9 ♦8.',
    question: 'What do you lead?',
    options: [
      {
        pick: 'HA',
        verdict: 'best',
        why: 'Take it while everybody still has hearts. As soon as your side leads a suit the declarer does not have, hearts are thrown away on it, and then your ace gets trumped. ♥10 comes right behind it. In this deal ♥A brings 18 points at once.',
      },
      {
        pick: 'H10',
        verdict: 'fine',
        why: 'The same trick, one point cheaper. But your partner will think that the declarer has ♥A, and will not dare to put points on your ten.',
      },
      {
        pick: 'SA',
        verdict: 'fine',
        why: 'Also an ace, and over many deals nearly as good. But it comes from four cards, and the longer your suit, the sooner somebody has none of it. In this deal it is the declarer: ♠A falls to a jack, and the Grand is made.',
      },
      {
        pick: 'S7',
        verdict: 'bad',
        why: 'You are waiting with three big cards in your hand, and time works for the declarer. In this deal the Grand is made after ♠7. After ♥A it is not.',
      },
      {
        pick: 'H8',
        verdict: 'bad',
        why: 'A small one from ace and ten gives the trick away in your best suit. The declarer or your partner wins it cheaply, and the next heart may already be trumped.',
      },
    ],
    otherwise:
      'Without an ace you would lead your strongest suit and hope for your partner’s ace. You have two aces, so cash one of them first.',
    think: [
      'There are only four trumps in a Grand. The side suits decide, and whoever leads first cashes first.',
      'I have two aces. In spades only three cards are out, ♠10 ♠K ♠Q. In hearts it is four. The more there are, the likelier everybody has to follow.',
      'And I have ♥10 as well. After the ace it is the highest heart. So hearts.',
    ],
    say: 'grand-aesse',
    takeaway: 'Against a Grand cash an ace at once, best of all the one with its ten behind it.',
    after:
      'HA HK HQ; DK DA D7; SQ DJ S7; C8 SA CQ; H9 CJ H8; C7 H10 C10; D10 SJ D9; HJ S9 C9; CK S8 H7; CA D8 DQ',
  },
  {
    id: 'an-eight-on-its-own',
    level: 'grand',
    title: 'An eight on its own',
    titleDe: 'Eine blanke Acht',
    kind: 'play',
    dealer: 2,
    hands: [
      'C7 C9 CJ S7 S9 SJ H7 H8 H9 D8',
      'C10 SQ S10 HA HQ HJ DK DJ D9 D7',
      'CA CK CQ C8 SA SK S8 H10 DQ D10',
    ],
    skat: 'HK DA',
    before: 'pass; pass; bid 18; declare N hand',
    situation:
      'You play Null Hand, so the skat stays where it is. You lead to the first trick. ♣7 ♣9 ♣J and ♠7 ♠9 ♠J are watertight, and so are ♥7 ♥8 ♥9: whatever is led, you can stay under it. That leaves ♦8, all by itself.',
    question: 'What do you lead?',
    options: [
      {
        pick: 'D8',
        verdict: 'best',
        why: 'Only ♦7 is lower, so somebody has to win this trick, unless one defender holds all the diamonds that are not in the skat. After that you have no card left that can hurt you.',
      },
      {
        pick: 'H7',
        verdict: 'bad',
        why: 'This trick is safe, the next ones are not. From now on the others lead. In this deal one of them can get rid of all diamonds, and then ♦7 comes and you are stuck with the eight.',
      },
      {
        pick: 'C7',
        verdict: 'bad',
        why: 'You take the lowest stone out of the wall. ♣9 and ♣J are easy to catch now, and ♦8 is still there.',
      },
    ],
    otherwise: 'That opens a suit that was watertight, and the hole in diamonds is still there.',
    think: [
      'I go through my suits. Clubs 7, 9, jack: watertight. Spades the same. Hearts 7, 8, 9: watertight.',
      'Diamonds: only the eight. It loses if ♦7 is led and the third player has no diamond.',
      'At the moment both of them will have diamonds. In a few tricks they will have thrown them away.',
      'I have the first lead. That is the chance to get rid of it.',
    ],
    say: 'acht-alleine',
    takeaway: 'Null from forehand: lead the lone eight to the first trick. It never gets safer.',
    after:
      'D8 DK DQ; C10 CA CJ; D10 SJ D9; H10 H9 HA; S10 S8 S9; SQ SA S7; SK C9 HQ; C8 C7 HJ; CQ H8 DJ; CK H7 D7',
  },
  {
    id: 'five-points-to-go',
    level: 'grand',
    title: 'Five points to go',
    titleDe: 'Noch fünf Augen',
    kind: 'play',
    dealer: 0,
    hands: [
      'CJ DJ C10 CK SK SQ S7 HA HK H9',
      'HJ CA CQ C9 C7 S9 H10 HQ DK D7',
      'C8 SA S10 S8 H8 H7 D10 DQ D9 D8',
    ],
    skat: 'SJ DA',
    before: 'pass; bid 18; pass; pickup; declare G C10 CK; CA C8 DJ; CJ HJ H7; HA HQ H8; DA D7 D9',
    situation:
      'You play a Grand and have 56 points, the skat included. ♣J ♥J ♦J are gone, so ♠J in your hand is the last trump. Beside it you hold ♠K ♠Q ♠7 and ♥K ♥9. ♥A has been played, ♥10 has not.',
    question: 'What do you lead?',
    options: [
      {
        pick: 'H9',
        verdict: 'best',
        why: 'They win this trick, so make it a cheap one. ♥10 comes out, and ♥K becomes the highest heart. As soon as they lead a club or a diamond, ♠J gets you back in, and it takes something with it: here ♦K.',
      },
      {
        pick: 'SK',
        verdict: 'fine',
        why: 'It works, because the jack stays at home. It only gives them four points where a nine would have done.',
      },
      {
        pick: 'HK',
        verdict: 'fine',
        why: 'This forces ♥10 out too, four points more expensive. You can afford it here.',
      },
      {
        pick: 'S7',
        verdict: 'fine',
        why: 'It works, because the jack stays at home. But ♥9 does more: it drives out ♥10, and ♥K is a winner afterwards.',
      },
      {
        pick: 'SQ',
        verdict: 'fine',
        why: 'It works, because the jack stays at home. It only gives them three points where a nine would have done.',
      },
      {
        pick: 'SJ',
        verdict: 'bad',
        why: 'The jack wins two points: its own. That makes 58. Now you have no trump left and no card that wins, and they take everything else.',
      },
    ],
    think: [
      'I have 56 and need five more.',
      'Nobody has a trump except me. So ♠J wins one trick for certain, and I can choose which one.',
      'If I lead it, they throw their smallest cards. If they have to lead, I can wait for a trick that is worth something.',
      'So I give up the lead, as cheaply as possible.',
    ],
    say: 'enten-fett',
    takeaway: 'Do not lead your last jack. Keep it for a trick with points in it.',
    after: 'H9 H10 D10; DK D8 SJ; HK S9 S8; S7 C7 S10; SA SQ CQ; DQ SK C9',
  },
  {
    id: 'null-with-twelve-cards',
    level: 'grand',
    title: 'A Null with two cards too many',
    titleDe: 'Ein Null mit zwei Karten zu viel',
    kind: 'discard',
    dealer: 0,
    hands: [
      'C7 C8 C10 CK S7 S9 SJ H9 HQ D7',
      'CJ CA S8 S10 SQ H8 H10 HK DK DA',
      'C9 CQ SA SK H7 HA HJ DJ DQ D8',
    ],
    skat: 'D9 D10',
    before: 'pass; bid 18; pass; pickup',
    situation:
      'You got the game for 18, want to play Null, and have picked up ♦9 ♦10. Now you hold ♣7 ♣8 ♣10 ♣K, ♠7 ♠9 ♠J, ♥9 ♥Q and ♦7 ♦9 ♦10.',
    question: 'Which two cards go into the skat?',
    options: [
      {
        pick: 'HQ H9 N',
        verdict: 'best',
        why: 'Hearts are the only suit without a seven, so they go completely. The other three are watertight: ♣7 ♣8 ♣10 ♣K, ♠7 ♠9 ♠J and ♦7 ♦9 ♦10. Nobody can beat this Null any more.',
      },
      {
        pick: 'HQ CK N',
        verdict: 'bad',
        why: 'The two highest cards, but ♣K was never in danger, with three smaller clubs beside it. ♥9 stays behind alone, and ♥7 and ♥8 are both out.',
      },
      {
        pick: 'HQ SJ N',
        verdict: 'bad',
        why: 'The queen is right, the jack is not. Seven, nine and jack are a wall. ♥9 has nothing beside it at all.',
      },
      {
        pick: 'D9 D10 N',
        verdict: 'bad',
        why: 'You put back what you found, and nothing is better than before. ♥Q and ♥9 are both open to the first small heart.',
      },
    ],
    otherwise:
      'Go through the suits one by one. Three of them are watertight already. Hearts are not.',
    think: [
      'I check every suit with one question: can I always stay under what is led?',
      'Clubs 7, 8, 10, king: seven at the bottom, then at most nine, jack, king. Watertight.',
      'Spades 7, 9, jack and diamonds 7, 9, 10: watertight as well.',
      'Hearts: nine and queen, no seven. One of them alone would still be a hole. So both go.',
    ],
    say: 'mauer',
    takeaway:
      'In Null the leaking suit goes into the skat, even if there are higher cards in the others.',
  },
  {
    id: 'one-jack-is-out',
    level: 'grand',
    title: 'One jack is still out',
    titleDe: 'Ein Bube ist noch draußen',
    kind: 'play',
    dealer: 2,
    hands: [
      'CJ DJ CA CK C9 S10 H10 HQ DK D7',
      'CQ C8 C7 SA SK SQ HK DA D10 D9',
      'SJ HJ C10 S9 S8 S7 H9 H8 DQ D8',
    ],
    skat: 'HA H7',
    before: 'pass; pass; bid 18; pickup; declare G S10 DK; CJ C8 SJ',
    situation:
      'You play a Grand and have led ♣J. ♠J fell on the right, ♣8 was thrown on the left. The last jack against you is ♥J, and it beats your ♦J. You also hold ♣A ♣K ♣9, ♥A ♥10 ♥Q ♥7 and ♦7, but no spades. You have 18 points with the skat.',
    question: 'What do you lead?',
    options: [
      {
        pick: 'HA',
        verdict: 'best',
        why: '♥J will win one trick, whatever you do. Every full you bring home before then is safe. Here ♥A, ♥10 and ♣A take you to 64 before anybody trumps.',
      },
      {
        pick: 'H10',
        verdict: 'fine',
        why: 'It wins like the ace and is worth one point less. The ace next.',
      },
      {
        pick: 'CA',
        verdict: 'fine',
        why: 'The same plan in the other suit, and here it works too. But in clubs only the ace is sure, because ♣10 is still out and beats your king. In hearts you hold ace and ten. Bring those home first.',
      },
      {
        pick: 'DJ',
        verdict: 'bad',
        why: 'It looks like drawing trumps, but ♥J is higher. The defenders win, lead spades again and again, and you have no jack left to stop them. In this deal you end with 43.',
      },
      {
        pick: 'CK',
        verdict: 'bad',
        why: '♣10 is still out and takes the king. In this deal ♥J then pulls your ♦J, the spades run, and you end with 29.',
      },
    ],
    otherwise:
      'You give up the lead before your fulls are home. The defenders have all the spades, and you have none.',
    think: [
      'What can still beat me? One jack. I cannot pull it, because mine is lower.',
      'So it will trump one of my tricks, sooner or later. What matters is how much I have by then.',
      'And if they get the lead, spades come. I have none and could trump only once.',
      'So I cash what wins: hearts first, then clubs.',
    ],
    say: 'doerfer',
    takeaway:
      'Do not chase a jack that is higher than yours. Cash your fulls and let it trump once.',
    after:
      'HA HK H9; H10 D9 H8; CA C7 C10; CK CQ HJ; S9 D7 SA; SK S8 DJ; C9 SQ S7; H7 D10 D8; HQ DA DQ',
  },
  {
    id: 'twelve-cards-two-jacks',
    level: 'grand',
    title: 'Twelve cards, two jacks',
    titleDe: 'Zwölf Karten, zwei Buben',
    kind: 'discard',
    dealer: 2,
    hands: [
      'CJ DJ HA H10 HK H8 SA C10 C7 DK',
      'SJ C9 CK SK SQ S8 H9 D9 DA DQ',
      'HJ CA CQ C8 S10 S9 S7 HQ D10 D7',
    ],
    skat: 'D8 H7',
    before: 'pass; pass; bid 18; pickup',
    situation:
      'You are forehand and have the game for 18. With the skat you hold ♣J ♦J, five hearts ♥A ♥10 ♥K ♥8 ♥7, the lone ♠A, ♣10 ♣7 and ♦K ♦8.',
    question: 'Which game do you play, and which two cards go into the skat?',
    options: [
      {
        pick: 'C10 DK G',
        verdict: 'best',
        why: 'Five hearts from the top, a second ace and the first lead: that is a Grand. ♣7 and ♦8 lose a trick each, but ♣10 and ♦K in their place would lose one each as well. In the skat those two bring 14 points.',
      },
      {
        pick: 'C10 C7 G',
        verdict: 'fine',
        why: 'Also good, and the clubs are gone. But you now lose two tricks in diamonds, and the king goes with one of them.',
      },
      {
        pick: 'C7 D8 G',
        verdict: 'bad',
        why: 'It looks tidy to throw the small ones away. But now ♣10 and ♦K stand alone, and ♣A and ♦A are waiting for them. You lose the same two tricks, only much fatter ones.',
      },
      {
        pick: 'C10 DK H',
        verdict: 'bad',
        why: 'Hearts cannot go wrong either, with seven trumps. But hearts are worth 20 here and the Grand 48. That is a high price for safety you do not need.',
      },
    ],
    otherwise:
      'You lose two tricks in clubs and diamonds in any case. Lose them with small cards, and choose the game that pays.',
    think: [
      'The rule of five: two jacks, ♣J once more, two aces, and the lead. That is six, and from six on a Grand gets played.',
      'Do I have something to play after the jacks? Five hearts with ace, ten and king. Only ♥Q and ♥9 are out.',
      'What do I lose? A trick to a jack at most, one in clubs, one in diamonds.',
      'Those two I want to lose with seven and eight. So ♣10 and ♦K go into the skat, where nobody can catch them.',
    ],
    takeaway: 'Put away the big cards that would be caught, and lose the tricks with small ones.',
    after:
      'declare G C10 DK; CJ SJ HJ; HA H9 HQ; H10 C9 C8; HK S8 S9; C7 CK CA; S7 SA SQ; D8 DA D10; D9 D7 H7; DQ CQ DJ; H8 SK S10',
  },
  {
    id: 'jack-or-nine',
    level: 'grand',
    title: 'Jack or nine',
    titleDe: 'Bube oder Neun',
    kind: 'play',
    dealer: 1,
    hands: [
      'SA SJ S9 HJ H9 C8 C9 C10 D10 DQ',
      'SK HA HQ H8 C7 CJ CK DJ DK DA',
      'S7 S8 S10 SQ H7 H10 HK D7 D8 D9',
    ],
    skat: 'CA CQ',
    before:
      'pass; pass; bid 18; pickup; declare N CA CQ; S7 SA SK; S9 HA S8; SJ HQ S10; C8 C7 HK; D10 DA D9; H8 H7',
    situation:
      'You defend against a Null. Your partner on the left leads ♥8, and the declarer on your right goes under it with ♥7. ♥A ♥K ♥Q have been thrown away on other tricks. You hold ♥J and ♥9, and both of them win this one.',
    question: 'Which one do you play?',
    options: [
      {
        pick: 'HJ',
        verdict: 'best',
        why: 'You win and lead ♥9 next. The only heart still out is ♥10. If the declarer has it, the ten has to go over your nine, because nothing smaller is left. That is one trick too many.',
      },
      {
        pick: 'H9',
        verdict: 'bad',
        why: 'You win as well, but the heart you have left is the jack. When you lead it, ♥10 goes under it and the declarer is out of danger.',
      },
    ],
    think: [
      'I win this trick either way. What matters is the heart I keep.',
      'Which ones have I seen? Ace, king, queen, eight and seven, and two are mine. Only ♥10 is missing.',
      'Under the jack, the ten fits. Over the nine, it has to go.',
      'So the jack goes now, and the nine is my next lead.',
    ],
    takeaway:
      'Against a Null win with the high card and keep the low one. The low one is the weapon.',
    after: 'HJ; H9 CK H10',
  },
  {
    id: 'your-partners-eight-wins',
    level: 'grand',
    title: 'Your partner’s eight wins',
    titleDe: 'Die Acht deines Partners macht den Stich',
    kind: 'play',
    dealer: 1,
    hands: [
      'HJ S10 S8 S7 HA H10 HK H9 DQ D7',
      'C10 CQ C9 C8 C7 S9 H7 DA DK D8',
      'CJ SJ DJ CK SA SK SQ H8 D10 D9',
    ],
    skat: 'CA HQ',
    before: 'pass; pass; bid 18; pickup; declare G HQ H8; CJ HJ S9; D9 DQ DK; DA D10 D7; D8 CK',
    situation:
      'You defend against a Grand. Your partner on the left leads ♦8, the last diamond, and the declarer throws ♣K on it. You play last, so the trick is yours. Your side has 28 points. You hold ♥A ♥10 ♥K ♥9 and ♠10 ♠8 ♠7.',
    question: 'What do you put on it?',
    options: [
      {
        pick: 'HA',
        verdict: 'best',
        why: 'Eleven points on a safe trick, and ♥10 is now the highest heart. ♠10 ♠8 ♠7 stay together. They stop the spades, and that is where the declarer wants to go.',
      },
      {
        pick: 'H10',
        verdict: 'fine',
        why: 'The same idea, one point less. In hearts you have two fulls and can spare one.',
      },
      {
        pick: 'HK',
        verdict: 'fine',
        why: 'The right suit and better than nothing. But this trick can take eleven points, and here the four are only just enough.',
      },
      {
        pick: 'S10',
        verdict: 'bad',
        why: 'In a suit game this would be the card: a ten whose ace is still out. Here it is a guard. The declarer has ♠A ♠K ♠Q, and without your ten the whole suit runs, up to 78 points.',
      },
      {
        pick: 'S7',
        verdict: 'bad',
        why: 'Nothing on a safe trick, and one small card less beside ♠10. ♥A and ♥10 stay at home and later fall into the declarer’s last tricks. In this deal that alone makes the Grand.',
      },
      {
        pick: 'H9',
        verdict: 'bad',
        why: 'The right suit, but an empty card. This trick can take ten or eleven points.',
      },
    ],
    otherwise: 'The trick is safe and can take more than that. In hearts you have two fulls.',
    think: [
      'The last diamond has won, the declarer has thrown ♣K, I am last. So points.',
      'Usually ♠10 would go first, because ♠A is still out.',
      'But against a Grand I have to ask where the long suit is. Hearts are mine, and a king of clubs has just been thrown away. So it is probably spades.',
      'With small cards beside it, ♠10 wins a spade trick. ♥A I can spare, ♥10 takes its place.',
    ],
    takeaway:
      'Against a Grand keep the ten that guards the declarer’s suit. Smear from the suit in which you have two fulls.',
    after: 'HA; C8 CA H9; SA S7 H7; DJ HK C7; SQ S8 C9; SJ H10 CQ; SK S10 C10',
  },
  {
    id: 'three-spades-and-a-king',
    level: 'grand',
    title: 'Three spades and a king',
    titleDe: 'Drei Pik und ein König',
    kind: 'play',
    dealer: 0,
    hands: [
      'C10 C8 SK SQ SJ S10 HK H10 DA DK',
      'CA CK SA S8 S7 HQ HJ H8 D9 D8',
      'CQ CJ C9 C7 H9 H7 DQ DJ D10 D7',
    ],
    skat: 'S9 HA',
    before:
      'bid 18; pass; pass; pickup; declare N S9 HA; D8 D7 DA; C8 CA CQ; S7 DQ SK; C10 CK CJ; HJ H9 HK; H10 HQ H7; H8 DJ',
    situation:
      'You defend against a Null. Your partner on the left leads ♥8. The declarer on your right cannot follow and throws ♦J. ♦Q went the same way earlier. You cannot follow either. You hold ♠Q ♠J ♠10 and ♦K, and the only other diamonds still out are ♦10 and ♦9.',
    question: 'Which card do you throw?',
    options: [
      {
        pick: 'DK',
        verdict: 'best',
        why: 'It is the one card in your hand that can save the declarer. Without it you have no diamonds. Your partner leads ♦9, ♦10 has to win, and the Null is beaten.',
      },
      {
        pick: 'SQ',
        verdict: 'bad',
        why: 'Harmless, and that is the trouble. When ♦9 comes, the declarer plays ♦10, and your ♦K has to go over it. You win the very trick you wanted to give away.',
      },
    ],
    otherwise: 'Spades do no harm and no good. Look at the suit the declarer keeps throwing away.',
    think: [
      'The declarer throws a high diamond whenever there is a chance: first ♦Q, now ♦J. So diamonds are the weak suit.',
      'Beside my king only ♦10 and ♦9 are out. If ♦10 is on my right and ♦9 with my partner, one lead is enough.',
      'Unless I have to win that trick. As long as I have ♦K, I must.',
      'So the king goes now, while I may throw what I like.',
    ],
    takeaway:
      'Against a Null throw your high cards of the declarer’s weak suit first. They only get in your partner’s way.',
    after: 'DK; D9 D10 SQ',
  },
  {
    id: 'your-partner-throws-a-heart',
    level: 'grand',
    title: 'Your partner throws a heart',
    titleDe: 'Dein Partner wirft Herz ab',
    kind: 'play',
    dealer: 1,
    hands: [
      'SJ HJ C10 C7 SQ S9 H8 DQ D9 D7',
      'C9 SA S7 HK H9 H7 DA D10 DK D8',
      'CJ DJ CA CK CQ C8 S10 SK HA H10',
    ],
    skat: 'HQ S8',
    before: 'pass; pass; bid 18; pickup; declare G HQ S8; CJ HJ H7; H10 H8 H9; HA SJ HK',
    situation:
      'You defend against a Grand and have just trumped ♥A, so you lead. At this table the first discard is a request for the other suit of the same color (*Gegenfarbe*). When the declarer led ♣J, your partner had no jack and threw ♥7. You hold ♣10 ♣7, ♠Q ♠9 and ♦Q ♦9 ♦7.',
    question: 'What do you lead?',
    options: [
      {
        pick: 'D7',
        verdict: 'best',
        why: 'A heart asks for diamonds. Your partner has ♦A ♦10 ♦K ♦8, so the declarer must spend the last jack at once, and after that every diamond of your side wins.',
      },
      {
        pick: 'D9',
        verdict: 'fine',
        why: 'The suit is what counts, not the card. ♦9 does the same job.',
      },
      {
        pick: 'DQ',
        verdict: 'fine',
        why: 'The right suit. It costs three points if the declarer trumps, and here that is what happens.',
      },
      {
        pick: 'S9',
        verdict: 'fine',
        why: 'Without the discard this would be a fair guess, and in this deal it even works. But your partner has told you something, and you did not listen.',
      },
      {
        pick: 'SQ',
        verdict: 'fine',
        why: 'Like ♠9: it happens to work here, and it passes over what your partner has asked for.',
      },
      {
        pick: 'C10',
        verdict: 'bad',
        why: 'That is the declarer’s suit: ♣A ♣K ♣Q ♣8. With your ten gone it runs from the top, and the Grand ends with 79 points.',
      },
    ],
    otherwise:
      'Your partner asked for diamonds. Leave the clubs alone, that is where the declarer is strong.',
    think: [
      'What did my partner throw first? A heart. At this table that is a request, and not for hearts.',
      'The other red suit is diamonds.',
      'Does that fit what I see? I have only ♦Q ♦9 ♦7. The big ones are somewhere else, and the declarer went for hearts, not for diamonds.',
      'So diamonds, and a small one. My partner takes over from there.',
    ],
    takeaway:
      'In a Grand the first discard is a request: a heart asks for diamonds, a club for spades, and the other way round. Ask first whether your table plays it.',
    after: 'D7 DA DJ; CA C7 C9; SK SQ SA; DK C8 DQ; D10 CQ D9; D8 CK C10; S7 S10 S9',
  },
]
