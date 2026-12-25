/**
 * A table that plays by its own rules: what to ask before the first deal, what is said while they are played (lesson 8 and the
 * phrasebook of the trainer), and hands on which somebody may say Kontra or Re (lessons 5 and 8).
 */
import { type Game, GRAND, HEARTS } from '../engine/index.ts';

export interface TableQuestion {
  de: string;
  en: string;
  /** What they may say, and what it means for you. */
  answers: readonly { de: string; en: string; means: string }[];
}

export const TABLE_QUESTIONS: readonly TableQuestion[] = [
  {
    de: 'Spielt ihr mit Kontra und Re?',
    en: 'Do you play with Kontra and Re?',
    answers: [
      {
        de: 'Ja, klar.',
        en: 'Sure.',
        means: 'Anybody who thinks you will lose can double your game. A thin bid gets more expensive.',
      },
      { de: 'Nein.', en: 'No.', means: 'Then every game counts what it is worth, as in level 2.' },
    ],
  },
  {
    de: 'Wer darf Kontra sagen?',
    en: 'Who may say Kontra?',
    answers: [
      {
        de: 'Nur wer gereizt hat.',
        en: 'Only those who have bid.',
        means: 'Then your *weg* at 18 also gives up the right to double.',
      },
      { de: 'Jeder.', en: 'Everybody.', means: 'Both defenders, whatever they said in the auction.' },
    ],
  },
  {
    de: 'Was ist, wenn alle passen?',
    en: 'What if everybody passes?',
    answers: [
      {
        de: 'Dann spielen wir Ramsch.',
        en: 'Then we play Ramsch.',
        means: 'Everybody alone, and the most points lose. So *weg* is no longer free.',
      },
      {
        de: 'Eingepasst, der Nächste gibt.',
        en: 'Passed in, the next one deals.',
        means: 'That is the official rule.',
      },
    ],
  },
  {
    de: 'Wird beim Ramsch geschoben?',
    en: 'Is the skat handed round before a Ramsch?',
    answers: [
      {
        de: 'Ja.',
        en: 'Yes.',
        means:
          'That is *Schieberamsch*. Everybody may exchange two cards with the skat before the first trick.',
      },
      { de: 'Nein.', en: 'No.', means: 'The skat stays face down until the end.' },
    ],
  },
  {
    de: 'Wer bekommt beim Ramsch den Skat?',
    en: 'Who gets the skat in a Ramsch?',
    answers: [
      {
        de: 'Der letzte Stich.',
        en: 'The last trick.',
        means:
          'The most usual rule, and the one on this page. Whoever wins the last trick gets the two cards on top.',
      },
      {
        de: 'Der Verlierer.',
        en: 'The loser.',
        means:
          'Whoever has the most points gets the skat as well. The last trick is then a trick like any other.',
      },
      { de: 'Keiner.', en: 'Nobody.', means: 'The skat is not counted.' },
    ],
  },
  {
    de: 'Spielt ihr Bockrunden?',
    en: 'Do you play Bock rounds?',
    answers: [
      {
        de: 'Ja, nach einem Spaltarsch.',
        en: 'Yes, after a 60 to 60.',
        means:
          'A *Spaltarsch*, split ass, is a game that ends 60 to 60. The word is coarse, and everybody uses it. For one round everything counts double. Each table has its own list of reasons, so ask for the others too.',
      },
      { de: 'Nein.', en: 'No.', means: 'Good for the head at two in the morning.' },
    ],
  },
  {
    de: 'Worum spielen wir?',
    en: 'What do we play for?',
    answers: [
      {
        de: 'Um die nächste Runde.',
        en: 'For the next round.',
        means: 'The last on the sheet buys the drinks.',
      },
      {
        de: 'Einen Cent pro Punkt.',
        en: 'One cent per point.',
        means: 'Kontra and Re multiply that. A club game lost with both costs 192 points on the sheet.',
      },
    ],
  },
];

/** Heard during and after such a game: German, then English. */
export const TABLE_TALK: readonly (readonly [de: string, en: string])[] = [
  ['Wie spielt ihr das?', 'How do you play this?'],
  ['Wer hat Kontra gegeben?', 'Who said Kontra?'],
  ['Alle weg? Dann Ramsch.', 'Everybody out? Then it is a Ramsch.'],
  ['Ich schiebe.', 'I hand the skat on unseen.'],
  ['Wer hat den letzten Stich?', 'Who has the last trick?'],
  ['Wie viele Augen hast du?', 'How many points do you have?'],
  ['Jungfrau, das zählt doppelt.', 'A maiden, that counts double.'],
];

/** One hand of the exercise "Would you say it?". */
export interface SpokenHand {
  /** Who has said what, in one or two sentences. */
  story: string;
  /** So that the hand is sorted as at the table. */
  game: Game;
  cards: string;
  /** What is asked: Kontra from a defender, Re from the declarer. */
  word: 'Kontra' | 'Re';
  /** Games won by the declarer, out of 100. */
  won: number;
  why: string;
}

/** Measured by lab/lesson-kontra.sh: around these ten cards the others were dealt again and again. */
export const SAID: readonly SpokenHand[] = [
  {
    story: 'Somebody plays hearts, you defend. ♣J, and two aces in the other suits.',
    game: HEARTS,
    cards: 'CJ HK H8 SA S10 DA D9 D7 C9 C8',
    word: 'Kontra',
    won: 85,
    why: 'The prettiest hand of them all, and no reason to say anything. The declarer knew that ♣J and two aces were missing and has bid all the same.',
  },
  {
    story: 'Hearts again. No ace this time. Two red jacks and three small hearts.',
    game: HEARTS,
    cards: 'HJ DJ H9 H8 H7 SQ S8 D9 CQ C8',
    word: 'Kontra',
    won: 48,
    why: 'It looks like nothing, and it is a Kontra. Five trumps are yours, so the declarer has six at most and must draw yours one by one.',
  },
  {
    story: 'Hearts. Four trumps, and something in every suit.',
    game: HEARTS,
    cards: 'SJ HA H9 H8 SK S9 DQ D8 C10 C8',
    word: 'Kontra',
    won: 62,
    why: 'This is the line itself. Over many deals you would earn next to nothing, and the declarer learns where the trumps are.',
  },
  {
    story: 'Hearts, and the same four trumps. But no diamond.',
    game: HEARTS,
    cards: 'SJ HA H9 H8 SK SQ S9 S7 C10 C8',
    word: 'Kontra',
    won: 53,
    why: 'You trump the first diamond, and your partner leads the next one. An empty suit is worth about ten games in 100.',
  },
  {
    story: 'Somebody plays a Grand, you defend, with three aces.',
    game: GRAND,
    cards: 'CA C9 SA SK S8 DA D9 D7 H9 H8',
    word: 'Kontra',
    won: 88,
    why: 'Whoever says Grand without three aces has the jacks, and a long suit that runs. Your aces are three tricks at best. Even if you lead and cash them at once, the declarer wins 86 of 100.',
  },
  {
    story: 'Grand again. This time you hold two jacks and two aces.',
    game: GRAND,
    cards: 'SJ HJ SA SK S8 DA D10 C9 C8 H7',
    word: 'Kontra',
    won: 36,
    why: '♥J may fall to ♣J, and then ♠J is the highest. That is a certain trick, and the lead with it. Two aces are waiting for that.',
  },
  {
    story: 'Now you play alone, hearts, and a defender says *Kontra*. What does that change for this hand?',
    game: HEARTS,
    cards: 'CJ SJ HA H10 H9 H8 SA SK DA C9',
    word: 'Re',
    won: 97,
    why: 'That is with four of the five missing trumps in one hand, or all of them. They cost you two tricks, three if all five are together, and outside there is only ♣9 to lose and perhaps ♠K.',
  },
  {
    story: 'You play hearts, and again somebody says *Kontra*.',
    game: HEARTS,
    cards: 'SJ HJ HA HK H9 H8 SA SK D10 D7',
    word: 'Re',
    won: 49,
    why: 'Without the Kontra it wins 76 of 100. With four trumps or more on one side it is a coin toss. One doubling is enough, so play on.',
  },
];

/** One rule for all jacks in a Ramsch. Lesson, coach and drills use these words. */
export const JACKS_IN_A_RAMSCH =
  'The highest jack that is still out takes a trick in any case. Let it be an empty one, as long as you keep a small card to get out afterwards. Every other jack waits until a higher one falls. None of them may be your last card.';
