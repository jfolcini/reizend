/**
 * Single hands and decisions around a Ramsch that lesson 8 shows, written to data/lab/ramsch-hands.json.
 *
 *   node lab/ramsch-hands.ts                    everything, about half an hour on one core
 *   node lab/ramsch-hands.ts --part=push,rules  some parts only, the rest of the file stays (passing, price, push, rules)
 *   node lab/ramsch-hands.ts --scale=0.1        a tenth of the deals
 *
 * passing  Two hands that would pass, and how often each of them pays in a Ramsch when the two others have passed as well.
 * price    Forehand after two passes: a thin game for 18 against the Ramsch that starts with "weg".
 * push     Twelve cards of a Schieberamsch: every pair that may be handed on, played out on the same deals.
 * rules    Simple rules for handing on, and handing on unseen, against the computer's choice. By seat, by the duds in the hand and
 *          by what takes tricks in it, counted as the coach does.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { adviseBid, adviseSkat } from '../src/ai/bidding.ts';
import { adviseRamsch, type RamschSettings } from '../src/ai/ramschPlay.ts';
import { advisePush } from '../src/ai/ramschPush.ts';
import { dangerOf } from '../src/coach/push.ts';
import {
  apply,
  type Card,
  cardsCode,
  DECK,
  type Deal,
  type GameState,
  type HouseRules,
  isDud,
  isJack,
  newGame,
  type Pair,
  parseCards,
  pointsOf,
  type RamschResult,
  rankOf,
  rng,
  type Seat,
  shuffled,
  suitOf,
  toAct,
  viewOf,
} from '../src/engine/index.ts';

const args = new Map(process.argv.slice(2).map((a) => a.replace(/^--/, '').split('=') as [string, string]));
const ONLY = args.get('part');
const SCALE = Number(args.get('scale') ?? 1);
const SEED = 4_000_000;
const PLAIN: HouseRules = { kontra: 'off', ramsch: 'plain' };
const PUSH: HouseRules = { kontra: 'off', ramsch: 'push' };
const settings = (layouts: number): RamschSettings => ({ layouts, budget: 60_000, atLeast: layouts });
const round = (x: number, digits = 3): number => Math.round(x * 10 ** digits) / 10 ** digits;
const SEATS: readonly Seat[] = [0, 1, 2];

/** The two hands at the top of the page. Both would pass at any table. */
export const PASSING = ['HJ CK CQ S10 SK SQ HK HQ D10 DK', 'CA C9 C8 SA S9 S7 HA H9 H8 D9'];
/** Ten cards that would pass and the two of the skat, for the exercise about handing on. */
export const PUSHING = ['CJ C9 C7 S10 S8 HA H10 DQ D9 D7 HJ DA', 'CJ CA CK SA S9 S7 H10 HQ D8 D7 SK HK'];

const dealOf = (a: Card[], b: Card[], c: Card[], skat: Card[]): Deal => ({
  hands: [a, b, c],
  skat: [skat[0]!, skat[1]!],
});

/** Deals the other 22 cards at random round one given hand. */
function around(hand: readonly Card[], seat: Seat, dealer: Seat, seed: number, house: HouseRules): GameState {
  const rest = shuffled(
    DECK.filter((c) => !hand.includes(c)),
    rng(seed),
  );
  const [first, second, third] = SEATS.map((s) => (s === seat ? [...hand] : rest.splice(0, 10)));
  return newGame(seed, dealer, dealOf(first!, second!, third!, rest), house);
}
const wouldPass = (g: GameState, s: Seat): boolean => adviseBid(viewOf(g, s)).limit < 18;
const allPass = (g: GameState): GameState => SEATS.reduce((x) => apply(x, { type: 'pass' }), g);

/** Random deals that nobody wants, from this seed on. */
function* unwanted(from: number, deals: number, house: HouseRules): Generator<GameState> {
  for (let n = 0, seed = from; n < deals; seed++) {
    const g = newGame(seed, 2, undefined, house);
    if (!SEATS.every((s) => wouldPass(g, s))) continue;
    n++;
    yield g;
  }
}

/** Layouts per card. More of them make every single deal better, more deals make the averages better. */
const PLAYED = 40;
/** Three sampling players finish a Ramsch. */
function playOut(start: GameState): GameState {
  let g = start;
  while (g.phase === 'play')
    g = apply(g, {
      type: 'play',
      card: adviseRamsch(viewOf(g, toAct(g)!), settings(PLAYED)).options[0]!.card,
    });
  return g;
}

function passing() {
  return PASSING.map((cards, k) => {
    const hand = parseCards(cards);
    const deals = Math.round(900 * SCALE);
    let pays = 0;
    let points = 0;
    for (let n = 0, seed = SEED + k * 1_000_000; n < deals; seed++) {
      const seat = (n % 3) as Seat;
      const g = around(hand, seat, 2, seed, PLAIN);
      if (!SEATS.every((s) => wouldPass(g, s))) {
        if (!wouldPass(g, seat)) throw new Error(`${cards} would bid`);
        continue;
      }
      const r = playOut(allPass(g)).ramsch!.result!;
      if (r.losers.includes(seat)) pays++;
      points += r.points[seat];
      n++;
    }
    return { cards, deals, pays: round(pays / deals), points: round(points / deals, 1) };
  });
}

/** What saying "weg" costs a forehand that could also have played for 18. */
function price() {
  const deals = Math.round(1500 * SCALE);
  let better = 0;
  let gain = 0;
  const groups = new Map<number, { n: number; game: number; ramsch: number }>();
  const duds = new Map<number, { n: number; better: number }>();
  // Seat 0 is in forehand and is asked last.
  for (const g of unwanted(SEED + 5_000_000, deals, PLAIN)) {
    const passed = apply(apply(g, { type: 'pass' }), { type: 'pass' });
    const alone = apply(passed, { type: 'bid', value: 18 });
    const game = adviseSkat(viewOf(alone, 0)).pickupExpected;
    const ramsch = adviseRamsch(viewOf(allPass(g), 0), settings(200)).options[0]!.score;
    if (game > ramsch) {
      better++;
      gain += game - ramsch;
    }
    const small = Math.max(1, Math.min(6, g.hands[0].filter((c) => pointsOf(c) === 0).length));
    const row = duds.get(small) ?? { n: 0, better: 0 };
    duds.set(small, { n: row.n + 1, better: row.better + Number(game > ramsch) });
    const key = Math.max(-40, Math.min(20, Math.round(ramsch / 10) * 10));
    const now = groups.get(key) ?? { n: 0, game: 0, ramsch: 0 };
    groups.set(key, { n: now.n + 1, game: now.game + game, ramsch: now.ramsch + ramsch });
  }
  return {
    deals,
    /** Share of these forehands that do better with a game than with the Ramsch, and by how much. */
    gameIsBetter: round(better / deals),
    gain: round(gain / Math.max(1, better), 1),
    byDuds: [...duds]
      .sort(([a], [b]) => a - b)
      .map(([n, x]) => ({ duds: n, n: x.n, gameIsBetter: round(x.better / x.n) })),
    byRamsch: [...groups]
      .sort(([a], [b]) => a - b)
      .map(([expected, x]) => ({
        about: expected,
        n: x.n,
        ramsch: round(x.ramsch / x.n, 1),
        game: round(x.game / x.n, 1),
      })),
  };
}

/** Everybody hands on what the computer player likes best, except for one seat, which does as it is told. */
type Hand = (twelve: readonly Card[], g: GameState) => Pair | null;
const computer: Hand = (_, g) => advisePush(viewOf(g, toAct(g)!), settings(40)).options[0]!.cards;
function handRound(start: GameState, who: Seat, what: Hand): GameState {
  let g = start;
  while (g.phase === 'push') {
    const seat = toAct(g)!;
    // Everybody looks at the skat first, except for the one who is told not to.
    if (g.hands[seat].length === 10)
      g = apply(g, { type: seat === who && what === unseen ? 'shove' : 'pickup' });
    else g = apply(g, { type: 'push', cards: (seat === who ? what : computer)(g.hands[seat], g)! });
  }
  return g;
}
const unseen: Hand = () => null;
const plain = (hand: readonly Card[]): Card[] => hand.filter((c) => !isJack(c));
/** The most expensive cards first; among equals the higher one. */
const dear = (cards: readonly Card[]): Card[] =>
  [...cards].sort((a, b) => pointsOf(b) - pointsOf(a) || rankOf(b) - rankOf(a));
const RULES: Record<string, Hand> = {
  computer,
  /** The two most expensive cards. */
  expensive: (hand) => pairOf(dear(plain(hand))),
  /** The most expensive cards that have no dud beside them; if there are fewer than two, the next most expensive. */
  uncovered: (hand) => {
    const cards = plain(hand);
    const covered = (c: Card): boolean => cards.some((x) => suitOf(x) === suitOf(c) && x < c && isDud(x));
    return pairOf([...dear(cards.filter((c) => !covered(c))), ...dear(cards.filter(covered))]);
  },
  /** Empties the shortest suit, and takes the most expensive card of the next one if there is only one card in it. */
  short: (hand) => {
    const suits = [0, 1, 2, 3]
      .map((s) => dear(plain(hand).filter((c) => suitOf(c) === s)))
      .filter((x) => x.length > 0)
      .sort((a, b) => a.length - b.length || pointsOf(b[0]!) - pointsOf(a[0]!));
    return pairOf(suits[0]!.length > 1 ? suits[0]! : [suits[0]![0]!, suits[1]![0]!]);
  },
  unseen,
};
const pairOf = (cards: readonly Card[]): Pair => [cards[0]!, cards[1]!];

const relative = (r: RamschResult, seat: Seat): number =>
  (3 * r.scores[seat] - r.scores[0] - r.scores[1] - r.scores[2]) / 2;

function push() {
  const deals = Math.round(200 * SCALE);
  return PUSHING.map((cards) => {
    const twelve = parseCards(cards);
    const options = plain(twelve).flatMap((a, i, all) => all.slice(i + 1).map((b): Pair => [a, b]));
    const pays = options.map(() => 0);
    for (let n = 0, seed = SEED; n < deals; seed++) {
      const rest = shuffled(
        DECK.filter((c) => !twelve.includes(c)),
        rng(seed),
      );
      const g = newGame(
        seed,
        2,
        dealOf(twelve.slice(0, 10), rest.slice(0, 10), rest.slice(10), twelve.slice(10)),
        PUSH,
      );
      if (!wouldPass(g, 1) || !wouldPass(g, 2)) continue;
      n++;
      options.forEach((pair, i) => {
        if (playOut(handRound(allPass(g), 0, () => pair)).ramsch!.result!.losers.includes(0)) pays[i]!++;
      });
    }
    return {
      cards,
      deals,
      pays: Object.fromEntries(options.map((o, i) => [cardsCode(o), round(pays[i]! / deals, 2)])),
    };
  });
}

interface Compared {
  n: number;
  computer: { pays: number; sheet: number };
  unseen: { pays: number; sheet: number };
}
/** The computer's way and "unseen" in one kind of hand. */
class Kinds {
  private readonly rows = new Map<number, Compared>();
  row(kind: number): Compared {
    const row = this.rows.get(kind) ?? {
      n: 0,
      computer: { pays: 0, sheet: 0 },
      unseen: { pays: 0, sheet: 0 },
    };
    this.rows.set(kind, row);
    return row;
  }
  table(name: string) {
    const mean = (x: { pays: number; sheet: number }, n: number) => ({
      pays: round(x.pays / n),
      sheet: round(x.sheet / n, 1),
    });
    return [...this.rows]
      .sort(([a], [b]) => a - b)
      .map(([kind, x]) => ({
        [name]: kind,
        n: x.n,
        computer: mean(x.computer, x.n),
        unseen: mean(x.unseen, x.n),
      }));
  }
}

function rules() {
  const deals = Math.round(900 * SCALE);
  const names = Object.keys(RULES);
  const rows = SEATS.flatMap((seat) => names.map((rule) => ({ seat, rule, pays: 0, march: 0, sheet: 0 })));
  const duds = new Kinds();
  const danger = new Kinds();
  let marches = 0;
  for (const seat of SEATS)
    for (const g of unwanted(SEED + 9_000_000 * (seat + 1), deals, PUSH)) {
      const hand = g.hands[seat];
      const groups = [
        duds.row(Math.max(1, Math.min(6, hand.filter((c) => pointsOf(c) === 0).length))),
        danger.row(Math.min(4, dangerOf(hand).count)),
      ];
      for (const x of groups) x.n++;
      for (const rule of names) {
        const r = playOut(handRound(allPass(g), seat, RULES[rule]!)).ramsch!.result!;
        const row = rows.find((x) => x.seat === seat && x.rule === rule)!;
        const pays = Number(r.losers.includes(seat));
        const sheet = relative(r, seat);
        row.pays += pays;
        row.sheet += sheet;
        if (r.march === seat) row.march++;
        if (rule === 'computer' && r.march !== null) marches++;
        if (rule === 'computer' || rule === 'unseen')
          for (const x of groups) {
            x[rule].pays += pays;
            x[rule].sheet += sheet;
          }
      }
    }
  return {
    deals,
    /** All ten tricks for one player, in deals in which everybody hands on what the computer likes best. */
    marches: { deals: 3 * deals, n: marches },
    /** Seat 0 is in forehand. `sheet`: own score minus the average of the others. */
    bySeat: rows.map((r) => ({
      ...r,
      pays: round(r.pays / deals),
      march: round(r.march / deals),
      sheet: round(r.sheet / deals, 1),
    })),
    byDuds: duds.table('duds'),
    /** Jacks, and suits with an ace or a ten and no dud; four and more together. */
    byDanger: danger.table('danger'),
  };
}

const PARTS = { passing, price, push, rules };
type Part = keyof typeof PARTS;
const FILE = 'data/lab/ramsch-hands.json';
const about = {
  method:
    'Random deals round the given hands; the other players hold hands that would pass. Played by three sampling players who see only their own cards ' +
    '(src/ai/ramschPlay.ts). All choices of one kind are tried on the same deals.',
  seed: SEED,
  date: new Date().toISOString().slice(0, 10),
  caveat: 'Computer players, not people. Trust differences more than levels.',
};
// Each part is written as soon as it is done, and the others stay as they are.
mkdirSync('data/lab', { recursive: true });
for (const part of (ONLY ? ONLY.split(',') : Object.keys(PARTS)) as Part[]) {
  const before = existsSync(FILE) ? (JSON.parse(readFileSync(FILE, 'utf8')) as object) : {};
  const next = { ...before, about: { ...about, n: Math.round(900 * SCALE) }, [part]: PARTS[part]() };
  writeFileSync(FILE, `${JSON.stringify(next, null, 2)}\n`);
  console.error(`${part} done`);
}
