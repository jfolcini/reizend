/** How the learner's hand is laid out: sorted, and on a phone in two rows that never tear a suit apart. */
import { type Card, type Game, type GameState, GRAND, leadOf, sortHand } from '../../engine/index.ts';

/** Index at which the second row starts; 0 means one row. Prefers a suit boundary near the middle. */
export function splitAt(sorted: readonly Card[], game: Game, oneRowUpTo = 6, longest = 8): number {
  const n = sorted.length;
  if (n <= oneRowUpTo) return 0;
  let best = Math.ceil(n / 2);
  let cost = longest + 0.5;
  for (let i = 1; i < n; i++) {
    if (leadOf(sorted[i]!, game) === leadOf(sorted[i - 1]!, game)) continue;
    // The longer row decides how much the cards overlap; with equal rows the longer one goes on top.
    const c = Math.max(i, n - i) + (i < n - i ? 0.1 : 0);
    if (c < cost) {
      cost = c;
      best = i;
    }
  }
  return best;
}

/** Every card the learner has held since the first trick: hand plus cards played. */
export function heldInPlay(g: GameState): Card[] {
  const mine = g.tricks.flatMap((t) => t.cards.filter((_, i) => (t.leader + i) % 3 === 0));
  const now = g.trick.filter((_, i) => (g.leader + i) % 3 === 0);
  return [...g.hands[0], ...mine, ...now];
}

/**
 * The learner's hand in one or two rows. During play the rows are fixed by the ten cards at the start, so a
 * card never jumps from one row to the other; when six or fewer are left they move together.
 */
export function handRows(g: GameState, game: Game = g.contract?.game ?? GRAND, single = false): Card[][] {
  const hand = sortHand(g.hands[0], game);
  if (single) return [hand];
  if (g.phase !== 'play' && g.phase !== 'done') {
    const at = splitAt(hand, game);
    return at ? [hand.slice(0, at), hand.slice(at)] : [hand];
  }
  if (hand.length <= 6) return [hand];
  const all = sortHand(heldInPlay(g), game);
  const top = new Set(all.slice(0, splitAt(all, game)));
  const rows = [hand.filter((c) => top.has(c)), hand.filter((c) => !top.has(c))];
  return rows.filter((r) => r.length > 0);
}
