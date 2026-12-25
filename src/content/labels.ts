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
  'Try again': 'Neuer Versuch',

  // Screens
  Options: 'Einstellungen',
  Path: 'Lernpfad',
  Phrases: 'Sprüche',
  Play: 'Spielen',
  'Play a deal': 'Ein Spiel machen',
  Practice: 'Üben',
  Train: 'Üben',

  // At the table
  Bid: 'Reizen',
  Forehand: 'Vorhand',
  Middlehand: 'Mittelhand',
  Pass: 'Weg',
  'Put them away': 'Drücken',
  Rearhand: 'Hinterhand',
  Trump: 'Trumpf',
  'Trumps out': 'Trümpfe draußen',
  'Jacks out': 'Buben draußen',
  Declarer: 'Alleinspieler',
  You: 'Du',
  'You two': 'Ihr beide',
  They: 'Die anderen',
  Left: 'Links',
  Right: 'Rechts',
  'Your hand': 'Dein Blatt',
  'Before the game': 'Vor dem Spiel',

  // Behind the name of a player: "Left leads", "Links spielt aus"
  declarer: 'Alleinspieler',
  partner: 'Partner',
  lead: 'spielst aus',
  leads: 'spielt aus',
} as const;

export type LabelText = keyof typeof LABELS;

/** The three at the table, clockwise from your own chair. */
export const SEAT_NAME = ['You', 'Left', 'Right'] as const satisfies readonly LabelText[];

/** Things that are counted: "Hand 2 of 5", "Blatt 2 von 5". */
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
