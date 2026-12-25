/** Level 5: who has run out of what. The questions about leads and about partner's tricks are in cards.ts. */
import { SEAT_NAME } from '../../../content/labels.ts';
import {
  type Card,
  cardText,
  type Game,
  GRAND,
  isVoid,
  type Knowledge,
  knowledge,
  type Lead,
  leadOf,
  NULL,
  type Seat,
  SUIT_NAME,
  type Suit,
  sortHand,
  TRUMP,
  type Trick,
  viewOf,
} from '../../../engine/index.ts';
import { cap, chance, int, list, pick, type Random, stream } from './common.ts';
import { nextDeal, playTricks } from './sim.ts';

/** "trumps", "hearts" … */
export const leadName = (l: Lead, game: Game): string =>
  l === TRUMP ? (game === GRAND ? 'jacks' : 'trumps') : SUIT_NAME[l]!;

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

type Watched = Pick<VoidQuestion, 'game' | 'declarer' | 'hand' | 'tricks' | 'misses'>;
type Asked = Pick<VoidQuestion, 'lead' | 'answer' | 'player' | 'out'>;

/** "What has Left run out of?" Null if there is nothing to notice, or if counting alone would do. */
function askPlayer(r: Random, k: Knowledge, counted: (l: Lead) => boolean): Asked | null {
  const player = pick(r, [1, 2] as const);
  const out = leadsOf(k.game).filter((l) => isVoid(k, player, l));
  if (out.length < 1 || out.some(counted)) return null;
  if (out.length === 1 && chance(r, 0.5)) return null;
  return { lead: out[0]!, answer: player === 1 ? 'left' : 'right', player, out };
}

/** "Who has no hearts left?" */
function askSuit(
  r: Random,
  { game, tricks, misses }: Watched,
  counted: (l: Lead) => boolean,
  want: { nobody: boolean; twice: boolean },
): Asked | null {
  const led = leadsOf(game).filter((l) => !counted(l) && tricks.some((t) => leadOf(t.cards[0]!, game) === l));
  const missed = led.filter((l) => misses.some((m) => m.lead === l));
  const pool = want.nobody ? led.filter((l) => !missed.includes(l)) : missed;
  // "Nobody" is only a fair question if there was something to notice elsewhere.
  if (!pool.length || !misses.length) return null;
  const both = pool.filter((l) => misses.filter((m) => m.lead === l).length === 2);
  if (want.twice && !both.length) return null;
  const lead = pick(r, both.length ? both : pool);
  const who = misses.filter((m) => m.lead === lead).map((m) => m.seat);
  const answer: Who =
    who.length === 2 ? 'both' : who.length === 0 ? 'nobody' : who[0] === 1 ? 'left' : 'right';
  return { lead, answer, player: null, out: [] };
}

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
    const end = states.at(-1)!;
    if (states.length <= n || end.phase !== 'play') continue;
    const { tricks } = end;
    const k = knowledge(viewOf(end, 0));
    // Leave out what follows from counting alone (all cards of a suit seen): this is about watching.
    const counted = (l: Lead): boolean => (l === TRUMP ? k.trumpsOut : k.suitOut[l as Suit]).length === 0;
    const seen: Watched = {
      game,
      declarer: end.declarer!,
      hand: sortHand(g.hands[0], game),
      tricks,
      misses: missesOf(tricks, game),
    };
    const asked = step >= 3 ? askPlayer(r, k, counted) : askSuit(r, seen, counted, { nobody, twice });
    if (asked) return { ...seen, ...asked };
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
