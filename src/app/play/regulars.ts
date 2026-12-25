/**
 * What the two computer players do. They remember every decision of a deal, so that taking a card back does not change
 * their minds, and they never keep the table waiting: if the strong player does not answer in time, a rule of thumb does.
 */
import { SimpleAi } from '../../ai/index.ts';
import type { Ai, BidAdvice, Strength } from '../../ai/types.ts';
import { type Action, apply, type GameState, type Seat, viewOf } from '../../engine/index.ts';
import { limitFor, nextWord, type Regular } from './people.ts';

const inTime = <X>(p: Promise<X>, ms: number): Promise<X> =>
  new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('No answer in time.')), ms);
    p.then(resolve, reject).finally(() => clearTimeout(t));
  });

/** Waits for a computer player, but not for ever, and less long once it has failed to answer. */
export class Patience {
  private readonly full: number;
  private now: number;

  constructor(ms: number) {
    this.full = ms;
    this.now = ms;
  }

  async wait<X>(p: Promise<X>, times = 1): Promise<X> {
    try {
      const x = await inTime(p, this.now * times);
      this.now = this.full;
      return x;
    } catch (e) {
      this.now = Math.max(this.now / 4, Math.min(600, this.full));
      throw e;
    }
  }
}

export class Regulars {
  private readonly ai: Ai;
  private readonly strength: () => Strength;
  private readonly patience: Patience;
  private readonly simple = new SimpleAi();
  private replies = new Map<string, Action>();
  private outlooks = new Map<Seat, BidAdvice>();
  private answers = new Map<string, boolean>();

  constructor(ai: Ai, strength: () => Strength, patience: Patience) {
    this.ai = ai;
    this.strength = strength;
    this.patience = patience;
  }

  /** New cards. New maps, not emptied ones: an answer that is still on its way must not land in the next deal. */
  forget(): void {
    this.replies = new Map();
    this.outlooks = new Map();
    this.answers = new Map();
  }

  /** The next word, declaration or card of the player whose turn it is. `key` names the position within the deal. */
  async reply(g: GameState, seat: Regular, key: string): Promise<Action> {
    const { replies } = this;
    const known = replies.get(key);
    if (known) return known;
    const v = viewOf(g, seat);
    let a: Action;
    try {
      a =
        g.phase === 'bidding'
          ? nextWord(g.bidding, (await this.outlook(g, seat)).limit)
          : await this.patience.wait(this.ai.act(v, this.strength()));
      apply(g, a);
    } catch {
      a = await this.simple.act(v);
    }
    replies.set(key, a);
    return a;
  }

  /** What this player thinks of these cards, and how high he goes with them. Decided once per deal. */
  async outlook(g: GameState, seat: Regular): Promise<BidAdvice> {
    const { outlooks } = this;
    const known = outlooks.get(seat);
    if (known) return known;
    const advice = await this.patience.wait(this.ai.bid(viewOf(g, seat), this.strength()));
    const own = { ...advice, limit: limitFor(seat, advice) };
    outlooks.set(seat, own);
    return own;
  }

  /** Does this player say Kontra, or Re to a Kontra? Only asked where the rules allow it. */
  async doubles(g: GameState, seat: Regular, key: string): Promise<boolean> {
    const { answers } = this;
    const at = `${seat} ${key}`;
    const known = answers.get(at);
    if (known !== undefined) return known;
    const v = viewOf(g, seat);
    let say: boolean;
    try {
      say = (await this.patience.wait(this.ai.kontra(v, this.strength()))).say;
    } catch {
      say = (await this.simple.kontra(v)).say;
    }
    answers.set(at, say);
    return say;
  }
}
