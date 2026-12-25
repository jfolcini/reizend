/** Names of the exercises, in course order. The ids are used in links; keep them. */
import type { LevelId } from '../../content/levels.ts';

export interface DrillInfo {
  id: string;
  level: LevelId;
  /** Sentence case, two to five words. */
  title: string;
  titleDe: string;
  /** What it trains, one line. */
  blurb: string;
}

export const INFO = [
  {
    id: 'who-takes-it',
    level: 'karo',
    title: 'Who takes the trick?',
    titleDe: 'Wer macht den Stich?',
    blurb: 'Read three cards and know the winner before anybody picks them up.',
  },
  {
    id: 'legal-cards',
    level: 'karo',
    title: 'What may you play?',
    titleDe: 'Was darfst du spielen?',
    blurb: 'Find every card the rules allow. The jacks make it interesting.',
  },
  {
    id: 'add-points',
    level: 'karo',
    title: 'Add up the points',
    titleDe: 'Augen zählen',
    blurb: 'Count a pile of cards in blocks of 21, 25 and 20.',
  },
  {
    id: 'matadors',
    level: 'herz',
    title: 'With or without',
    titleDe: 'Mit oder ohne',
    blurb: 'Count the unbroken run of top trumps you hold, or the one you are missing.',
  },
  {
    id: 'game-value',
    level: 'herz',
    title: 'What is it worth?',
    titleDe: 'Was ist das Spiel wert?',
    blurb: 'Work out the value of a game, then hear how it is said at the table.',
  },
  {
    id: 'spoken-bids',
    level: 'herz',
    title: 'Numbers by ear',
    titleDe: 'Zahlen nach Gehör',
    blurb: 'Hear zwo, sieben or vier, know the number and the game behind it.',
  },
  {
    id: 'how-high',
    level: 'herz',
    title: 'How high may you go?',
    titleDe: 'Wie hoch darfst du reizen?',
    blurb: 'The last number your game covers, and what the skat can do to it.',
  },
  {
    id: 'is-it-a-game',
    level: 'pik',
    title: 'Is it a game?',
    titleDe: 'Ist das ein Spiel?',
    blurb: 'Judge ten cards, then compare with the club count and the computer.',
  },
  {
    id: 'what-to-put-away',
    level: 'pik',
    title: 'What to put away',
    titleDe: 'Was drückst du?',
    blurb: 'You hold twelve cards and the game is named. Two go into the skat.',
  },
  {
    id: 'trump-countdown',
    level: 'kreuz',
    title: 'Trump countdown',
    titleDe: 'Trümpfe zählen',
    blurb: 'Tricks go by at your pace. How many trumps are still out?',
  },
  {
    id: 'running-points',
    level: 'kreuz',
    title: 'Keep the running count',
    titleDe: 'Augen mitzählen',
    blurb: 'Add up the points of one side, trick by trick.',
  },
  {
    id: 'plan-61',
    level: 'kreuz',
    title: 'Make a plan for 61',
    titleDe: 'Ein Plan für 61',
    blurb: 'Trumps out, points in the skat, losers: the numbers before the first card.',
  },
  {
    id: 'first-lead',
    level: 'kontra',
    title: 'Your first lead',
    titleDe: 'Dein erstes Ausspiel',
    blurb: 'You defend and lead to the first trick. Pick the card.',
  },
  {
    id: 'smear-or-save',
    level: 'kontra',
    title: 'Smear or save?',
    titleDe: 'Schmieren oder sparen?',
    blurb: 'Your partner is winning the trick. What do you put on it?',
  },
  {
    id: 'who-is-void',
    level: 'kontra',
    title: 'Who has none left?',
    titleDe: 'Wer hat keine mehr?',
    blurb: 'Notice who could not follow, and in which suit.',
  },
  {
    id: 'lead-no-trump',
    level: 'grand',
    title: 'Lead against Grand and Null',
    titleDe: 'Ausspielen gegen Grand und Null',
    blurb: 'You defend and lead to the first trick. Aces, or the hole in a Null?',
  },
  {
    id: 'grand-or-suit',
    level: 'grand',
    title: 'Which game is it?',
    titleDe: 'Welches Spiel ist es?',
    blurb: 'Grand, suit or Null: pick the one that pays best in the long run.',
  },
  {
    id: 'watertight',
    level: 'grand',
    title: 'Is it watertight?',
    titleDe: 'Ist die Farbe sicher?',
    blurb: 'Find the hole in a Null suit before the defenders do.',
  },
  {
    id: 'stops-at',
    level: 'ouvert',
    title: 'What the bid gives away',
    titleDe: 'Was das Reizen verrät',
    blurb: 'Somebody drops out after 27. What is in that hand?',
  },
  {
    id: 'rebuild-the-hand',
    level: 'ouvert',
    title: 'Rebuild the hand',
    titleDe: 'Das Blatt zusammensetzen',
    blurb: 'From tricks and voids to the cards the declarer must still hold.',
  },
  {
    id: 'last-three',
    level: 'ouvert',
    title: 'The last three cards',
    titleDe: 'Die letzten drei Karten',
    blurb: 'Place every card, then find the one that wins.',
  },
  {
    id: 'kontra-or-not',
    level: 'ramsch',
    title: 'Kontra or not?',
    titleDe: 'Kontra oder nicht?',
    blurb: 'A game has been named and you hold ten cards. Do you double?',
  },
  {
    id: 'which-card-is-the-danger',
    level: 'ramsch',
    title: 'Which card is the danger?',
    titleDe: 'Welche Karte ist gefährlich?',
    blurb: 'A Ramsch, and you cannot follow suit. What do you throw away?',
  },
] as const satisfies readonly DrillInfo[];

export type DrillId = (typeof INFO)[number]['id'];
export const infoOf = (id: DrillId): DrillInfo => INFO.find((d) => d.id === id)!;
