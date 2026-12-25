/** Format of an annotated game, and the code that replays it. Every game is checked in tests/content.test.ts. */
import {
  type Action,
  apply,
  type Card,
  type Contract,
  contract,
  type Game,
  type GameState,
  GRAND,
  NULL,
  newGame,
  parseCard,
  parseCards,
  type Seat,
} from '../engine/index.ts';
import type { LevelId } from '../lessons/levels.ts';

export interface AskOption {
  text: string;
  right?: boolean;
  /** Not the best answer, but no mistake either. */
  fine?: boolean;
  why: string;
}

export interface WalkStep {
  /**
   * What happens in this step, separated by semicolons:
   *   "pass; bid 18; hold; pass"   the auction
   *   "pickup"                     take the skat
   *   "declare D C10 CQ"           put ♣10 ♣Q away and play diamonds (D H S C G N; add "ouvert", "hand", "schneider", "schwarz")
   *   "CJ D8 DJ"                   cards in the order played
   * Leave it out for a pause to think.
   */
  do?: string;
  /** Comment, in the tiny markup of ui/rich.tsx. */
  text: string;
  /** What a good player thinks here, first person. */
  think?: string;
  /** Id of a saying that fits the moment. */
  say?: string;
  /** Asked before the step is shown. */
  ask?: { q: string; options: AskOption[] };
}

export interface Walkthrough {
  id: string;
  level: LevelId;
  title: string;
  /** One or two sentences: what this game teaches. */
  intro: string;
  /** Seats run clockwise: 0 is you, 1 sits to your left, 2 to your right. */
  dealer: Seat;
  hands: [string, string, string];
  skat: string;
  steps: WalkStep[];
  /** What to take away, one line each. */
  takeaways: string[];
}

const GAME_LETTER: Record<string, Game> = { D: 0, H: 1, S: 2, C: 3, G: GRAND, N: NULL };

function parseDeclare(words: string[]): { contract: Contract; discard?: [Card, Card] } {
  const game = GAME_LETTER[words[0] ?? ''];
  if (game === undefined) throw new Error(`Unknown game in "declare ${words.join(' ')}"`);
  const flags = new Set(words.slice(1).filter((w) => /^[a-z]+$/.test(w)));
  const cards = words
    .slice(1)
    .filter((w) => !/^[a-z]+$/.test(w))
    .map(parseCard);
  const c = contract(game, {
    hand: flags.has('hand'),
    schneiderAnnounced: flags.has('schneider'),
    schwarzAnnounced: flags.has('schwarz'),
    ouvert: flags.has('ouvert'),
  });
  return cards.length === 2 ? { contract: c, discard: [cards[0]!, cards[1]!] } : { contract: c };
}

export function parseActions(text: string): Action[] {
  const out: Action[] = [];
  for (const part of text
    .split(';')
    .map((s) => s.trim())
    .filter(Boolean)) {
    const words = part.split(/\s+/);
    const head = words[0]!;
    if (head === 'bid') out.push({ type: 'bid', value: Number(words[1]) });
    else if (head === 'hold' || head === 'pass' || head === 'pickup' || head === 'concede')
      out.push({ type: head });
    else if (head === 'declare') out.push({ type: 'declare', ...parseDeclare(words.slice(1)) });
    else for (const card of parseCards(part)) out.push({ type: 'play', card });
  }
  return out;
}

export function startOf(w: Pick<Walkthrough, 'hands' | 'skat' | 'dealer'>): GameState {
  const hands = w.hands.map(parseCards) as [Card[], Card[], Card[]];
  const skat = parseCards(w.skat) as [Card, Card];
  if (hands.some((h) => h.length !== 10) || skat.length !== 2) throw new Error('A deal is 10-10-10-2.');
  return newGame(0, w.dealer, { hands, skat });
}

/** The state after each step; states[0] is the fresh deal, states[i + 1] the position after steps[i]. */
export function replay(w: Walkthrough): GameState[] {
  const states = [startOf(w)];
  w.steps.forEach((s, i) => {
    let g = states[i]!;
    try {
      for (const a of s.do ? parseActions(s.do) : []) g = apply(g, a);
    } catch (e) {
      throw new Error(`${w.id}, step ${i + 1} ("${s.do}"): ${(e as Error).message}`);
    }
    states.push(g);
  });
  return states;
}
