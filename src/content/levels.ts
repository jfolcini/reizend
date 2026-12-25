/**
 * The levels climb the way the games do: ♦ 9, ♥ 10, ♠ 11, ♣ 12, then Kontra, Grand and open cards. The last one is about
 * what is left when nobody wants to play: Ramsch and the other rules of the pub.
 */
export type LevelId = 'karo' | 'herz' | 'pik' | 'kreuz' | 'kontra' | 'grand' | 'ouvert' | 'ramsch';

export interface Level {
  id: LevelId;
  n: number;
  /** German name of the level, set large. */
  de: string;
  /** What the word means, for the curious. */
  gloss: string;
  title: string;
  titleDe: string;
  /** What you can do afterwards. */
  promise: string;
  minutes: number;
}

export const LEVELS: readonly Level[] = [
  {
    id: 'karo',
    n: 1,
    de: 'Karo',
    gloss: 'diamonds, the cheapest suit: 9',
    title: 'The basics',
    titleDe: 'die Grundlagen',
    promise: 'You can follow a game, take tricks legally and know who won.',
    minutes: 15,
  },
  {
    id: 'herz',
    n: 2,
    de: 'Herz',
    gloss: 'hearts: 10',
    title: 'Bidding',
    titleDe: 'das Reizen',
    promise: 'You can say "achtzehn", know what it commits you to, and work out any game value in your head.',
    minutes: 15,
  },
  {
    id: 'pik',
    n: 3,
    de: 'Pik',
    gloss: 'spades: 11',
    title: 'Your hand and the skat',
    titleDe: 'dein Blatt und der Skat',
    promise: 'You can tell a game from a trap, and you know which two cards to put away.',
    minutes: 20,
  },
  {
    id: 'kreuz',
    n: 4,
    de: 'Kreuz',
    gloss: 'clubs, the dearest suit: 12',
    title: 'Playing alone',
    titleDe: 'allein spielen',
    promise: 'You make a plan for 61 before the first card and bring it home.',
    minutes: 20,
  },
  {
    id: 'kontra',
    n: 5,
    de: 'Kontra',
    gloss: 'what a defender says who does not believe you',
    title: 'Defending together',
    titleDe: 'das Gegenspiel',
    promise: 'You lead, smear and discard the way your partner expects.',
    minutes: 20,
  },
  {
    id: 'grand',
    n: 6,
    de: 'Grand',
    gloss: 'only the four jacks are trumps: 24',
    title: 'Grand and Null',
    titleDe: 'Grand und Null',
    promise: 'You recognize the two special games, play them and break them.',
    minutes: 20,
  },
  {
    id: 'ouvert',
    n: 7,
    de: 'Ouvert',
    gloss: 'open: all cards on the table',
    title: 'Reading the table',
    titleDe: 'Karten lesen',
    promise: 'You play closed cards as if they were open, and know what everybody is supposed to do next.',
    minutes: 25,
  },
  {
    id: 'ramsch',
    n: 8,
    de: 'Ramsch',
    gloss: 'junk: what is left when nobody wants to play',
    title: 'The rules of the pub',
    titleDe: 'die Regeln der Kneipe',
    promise:
      'You say Kontra at the right moment, survive a Ramsch, and know what to ask before the first deal.',
    minutes: 20,
  },
];

export const level = (id: LevelId): Level => LEVELS.find((l) => l.id === id)!;

/** The title inside a sentence or after a colon: lower case unless it starts with the name of a game. */
export const inlineTitle = (l: Level): string =>
  l.title.startsWith('Grand') ? l.title : l.title.charAt(0).toLowerCase() + l.title.slice(1);
