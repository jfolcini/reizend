/**
 * A maxim is a rule a club player would quote: it recognizes a situation and says which cards it favors and
 * which it warns against, with a reason that names the cards and people at the table. Maxims never look at the
 * simulation; `play.ts` brings the two together.
 */

import type { LevelId } from '../content/levels.ts';
import type { Card } from '../engine/index.ts';
import type { Pos } from './read.ts';

export interface Hit {
  /** Cards the rule favors. Empty for pure warnings. */
  pro: readonly Card[];
  /** Cards the rule warns against. */
  con?: readonly Card[];
  /** How strongly the rule speaks here, 0..1. */
  weight: number;
  /**
   * Cards outside `pro` that do what the rule says all the same, only not as well as others. Whoever played one of them has
   * not broken the rule, and its reason is no argument against that card.
   */
  also?: (c: Card) => boolean;
  /** Why a favored card is right. */
  why: (c: Card) => string;
  /**
   * What is wrong with a card in `con` (or, if `con` is empty, with any card outside `pro`). `instead` is the card that is
   * recommended in its place, so that one text does not recommend two.
   */
  but?: ((c: Card, instead?: Card) => string) | undefined;
  /** A few words after the card in the headline: "♥9, your short suit". */
  head?: (c: Card) => string;
  /** First person, one to three steps from the question to the card. */
  think?: (c: Card) => string[];
  /** Overrides the saying of the maxim. */
  saying?: string | undefined;
}

export interface Maxim<P = Pos> {
  /** Stable id, used in reviews and statistics. */
  id: string;
  /** The rule as a sentence, for summaries: "Smear a full on every trick your partner owns." */
  rule: string;
  /** The level that teaches it. */
  level: LevelId;
  saying?: string;
  look: (p: P) => Hit | null;
}
