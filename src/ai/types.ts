import type { Action, Card, Contract, Game, GameState, View } from '../engine/index.ts';

/** beginner: rules of thumb only. club: samples a few layouts and errs now and then. master: full effort. */
export type Strength = 'beginner' | 'club' | 'master';

export interface PlayOption {
  card: Card;
  /**
   * Share (0..1) of the plausible layouts in which the acting player's side wins after this card, if everybody saw all
   * cards from here on. Right for comparing cards. As a forecast it is too kind to the defenders; use `chance` for that.
   */
  win: number;
  /** The honest forecast: `win`, corrected by what became of such positions in played games. For display. */
  chance?: number;
  /** Expected final card points of the acting player's side, 0..120 (declarer: including the skat). 0 in Null. */
  points: number;
  /** Ranking value: win chance first, then points and convention as small tie-breakers. */
  score: number;
}

export interface PlayAdvice {
  /** Every legal card, best first. */
  options: PlayOption[];
  /** How many possible layouts of the hidden cards were examined. 0 = rule of thumb only. */
  samples: number;
}

export interface GameEstimate {
  contract: Contract;
  /** The two cards to put away, or null for a hand game. */
  discard: [Card, Card] | null;
  /** Value on the cards known now (without Schneider). */
  value: number;
  win: number;
  /** Average score on the sheet: value × win − 2 × value × (1 − win). */
  expected: number;
}

export interface BidAdvice {
  /** Highest number worth saying with this hand. 0 = pass at once. */
  limit: number;
  /** Outlook per game if this player gets the skat, best first. `win` already averages over possible skats. */
  games: { game: Game; win: number; value: number; limit: number }[];
}

export interface SkatAdvice {
  pickup: boolean;
  /** Best game without looking at the skat, if any is playable. */
  hand: GameEstimate | null;
  /** Expected score when picking up. */
  pickupExpected: number;
}

export interface DeclareAdvice {
  /** The best declarations with their discards, best first. */
  options: GameEstimate[];
}

export interface OpenValue {
  card: Card;
  /** Final declarer card points with perfect play by everyone and all cards face up (Null: 1 = lost, 0 = won). */
  declarerPoints: number;
}

/** All methods take only what the player may know, except `openValues`, which is for the post-mortem. */
export interface Ai {
  bid(view: View, strength?: Strength): Promise<BidAdvice>;
  skat(view: View, strength?: Strength): Promise<SkatAdvice>;
  declare(view: View, strength?: Strength): Promise<DeclareAdvice>;
  play(view: View, strength?: Strength): Promise<PlayAdvice>;
  /** What a computer player of this strength does here. */
  act(view: View, strength?: Strength): Promise<Action>;
  /** Exact values with all cards open for the player to move. */
  openValues(state: GameState): Promise<OpenValue[]>;
  /** Asks for the answers to everything still running now. They arrive soon, with what has been found so far. */
  hurry?(): void;
  dispose(): void;
}
