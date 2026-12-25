/**
 * German for a table that plays by its own rules: what to ask before the first deal, and what is said while they are played.
 * Shown in lesson 8 and in the phrasebook of the trainer.
 */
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
      { de: 'Dann wird neu gegeben.', en: 'Then we deal again.', means: 'That is the official rule.' },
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
          'For one round everything counts double. Each table has its own list of reasons, so ask for the others too.',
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
