import type { Scenario } from '../scenario.ts'

export const KARO_SCENARIOS: Scenario[] = [
  {
    id: 'king-nine-and-you',
    level: 'karo',
    title: 'King, nine, and your turn',
    titleDe: 'König, Neun, und du bist dran',
    kind: 'play',
    dealer: 2,
    hands: [
      'CA C8 C7 S8 HQ H9 H8 H7 DK D7',
      'HJ S10 SK S7 CK C9 HA DA D10 DQ',
      'CJ SJ DJ SA SQ S9 H10 HK D9 C10',
    ],
    skat: 'CQ D8',
    before: 'pass; bid 18; pass; pickup; declare S C10 CQ; D7 DA D8; D10 D9 DK; CK S9',
    situation:
      'You and the player on your left defend. The player on your right plays spades alone. Your partner leads ♣K, the declarer has no clubs and puts ♠9 on it. You hold ♣A ♣8 ♣7.',
    question: 'You play last. Which card?',
    options: [
      {
        pick: 'C7',
        verdict: 'best',
        why: '♠9 is a trump and beats every club, the ace included. The trick is gone, so you give the card that is worth nothing.',
      },
      {
        pick: 'CA',
        verdict: 'bad',
        why: 'The ace beats the king, but not a trump. You hand the declarer eleven points, and in this deal they decide the game.',
      },
    ],
    otherwise: 'Clubs were led and you hold three of them, so it has to be a club.',
    think: [
      'Who is winning this trick? Not my partner’s king any more. The declarer has trumped it.',
      'Can I still win it? I have to follow with a club, and no club beats a trump.',
      'Then I give as little as possible: ♣7, no points.',
    ],
    takeaway:
      'Once a trick has been trumped, no card of the suit can win it. Give it your smallest.',
  },
  {
    id: 'partner-leads-an-ace',
    level: 'karo',
    title: 'Your partner leads an ace',
    titleDe: 'Dein Partner spielt ein Ass aus',
    kind: 'play',
    dealer: 0,
    hands: [
      'SJ DJ H9 H8 C10 DK DQ D9 D8 D7',
      'CA CK CQ C9 SA SK S8 S7 H7 DA',
      'CJ HJ HA H10 HK HQ S10 SQ S9 D10',
    ],
    skat: 'C8 C7',
    before: 'bid 18; pass; pass; pickup; declare H D10 C7; SA S9',
    situation:
      'The player on your right plays hearts alone. Your partner on the left opens with ♠A, and the declarer follows with ♠9. You have no spades. ♠J does not count as one, it is a trump.',
    question: 'You play last and may choose any card. Which one?',
    options: [
      {
        pick: 'C10',
        verdict: 'best',
        why: 'The declarer has played and ♠A stands, so the trick is safe. With your ten it is worth 21. Kept in your hand ♣10 is in danger: it stands alone, and you cannot see ♣A.',
      },
      {
        pick: 'H8',
        verdict: 'bad',
        why: 'You would trump a trick that is yours already. That spends a trump for nothing, takes the lead from your partner, and ♣10 is still in your hand.',
      },
      {
        pick: 'SJ',
        verdict: 'bad',
        why: '♠J is not a spade, so nobody makes you play it. It is your best trump, and you would use it to beat your own partner.',
      },
      {
        pick: 'D7',
        verdict: 'bad',
        why: 'Harmless, but a missed chance. Nobody can take this trick from your side any more, so it is the place for your points.',
      },
    ],
    otherwise:
      'The trick belongs to your side and nobody plays after you. Put the card on it that is worth most and would win nothing on its own.',
    think: [
      'Who is winning? My partner, with ♠A.',
      'Who plays after me? Nobody. The declarer has already followed.',
      'So the trick is ours for certain. What can I give? ♣10, ten points that I could hardly bring home alone.',
    ],
    say: 'gut-schmiert',
    takeaway: 'If your partner wins the trick and nobody plays after you, put points on it.',
    after:
      'C10; SK S10 H8; D7 DA H10; CJ H9 H7; HJ SJ CA; DJ CK HQ; D8 CQ C8; DQ S7 HK; SQ D9 S8; HA DK C9',
  },
  {
    id: 'an-ace-you-cannot-follow',
    level: 'karo',
    title: 'An ace you cannot follow',
    titleDe: 'Ein Ass, das du nicht bedienen kannst',
    kind: 'play',
    dealer: 1,
    hands: [
      'CK C9 C8 S10 SQ S8 H10 H8 DJ D7',
      'SJ HJ SA SK S7 CA CQ DA D10 HQ',
      'CJ C10 C7 S9 HA HK H9 DK D9 D8',
    ],
    skat: 'H7 DQ',
    before:
      'pass; bid 18; pass; pickup; declare S HQ H7; D8 D7 D10; HJ CJ SQ; HA H8 SK; SJ S9 S8; DA D9',
    situation:
      'You defend against the player on your left, who plays spades. The declarer leads ♦A, your partner follows with ♦9. You have no diamonds left, but two of your six cards are trumps: ♦J and ♠10.',
    question: 'You play last. What do you do?',
    options: [
      {
        pick: 'S10',
        verdict: 'best',
        why: 'Eleven points are on the table and nobody plays after you, so any trump wins them. ♠10 brings ten more along. Later ♠A would have caught it.',
      },
      {
        pick: 'DJ',
        verdict: 'bad',
        why: 'It wins too, but it is the wrong one of the two. The three higher jacks are gone, so ♦J wins a trick whenever you like. ♠10 does not, because ♠A is still out.',
      },
      {
        pick: 'C8',
        verdict: 'bad',
        why: 'Eleven points for the declarer that you could have had. Trumps work for defenders as well.',
      },
      {
        pick: 'H10',
        verdict: 'bad',
        why: 'Ten points on a trick the declarer wins. That is a present for the wrong side.',
      },
    ],
    otherwise: 'The declarer’s ace wins unless you trump it. You have two trumps, so use one.',
    think: [
      '♦J is no diamond. I cannot follow, so I am free to play what I like.',
      'There are eleven points on the table and I play last. Whichever trump I take, nobody can beat it.',
      'Which one? ♠A is still out and would catch ♠10 later. Nothing catches ♦J any more. So ♠10 goes now.',
    ],
    say: 'einen-mitnehmen',
    takeaway: 'Playing last, win with the trump that is worth a lot and would be in danger later.',
    after: 'S10; C8 CQ C10; DK H10 DQ; C7 C9 CA; S7 HK DJ; CK SA H9',
  },
  {
    id: 'partner-leads-a-king',
    level: 'karo',
    title: 'Your partner leads a king',
    titleDe: 'Dein Partner spielt einen König aus',
    kind: 'play',
    dealer: 0,
    hands: [
      'CA CQ C8 SA SK HJ HK H9 H7 DQ',
      'CJ DJ S10 SQ S9 S7 DA D7 C7 H10',
      'SJ S8 HA H8 D10 DK D9 D8 C10 CK',
    ],
    skat: 'C9 HQ',
    before:
      'pass; pass; bid 18; pickup; declare S H10 HQ; S7 S8 SA; H7 S10 H8; CJ SJ SK; S9 HA HJ; DQ D7 D10; DK',
    situation:
      'Spades are trumps, and yours are all gone. Your side has 37 points. Now your partner on the right leads ♦K. You have no diamonds. The declarer, on your left, plays after you.',
    question: 'You may throw any card. Which one?',
    options: [
      {
        pick: 'H9',
        verdict: 'best',
        why: '♦A has not been played yet, and the declarer still has a card to play. The king may well lose, so you give nothing.',
      },
      {
        pick: 'C8',
        verdict: 'fine',
        why: 'Costs nothing either. It might be useful beside ♣A later, but that is a detail.',
      },
      {
        pick: 'HK',
        verdict: 'fine',
        why: 'Four points on a doubtful trick. It does not hurt much, and it does not help.',
      },
      {
        pick: 'CA',
        verdict: 'bad',
        why: 'Eleven points on a trick that is not won. Here the declarer has ♦A and takes them all. In your hand ♣A wins a trick of its own.',
      },
    ],
    otherwise:
      'The declarer plays after you and ♦A is still out. Keep your points until a trick is safe.',
    think: [
      'Who is winning? My partner, for the moment.',
      'Who plays after me? The declarer. And ♦A has not been seen yet.',
      'So this trick is not ours for certain. I keep my points and throw something worthless.',
    ],
    takeaway:
      'Points belong on a trick that is won, not on one that looks good. Ask who plays after you.',
    after: 'H9 DA; C7 C10 CA; CQ C9 CK; D8 C8 DJ; SQ D9 HK',
  },
  {
    id: 'one-trump-missing',
    level: 'karo',
    title: 'One trump is missing',
    titleDe: 'Ein Trumpf fehlt',
    kind: 'play',
    dealer: 2,
    hands: [
      'SJ DJ HA HK H9 H7 DA D10 SK C10',
      'CA C8 C7 S10 S9 S8 HJ H10 HQ DQ',
      'CJ CK CQ SA SQ H8 DK D9 D8 D7',
    ],
    skat: 'S7 C9',
    before:
      'bid 18; hold; pass; pass; pickup; declare H C10 C9; DJ HJ H8; DQ D7 D10; SJ HQ CJ; CQ H7 C7',
    situation:
      'You are the declarer in hearts, and it is your lead. You started with six trumps. From the other hands ♣J ♥J ♥Q ♥8 have fallen. You still hold ♥A ♥K ♥9, and beside them ♠K ♠7 and ♦A.',
    question: 'What do you lead?',
    options: [
      {
        pick: 'HA',
        verdict: 'best',
        why: 'One trump is still out, ♥10. The ace pulls it: 21 points in one trick, and after that nobody can trump ♦A.',
      },
      {
        pick: 'HK',
        verdict: 'bad',
        why: 'The ten beats the king. ♥10 takes this trick, and your four points go with it.',
      },
      {
        pick: 'H9',
        verdict: 'bad',
        why: 'Cheap, but it catches nothing. ♥10 beats it, and the defenders bring their ten home.',
      },
      {
        pick: 'DA',
        verdict: 'bad',
        why: 'Too early. As long as ♥10 is out, somebody without diamonds can trump your ace, and in this deal the player on your left does exactly that.',
      },
    ],
    otherwise:
      'First see to it that nobody can trump you any more. One heart is still out, and only one of your cards catches it.',
    think: [
      'Eleven trumps, six of them mine, so five were out. Four have fallen. One is left.',
      'Which one? I go through them: ♥10 has not been seen.',
      'What beats ♥10? Only ♥A. ♥K does not, because the ten ranks above the king.',
    ],
    say: 'grosse-kleine',
    takeaway: 'Count the trumps down to the last one, then ask which of your cards can catch it.',
    after: 'HA H10 D8; S7 S8 SQ; D9 DA S9; H9 C8 DK; SK S10 SA; CK HK CA',
  },
  {
    id: 'two-cards-left',
    level: 'karo',
    title: 'Two cards left',
    titleDe: 'Noch zwei Karten',
    kind: 'play',
    dealer: 1,
    hands: [
      'CJ SJ DQ D9 D7 CA C10 S10 HQ S8',
      'CK CQ HJ SK S7 HA H10 H8 D10 DK',
      'C9 C8 SA SQ S9 HK H7 DJ DA D8',
    ],
    skat: 'C7 H9',
    before:
      'bid 18; pass; pass; pickup; declare D S10 S8; H7 H9 H10; CQ C8 C10; CA CK C9; SJ DK D8; D7 D10 DA; HK HQ HA; S7 SA DQ; D9 HJ DJ; SK SQ',
    situation:
      'You play diamonds alone and have 58 points, the skat included. ♠K and ♠Q are on the table, you have no spades and play last. Your last two cards are ♣J, the only trump still in play, and ♣7.',
    question: 'Which one do you play now?',
    options: [
      {
        pick: 'CJ',
        verdict: 'best',
        why: 'Seven points on the table and two for the jack: that makes 67. ♣7 then wins the last trick on top, because nobody has a club or a trump left.',
      },
      {
        pick: 'C7',
        verdict: 'bad',
        why: 'You save the jack for the last trick and win it, but there are only two points in it. That makes 60. The defenders have 60 as well, and with sixty each they win.',
      },
    ],
    think: [
      'I have 58. Three more points and the game is won.',
      'What is on the table? ♠K and ♠Q, seven points. More than enough.',
      'What could the last trick bring? All aces and tens are gone, so next to nothing. I take this one.',
    ],
    say: 'gewonnen-verloren',
    takeaway:
      'Know your points before the last tricks. If the trick on the table is enough, take it.',
    after: 'CJ; C7 H8 S9',
  },
]
