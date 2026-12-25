import type { Walkthrough } from '../walkthrough.ts';
import type { Spot } from './kreuz.ts';

/** Positions of level 5. You defend, hearts are trumps. */
export const KONTRA_SPOTS = {
  /** Partner has the trick for certain. Which full goes on it? */
  whichFull: {
    game: 'H',
    declarer: 1,
    hands: ['CA C9 SK S9 S8 D10', 'DA D9 D7 HA H10', 'CK C8 SA S10 HK'],
    skat: 'C10 SQ',
    leader: 1,
    trick: 'DJ CJ',
    declarerHas: 20,
  },
  /** Partner is winning, but the declarer has not played yet. */
  notYet: {
    game: 'H',
    declarer: 1,
    hands: ['C9 C8 D10 DQ', 'H10 DA DK D8', 'SK D9 D7'],
    skat: 'C10 CQ',
    leader: 2,
    trick: 'SQ',
    declarerHas: 46,
  },
  /** Partner's trick, and trumps in your hand. */
  leaveIt: {
    game: 'H',
    declarer: 2,
    hands: ['HJ DJ HK SQ D9 D7', 'SA S10 S9 CK DK', 'CJ HA H10 HQ H9'],
    skat: 'SK D8',
    leader: 1,
    trick: 'CQ S7',
    declarerHas: 20,
  },
  /** The declarer leads a small card and you play second. */
  second: {
    game: 'H',
    declarer: 2,
    hands: ['S7 CA CQ DK D9', 'SK SQ S8 C10 CK', 'SJ HA HQ H8'],
    skat: 'C7 D10',
    leader: 2,
    trick: 'D8',
    declarerHas: 16,
  },
  /**
   * Ace and ten of diamonds are gone, and nobody but you has one left. Once more the king, or a spade? The same cards twice:
   * everything depends on where the declarer sits.
   */
  deadLast: {
    game: 'H',
    declarer: 2,
    hands: ['DK S9 S8', 'SQ HA H10', 'S7 HJ HK'],
    skat: 'DQ CQ',
    leader: 0,
    trick: '',
    declarerHas: 46,
  },
  deadNext: {
    game: 'H',
    declarer: 1,
    hands: ['DK S9 S8', 'S7 HJ HK', 'SQ HA H10'],
    skat: 'DQ CQ',
    leader: 0,
    trick: '',
    declarerHas: 46,
  },
  /** He leads a trump and you cannot follow. Two sevens, and it matters which one goes. */
  sevens: {
    game: 'H',
    declarer: 1,
    hands: ['SA S8 S7 D7', 'H9 C7 DK', 'SK DA D8'],
    skat: 'S10 SQ',
    leader: 1,
    trick: 'H8 C9',
    declarerHas: 55,
  },
  /** Forty points together, one diamond trick left to win. */
  sharp: {
    game: 'H',
    declarer: 2,
    hands: ['D10 D8 C9 S7', 'DA C7 S9 S8', 'H10 H9 DK C8'],
    skat: 'SK SQ',
    leader: 0,
    trick: '',
    declarerHas: 45,
  },
} as const satisfies Record<string, Spot>;

/** Lines from the open positions above, best play by everybody after the first card. */
export const DEAD_LINES = {
  last: [
    {
      label: '♦K, the highest diamond',
      de: 'Karo-König, das höchste Karo',
      cards: 'DK HA S7 SQ HK S9 HJ S8 H10',
      text: 'Your partner has to decide first and trumps. The declarer sees it, and ♠7, his only loser, goes away on it. Whatever your partner does, the last word is his.',
    },
    {
      label: '♠9, another suit',
      de: 'Pik-Neun, eine andere Farbe',
      cards: 'S9 SQ S7 HA HJ S8 HK DK H10',
      text: 'Now he has to follow with ♠7, and your partner takes it. ♦K goes on the last trick, which your partner wins with ♥10.',
    },
  ],
  next: [
    {
      label: '♦K, the highest diamond',
      de: 'Karo-König, das höchste Karo',
      cards: 'DK HK HA SQ S9 S7 H10 S8 HJ',
      text: 'Now he has to decide before your partner. He trumps with ♥K, and your partner goes over it with ♥A: 19 points. If he throws ♠7 away instead, he ends no better.',
    },
    {
      label: '♠9, another suit',
      de: 'Pik-Neun, eine andere Farbe',
      cards: 'S9 S7 SQ HA S8 HK H10 DK HJ',
      text: 'He follows with ♠7, which was a loser anyway. In the end ♦K falls under his jack, and you are two points short.',
    },
  ],
} as const;

export const SEVENS_LINES = [
  {
    label: '♠7, from three spades',
    de: 'Pik-Sieben, von drei Pik',
    cards: 'S7 DK DA D7 SK S8 H9 C7 D8 SA',
    text: 'He leads ♦K at once. Your partner takes it, but you have to follow with ♦7, and the trick is worth 15. Your ♠A falls in the last trick, to a seven.',
  },
  {
    label: '♦7, the only diamond',
    de: 'Karo-Sieben, das einzige Karo',
    cards: 'D7 H9 D8 S7 C7 SK S8 DK DA SA',
    text: 'He plays his last trump and the last club first, but in the end ♦K has to come. Your partner takes it, and because you have no diamond left, ♠A goes on it: 26.',
  },
] as const;

export const SHARP_LINES = [
  {
    label: '♦8, keep the ten safe',
    de: 'Karo-Acht, die Zehn bleibt sicher',
    cards: 'D8 DA DK S8 C8 S7 S9 H9 C9 H10 D10 C7',
    text: 'Your partner wins 15 points. After that he leaves you one empty trick, and the ten dies under a trump in the end.',
  },
  {
    label: '♦10',
    de: 'Karo-Zehn',
    cards: 'D10 DA DK S8 C8 S7 S9 H9 D8 H10 C9 C7',
    text: 'Ace, ten and king in one trick: 25. You had 40 and needed 20.',
  },
] as const;

/** The opening lead of the title picture: one deal, two seating orders. */
export const LEAD_DEAL = {
  you: 'HQ H7 SQ S7 C9 DA D10 D9 D8 D7',
  declarer: 'CJ SJ DJ HK H9 SA S9 C10 CK CQ',
  partner: 'HJ HA H10 H8 S10 SK S8 CA C8 C7',
  skat: 'DK DQ',
} as const;

export interface LeadLine {
  /** What the other two play on your card, in the order of their seats. */
  answers: string;
  /** What the defenders get in the end with best play from there. */
  ours: number;
  text: string;
}
export interface LeadChoice {
  id: 'long' | 'ace' | 'ten' | 'single' | 'middle' | 'queen' | 'trump' | 'high-trump';
  /** The cards of the hand this is about. */
  cards: string;
  /** What kind of card that is, behind its name. */
  kind: string;
  /** Declarer plays right after you. */
  next: LeadLine;
  /** Partner plays right after you, the declarer last. */
  last: LeadLine;
}

export const LEAD_CHOICES: readonly LeadChoice[] = [
  {
    id: 'long',
    cards: 'D9 D8 D7',
    kind: 'a small one from the long suit',
    next: {
      answers: 'H9 H10',
      ours: 73,
      text: 'He has no diamonds and must decide before your partner does. He trumps small, your partner trumps higher.',
    },
    last: {
      answers: 'C7 S9',
      ours: 57,
      text: 'Your partner has to commit himself first and throws a club. The declarer sees an empty trick and gets rid of ♠9 for nothing.',
    },
  },
  {
    id: 'ace',
    cards: 'DA',
    kind: 'the ace from five',
    next: {
      answers: 'SJ C7',
      ours: 69,
      text: 'With five of them in your own hand he often has none. Here he trumps your ace with ♠J, and your partner cannot go over that. ♦7 asks the same question for nothing.',
    },
    last: {
      answers: 'C7 HK',
      ours: 52,
      text: 'With five of them in your own hand he often has none. He waits for your partner’s card, and then a small trump is enough for your ace.',
    },
  },
  {
    id: 'ten',
    cards: 'D10',
    kind: 'with the ace beside it',
    next: {
      answers: 'SJ C7',
      ours: 70,
      text: 'As good as the ace, and trumped like the ace: he has no diamonds.',
    },
    last: {
      answers: 'C7 HK',
      ours: 53,
      text: 'As good as the ace, and trumped like the ace: he has no diamonds.',
    },
  },
  {
    id: 'single',
    cards: 'C9',
    kind: 'the single card',
    next: {
      answers: 'CQ CA',
      ours: 69,
      text: 'Your partner has the ace. He leads clubs again, the declarer has to follow, and you trump.',
    },
    last: {
      answers: 'CA CQ',
      ours: 63,
      text: 'The same idea works from here: ace, clubs again, and you trump. The single card beats him in both seats.',
    },
  },
  {
    id: 'middle',
    cards: 'S7',
    kind: 'from queen and seven',
    next: {
      answers: 'SA S8',
      ours: 64,
      text: 'He takes it with the ace. Nothing gained, and nothing ruined either.',
    },
    last: {
      answers: 'SK S9',
      ours: 59,
      text: 'Four points for your partner’s king. In the end you are one point short.',
    },
  },
  {
    id: 'queen',
    cards: 'SQ',
    kind: 'from queen and seven',
    next: {
      answers: 'SA S8',
      ours: 61,
      text: 'He takes it with the ace, and your queen goes with it. ♠7 would have been three points cheaper.',
    },
    last: {
      answers: 'SK SA',
      ours: 61,
      text: 'Your partner puts the king on it, and only the ace beats that. It is a fat trick for him, but now your partner’s ♠10 is the highest spade.',
    },
  },
  {
    id: 'trump',
    cards: 'H7',
    kind: 'a trump',
    next: {
      answers: 'SJ H8',
      ours: 63,
      text: 'You draw trumps for him. It still beats him, but with ten points less than the long suit.',
    },
    last: {
      answers: 'H10 DJ',
      ours: 56,
      text: 'You draw trumps for him, and your partner has to choose: the ten costs him a jack, the eight would let him win with the nine.',
    },
  },
  {
    id: 'high-trump',
    cards: 'HQ',
    kind: 'a trump',
    next: {
      answers: 'SJ H8',
      ours: 60,
      text: 'You draw trumps for him, and he gets three points for it. It is just enough.',
    },
    last: {
      answers: 'H10 DJ',
      ours: 56,
      text: 'You draw trumps for him, and your partner has to choose: the ten costs him a jack, the eight would leave the trick to his king.',
    },
  },
];

/**
 * From a game between three sampling players. With open cards and best play on both sides it ends 60 to 60, so every lead
 * and every smear counts.
 */
export const SIXTY_GAME: Walkthrough = {
  id: 'kontra-sixty',
  level: 'kontra',
  title: 'One trick at a time to sixty',
  titleDe: 'Stich für Stich bis sechzig',
  intro:
    'You defend from forehand against a decent heart game. The declarer sits on your left and plays right after you.',
  dealer: 2,
  hands: [
    'HQ H8 C10 CQ C7 SA S10 SK SQ DK',
    'CJ SJ DJ H10 H9 H7 CA S9 S8 DQ',
    'HJ HA HK C9 C8 S7 DA D10 D9 D8',
  ],
  skat: 'CK D7',
  steps: [
    {
      text: 'Your ten cards. No jack, two small trumps if hearts are played, but the four highest spades. Nothing to bid on, plenty to defend with.',
    },
    {
      do: 'bid 18; pass; pass',
      text: 'Left says *achtzehn*. You pass, and so does your partner on the right.',
    },
    {
      do: 'pickup; declare H DQ D7',
      text: 'He takes the skat, puts two cards away and announces hearts. From now on it is the two of you against him.',
      think: 'He plays next. That calls for my long suit.',
    },
    {
      ask: {
        q: 'You lead to the first trick. What do you play?',
        options: [
          {
            text: '♠A, from the long suit',
            right: true,
            why: 'Yes. He plays next, so it is your long suit, and you hold its four highest cards. Only a trump can take one of them from you.',
          },
          {
            text: '♦K, the single card',
            fine: true,
            why: 'The first thing to look for, and from your ten cards alone about as good as ♠A. But a king is worth four points, and this time he has no diamonds and trumps it.',
          },
          {
            text: '♣7, away from the ten',
            why: 'From ten, queen and small you do not lead the small one into the declarer. With ♣A and ♣K out, your ten needs both cards beside it.',
          },
          { text: '♥8, a trump', why: 'Drawing trumps is his job. Do not do it for him.' },
        ],
      },
      do: 'SA S8 S7',
      text: 'Everybody follows with a small one. Eleven points.',
      think: 'Seven spades in the suit. I hold four, two have fallen, one is still out.',
    },
    {
      do: 'S10 S9 DA',
      text: 'You go on with ♠10. The declarer follows again, and your partner has no spade left. The trick is safe, so he puts ♦A on it: 21 points, 32 together.',
      think: 'He threw the ace. From ace and ten the ace goes first, so he should still have ♦10.',
      say: 'gut-schmiert',
    },
    {
      ask: {
        q: 'Nobody has a spade any more except you. How do you go on?',
        options: [
          {
            text: '♠Q',
            right: true,
            why: 'Yes. Ace and ten are gone, but he plays next, and your partner is out of spades too. If he trumps, your partner can trump higher. If he throws something away, the trick is yours.',
          },
          {
            text: '♦K, because your partner threw a diamond',
            why: 'He threw the ace because it was worth eleven, not to ask for the suit. You do not know whether the declarer has a diamond. That he has no spade you do.',
          },
          {
            text: '♥8, to take his trumps',
            why: 'He wants to draw trumps anyway. Let him spend his own lead on it.',
          },
        ],
      },
      do: 'SQ DJ C9',
      text: 'He trumps with ♦J. A small trump would be risky, because your partner still plays after him. Your partner could beat the jack with ♥J, but five points are not worth it. He throws ♣9, from his shortest suit.',
      think: 'A jack for three points. One trump less in his hand.',
    },
    {
      do: 'CJ HJ H8',
      text: 'Now he draws trumps, from the top. ♣J takes ♥J and your ♥8.',
    },
    {
      do: 'SJ HK HQ',
      text: '♠J takes ♥K and your ♥Q. Nine points for him.',
      think:
        'Trumps: three jacks from him, ♥J and ♥K from my partner, ♥Q and ♥8 from me. Seven. Out are ♥A ♥10 ♥9 ♥7.',
    },
    {
      do: 'CA C8 C7',
      text: 'He cashes ♣A. You give ♣7 and keep ♣10 with ♣Q beside it.',
      think: 'I have not seen ♣K. If he holds it, my ten is the only card that can catch it.',
    },
    {
      do: 'H7 HA',
      text: 'He leads ♥7 to fetch the last high trump, and your partner takes it with ♥A.',
    },
    {
      ask: {
        q: 'The trick is safe. What do you put on it?',
        options: [
          {
            text: '♣10, ten points now',
            why: 'Tempting, and against some hands it would work. But ♣A is gone, so this ten is the highest club. Can it still win a trick? Yes, if he holds ♣K, which nobody has seen. Without the ten he wins the last three tricks.',
          },
          {
            text: '♦K',
            right: true,
            why: 'Yes. Four points from a card that has nothing else to do. The ten has a job.',
          },
          {
            text: '♣Q',
            why: 'One point less than the king, and it takes the company from your ten.',
          },
        ],
      },
      do: 'DK',
      text: 'Fifteen points. You have 47 together.',
      think: 'Thirteen to go.',
    },
    {
      do: 'D10 CQ H9',
      text: 'Your partner leads ♦10, not the nine. Three cards are left. ♥10 and ♥9 must be with the declarer, so he has exactly one other card. On an empty trick he would throw it away. On a ten he cannot afford that, and he has to trump.',
    },
    {
      do: 'H10 D9 SK',
      text: 'He plays his last trump and takes your ♠K.',
    },
    {
      do: 'CK D8 C10',
      text: 'And there it is, the one other card: ♣K. Your ten was waiting for it. Fourteen points, 61 together.',
      say: 'ente',
    },
    {
      text: 'He has 56 in tricks and 3 in the skat: 59, two short. He played well, and so did both of you. One smear in the wrong place and he makes it.',
      think:
        'Afterwards I name his ten cards: ♣J ♠J ♦J ♥10 ♥9 ♥7, ♣A ♣K, ♠9 ♠8. That is the best exercise there is.',
    },
  ],
  takeaways: [
    'He plays next: the long suit. Once he and your partner are both out of it, the same suit again.',
    'Your partner’s safe trick gets your points. A ten whose ace is gone stays in your hand if it can still win a trick.',
    'Sixty is enough. Count your points together from the first trick on.',
  ],
};

export const KONTRA_GAMES: Walkthrough[] = [SIXTY_GAME];
