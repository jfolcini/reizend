/** One-sentence explanations of who takes a trick and why. Used by widgets, drills and the coach. */
import { type Card, cardText, isJack, SUIT_NAME, suitOf } from '../../engine/cards.ts';
import { type Game, GRAND, isTrump, leadOf, NULL, winningIndex } from '../../engine/rules.ts';

const cap = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

export const trumpText = (game: Game): string =>
  game === NULL
    ? 'Null: no trumps'
    : game === GRAND
      ? 'Grand: only jacks are trumps'
      : `${cap(SUIT_NAME[game]!)} are trumps`;

export function whyWins(cards: readonly Card[], game: Game): string {
  const w = winningIndex(cards, game);
  const win = cards[w]!;
  const t = cardText;
  if (game === NULL) {
    const off = cards.filter((c) => suitOf(c) !== suitOf(cards[0]!));
    return `No trumps in Null, so the highest card of the suit led wins: ${t(win)}.${off.length ? ` ${off.map((c) => t(c)).join(' and ')} did not follow and cannot win.` : ''}`;
  }
  const trumps = cards.filter((c) => isTrump(c, game));
  if (trumps.length === 0) {
    const off = cards.filter((c) => leadOf(c, game) !== leadOf(cards[0]!, game));
    const base = `No trump was played, so the highest ${SUIT_NAME[suitOf(cards[0]!)]!.slice(0, -1)} wins: ${t(win)}.`;
    if (off.length)
      return `${base} ${off.map((c) => t(c)).join(' and ')} did not follow suit and cannot win, however high.`;
    const king = cards.some((c) => (c & 7) === 4);
    return (win & 7) === 5 && king ? `${base} The ten ranks above the king.` : base;
  }
  if (trumps.length === 1) {
    const jack = isJack(win) ? ' A jack is always a trump, whatever suit is printed on it.' : '';
    return `${t(win)} is the only trump, and any trump beats any other suit.${jack}`;
  }
  const jacks = trumps.filter(isJack);
  if (jacks.length >= 2) return `Among jacks the suit decides: ♣ over ♠ over ♥ over ♦. So ${t(win)} wins.`;
  if (jacks.length === 1)
    return `Jacks are the highest trumps, so ${t(win)} beats the other trump${trumps.length > 2 ? 's' : ''}.`;
  return `${trumps.length === 3 ? 'All three' : 'Two'} are trumps, and ${t(win)} is the highest of them.`;
}
