/**
 * The score of a deal worked out a second time, with pencil and paper: from the cards as they were dealt and from what was
 * said and played after that. It knows the cards by their names only, so it shares neither a table nor a mistake with the
 * engine. The rules are those of docs/knowledge.md, sections 1, 2 and 11.
 */
import { type Action, type Card, type Contract, cardCode, type Seat } from '../../src/engine/index.ts';

type Triple = [number, number, number];
interface Dealt {
  hands: readonly (readonly Card[])[];
  skat: readonly Card[];
}

const JACKS = ['CJ', 'SJ', 'HJ', 'DJ'];
const RANKS = ['A', '10', 'K', 'Q', '9', '8', '7'];
const RANKS_IN_NULL = ['A', 'K', 'Q', 'J', '10', '9', '8', '7'];
const WORTH = new Map(Object.entries({ A: 11, 10: 10, K: 4, Q: 3, J: 2 }));
/** In the order in which contracts are numbered. A Ramsch is played like a Grand. */
const GAMES = ['D', 'H', 'S', 'C', 'Grand', 'Null'];
const BASE = new Map(Object.entries({ D: 9, H: 10, S: 11, C: 12, Grand: 24 }));

const names = (cards: readonly Card[]): string[] => cards.map(cardCode);
const pointsIn = (cards: readonly string[]): number =>
  cards.reduce((n, c) => n + (WORTH.get(c.slice(1)) ?? 0), 0);

/** From the jack of clubs down. */
function trumpsIn(game: string): string[] {
  if (game === 'Null') return [];
  return game === 'Grand' ? JACKS : [...JACKS, ...RANKS.map((r) => game + r)];
}

/** Which of the three cards takes the trick, counted from the one that was led. */
function winner(trick: readonly string[], game: string): number {
  const trumps = trumpsIn(game);
  const led = trick[0]!;
  const suit = (game === 'Null' ? RANKS_IN_NULL : RANKS).map((r) => led.slice(0, 1) + r);
  const order = trumps.includes(led) ? trumps : [...trumps, ...suit];
  const places = trick.map((c) => (order.includes(c) ? order.indexOf(c) : order.length));
  return places.indexOf(Math.min(...places));
}

/** Who has to play, and for how much. Null if everybody has passed. */
function auction(dealer: Seat, next: () => Action | undefined): { declarer: number; bid: number } | null {
  const [fore, middle, rear] = [(dealer + 1) % 3, (dealer + 2) % 3, dealer] as const;
  let bid = 0;
  // One says numbers and the other says yes to them, until one of the two passes.
  const duel = (caller: number, listener: number): number => {
    for (;;) {
      const word = next();
      if (word?.type !== 'bid') return listener;
      bid = word.value;
      if (next()?.type !== 'hold') return caller;
    }
  };
  const declarer = duel(rear, duel(middle, fore));
  if (bid > 0) return { declarer, bid };
  return next()?.type === 'bid' ? { declarer: fore, bid: 18 } : null;
}

/** Who got which cards, how many tricks, and who took the last one. */
function tricks(plays: readonly string[], game: string, dealer: Seat) {
  const cards: [string[], string[], string[]] = [[], [], []];
  const count: Triple = [0, 0, 0];
  let leader = (dealer + 1) % 3;
  for (let i = 0; i + 2 < plays.length; i += 3) {
    const trick = plays.slice(i, i + 3);
    leader = (leader + winner(trick, game)) % 3;
    cards[leader]!.push(...trick);
    count[leader]! += 1;
  }
  return { cards, count, last: leader };
}

function worth(c: Contract, game: string, twelve: readonly string[], mine: number, everyTrick: boolean) {
  if (game === 'Null') return c.ouvert ? (c.hand ? 59 : 46) : c.hand ? 35 : 23;
  const trumps = trumpsIn(game);
  const withTop = twelve.includes('CJ');
  const tops = trumps.findIndex((t) => twelve.includes(t) !== withTop);
  const steps = [
    c.hand,
    mine <= 30 || mine >= 90 || c.schneiderAnnounced,
    c.schneiderAnnounced,
    everyTrick || c.schwarzAnnounced,
    c.schwarzAnnounced,
    c.ouvert,
  ];
  return BASE.get(game)! * ((tops < 0 ? trumps.length : tops) + 1 + steps.filter(Boolean).length);
}

/** What each of the three writes down in a pub. */
export function pencil(dealt: Dealt, dealer: Seat, log: readonly Action[]): Triple {
  let read = 0;
  const alone = auction(dealer, () => log[read++]);
  const rest = log.slice(read);
  const plays = names(rest.flatMap((a) => (a.type === 'play' ? [a.card] : [])));
  const times = (...types: Action['type'][]): number => rest.filter((a) => types.includes(a.type)).length;
  const out: Triple = [0, 0, 0];

  if (!alone) {
    if (plays.length === 0) return out;
    const { cards, count, last } = tricks(plays, 'Grand', dealer);
    const handedOn = rest.flatMap((a) => (a.type === 'push' ? [a.cards] : []));
    cards[last]!.push(...names(handedOn.at(-1) ?? dealt.skat));
    const doubled = 2 ** times('shove');
    if (count.includes(10)) {
      out[count.indexOf(10)] = 120 * doubled;
      return out;
    }
    const points = cards.map(pointsIn);
    const most = Math.max(...points);
    if (points.every((p) => p === most)) return out;
    const factor = count.includes(0) ? 2 * doubled : doubled;
    points.forEach((p, seat) => {
      if (p === most) out[seat] = -most * factor;
    });
    return out;
  }

  const { declarer, bid } = alone;
  const named = rest.flatMap((a) => (a.type === 'declare' ? [a] : []))[0]!;
  const c = named.contract;
  const game = GAMES[c.game]!;
  const { cards, count } = tricks(plays, game, dealer);
  const gaveUp = times('concede') > 0;
  // Whoever gives up loses the plain game, whatever the tricks were worth until then.
  const mine = gaveUp ? 60 : pointsIn([...cards[declarer]!, ...names(named.discard ?? dealt.skat)]);
  const oneSided = !gaveUp && (count[declarer] === 0 || count[declarer] === 10);
  let value = worth(c, game, names([...dealt.hands[declarer]!, ...dealt.skat]), mine, oneSided);
  const kept = (!c.schneiderAnnounced || mine >= 90) && (!c.schwarzAnnounced || count[declarer] === 10);
  const won = !gaveUp && (game === 'Null' ? count[declarer] === 0 : mine >= 61 && kept) && value >= bid;
  const base = BASE.get(game);
  if (value < bid && base) value = Math.ceil(bid / base) * base;
  out[declarer] = (won ? value : -2 * value) * 2 ** times('kontra', 're');
  return out;
}
