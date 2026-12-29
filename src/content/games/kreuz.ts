import type { Walkthrough } from '../walkthrough.ts'

/**
 * A position in the middle of a deal, as shown in the lessons on playing alone and on defending. Everything that is not
 * in a hand, on the table or put away has been played; `declarerHas` plus the defenders' points account for it.
 */
export interface Spot {
  /** Trump suit as in the action format: D H S C, or G. */
  game: 'D' | 'H' | 'S' | 'C' | 'G'
  declarer: 0 | 1 | 2
  /** Cards still in hand: you, left, right. */
  hands: [string, string, string]
  /** The two cards put away. */
  skat: string
  leader: 0 | 1 | 2
  /** On the table, in the order played. */
  trick: string
  /** The declarer's points so far, skat included. */
  declarerHas: number
}

/** Positions of level 4. You are the declarer, clubs are trumps. */
export const KREUZ_SPOTS = {
  /** Five cards left, two trumps out, one loser in hand. */
  loser: {
    game: 'C',
    declarer: 0,
    hands: ['CA C10 C9 C8 H8', 'SQ S8 HK HQ H9', 'CK SJ DQ D9 D8'],
    skat: 'D10 DK',
    leader: 0,
    trick: '',
    declarerHas: 40,
  },
  /** An empty trick in a suit you do not have. */
  thin: {
    game: 'C',
    declarer: 0,
    hands: ['C9 C8 SA SK H8', 'HA HK S10 S8', 'H10 HQ H9 S9'],
    skat: 'DK DQ',
    leader: 1,
    trick: 'D9 D8',
    declarerHas: 29,
  },
  /** The same hand, but twenty-one points on the table. */
  fat: {
    game: 'C',
    declarer: 0,
    hands: ['C9 C8 SA SK H8', 'HA HK S10 S8', 'H10 HQ H9 S9'],
    skat: 'DK DQ',
    leader: 1,
    trick: 'DA D10',
    declarerHas: 18,
  },
  /** Last seat, a fat trick, and a trump ten that wants to come home. */
  fulls: {
    game: 'C',
    declarer: 0,
    hands: ['CJ C10 C8 SA S8 H9 H7', 'HJ SK S9 HA HK D9', 'SJ CA S10 SQ H10 DQ'],
    skat: 'D10 D8',
    leader: 1,
    trick: 'DK DA',
    declarerHas: 18,
  },
  /** Ace, king and a small card with the ten still out. */
  low: {
    game: 'C',
    declarer: 0,
    hands: ['C9 C8 HA HK H7', 'H10 HQ H9 DA D10', 'SA S10 S7 H8 D7'],
    skat: 'DK DQ',
    leader: 0,
    trick: '',
    declarerHas: 28,
  },
  /** The last four tricks: when does the jack of clubs go? */
  helmsman: {
    game: 'C',
    declarer: 0,
    hands: ['CJ H9 H8 S8', 'HA H7 S7 D10', 'H10 SA DA D7'],
    skat: 'DK D8',
    leader: 0,
    trick: '',
    declarerHas: 42,
  },
} as const satisfies Record<string, Spot>

/** Both ways through the last four tricks, best play by everybody after the first card. */
export const HELMSMAN_LINES = [
  {
    label: '♣J first',
    de: 'Kreuz-Bube zuerst',
    cards: 'CJ H7 D7 H9 HA H10 S7 SA S8 DA H8 D10',
    text: 'They put a seven each on your best card. After that you have nothing left to stop them with.',
  },
  {
    label: '♥9 first',
    de: 'Herz-Neun zuerst',
    cards: 'H9 H7 H10 DA CJ D10 H8 HA D7 S7 SA S8',
    text: 'You give up a trick first. Now right has to lead from ♠A ♦A ♦7, and nothing helps him. He tries ♦A, left must put ♦10 on it, and ♣J catches both: 23 points with one card.',
  },
] as const

/**
 * Played by three sampling players and picked because the plan of the first minute (five losers, about fifty points) is
 * what decides it. Two cards were smoothed: right leads ♥K instead of ♥Q to the second trick, and so ♥Q falls to the fifth.
 */
export const LIMIT_GAME: Walkthrough = {
  id: 'kreuz-limit',
  level: 'kreuz',
  title: 'On the limit',
  titleDe: 'An der Grenze',
  intro:
    'A normal club game from last seat. The plan says that five tricks will be lost, and that this is just about allowed.',
  dealer: 0,
  hands: [
    'CJ DJ CA C10 C9 C8 S9 HA H8 DK',
    'SJ CQ SA S10 SQ S8 H9 H7 D8 D7',
    'HJ CK C7 S7 H10 HK HQ DA DQ D9',
  ],
  skat: 'SK D10',
  steps: [
    {
      text: 'You dealt, so you speak last and you will play last to the first trick. Six trumps with ♣J, ace and ten among them, and ♥A outside.',
      think:
        'Six trumps, ace and ten count double, one sure jack, one ace: that is a count of ten. With one, game two, times twelve: I can go to 24.',
    },
    {
      do: 'pass; bid 18; pass',
      text: 'Right passes, you say *achtzehn*, left passes as well. That was cheap.',
    },
    {
      do: 'pickup',
      text: 'The skat brings ♠K and ♦10. No new trump, no ace.',
    },
    {
      do: 'declare C D10 DK',
      text: 'You put ♦10 and ♦K away. Fourteen points are safe and you have no diamonds left. Clubs are trumps.',
      think:
        'Trumps out: five. In the skat: fourteen. Losers: two to the jacks above my ♦J and my small trumps, two spades, ♥8. Five tricks, about fifty points. Seventy for me. It works, but there is no room for a present.',
    },
    {
      do: 'D7 D9',
      text: 'Left leads ♦7, a short suit for his partner. Right plays ♦9 and keeps his ace: he is afraid that you trump it. He is right about that, but now the trick is empty.',
    },
    {
      ask: {
        q: 'Zero points on the table. You play last and have no diamonds. What now?',
        options: [
          {
            text: '♣10, to bring the ten home',
            why: 'Ten points, and then you have to lead with all five losers still in your hand. The ten gets a better chance later.',
          },
          {
            text: '♥8, one loser less',
            right: true,
            why: 'Yes. The trick costs nothing, and the heart is gone for good.',
          },
          {
            text: '♣8, the cheapest trump that wins',
            why: 'You would pay a trump for an empty trick, and still have five losers.',
          },
        ],
      },
      do: 'H8',
      text: 'You throw ♥8 away. They win a trick with nothing in it.',
      think: 'Five losers planned. The first one was free.',
    },
    {
      do: 'HK HA H7',
      text: 'Right leads ♥K from his long suit. Your ♥A is bare now, so it has to go, and it takes 15 points with it: 29.',
    },
    {
      ask: {
        q: 'Your lead. You hold six trumps, ♠K and ♠9. What do you play?',
        options: [
          {
            text: '♣J, to draw trumps',
            fine: true,
            why: 'The normal move and not a mistake. But the two spades stay with you, and the longer you wait, the more likely somebody has no spade left and throws an ace on them.',
          },
          {
            text: '♠9, a loser right now',
            right: true,
            why: 'Yes. Both still hold small cards and have to follow. And if left wins the trick, you will be last again.',
          },
          {
            text: '♣A, to start with something big',
            why: 'Two jacks are out. One of them takes your ace.',
          },
        ],
      },
      do: 'S9 S10 S7',
      text: 'Left takes it with ♠10. Ten points for them. He has to lead, his partner plays second, you play last.',
      think: 'I lost the trick to the player on my left. That is the right side to lose to.',
    },
    {
      do: 'SA DA SK',
      text: 'Left cashes ♠A. Right has no spades left and puts ♦A on it, and your ♠K falls: 26 points in one trick. They have 36.',
      think: 'Ugly, but it was in the plan. Two spade losers, and both are gone now.',
      say: 'waldfee',
    },
    {
      do: 'H9 HQ',
      text: 'Left goes on with ♥9, right adds ♥Q.',
    },
    {
      ask: {
        q: 'You have no hearts and play last. Which trump?',
        options: [
          {
            text: '♣8, it is enough',
            why: 'It wins the same three points. But then ♣10 stays behind, and two jacks are waiting for it.',
          },
          {
            text: '♣10',
            right: true,
            why: 'Yes. Nobody plays after you. This is the moment to bring the ten home.',
          },
          {
            text: '♣J, to be safe',
            why: 'You are safe with any trump. The old man is needed at the end.',
          },
        ],
      },
      do: 'C10',
      text: 'The ten is home. With ♥Q that makes 13 points and 42 in all.',
      think: 'Fourteen, twenty-nine, forty-two. Nineteen to go.',
    },
    {
      do: 'DJ CQ HJ',
      text: 'Now trumps, and with two jacks a jack goes first. Here it is the low one: you need ♣J for the last tricks, and ♦J is only good for forcing a higher jack out. Left gives ♣Q, right wins with ♥J: 7 points, 43 for them. Three trumps are still out: ♠J ♣K ♣7.',
    },
    {
      do: 'H10 C8 SJ',
      text: 'Right leads ♥10, and this time you sit in the middle. You trump with ♣8, left overtrumps with ♠J. Twelve points, 55 for them. That was the fifth lost trick.',
      think: 'They need five more. ♣K and ♣7 are out, I hold ♣J ♣A ♣9. No card may go wrong now.',
    },
    {
      do: 'D8 DQ',
      text: 'Left leads ♦8, right has to follow with ♦Q.',
    },
    {
      ask: {
        q: 'You hold ♣J ♣A ♣9, and ♣K and ♣7 are still out. Which trump?',
        options: [
          {
            text: '♣A, eleven points home',
            why: 'Then ♣J pulls ♣7, and in the last trick ♣K beats your nine. You end with 58.',
          },
          {
            text: '♣9',
            right: true,
            why: 'Yes. Nobody plays after you, and your two highest trumps are left for the two that are out.',
          },
          {
            text: '♣J, the safest',
            why: 'After that ♣A pulls one trump, and the other one beats your nine. 58 points are three too few.',
          },
        ],
      },
      do: 'C9',
      text: '♣9 is enough. 45.',
    },
    {
      do: 'CJ S8 C7',
      text: '♣J pulls ♣7. 47.',
    },
    {
      do: 'CA SQ CK',
      text: 'And ♣A catches ♣K, with ♠Q on top: 18 points in the last trick. 65 to 55.',
      say: 'enten-fett',
    },
    {
      text: 'You planned five lost tricks and about fifty points. You lost five tricks and 55 points. With one, game two, times twelve: you write down 24, although 18 was enough to get the game.',
      think:
        'No brilliant card anywhere. One loser thrown away for free, one ten brought home, two top trumps kept for the end.',
    },
  ],
  takeaways: [
    'The first lost trick cost nothing, because a loser went on it.',
    'Losers go early, while the others still have to follow with small cards.',
    'A ten comes home when nobody plays after you.',
  ],
}

export const KREUZ_GAMES: Walkthrough[] = [LIMIT_GAME]
