import type { Walkthrough } from '../walkthrough.ts'

/** You are declarer. One card in the second trick decides between 67 points and 14. */
export const LAST_JACK: Walkthrough = {
  id: 'last-jack',
  level: 'grand',
  title: 'The last jack stays at home',
  titleDe: 'Der letzte Bube bleibt zu Hause',
  intro:
    'You sit in forehand with two jacks and two aces, and the player on your left wants the game badly. One card in the second trick decides whether you finish with 67 points or with 14.',
  dealer: 2,
  hands: [
    'CJ DJ SA S10 SK S9 HA H8 H7 D10',
    'C10 CK CQ C8 C7 SJ S8 HJ D8 D7',
    'CA SQ S7 H10 HK HQ H9 DA DK DQ',
  ],
  skat: 'C9 D9',
  steps: [
    {
      text: 'Your ten cards. As a spade game: six trumps, with one, worth 22. Now read them as a Grand: two jacks, ♣J counts double, two aces, and you lead. That makes six.',
      think: 'A Grand with one is worth 48. That is my limit tonight, not 22.',
    },
    {
      do: 'bid 18; hold; bid 20; hold; bid 22; hold; bid 23; hold; bid 24',
      text: 'The player on your left calls *achtzehn, zwanzig, zwo, null, vier*. You have said *ja* four times. Now 24 is on the table.',
    },
    {
      ask: {
        q: 'Left says 24. Spades are worth 22 to you. What do you answer?',
        options: [
          {
            text: 'Pass. 22 is my limit.',
            why: 'In spades it is. But your limit is the value of the best game you can win, and that is a Grand for 48.',
          },
          {
            text: '*Ja*, and I am going to play Grand.',
            right: true,
            why: 'Right. The limit comes from the best game in your hand, not from the longest suit.',
          },
          {
            text: '*Ja*, and then spades.',
            why: 'Spades with one do not cover 24. You would need 90 points to make it 33, or you have overbid.',
          },
        ],
      },
      do: 'hold; pass; pass',
      text: 'Left gives up, Right has nothing to say. You play alone at 24, so it has to be the Grand.',
    },
    {
      do: 'pickup',
      text: 'The skat: ♣9 and ♦9. No help, no harm.',
    },
    {
      do: 'declare G D10 D9',
      text: 'You put ♦10 and ♦9 away. Ten points are safe and you have no diamonds left. *Grand.*',
      think:
        'What can I lose? One trick to a jack, one club, two small hearts. Four tricks at about fourteen points are 56. Tight, but it fits.',
    },
    {
      do: 'CJ HJ H9',
      text: '♣J first. Left has to give ♥J. Right has no jack and throws ♥9.',
      think:
        'Two jacks are mine, one is gone, Right has none. So ♠J sits on my left, and it beats ♦J.',
    },
    {
      ask: {
        q: '♠J is still out, on your left. What do you lead?',
        options: [
          {
            text: '♦J, to drive ♠J out',
            why: 'In level 1 this was right, because more trumps stood behind it. Here ♦J is your last one. Left wins, runs the clubs, Right runs the diamonds, and you never get in again: 14 points, Schneider, minus 144.',
          },
          {
            text: '♠A, then spades from the top',
            right: true,
            why: 'Right. ♠J takes one trick whatever you do. ♦J stays at home, because apart from ♥A it is your only way back in.',
          },
          {
            text: '♥7, to get rid of a loser',
            why: 'That gives the lead away for nothing. In a Grand whoever leads cashes, and at the moment that is you.',
          },
        ],
      },
      do: 'SA S8 S7',
      text: '♠A. Both follow. With the skat you have 25 points.',
    },
    {
      do: 'S10 SJ SQ',
      text: '♠10. Left is out of spades and takes it with ♠J: fifteen points for them. This is the trick you had planned to lose. A patient Left would have waited for a spade on which Right can put a ten; this time Right had to follow with ♠Q.',
      think:
        'One jack left in the game, and it is mine. ♠K and ♠9 are the last two spades. Both win, if I get in again.',
    },
    {
      do: 'D8 DQ',
      text: 'Left leads ♦8. Right threw a heart earlier. At many tables that is a signal for the other red suit, you learn it in the next section, and Left has understood. Right plays ♦Q.',
    },
    {
      ask: {
        q: 'You have no diamonds. ♦8 and ♦Q are on the table, three points. What do you play?',
        options: [
          {
            text: '♦J. I want the lead back.',
            why: 'Three points are not worth your last trump. ♣9 and two small hearts are still losers, and nothing brings you back in after that.',
          },
          {
            text: '♥7',
            right: true,
            why: 'Right. A thin trick is the place for a loser. You give up three points and a card that would have cost more later.',
          },
          {
            text: '♠9',
            why: 'That is a winner: ♠A, ♠10, ♠Q, ♠8 and ♠7 are gone. Throw a card that can never win.',
          },
        ],
      },
      do: 'H7',
      text: 'You throw ♥7. Right takes the trick. 18 points for them.',
    },
    {
      do: 'CA C9 C10',
      text: 'Right cashes ♣A. You have to follow with ♣9, and Left puts ♣10 on it: 21 points, 39 altogether.',
      think: 'One loser left, ♥8. The other four cards are ♦J, ♠K, ♠9 and ♥A.',
    },
    {
      do: 'DA',
      text: 'Right goes on with ♦A.',
    },
    {
      ask: {
        q: 'They have 39, and ♦A makes 50. You could throw ♥8 and keep nothing but winners. Or do you trump?',
        options: [
          {
            text: '♥8. Fifty is less than sixty, and the rest is mine.',
            why: 'Look at what is still out: ♥10. If Left has it and no diamond, it falls on this trick. 39 and 21 are 60, and sixty is enough for them.',
          },
          {
            text: '♦J',
            right: true,
            why: 'Right. This is the fat trick the jack was waiting for. You are in with three winners, and the last trick, the only one they can still get, is worth 14 at most.',
          },
        ],
      },
      do: 'DJ D7',
      text: 'You trump with ♦J. Thirteen points, 38 for you, and you are back in. Had you thrown ♥8, you might have heard this one:',
      say: 'spaltarsch',
    },
    {
      do: 'SK C7 HQ',
      text: '♠K. All four jacks are gone, so nothing can be trumped any more. 45.',
    },
    {
      do: 'S9 C8 DK',
      text: 'The little ♠9 wins as well, and ♦K falls on it. 49.',
    },
    {
      do: 'HA CQ HK',
      text: '♥A brings in 18 points: 67. The Grand is won in the ninth trick.',
      say: 'enten-fett',
    },
    {
      do: 'H8 CK H10',
      text: 'The last trick is theirs, fourteen points, as calculated. 67 to 53. With one, game two, times Grand 24: 48.',
    },
  ],
  takeaways: [
    'The last enemy jack takes one trick anyway. Your own last jack is your way back in.',
    'Thin trick: throw a loser. Fat trick: use the jack.',
    'Before you give a trick away, add up the worst case. Sixty is enough for them.',
  ],
}

/** You defend a Null with the one card that gets under the declarer's six spades. */
export const SEVEN_OF_SPADES: Walkthrough = {
  id: 'seven-of-spades',
  level: 'grand',
  title: 'One round too early',
  titleDe: 'Eine Runde zu früh',
  intro:
    'You defend a Null with your partner on your left. Points do not count. Six tricks are enough to know every card in the declarer’s hand, and one of yours is worth waiting for.',
  dealer: 2,
  hands: [
    'CJ CK C8 S7 HJ HA H10 DQ D10 D9',
    'C10 C9 C7 SJ HK H9 DA DK DJ D8',
    'CA SA SK SQ S10 S9 S8 H8 H7 D7',
  ],
  skat: 'CQ HQ',
  steps: [
    {
      text: 'Your hand. Two jacks and three diamonds: 18, not more.',
    },
    {
      do: 'pass; bid 18; hold; bid 20; pass',
      text: 'Left passes. The dealer on your right says *achtzehn*, you say *ja*, and at *zwanzig* you are out.',
    },
    {
      do: 'pickup; declare N CA CQ',
      text: 'Right picks up the skat, puts two cards away and announces *Null*. It is worth 23 and covers the 20.',
      think:
        'No trumps, no points. The order is A K Q J 10 9 8 7. One trick for the declarer and we have won.',
      say: 'null-ist-gut',
    },
    {
      ask: {
        q: 'You lead to the first trick. What do you play?',
        options: [
          {
            text: '♠7, my shortest suit',
            why: 'It is the shortest, but it is the seven, the one card that gets under every spade. If your partner still has a spade, that one has to go on top and ♠7 is wasted.',
          },
          {
            text: '♦9',
            right: true,
            why: 'Right. The other suits are equally long, so take a low card that asks a question. To stay under ♦9 the declarer needs ♦8 or ♦7. ♣8 would do as well.',
          },
          {
            text: '♥A',
            why: 'An ace asks nothing. The declarer gets rid of the most dangerous heart under it and thanks you.',
          },
        ],
      },
      do: 'D9 DJ D7',
      text: 'Your partner takes the trick with ♦J, the declarer goes under with ♦7.',
      think:
        'A declarer in Null plays the highest card that still loses. Under ♦J that would have been ♦8. So my partner has ♦8.',
    },
    {
      do: 'D8 HQ D10',
      text: 'Partner returns the suit with ♦8. The declarer has no diamonds left and throws ♥Q. You win with ♦10.',
      think: 'The first card a declarer throws is the one that was a worry.',
    },
    {
      do: 'C8 C10 SA',
      text: 'You try clubs. Partner plays ♣10 and the declarer throws ♠A: no clubs either.',
      think: '♦7, ♥Q and ♠A are gone. The other seven cards are hearts and spades, nothing else.',
    },
    {
      do: 'H9 H8 H10',
      text: 'Partner leads ♥9. The declarer ducks with ♥8, you win with ♥10.',
    },
    {
      do: 'HA HK H7',
      text: 'You go on with ♥A. Partner gets rid of ♥K, the declarer plays ♥7.',
    },
    {
      ask: {
        q: 'The declarer has five cards left. What are they?',
        options: [
          {
            text: 'Five spades',
            right: true,
            why: 'Right. No diamonds, no clubs, and the only heart still in play is your own ♥J.',
          },
          {
            text: 'Spades and clubs',
            why: 'When clubs were led, the declarer threw ♠A. There are no clubs in that hand.',
          },
          {
            text: 'Nobody can know that',
            why: 'You can. Go suit by suit: the declarer has no diamonds and no clubs left, and seven of the eight hearts have been played. You hold the eighth.',
          },
        ],
      },
      text: '♠K ♠Q ♠J ♠10 ♠9 ♠8 are still out, and five of these six are in the declarer’s hand. The sixth is your partner’s, or it lies in the skat.',
      think: 'Every spade over there is higher than my ♠7.',
    },
    {
      ask: {
        q: 'So is this the moment for ♠7?',
        options: [
          {
            text: 'Yes. Nobody can get under it.',
            why: 'The declarer cannot. But your partner may still have the sixth spade, has to follow with it, and the declarer slips under that one. One round too early.',
          },
          {
            text: 'No, first ♦Q',
            why: 'No harm done, but your partner has diamonds and has to follow. The spade stays where it is.',
          },
          {
            text: 'No, first ♥J',
            right: true,
            why: 'Right. Nobody else has a heart, so your partner can throw away whatever is in the way.',
          },
        ],
      },
      do: 'HJ SJ SK',
      text: '♥J. Your partner throws ♠J, the declarer ♠K.',
      think:
        'Spades out: Q 10 9 8. Cards in the declarer’s hand: four. All four are there, so partner has none.',
    },
    {
      do: 'S7 DA S8',
      text: '♠7. Partner cannot follow, the declarer cannot get under it, and ♠8 wins a trick nobody wanted. The Null is lost: minus 46.',
      say: 'waldfee',
    },
  ],
  takeaways: [
    'A declarer in Null plays the highest card that still loses. What lies between that card and the winning one is somewhere else.',
    'Name the suits in which the declarer has nothing left. What remains is the hand.',
    'The low card works only when your partner has nothing left to put on top. Give your partner a chance to throw it away first.',
  ],
}

export const GRAND_GAMES: Walkthrough[] = [LAST_JACK, SEVEN_OF_SPADES]
