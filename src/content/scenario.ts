/** Format of a puzzle: a real position from a complete deal, seen from seat 0 (you). */
import { apply, type Card, type GameState, parseCards, type Seat, toAct } from '../engine/index.ts';
import type { LevelId } from '../lessons/levels.ts';
import { parseActions, startOf } from './walkthrough.ts';

export interface ScenarioOption {
  /**
   * What the learner can choose:
   *   play     one card, "H7"
   *   discard  two cards and the game, "C10 CQ D" (the game letter may be left out if the question fixes it)
   *   bid      a number as text ("20"), "hold" or "pass"
   *   choice   free text
   */
  pick: string;
  verdict: 'best' | 'fine' | 'bad';
  /** What a good player says about this choice. One to three sentences. */
  why: string;
}

export interface Scenario {
  id: string;
  level: LevelId;
  /** Short name in sentence case that does not give the answer away. */
  title: string;
  kind: 'play' | 'discard' | 'bid' | 'choice';
  dealer: Seat;
  /** Complete deal; seat 0 is you, 1 sits to your left, 2 to your right. Hidden until the reveal. */
  hands: [string, string, string];
  skat: string;
  /** Everything that happened before the question, in the action format of annotated games. */
  before?: string;
  /** What is at stake, one or two sentences, second person. */
  situation: string;
  question: string;
  options: ScenarioOption[];
  /** Said for any legal card that has no option of its own (kind "play"). */
  otherwise?: string;
  /** The chain of thoughts that leads to the answer, first person, two to five steps. */
  think: string[];
  /** Id of a saying that belongs to the situation. */
  say?: string;
  takeaway: string;
  /** How the deal goes on after the best choice (starting with it), to play out on request. */
  after?: string;
}

/** The position in which the question is asked. Throws if the data is broken. */
export function positionOf(s: Scenario): GameState {
  let g = startOf(s);
  try {
    for (const a of s.before ? parseActions(s.before) : []) g = apply(g, a);
  } catch (e) {
    throw new Error(`${s.id}: ${(e as Error).message}`);
  }
  if (toAct(g) !== 0) throw new Error(`${s.id}: it is not your turn when the question is asked.`);
  return g;
}

/** Cards named by a "play" or "discard" option. */
export const pickCards = (pick: string): Card[] =>
  parseCards(
    pick
      .split(/\s+/)
      .filter((w) => w.length > 1)
      .join(' '),
  );
