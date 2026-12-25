/**
 * The computer player itself, without a worker: three strengths behind the `Ai` interface. Long thoughts are cut into
 * steps, so that whoever runs it can take a breath in between (`pause`) or ask for a quick end (`patience`).
 */
import {
  type Action,
  type Card,
  type GameState,
  isFull,
  knowledge,
  pointsBySide,
  rng,
  sumPoints,
  toMask,
  type View,
  winningIndex,
} from '../engine/index.ts';
import { adviseBid, adviseSkat, type DeclareSettings, declareSteps } from './bidding.ts';
import { convention } from './conventions.ts';
import { KONTRA_CLUB, KONTRA_MASTER, type KontraSettings, kontraSteps } from './kontra.ts';
import { CLUB, MASTER, type Patience, type PlaySettings, playSteps, seedOf } from './play.ts';
import { isRamsch, simplePush, simpleRamsch } from './ramsch.ts';
import { RAMSCH_CLUB, RAMSCH_MASTER, type RamschSettings, ramschSlip, ramschSteps } from './ramschPlay.ts';
import { pushSteps } from './ramschPush.ts';
import {
  bidAction,
  pushAction,
  SimpleAi,
  simpleBid,
  simpleDeclare,
  simpleKontra,
  simplePlay,
} from './simple.ts';
import { load, moveValues } from './solver.ts';
import type {
  Ai,
  BidAdvice,
  DeclareAdvice,
  KontraAdvice,
  OpenValue,
  PlayAdvice,
  PushAdvice,
  SkatAdvice,
  Strength,
} from './types.ts';

interface Level {
  play: PlaySettings;
  declare: DeclareSettings;
  ramsch: RamschSettings;
  kontra: KontraSettings;
  /** Share of cards that are not the first choice. */
  slips: number;
  /** Misjudges the own hand by up to this much, as a share of the highest bid. */
  mood: number;
}

export const LEVELS: Record<Exclude<Strength, 'beginner'>, Level> = {
  club: {
    play: CLUB,
    declare: { finalists: 3, layouts: 0, budget: 0 },
    ramsch: RAMSCH_CLUB,
    kontra: KONTRA_CLUB,
    slips: 0.15,
    mood: 0.12,
  },
  master: {
    play: MASTER,
    declare: { finalists: 6, layouts: 30, budget: 700 },
    ramsch: RAMSCH_MASTER,
    kontra: KONTRA_MASTER,
    slips: 0,
    mood: 0,
  },
};

/** Lets other work happen after this many milliseconds of thinking. */
const BREATH = 14;

export class DirectAi implements Ai {
  private readonly pause: (() => Promise<void>) | null;
  /** Requests being worked on. `hurry` tells all of them to come to an end. */
  private readonly running = new Set<Patience>();
  private readonly simple = new SimpleAi();
  private lastBid: { key: string; advice: BidAdvice } | null = null;

  constructor(pause: (() => Promise<void>) | null = null) {
    this.pause = pause;
  }

  private async think<T>(start: (p: Patience) => Generator<void, T>): Promise<T> {
    const patience: Patience = { hurry: false };
    this.running.add(patience);
    try {
      const steps = start(patience);
      let since = performance.now();
      for (;;) {
        const r = steps.next();
        if (r.done) return r.value;
        if (this.pause && performance.now() - since > BREATH) {
          await this.pause();
          since = performance.now();
        }
      }
    } finally {
      this.running.delete(patience);
    }
  }

  hurry(): void {
    for (const p of this.running) p.hurry = true;
  }

  async bid(v: View, strength: Strength = 'master'): Promise<BidAdvice> {
    if (strength === 'beginner') return simpleBid(v);
    // During an auction the same hand is judged again and again.
    const key = `${toMask(v.hand)} ${v.seat} ${v.dealer} ${v.bidding.history.length ? JSON.stringify(v.bidding.history) : ''}`;
    if (this.lastBid?.key !== key) this.lastBid = { key, advice: adviseBid(v) };
    return this.lastBid.advice;
  }

  async skat(v: View, strength: Strength = 'master'): Promise<SkatAdvice> {
    return strength === 'beginner' ? this.simple.skat(v) : adviseSkat(v);
  }

  async declare(v: View, strength: Strength = 'master'): Promise<DeclareAdvice> {
    if (strength === 'beginner') return { options: simpleDeclare(v) };
    return this.think((p) => declareSteps(v, LEVELS[strength].declare, undefined, p));
  }

  async push(v: View, strength: Strength = 'master'): Promise<PushAdvice> {
    if (strength === 'beginner') return simplePush(v);
    return this.think((p) => pushSteps(v, LEVELS[strength].ramsch, undefined, p));
  }

  async kontra(v: View, strength: Strength = 'master'): Promise<KontraAdvice> {
    if (strength === 'beginner') return simpleKontra(v);
    return this.think((p) => kontraSteps(v, LEVELS[strength].kontra, undefined, p));
  }

  async play(v: View, strength: Strength = 'master'): Promise<PlayAdvice> {
    if (strength === 'beginner') return isRamsch(v) ? simpleRamsch(v) : simplePlay(v);
    if (isRamsch(v)) return this.think((p) => ramschSteps(v, LEVELS[strength].ramsch, undefined, p));
    return this.think((p) => playSteps(v, LEVELS[strength].play, undefined, p));
  }

  async act(v: View, strength: Strength = 'master'): Promise<Action> {
    if (strength === 'beginner') return this.simple.act(v);
    const level = LEVELS[strength];
    const random = rng(seedOf(v) ^ 0x5eed);
    switch (v.phase) {
      case 'bidding': {
        const { limit } = await this.bid(v, strength);
        // The mood belongs to the hand, not to the moment, or the player would change their mind between two calls.
        const mood = 1 + level.mood * (2 * rng(toMask(v.hand))() - 1);
        return bidAction(v, limit * mood);
      }
      case 'skat': {
        const advice = await this.skat(v, strength);
        if (advice.pickup || !advice.hand) return { type: 'pickup' };
        return { type: 'declare', contract: advice.hand.contract };
      }
      case 'declare': {
        const best = (await this.declare(v, strength)).options[0]!;
        return { type: 'declare', contract: best.contract, discard: best.discard! };
      }
      case 'push':
        return pushAction(await this.push(v, strength));
      default: {
        const advice = await this.play(v, strength);
        const err = random() < level.slips;
        const card = !err ? advice.options[0]!.card : isRamsch(v) ? ramschSlip(v, advice) : slip(v, advice);
        return { type: 'play', card };
      }
    }
  }

  async openValues(g: GameState): Promise<OpenValue[]> {
    return openValues(g);
  }

  dispose(): void {
    this.hurry();
  }
}

/**
 * A card a club player might play instead: the second or third choice, if it is not much worse. Never something the
 * whole table would groan at, such as an ace on a trick the other side is already winning.
 */
export function slip(v: View, advice: PlayAdvice): Card {
  const [best, ...others] = advice.options;
  const k = knowledge(v);
  const habit = convention(v, k, best!.card);
  for (const o of others.slice(0, 2)) {
    if (o.win < best!.win - 0.15 || convention(v, k, o.card) < habit - 3) continue;
    const winner = v.trick.length ? (v.leader + winningIndex(v.trick, k.game)) % 3 : v.seat;
    const theirs = (winner === v.declarer) !== (v.seat === v.declarer);
    const takes = v.trick.length > 0 && winningIndex([...v.trick, o.card], k.game) === v.trick.length;
    if (isFull(o.card) && theirs && !takes) continue;
    return o.card;
  }
  return best!.card;
}

/** Exact results for every legal card with all cards face up. Empty unless a card is to be played. */
export function openValues(g: GameState): OpenValue[] {
  if (g.phase !== 'play' || !g.contract || g.declarer === null) return [];
  load({
    game: g.contract.game,
    declarer: g.declarer,
    hands: [toMask(g.hands[0]), toMask(g.hands[1]), toMask(g.hands[2])],
    leader: g.leader,
    trick: g.trick,
    points: pointsBySide(g).declarer + sumPoints(g.skat),
  });
  const values = new Int32Array(32).fill(-1);
  moveValues(values);
  const out: OpenValue[] = [];
  values.forEach((declarerPoints, card) => {
    if (declarerPoints >= 0) out.push({ card, declarerPoints });
  });
  return out;
}
