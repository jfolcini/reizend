/** The annotated game of level 7: a defender rebuilds the declarer's hand, one trick at a time. */
import type { Walkthrough } from '../walkthrough.ts'

export const SIX_TRICKS: Walkthrough = {
  id: 'six-tricks',
  level: 'ouvert',
  title: 'After six tricks the cards lie open',
  titleDe: 'Nach sechs Stichen liegen die Karten offen',
  intro:
    'You defend against clubs with a hand that is nothing special. After every trick, say to yourself what you know now. “Show their cards” is for afterwards.',
  dealer: 1,
  hands: [
    'SJ C10 CQ S10 SQ S8 S7 H9 H8 D8',
    'CJ C8 HA HK HQ H7 DA D10 D9 D7',
    'HJ DJ CA CK C9 C7 SA S9 DQ DK',
  ],
  skat: 'SK H10',
  steps: [
    {
      text: 'You are in middlehand and speak first. Five trumps if you play spades, with ♠J and ♠10, and hardly anything beside them. The club count says six and a half. Not a game.',
      think: 'What do I hold that somebody else is going to miss? ♠J, ♠10 and ♣10.',
    },
    {
      do: 'pass; bid 18; hold; bid 20; hold; pass',
      text: 'You say *weg*. Now Left asks Right: *achtzehn*, *ja*, *zwanzig*, *ja*. Then Left gives up as well, and Right plays alone.',
    },
    {
      ask: {
        q: 'Left is your partner now and stopped at 20. What do you note?',
        options: [
          {
            text: 'Hearts, probably',
            right: true,
            why: 'Two times ten: hearts, with one or without one. It is not certain. But later, when you do not know what to lead, it is what you have.',
          },
          {
            text: 'Spades or clubs',
            why: 'With spades it would have gone on to 22, with clubs to 24. Whoever stops at 20 usually has hearts.',
          },
          {
            text: 'Nothing. Bids are noise',
            why: 'Some are. But few people stop at exactly 20 without a reason, and the information is free.',
          },
        ],
      },
      do: 'pickup; declare C H10 DK',
      text: 'Right looks at the skat, puts two cards away and says *Kreuz*. Of the eleven trumps you hold three: ♠J, ♣10 and ♣Q. Eight are out.',
      think:
        '♠J is mine. So the declarer plays with one, for 24, or without two and more, for at least 36. The first tricks will show which.',
    },
    {
      do: 'C9 C10 C8',
      text: 'Right leads a small trump. The declarer has already played, so ♣10 can only be beaten by your partner. Ten points for you two.',
      think:
        'With ♣J and strong trumps behind it the declarer would start from the top. This looks like somebody who is missing jacks. Six trumps are out.',
    },
    {
      do: 'D8 D10 DQ',
      text: 'You lead ♦8. Your partner plays next, so a short suit, and this one is a single card. ♦10 wins, and ♦Q falls: 13 points, 23 together.',
      think:
        '♦Q is worth three points, and nobody gives them away while there is a seven in the hand. No smaller diamond over there. No ace either, it would have taken my partner’s ten. At most ♦K is left.',
      say: 'freunde-kurz',
    },
    {
      do: 'D7 DJ S7',
      text: 'Your partner brings diamonds back, and the declarer trumps with ♦J. You could go over it with ♠J. For two points? You throw ♠7 and keep the jack for something fat.',
      think:
        'No diamonds: the first box is ticked. So ♦A is almost certainly with my partner, who saw ♦Q fall and was right to keep it. It would have been trumped. Five trumps are out.',
    },
    {
      do: 'C7 CQ CJ',
      text: 'Right leads a small trump again. You play ♣Q, and your partner puts ♣J on it. Five points, 28 together.',
    },
    {
      ask: {
        q: 'Your queen was winning already. What does ♣J from your partner tell you?',
        options: [
          {
            text: 'It was the last trump and had to be played',
            right: true,
            why: 'Trumps were led, so trumps had to be followed. With a second one in the hand nobody spends ♣J on a trick that is yours already.',
          },
          {
            text: 'My partner wanted to lead',
            why: 'It works out that way, but the highest trump of all is too dear for it. The simple reason is the right one: there was nothing else to follow with.',
          },
          {
            text: 'It was a mistake',
            why: 'The last explanation to try. Look first for a hand in which the card makes sense.',
          },
        ],
      },
      text: 'So your partner has no trumps left. You hold ♠J, seven have been played, and three are missing: ♥J, ♣A and ♣K. Nobody puts trumps into the skat. All three are with the declarer.',
      think:
        'Six cards over there. Three of them have a name now. The other three are spades or hearts, because diamonds are gone.',
    },
    {
      do: 'D9 CA SJ',
      text: 'Your partner leads a diamond again. The declarer trumps with ♣A, which only ♠J can beat. That is a mistake, and ♣J has just told all of you why: whoever has to spend it has no second trump, so ♠J can only be with you. 13 points, 41 together.',
      think:
        'That is what I kept the jack for. Left over there: ♥J, ♣K and three cards without a name.',
    },
    {
      ask: {
        q: 'You lead, and you have only hearts and spades left. Which suit?',
        options: [
          {
            text: 'Hearts',
            right: true,
            why: 'Your partner bid 20. If the declarer follows, your partner is strong there. If not, you know that as well, and it costs a trump.',
          },
          {
            text: 'Spades, my longest suit',
            why: 'You hold ten and queen and see neither ace nor king. They may well be with the declarer, who would be glad to play last to this trick.',
          },
        ],
      },
      do: 'H8 HQ HJ',
      text: '♥8, ♥Q, and the declarer trumps with ♥J. Five points for the other side, and the last piece of the puzzle for you.',
      think:
        'No hearts. The second box. Four cards left over there: ♣K and three spades. I hold ♠10 ♠Q ♠8, ♠7 is gone, so ♠A ♠K ♠9 are missing. That is the whole hand.',
    },
    {
      do: 'S9',
      text: 'The declarer leads ♠9 and hopes to lose it cheaply. You have 41 together and need 19 more.',
      think:
        'My partner has no spades, because all three missing ones are with the declarer. And I know the rest: six cards I have not seen, ♥A ♥10 ♥K ♥7 ♦A ♦K. Four are with my partner, two in the skat.',
    },
    {
      ask: {
        q: 'Which spade do you put on ♠9? Your partner plays last.',
        options: [
          {
            text: '♠10',
            right: true,
            why: 'Three fulls are missing: ♥A, ♥10 and ♦A. Even a declarer who puts aces away can hide only two of them. So your partner has one and will put it on your trick. Ten and at least ten more: 41 becomes 61 or 62.',
          },
          {
            text: '♠Q, and the ten stays guarded',
            why: 'It wins the trick, and it is what you normally do with a ten under ace and king. But it makes 55 at best, and then only ♥9 as the next lead wins the game. ♠10 ends it now.',
          },
          {
            text: '♠8, a cheap one',
            why: 'Then ♠9 wins a trick it should never have won. This one is yours, so take it.',
          },
        ],
      },
      do: 'S10 DA',
      text: '♠10, and ♦A from your partner. 21 points, 62 together. The declarer is beaten in the seventh trick.',
    },
    {
      do: 'H9 HA CK',
      text: 'The rest is for the record. The declarer trumps ♥A: 22 points in tricks, and whatever lies in the skat on top.',
    },
    {
      do: 'SA S8 H7; SK SQ HK',
      text: '♠A and ♠K make it 44 in tricks. In the skat are ♥10 and ♦K, fourteen more: 62 to 58. The game was without two, three times twelve, 36. It costs the declarer 72.',
      think:
        'Now the ten cards, from memory: ♥J ♦J ♣A ♣K ♣9 ♣7, ♠A ♠K ♠9, ♦Q. And the skat I could have named before it was turned over: the two cards my partner never showed.',
      say: 'gutes-pferd',
    },
  ],
  takeaways: [
    'A bid, two voids and one forced jack: after six tricks the declarer’s hand was complete.',
    'Count places as well as cards. A skat of two cards cannot hide three fulls.',
    'Normally you guard a ten. Knowing the cards tells you when to spend it.',
  ],
}

export const OUVERT_GAMES: Walkthrough[] = [SIX_TRICKS]
