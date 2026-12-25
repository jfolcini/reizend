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
  type HouseRules,
  NULL,
  newGame,
  parseCard,
  parseCards,
  type Seat,
} from '../engine/index.ts';
import type { LevelId } from './levels.ts';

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
   *   "kontra left", "re"          a defender doubles, the declarer answers (house rules; "you", "left" or "right")
   *   "push CA HK", "shove"        before a Schieberamsch: hand on two cards after "pickup", or the skat unseen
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
  titleDe: string;
  /** One or two sentences: what this game teaches. */
  intro: string;
  /** Seats run clockwise: 0 is you, 1 sits to your left, 2 to your right. */
  dealer: Seat;
  hands: [string, string, string];
  skat: string;
  /** What this table plays beyond the official rules, which know neither Kontra nor Ramsch. */
  rules?: HouseRules;
  steps: WalkStep[];
  /** What to take away, one line each. */
  takeaways: string[];
}

const GAME_LETTER: ReadonlyMap<string | undefined, Game> = new Map([
  ['D', 0],
  ['H', 1],
  ['S', 2],
  ['C', 3],
  ['G', GRAND],
  ['N', NULL],
]);

function parseDeclare(words: string[]): { contract: Contract; discard?: [Card, Card] } {
  const game = GAME_LETTER.get(words[0]);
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

const SEAT_WORD: ReadonlyMap<string | undefined, Seat> = new Map([
  ['you', 0],
  ['left', 1],
  ['right', 2],
]);

function seatOf(word: string | undefined): Seat {
  const seat = SEAT_WORD.get(word);
  if (seat === undefined) throw new Error(`"${word}" is no seat. Say who: you, left or right.`);
  return seat;
}

function pairOf(words: string[]): [Card, Card] {
  const [a, b, ...more] = words.map(parseCard);
  if (a === undefined || b === undefined || more.length > 0) throw new Error('Two cards are handed on.');
  return [a, b];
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
    else if (
      head === 'hold' ||
      head === 'pass' ||
      head === 'pickup' ||
      head === 'concede' ||
      head === 're' ||
      head === 'shove'
    )
      out.push({ type: head });
    else if (head === 'kontra') out.push({ type: 'kontra', seat: seatOf(words[1]) });
    else if (head === 'push') out.push({ type: 'push', cards: pairOf(words.slice(1)) });
    else if (head === 'declare') out.push({ type: 'declare', ...parseDeclare(words.slice(1)) });
    else for (const card of parseCards(part)) out.push({ type: 'play', card });
  }
  return out;
}

export function startOf(w: Pick<Walkthrough, 'hands' | 'skat' | 'dealer' | 'rules'>): GameState {
  const hands = w.hands.map(parseCards) as [Card[], Card[], Card[]];
  const skat = parseCards(w.skat) as [Card, Card];
  if (hands.some((h) => h.length !== 10) || skat.length !== 2) throw new Error('A deal is 10-10-10-2.');
  return newGame(0, w.dealer, { hands, skat }, w.rules);
}

/** The state after each step; states[0] is the fresh deal, states[i + 1] the position after steps[i]. */
export function replay(w: Walkthrough): GameState[] {
  const states = [startOf(w)];
  w.steps.forEach((s, i) => {
    let g = states[i]!;
    try {
      for (const a of s.do ? parseActions(s.do) : []) g = apply(g, a);
    } catch (e) {
      throw new Error(`${w.id}, step ${i + 1} ("${s.do}"): ${(e as Error).message}`, { cause: e });
    }
    states.push(g);
  });
  return states;
}
