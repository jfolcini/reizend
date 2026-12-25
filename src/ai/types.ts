import type { Action, Card, Contract, Game, GameState, Pair, View } from '../engine/index.ts';

/** beginner: rules of thumb only. club: samples a few layouts and errs now and then. master: full effort. */
export type Strength = 'beginner' | 'club' | 'master';

export interface PlayOption {
  card: Card;
  /**
   * Share (0..1) of the plausible layouts in which the acting player's side wins after this card, if everybody saw all
   * cards from here on. Right for comparing cards. As a forecast it is too kind to the defenders; use `chance` for that.
   * In a Ramsch: the chance that somebody else has to pay.
   */
  win: number;
  /** The honest forecast: `win`, corrected by what became of such positions in played games. For display. */
  chance?: number;
  /**
   * Expected final card points of the acting player's side, 0..120 (declarer: including the skat). 0 in Null. In a Ramsch
   * the points this player is likely to end up with, which should be few.
   */
  points: number;
  /** Only in a Ramsch: average score on the sheet for this player, from minus the own points (doubled) to plus 120. */
  expected?: number;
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
  games: {
    game: Game;
    win: number;
    value: number;
    limit: number;
    /** Null only: the same with open cards, if that carries the bidding further but is not clearly the better game. */
    open?: { win: number; value: number; limit: number };
  }[];
  /**
   * A game this player would rather play without looking at the skat, as soon as the bidding has reached `from`. It is worth
   * a step more, so it may cover a number that the same game with the skat does not.
   */
  hand?: { game: Game; win: number; value: number; from: number };
}

export interface SkatAdvice {
  pickup: boolean;
  /** Best game without looking at the skat, if any is playable. */
  hand: GameEstimate | null;
  /** Expected score when picking up. */
  pickupExpected: number;
}

export interface DeclareAdvice {
  /** The best declarations with their discards, best first. A hidden Null may stand before an open one that is hardly better. */
  options: GameEstimate[];
}

/** Whether to double: Kontra for a defender who may still say it, Re for a declarer who has heard it. */
export interface KontraAdvice {
  /** Worth saying. */
  say: boolean;
  /** Chance that the declarer wins this game, as this player sees it before the first card. */
  declarerWins: number;
  /** Kontra pays below this chance, Re above it. A lost game counts double, so the even point is two in three. */
  even: number;
  /** Layouts examined. 0 = judged by the own cards alone, which is how a defender decides. */
  samples: number;
}

/** Before a Schieberamsch: what to do with the skat. */
export interface PushAdvice {
  /** Look at the skat and exchange cards. Handing it on unseen doubles the deal. */
  look: boolean;
  /** After looking: which two cards to hand on, best first. Empty before that. */
  options: { cards: Pair; win: number; expected: number }[];
}

export interface OpenValue {
  card: Card;
  /** Final declarer card points with perfect play by everyone and all cards face up (Null: 1 = lost, 0 = won). */
  declarerPoints: number;
}

/** All methods take only what the player may know, except `openValues`, which is for the post-mortem. */
export interface Ai {
  bid: (view: View, strength?: Strength) => Promise<BidAdvice>;
  skat: (view: View, strength?: Strength) => Promise<SkatAdvice>;
  declare: (view: View, strength?: Strength) => Promise<DeclareAdvice>;
  push: (view: View, strength?: Strength) => Promise<PushAdvice>;
  kontra: (view: View, strength?: Strength) => Promise<KontraAdvice>;
  play: (view: View, strength?: Strength) => Promise<PlayAdvice>;
  /** What a computer player of this strength does when it is their turn. Kontra and Re are asked for with `kontra`. */
  act: (view: View, strength?: Strength) => Promise<Action>;
  /** Exact values with all cards open for the player to move. Empty in a Ramsch. */
  openValues: (state: GameState) => Promise<OpenValue[]>;
  /** Asks for the answers to everything still running now. They arrive soon, with what has been found so far. */
  hurry?: () => void;
  dispose: () => void;
}
