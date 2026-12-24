/** Level 5: the first lead, partner's tricks, and who has run out of what. The first two are judged by the AI. */
import { estimateWinMask } from '../../../ai/handEval.ts';
import { load, movesReaching } from '../../../ai/solver.ts';
import {
  type Action,
  apply,
  type Card,
  cardText,
  contract,
  fromMask,
  type Game,
  type GameState,
  GRAND,
  isFull,
  isVoid,
  knowledge,
  type Lead,
  leadOf,
  legalCards,
  NULL,
  newGame,
  nextSeat,
  pointsBySide,
  pointsOf,
  type Seat,
  SUIT_NAME,
  sortHand,
  sumPoints,
  TRUMP,
  type Trick,
  toAct,
  toMask,
  type View,
  viewOf,
} from '../../../engine/index.ts';
import { cap, chance, int, list, mixed, pick, type Random, stream } from './common.ts';
import { nextDeal, playCard, playTricks } from './sim.ts';

export const SEAT_NAME: readonly [string, string, string] = ['You', 'Left', 'Right'];

/** "trumps", "hearts" … */
export const leadName = (l: Lead, game: Game): string =>
  l === TRUMP ? (game === GRAND ? 'jacks' : 'trumps') : SUIT_NAME[l]!;

// -------------------------------------------------------------------------------------------- the first lead

export interface CardQuestion {
  state: GameState;
  view: View;
  /** Sorted for display. */
  hand: Card[];
  legal: Card[];
}

const ask = (g: GameState): CardQuestion => {
  const view = viewOf(g, 0);
  const { game } = g.contract!;
  return { state: g, view, hand: sortHand(view.hand, game), legal: legalCards(view.hand, view.trick, game) };
};

/** You sit in forehand and somebody else plays. Step 1: suit games. Step 2: Grand joins in. Step 3: Null too. */
export function leadQuestion(seed: number, step: number): CardQuestion {
  const r = stream('first-lead', seed);
  if (step >= 3 && chance(r, 0.35)) return ask(nullDeal(r, pick(r, [1, 2] as const)));
  const grand = step >= 2 && chance(r, 0.35);
  for (;;) {
    const g = nextDeal(r, { declarer: [1, 2], dealer: 2 });
    const { game } = g.contract!;
    if (grand ? game === GRAND : game < 4) return ask(g);
  }
}

/** A deal in which `declarer` has a hand for Null, bids 18 and plays it closed. You sit in forehand. */
export function nullDeal(r: Random, declarer: 1 | 2): GameState {
  for (;;) {
    const start = newGame(Math.floor(r() * 2 ** 31), 2);
    const twelve = toMask([...start.hands[declarer], ...start.skat]);
    let best = 0;
    let away: [Card, Card] | null = null;
    const cards = fromMask(twelve);
    for (const a of cards)
      for (const b of cards) {
        if (b <= a) continue;
        const win = estimateWinMask(twelve & ~(1 << a) & ~(1 << b), 0, NULL, false, 0);
        if (win > best) {
          best = win;
          away = [a, b];
        }
      }
    // Good enough to be played, not so good that no lead matters.
    if (!away || best < 0.55 || best > 0.93) continue;
    // Middlehand calls 18 to you, or passes and rearhand calls it.
    const calls: Action[] =
      declarer === 1
        ? [{ type: 'bid', value: 18 }, { type: 'pass' }, { type: 'pass' }]
        : [{ type: 'pass' }, { type: 'bid', value: 18 }, { type: 'pass' }];
    const g = [...calls, { type: 'pickup' } as const].reduce(apply, start);
    return apply(g, { type: 'declare', contract: contract(NULL), discard: away });
  }
}

// ------------------------------------------------------------------------------------------- smear or save

/** With the cards as they really lie, one of yours wins the game and another one loses it. */
function matters(g: GameState): boolean {
  const { game } = g.contract!;
  const [a, b, c] = g.hands;
  load({
    game,
    declarer: g.declarer!,
    hands: [toMask(a), toMask(b), toMask(c)],
    leader: g.leader,
    trick: g.trick,
    points: pointsBySide(g).declarer + sumPoints(g.skat),
  });
  const lets = movesReaching(61);
  return lets !== 0 && lets !== toMask(legalCards(a, g.trick, game));
}

/**
 * Your partner is winning the trick, you have a choice between points and none, and the game hangs on it. Step 1: you
 * play last. Step 2: either way. Step 3: the declarer is still to play.
 */
export function smearQuestion(seed: number, step: number): CardQuestion {
  const r = stream('smear-or-save', seed);
  const last = step <= 1 || (step === 2 && chance(r, 0.5));
  for (;;) {
    let g = nextDeal(r, { declarer: [1, 2] });
    const { game } = g.contract!;
    if (game === NULL) continue;
    const found: GameState[] = [];
    while (g.phase === 'play' && g.tricks.length < 9) {
      if (toAct(g) === 0 && g.trick.length === (last ? 2 : 1)) {
        const winner = knowledge(viewOf(g, 0)).winning;
        const legal = legalCards(g.hands[0], g.trick, game);
        const fulls = legal.filter(isFull).length;
        const cheap = legal.filter((c) => pointsOf(c) < 5).length;
        // With one card on the table the declarer has to come after you, otherwise nothing is at stake.
        const declarerAfter = nextSeat(0) === g.declarer;
        if (winner !== g.declarer && fulls >= 1 && cheap >= 1 && legal.length >= 3 && (last || declarerAfter))
          found.push(g);
      }
      g = playCard(g);
    }
    const good = mixed(r, found).find(matters);
    if (good) return ask(good);
  }
}

// ------------------------------------------------------------------------------------------- who is void

export type Who = 'left' | 'right' | 'both' | 'nobody';

/** One moment in which somebody could not follow. */
export interface Miss {
  seat: 1 | 2;
  lead: Lead;
  /** Index of the trick. */
  trick: number;
  led: Card;
  played: Card;
}

export interface VoidQuestion {
  game: Game;
  declarer: Seat;
  hand: Card[];
  tricks: Trick[];
  misses: Miss[];
  /** Steps 1 and 2: who has shown out of this? */
  lead: Lead;
  answer: Who;
  /** Step 3: what has this player run out of? Null on the earlier steps. */
  player: 1 | 2 | null;
  out: Lead[];
}

/** Every time an opponent or partner showed out, first time per suit. */
export function missesOf(tricks: readonly Trick[], game: Game): Miss[] {
  const out: Miss[] = [];
  tricks.forEach((t, trick) => {
    const led = t.cards[0]!;
    const lead = leadOf(led, game);
    t.cards.forEach((played, i) => {
      const seat = (t.leader + i) % 3;
      if (i === 0 || seat === 0 || leadOf(played, game) === lead) return;
      if (!out.some((m) => m.seat === seat && m.lead === lead))
        out.push({ seat: seat as 1 | 2, lead, trick, led, played });
    });
  });
  return out;
}

const VOID_TRICKS: readonly [number, number][] = [
  [3, 3],
  [4, 5],
  [5, 7],
];

/** Suits (and trump) that can be led in this game. */
export const leadsOf = (game: Game): Lead[] =>
  ([4, 3, 2, 1, 0] as Lead[]).filter((l) => (l === TRUMP ? game !== NULL : l !== game));

export function voidQuestion(seed: number, step: number): VoidQuestion {
  const r = stream('who-is-void', seed);
  const [lo, hi] = VOID_TRICKS[Math.min(step, 3) - 1]!;
  const nobody = step < 3 && chance(r, 0.2);
  const twice = step === 2 && !nobody && chance(r, 0.25);
  for (;;) {
    const g = nextDeal(r, { declarer: [0, 1, 2] });
    const { game } = g.contract!;
    if (game === NULL) continue;
    const n = int(r, lo, hi);
    const states = playTricks(g, n);
    if (states.length <= n || states.at(-1)!.phase !== 'play') continue;
    const end = states.at(-1)!;
    const { tricks } = end;
    const misses = missesOf(tricks, game);
    const k = knowledge(viewOf(end, 0));
    // Leave out what follows from counting alone (all cards of a suit seen): this is about watching.
    const counted = (l: Lead): boolean =>
      l === TRUMP ? k.trumpsOut.length === 0 : k.suitOut[l as 0 | 1 | 2 | 3]!.length === 0;
    const base = { game, declarer: end.declarer!, hand: sortHand(g.hands[0], game), tricks, misses };
    if (step >= 3) {
      const player = pick(r, [1, 2] as const);
      const out = leadsOf(game).filter((l) => isVoid(k, player, l));
      if (out.length < 1 || out.some(counted)) continue;
      if (out.length === 1 && chance(r, 0.5)) continue;
      return { ...base, lead: out[0]!, answer: player === 1 ? 'left' : 'right', player, out };
    }
    const led = leadsOf(game).filter(
      (l) => !counted(l) && tricks.some((t) => leadOf(t.cards[0]!, game) === l),
    );
    const missed = led.filter((l) => misses.some((m) => m.lead === l));
    const pool = nobody ? led.filter((l) => !missed.includes(l)) : missed;
    // "Nobody" is only a fair question if there was something to notice elsewhere.
    if (!pool.length || !misses.length) continue;
    const both = pool.filter((l) => misses.filter((m) => m.lead === l).length === 2);
    if (twice && !both.length) continue;
    const lead = pick(r, both.length ? both : pool);
    const who = misses.filter((m) => m.lead === lead).map((m) => m.seat);
    const answer: Who =
      who.length === 2 ? 'both' : who.length === 0 ? 'nobody' : who[0] === 1 ? 'left' : 'right';
    return { ...base, lead, answer, player: null, out: [] };
  }
}

const missText = (m: Miss): string => `${cardText(m.played)} on ${cardText(m.led)} in trick ${m.trick + 1}`;

export function whyVoid(q: VoidQuestion): string {
  if (q.player !== null) {
    const mine = q.misses.filter((m) => m.seat === q.player);
    return `${SEAT_NAME[q.player]} is out of ${list(q.out.map((l) => leadName(l, q.game)))}: ${list(mine.map(missText))}.`;
  }
  const name = leadName(q.lead, q.game);
  const hits = q.misses.filter((m) => m.lead === q.lead);
  if (!hits.length) {
    const rounds = q.tricks.filter((t) => leadOf(t.cards[0]!, q.game) === q.lead).length;
    const often = rounds === 1 ? 'once' : rounds === 2 ? 'twice' : `${rounds} times`;
    return `${cap(name)} went round ${often}, and both of them followed. So nobody has shown out.`;
  }
  const [a, b] = hits;
  if (b)
    return `Left played ${missText(hits.find((m) => m.seat === 1)!)}, Right ${missText(hits.find((m) => m.seat === 2)!)}. Neither has ${name} left.`;
  return `${SEAT_NAME[a!.seat]} played ${missText(a!)}. Whoever cannot follow has no ${name} left.`;
}
