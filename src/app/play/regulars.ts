/**
 * What the two computer players do. They remember every decision of a deal, so that taking a card back does not change
 * their minds, and they never keep the table waiting: if the strong player does not answer in time, a rule of thumb does.
 */
import { SimpleAi } from '../../ai/index.ts';
import type { Ai, BidAdvice, Strength } from '../../ai/types.ts';
import { type Action, apply, type GameState, type Seat, type View, viewOf } from '../../engine/index.ts';
import { limitFor, nextWord, type Regular } from './people.ts';

/** A page that was asleep wakes up with the clock first and the answer second. So whatever is there already gets this much longer. */
const GRACE = 50;
const inTime = <X>(p: Promise<X>, ms: number): Promise<X> =>
  new Promise((resolve, reject) => {
    let t = setTimeout(() => {
      t = setTimeout(() => reject(new Error('No answer in time.')), Math.min(GRACE, ms));
    }, ms);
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
  private replies = new Map<string, Promise<Action>>();
  private outlooks = new Map<Seat, Promise<BidAdvice>>();
  private answers = new Map<string, Promise<boolean>>();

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
  reply(g: GameState, seat: Regular, key: string): Promise<Action> {
    return once(this.replies, key, async () => {
      const v = viewOf(g, seat);
      try {
        const a =
          g.phase === 'bidding'
            ? nextWord(g.bidding, (await this.outlook(g, seat)).limit)
            : await this.patience.wait(this.ai.act(v, this.strength()));
        apply(g, a);
        return a;
      } catch {
        return this.byRuleOfThumb(v, seat);
      }
    });
  }

  /** What this player does without thinking. In the auction they still are who they are: one careful, one bold. */
  private async byRuleOfThumb(v: View, seat: Regular): Promise<Action> {
    if (v.phase !== 'bidding') return this.simple.act(v);
    return nextWord(v.bidding, limitFor(seat, await this.simple.bid(v)));
  }

  /** What this player thinks of these cards, and how high they go with them. Decided once per deal. */
  outlook(g: GameState, seat: Regular): Promise<BidAdvice> {
    return once(this.outlooks, seat, async () => {
      const advice = await this.patience.wait(this.ai.bid(viewOf(g, seat), this.strength()));
      return { ...advice, limit: limitFor(seat, advice) };
    });
  }

  /** Does this player say Kontra, or Re to a Kontra? Only asked where the rules allow it. */
  doubles(g: GameState, seat: Regular, key: string): Promise<boolean> {
    return once(this.answers, `${seat} ${key}`, async () => {
      const v = viewOf(g, seat);
      try {
        return (await this.patience.wait(this.ai.kontra(v, this.strength()))).say;
      } catch {
        return (await this.simple.kontra(v)).say;
      }
    });
  }
}

/**
 * Asks once and remembers the question, not only the answer: whoever takes a card back while somebody is thinking gets
 * the same answer, and it is not thought out twice. A question that has failed may be asked again.
 */
function once<K, V>(memory: Map<K, Promise<V>>, key: K, ask: () => Promise<V>): Promise<V> {
  const known = memory.get(key);
  if (known) return known;
  const answer = ask();
  memory.set(key, answer);
  answer.catch(() => memory.delete(key));
  return answer;
}
