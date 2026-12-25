import type { Card } from '../engine/index.ts';

/** What the players are called, by seat, e.g. ['you', 'Renate', 'Jupp']. A seat called "you" is never named. */
export type Names = readonly [string, string, string];

/** One reason a club player would give for a card, a bid or a discard. */
export interface Reason {
  /** Stable id of the maxim, e.g. "long-to-foe". */
  id: string;
  /** One sentence in plain English, tiny markup allowed (♣J, *Vorhand*, **61**). */
  text: string;
  /** Id in content/sayings.ts if players have a saying for it. */
  saying?: string;
  /** How much this reason matters here, 0..1. */
  weight: number;
}

export interface CoachNote {
  /** The advice in a few words: "♥7, your short suit". */
  headline: string;
  /** Strongest first, at most four. */
  reasons: Reason[];
  /** The thoughts that lead there, first person, two to five short steps. */
  thinking: string[];
  /** The one saying that fits best, if any. */
  saying?: string;
}

export type Verdict = 'best' | 'good' | 'slip' | 'mistake' | 'blunder';

export interface ReviewParts {
  /** "Better was ♣K.", or a word of praise. */
  opening: string;
  /** The reason. May be empty. */
  why: string;
  /** What it cost, and which rule would have spoken for it. May be empty. */
  price: string;
}

export interface MoveReview {
  verdict: Verdict;
  /** Win chance given away compared with the best option, 0..1. */
  lost: number;
  /** Expected card points given away. */
  lostPoints: number;
  /**
   * The game does not hang on it, but `lostPoints` were given away for nothing. The verdict is "slip" then, so that a
   * criticism never counts as good. Worth a mark and a count of its own.
   */
  wasteful?: boolean;
  /** One or two sentences: what was played, what was better and why. */
  text: string;
  /** `text` in pieces, for places that show the verdict and the better card themselves. */
  parts?: ReviewParts;
  better?: Card;
  /** Why the better card is better; for a good card, why it is good. */
  reasons: Reason[];
  saying?: string;
  /** Ids of the maxims this card went against, most important first. Input for `summarize`. */
  broke?: string[];
}
