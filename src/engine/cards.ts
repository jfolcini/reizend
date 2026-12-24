/**
 * Cards are plain integers 0..31 so that a set of cards fits in one 32-bit mask:
 *
 *   card = suit * 8 + rank
 *
 * Suits ascend in Skat order (♦ < ♥ < ♠ < ♣). Ranks ascend in trump-game order
 * (7 8 9 Q K 10 A) with the jack on top of its suit, because that is where it
 * sits once a suit is trump. Null re-orders the ranks; see `nullRank`.
 */
export type Card = number;
export type Suit = 0 | 1 | 2 | 3;
export type Rank = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7;

export const DIAMONDS = 0 as Suit;
export const HEARTS = 1 as Suit;
export const SPADES = 2 as Suit;
export const CLUBS = 3 as Suit;
export const SUITS: readonly Suit[] = [0, 1, 2, 3];

export const R7 = 0;
export const R8 = 1;
export const R9 = 2;
export const RQ = 3;
export const RK = 4;
export const R10 = 5;
export const RA = 6;
export const RJ = 7;

/** Card points ("Augen", eyes) by rank index. The deck adds up to 120. */
export const RANK_POINTS: readonly number[] = [0, 0, 0, 3, 4, 10, 11, 2];

export const RANK_LABEL: readonly string[] = ['7', '8', '9', 'Q', 'K', '10', 'A', 'J'];
/** What is printed on a German deck: Bube, Dame, König, Ass. */
export const RANK_LABEL_DE: readonly string[] = ['7', '8', '9', 'D', 'K', '10', 'A', 'B'];
export const RANK_NAME: readonly string[] = ['seven', 'eight', 'nine', 'queen', 'king', 'ten', 'ace', 'jack'];
export const RANK_NAME_DE: readonly string[] = [
  'Sieben',
  'Acht',
  'Neun',
  'Dame',
  'König',
  'Zehn',
  'Ass',
  'Bube',
];

export const SUIT_SYMBOL: readonly string[] = ['♦', '♥', '♠', '♣'];
export const SUIT_LETTER: readonly string[] = ['D', 'H', 'S', 'C'];
export const SUIT_NAME: readonly string[] = ['diamonds', 'hearts', 'spades', 'clubs'];
export const SUIT_NAME_DE: readonly string[] = ['Karo', 'Herz', 'Pik', 'Kreuz'];
/** Names used with German-suited cards (bells, hearts, leaves, acorns). */
export const SUIT_NAME_DE_ALT: readonly string[] = ['Schellen', 'Rot', 'Grün', 'Eichel'];

export const card = (suit: Suit, rank: number): Card => suit * 8 + rank;
export const suitOf = (c: Card): Suit => (c >> 3) as Suit;
export const rankOf = (c: Card): number => c & 7;
export const isJack = (c: Card): boolean => (c & 7) === RJ;
export const pointsOf = (c: Card): number => RANK_POINTS[c & 7]!;
/** An ace or a ten: a "Volle" (full one). */
export const isFull = (c: Card): boolean => (c & 7) === RA || (c & 7) === R10;
/** A seven, eight or nine: a "Lusche" (dud). */
export const isDud = (c: Card): boolean => (c & 7) <= R9;

export const DECK: readonly Card[] = Array.from({ length: 32 }, (_, i) => i);

/** Null order: 7 8 9 10 J Q K A. */
const NULL_RANK: readonly number[] = [0, 1, 2, 5, 6, 3, 7, 4];
export const nullRank = (c: Card): number => NULL_RANK[c & 7]!;

export const sumPoints = (cards: readonly Card[]): number => cards.reduce((n, c) => n + pointsOf(c), 0);

const SUIT_PARSE: Record<string, Suit> = { D: 0, H: 1, S: 2, C: 3, '♦': 0, '♥': 1, '♠': 2, '♣': 3 };
const RANK_PARSE: Record<string, number> = {
  '7': R7,
  '8': R8,
  '9': R9,
  Q: RQ,
  K: RK,
  '10': R10,
  T: R10,
  A: RA,
  J: RJ,
};

/** Parses one card, suit first: "CJ", "♣J", "H10", "HT", "D7". Throws on anything else. */
export function parseCard(text: string): Card {
  const suit = SUIT_PARSE[text.slice(0, 1)];
  const rank = RANK_PARSE[text.slice(1)];
  if (suit === undefined || rank === undefined) throw new Error(`Not a card: "${text}"`);
  return card(suit, rank);
}

/** Parses "CJ SJ HA H10 D7". Commas, pipes and extra spaces are ignored; duplicates throw. */
export function parseCards(text: string): Card[] {
  const cards = text
    .split(/[\s,|]+/)
    .filter(Boolean)
    .map(parseCard);
  if (new Set(cards).size !== cards.length) throw new Error(`Duplicate card in "${text}"`);
  return cards;
}

/** "♣J", "♥10". With `german`, court cards use the letters printed on a German deck (B, D, K, A). */
export const cardText = (c: Card, german = false): string =>
  SUIT_SYMBOL[suitOf(c)]! + (german ? RANK_LABEL_DE : RANK_LABEL)[rankOf(c)]!;

/** "jack of clubs" */
export const cardName = (c: Card): string => `${RANK_NAME[rankOf(c)]} of ${SUIT_NAME[suitOf(c)]}`;
/** "Kreuz-Bube" */
export const cardNameDe = (c: Card): string => `${SUIT_NAME_DE[suitOf(c)]}-${RANK_NAME_DE[rankOf(c)]}`;
/** Round-trips through `parseCard`: "CJ", "H10". */
export const cardCode = (c: Card): string => SUIT_LETTER[suitOf(c)]! + RANK_LABEL[rankOf(c)]!;
export const cardsCode = (cards: readonly Card[]): string => cards.map(cardCode).join(' ');

export const toMask = (cards: readonly Card[]): number => cards.reduce((m, c) => m | (1 << c), 0);
export function fromMask(mask: number): Card[] {
  const out: Card[] = [];
  for (let c = 0; c < 32; c++) if ((mask >>> c) & 1) out.push(c);
  return out;
}
export function popcount(mask: number): number {
  let m = mask - ((mask >>> 1) & 0x55555555);
  m = (m & 0x33333333) + ((m >>> 2) & 0x33333333);
  return Math.imul((m + (m >>> 4)) & 0x0f0f0f0f, 0x01010101) >>> 24;
}

/** Bit masks shared by the solver and the evaluator. */
export const SUIT_MASK: readonly number[] = [0x000000ff, 0x0000ff00, 0x00ff0000, 0xff000000 | 0];
export const JACK_MASK = 0x80808080 | 0;
