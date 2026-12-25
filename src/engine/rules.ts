import {
  type Card,
  cardName,
  isJack,
  JACK_MASK,
  nullRank,
  pointsOf,
  RJ,
  rankOf,
  SUIT_MASK,
  SUIT_NAME,
  SUIT_NAME_DE,
  SUIT_SYMBOL,
  type Suit,
  suitOf,
} from './cards.ts';

/**
 * 0..3 = the suit that is trump, 4 = Grand (only jacks are trump), 5 = Null (no trumps, take no trick),
 * 6 = Ramsch (a house rule: trumps as in Grand, everybody alone, and the most points lose).
 */
export type Game = 0 | 1 | 2 | 3 | 4 | 5 | 6;
export const GRAND = 4 as Game;
export const NULL = 5 as Game;
export const RAMSCH = 6 as Game;
export const SUIT_GAMES: readonly Game[] = [0, 1, 2, 3];
export const isSuitGame = (g: Game): boolean => g < 4;
/** Only the four jacks are trumps. */
export const onlyJacks = (g: Game): boolean => g === GRAND || g === RAMSCH;

export const GAME_NAME: readonly string[] = [...SUIT_NAME, 'grand', 'null', 'ramsch'];
export const GAME_NAME_DE: readonly string[] = [...SUIT_NAME_DE, 'Grand', 'Null', 'Ramsch'];
export const GAME_SYMBOL: readonly string[] = [...SUIT_SYMBOL, 'G', 'N', 'R'];

/** The "suit" a card belongs to for following: a real suit, or 4 for trump. */
export type Lead = 0 | 1 | 2 | 3 | 4;
export const TRUMP = 4 as Lead;

export const isTrump = (c: Card, game: Game): boolean =>
  game !== NULL && (isJack(c) || (game < 4 && suitOf(c) === game));

export const leadOf = (c: Card, game: Game): Lead => (isTrump(c, game) ? TRUMP : suitOf(c));

/** All trumps of a game as a bit mask. */
export const trumpMask = (game: Game): number =>
  game === NULL ? 0 : onlyJacks(game) ? JACK_MASK : JACK_MASK | SUIT_MASK[game]!;

/** Strength of a card within its own lead class. Jacks outrank every other trump: ♦ < ♥ < ♠ < ♣. */
export function strength(c: Card, game: Game): number {
  if (game === NULL) return nullRank(c);
  if (rankOf(c) === RJ) return 8 + suitOf(c);
  return rankOf(c);
}

/** Does `b`, played later, beat the card `a` that is currently winning? */
export function beats(b: Card, a: Card, game: Game): boolean {
  const la = leadOf(a, game);
  const lb = leadOf(b, game);
  if (la === lb) return strength(b, game) > strength(a, game);
  return lb === TRUMP;
}

/** Index (0..n-1) of the winning card in the order played. Works for unfinished tricks too. */
export function winningIndex(trick: readonly Card[], game: Game): number {
  let best = 0;
  for (let i = 1; i < trick.length; i++) if (beats(trick[i]!, trick[best]!, game)) best = i;
  return best;
}

export const trickPoints = (trick: readonly Card[]): number => trick.reduce((n, c) => n + pointsOf(c), 0);

/** Follow suit if you can; otherwise anything goes. There is no duty to trump and none to beat. */
export function legalCards(hand: readonly Card[], trick: readonly Card[], game: Game): Card[] {
  if (trick.length === 0 || trick.length >= 3) return [...hand];
  const lead = leadOf(trick[0]!, game);
  const follow = hand.filter((c) => leadOf(c, game) === lead);
  return follow.length > 0 ? follow : [...hand];
}

/** Explains why a card may not be played, or returns null if it may. */
export function whyIllegal(
  c: Card,
  hand: readonly Card[],
  trick: readonly Card[],
  game: Game,
): string | null {
  if (!hand.includes(c)) return `You do not hold the ${cardName(c)}.`;
  if (legalCards(hand, trick, game).includes(c)) return null;
  const lead = leadOf(trick[0]!, game);
  if (lead === TRUMP) return 'Trump was led and you still hold trumps, so you have to follow with one.';
  const jackNote = isTrump(c, game) && isJack(c) ? ' A jack is a trump, not a card of its printed suit.' : '';
  return `${cap(SUIT_NAME[lead]!)} were led and you still hold ${SUIT_NAME[lead]}, so you have to follow suit.${jackNote}`;
}

const cap = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

/**
 * Cards of a Null hand that can be caught: for the i-th lowest card of a suit more than i lower ones are with the
 * defenders. Without such a card a suit is watertight: a seven, then at most a nine, a jack, a king. Cards in `gone`
 * (the declarer's own skat) are out of the game.
 */
export function nullHoles(hand: readonly Card[], gone: readonly Card[] = []): Card[] {
  const out: Card[] = [];
  for (let suit = 0; suit < 4; suit++) {
    const mine = hand.filter((c) => c >> 3 === suit).sort((a, b) => nullRank(a) - nullRank(b));
    const away = gone.filter((c) => c >> 3 === suit);
    mine.forEach((c, i) => {
      const theirs = nullRank(c) - i - away.filter((x) => nullRank(x) < nullRank(c)).length;
      if (theirs > i) out.push(c);
    });
  }
  return out;
}

/** Trumps from strongest to weakest, e.g. for the "ladder" display. */
export function trumpOrder(game: Game): Card[] {
  const out: Card[] = [];
  if (game === NULL) return out;
  for (let s = 3; s >= 0; s--) out.push(s * 8 + RJ);
  if (game < 4) for (let r = 6; r >= 0; r--) out.push(game * 8 + r);
  return out;
}

/** Display order: trumps first (jacks ♣♠♥♦, then the trump suit), then the other suits ♣♠♥♦, high to low. */
export function sortHand(hand: readonly Card[], game: Game): Card[] {
  const suitKey = (s: Suit): number => (game < 4 && s === game ? 4 : s);
  return [...hand].sort((a, b) => {
    if (game !== NULL) {
      const ja = isJack(a);
      const jb = isJack(b);
      if (ja !== jb) return ja ? -1 : 1;
      if (ja && jb) return suitOf(b) - suitOf(a);
    }
    const sa = suitKey(suitOf(a));
    const sb = suitKey(suitOf(b));
    if (sa !== sb) return sb - sa;
    return strength(b, game) - strength(a, game);
  });
}
