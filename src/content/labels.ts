// Long words for narrow places: they may be cut where the soft hyphen stands.
const ALLEINSPIELER = 'Allein\u00adspieler';
const GEGENSPIELER = 'Gegen\u00adspieler';

/**
 * What stands on buttons and tabs and above lists, in both languages. Labels that occur once are written where they stand
 * (<Both>); these occur in several places and should be called the same everywhere (<Label>).
 */
export const LABELS = {
  // Going on and back
  Again: 'Noch einmal',
  Back: 'Zurück',
  'Back to practice': 'Zurück zum Üben',
  'Back to the path': 'Zurück zum Lernpfad',
  Check: 'Prüfen',
  'From the start': 'Von vorn',
  'Go on': 'Weiter',
  Next: 'Weiter',
  'Next hand': 'Nächstes Blatt',
  'Next puzzle': 'Nächste Aufgabe',
  'Next question': 'Nächste Frage',
  'Next round': 'Nächste Runde',
  'Next thought': 'Nächster Gedanke',
  'Next trick': 'Nächster Stich',
  'See the result': 'Zum Ergebnis',
  Start: 'Los',
  'Start over': 'Neu anfangen',
  'Try again': 'Neuer Versuch',

  // What became of an answer
  'Right.': 'Richtig.',
  'Not quite.': 'Nicht ganz.',
  'Yes.': 'Ja.',
  'No.': 'Nein.',
  'Not the best.': 'Nicht das Beste.',
  'Lost.': 'Verloren.',
  won: 'gewonnen',
  lost: 'verloren',
  'Playable.': 'Geht auch.',
  'Think again.': 'Überleg noch mal.',

  // What became of an exercise
  begun: 'angefangen',
  done: 'geschafft',
  read: 'gelesen',
  solved: 'gelöst',
  'try again': 'noch einmal',
  watched: 'gesehen',

  // Choices
  Shown: 'Sichtbar',
  Hidden: 'Ausgeblendet',

  // Screens
  'Mixed set': 'Gemischte Aufgaben',
  Options: 'Einstellungen',
  Path: 'Lernpfad',
  Phrases: 'Sprüche',
  Play: 'Spielen',
  'Play a deal': 'Ein Spiel machen',
  Practice: 'Üben',
  Read: 'Lesen',
  'Read again': 'Noch mal lesen',
  Train: 'Üben',

  // At the table
  Bid: 'Reizen',
  Forehand: 'Vorhand',
  Middlehand: 'Mittelhand',
  Pass: 'Weg',
  'Put them away': 'Drücken',
  Rearhand: 'Hinterhand',
  Trump: 'Trumpf',
  Trumps: 'Trümpfe',
  'Trumps out': 'Trümpfe draußen',
  'Jacks out': 'Buben draußen',
  Declarer: ALLEINSPIELER,
  Defenders: GEGENSPIELER,
  Partner: 'Partner',
  You: 'Du',
  'You two': 'Ihr beide',
  They: 'Die anderen',
  Left: 'Links',
  Right: 'Rechts',
  'He plays next': 'Er kommt als Nächster',
  'He plays last': 'Er kommt zuletzt',
  'Your hand': 'Dein Blatt',
  'Before the game': 'Vor dem Spiel',

  with: 'mit',
  without: 'ohne',

  // The phrasebook
  Sayings: 'Sprüche',
  Words: 'Wörter',
  Cards: 'Karten',
  Numbers: 'Zahlen',
  Sentences: 'Sätze',

  // Under a position
  'How a player thinks here': 'So denkt ein Spieler',
  Hint: 'Tipp',
  'Hide their cards': 'Karten verdecken',
  'Show all cards': 'Alle Karten zeigen',
  'Watch the rest': 'Rest ansehen',
  'Play it out': 'Zu Ende spielen',
  'Solve it again': 'Noch einmal lösen',
  'Back to the question': 'Zurück zur Frage',
  'Put away': 'Gedrückt',

  forehand: 'Vorhand',
  middlehand: 'Mittelhand',
  rearhand: 'Hinterhand',

  // Behind the name of a player: "Left leads", "Links spielt aus"
  declarer: ALLEINSPIELER,
  partner: 'Partner',
  alone: 'allein',
  lead: 'spielst aus',
  leads: 'spielt aus',
  'take it': 'machst ihn',
  'takes it': 'macht ihn',
  'plays next': 'als Nächster',
  'plays last': 'als Letzter',

  // Under a card: "leads", "spielt aus"
  'you lead': 'du spielst aus',
  second: 'als Zweiter',
  last: 'als Letzter',
  follows: 'bedient',
  'has to follow': 'muss bedienen',
  led: 'ausgespielt',
  trumps: 'sticht',
  'throws away': 'wirft ab',
} as const;

export type LabelText = keyof typeof LABELS;

/** The three at the table, clockwise from your own chair. */
export const SEAT_NAME = ['You', 'Left', 'Right'] as const satisfies readonly LabelText[];

/** Things that are counted: "Hand 2 of 5", "Blatt". */
export const COUNTED = {
  Auction: 'Reizen',
  Hand: 'Blatt',
  Number: 'Zahl',
  Question: 'Frage',
  Round: 'Runde',
  Step: 'Schritt',
  Trick: 'Stich',
} as const;

export type CountedThing = keyof typeof COUNTED;
