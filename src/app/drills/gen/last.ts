/** Level 7: the last three tricks. One card reaches the target, and the reason is told in words. */
import { load, moveValues } from '../../../ai/solver.ts';
import { SEAT_NAME } from '../../../content/labels.ts';
import {
  type Card,
  cardText,
  type Game,
  isTrump,
  type Lead,
  leadOf,
  legalCards,
  NULL,
  pointsOf,
  type Seat,
  sortHand,
  strength,
  sumPoints,
  toMask,
} from '../../../engine/index.ts';
import { chance, int, list, mixed, pick, type Random, stream } from './common.ts';
import { after, type Ending, linesOf, modest, type PlayedTrick, toPlay, tricksOf } from './endgame.ts';
import { leadName } from './kontra.ts';
import { nextDeal, playTricks } from './sim.ts';

/** "Left has no hearts." */
export interface Fact {
  seat: 1 | 2;
  lead: Lead;
}

export interface LastQuestion {
  game: Game;
  declarer: Seat;
  ending: Ending;
  hand: Card[];
  legal: Card[];
  /** Points your side still needs, and points that are left to win, the cards on the table included. */
  need: number;
  left: number;
  /** The one card that gets there. */
  answer: Card;
  /** Points for your side after each legal card with best play by everybody, and how it goes. */
  lines: Map<Card, { points: number; cards: Card[] }>;
  /** Closed hands: the cards you cannot see and just enough facts to place every one. Null if all are open. */
  closed: { unseen: Card[]; facts: Fact[] } | null;
}

/** Every way to split `unseen` between Left and Right that agrees with the facts. Returns Left's cards. */
export function layouts(
  unseen: readonly Card[],
  sizeLeft: number,
  facts: readonly Fact[],
  game: Game,
): Card[][] {
  const found: Card[][] = [];
  const barred = (seat: 1 | 2, c: Card): boolean =>
    facts.some((f) => f.seat === seat && f.lead === leadOf(c, game));
  const add = (i: number, left: Card[]): void => {
    if (left.length > sizeLeft || i - left.length > unseen.length - sizeLeft) return;
    if (i === unseen.length) {
      found.push(left);
      return;
    }
    const c = unseen[i]!;
    if (!barred(1, c)) add(i + 1, [...left, c]);
    if (!barred(2, c)) add(i + 1, left);
  };
  add(0, []);
  return found;
}

/**
 * The smallest set of true "has none left" facts that leaves one layout, or null if even all of them together do
 * not settle it.
 */
export function factsFor(e: Ending, r: Random): Fact[] | null {
  const unseen = [...e.hands[1], ...e.hands[2]];
  const classes = [...new Set(unseen.map((c) => leadOf(c, e.game)))];
  let facts = ([1, 2] as const).flatMap((seat): Fact[] =>
    classes
      .filter((lead) => !e.hands[seat].some((c) => leadOf(c, e.game) === lead))
      .map((lead) => ({ seat, lead })),
  );
  const single = (fs: readonly Fact[]): boolean =>
    layouts(unseen, e.hands[1].length, fs, e.game).length === 1;
  if (!single(facts)) return null;
  for (const f of mixed(r, facts)) {
    const fewer = facts.filter((x) => x !== f);
    if (single(fewer)) facts = fewer;
  }
  return facts;
}

/** Your strongest card, your weakest, or the one in between: trumps first, then the others by rank. */
type Place = 'top' | 'middle' | 'bottom';

const bySize = (cards: readonly Card[], game: Game): Card[] =>
  [...cards].sort(
    (a, b) => Number(isTrump(b, game)) - Number(isTrump(a, game)) || strength(b, game) - strength(a, game),
  );

/**
 * How many trumps there are among your three cards, and which of the three is right. Every kind comes up equally often. So
 * none of the habits of a player who does not count ("the smallest side card", "trumps first") is right much more often
 * than one time in three. Kinds that hardly ever occur are left out.
 */
const KINDS: readonly (readonly (readonly [trumps: number, right: Place])[])[] = [
  [
    [0, 'top'],
    [0, 'middle'],
    [0, 'bottom'],
    [1, 'top'],
    [1, 'middle'],
    [1, 'bottom'],
    [2, 'top'],
    [2, 'middle'],
    [2, 'bottom'],
  ],
  [
    [1, 'top'],
    [1, 'middle'],
    [1, 'bottom'],
    [2, 'top'],
    [2, 'middle'],
    [2, 'bottom'],
    [3, 'top'],
    [3, 'bottom'],
  ],
  [
    [1, 'top'],
    [1, 'bottom'],
    [2, 'top'],
    [2, 'middle'],
    [2, 'bottom'],
    [3, 'top'],
    [3, 'middle'],
    [3, 'bottom'],
  ],
];

/**
 * By nature the card with the fewest points is right too often when you lead, and the one with the most when you may
 * trump. This share of such questions is kept, step by step.
 */
const KEEP: readonly (readonly [fewest: number, most: number])[] = [
  [0.5, 1],
  [0.35, 1],
  [1, 0.5],
];

/** Step 1: all cards open, you lead. Step 2: closed, but every card can be placed. Step 3: also inside a trick. */
export function lastQuestion(seed: number, step: number): LastQuestion {
  const r = stream('last-three', seed);
  const [trumps, place] = pick(r, KINDS[Math.min(step, KINDS.length) - 1]!);
  for (;;) {
    // Closed hands belong to the declarer: only he knows the skat.
    const start = nextDeal(r, { declarer: step >= 2 || chance(r, 0.5) ? [0] : [1, 2] });
    const { game } = start.contract!;
    if (game === NULL) continue;
    const states = playTricks(start, 7);
    const end = states.at(-1)!;
    if (states.length < 8 || end.phase !== 'play') continue;
    // Nobody sees how the seventh trick went, so anybody may have won it.
    const leader: Seat = step >= 3 && chance(r, 0.5) ? pick(r, [1, 2] as const) : 0;
    if (end.hands[0].filter((c) => isTrump(c, game)).length !== trumps) continue;
    // The real ending, then the other ways these six cards could lie.
    const unseen = [...end.hands[1], ...end.hands[2]];
    const ways = [end.hands[1], ...mixed(r, layouts(unseen, 3, [], game))];
    for (const left of ways) {
      const right = unseen.filter((c) => !left.includes(c));
      let e: Ending = {
        game,
        declarer: end.declarer!,
        hands: [end.hands[0], left, right],
        leader,
        trick: [],
      };
      // Inside a trick the others lead and follow with their best cards.
      while (toPlay(e) !== 0) e = after(e, wisest(e)).next;
      const q = askEnding(e, step, place, r);
      if (q) return q;
    }
  }
}

const values = new Int32Array(32);

/** Points the declarer takes from here on after each of these cards, if everybody sees everything. */
function valuesOf({ game, declarer, hands, leader, trick }: Ending, legal: readonly Card[]): number[] {
  const [a, b, c] = hands;
  load({ game, declarer, hands: [toMask(a), toMask(b), toMask(c)], leader, trick, points: 0 });
  moveValues(values);
  return legal.map((x) => values[x]!);
}

/** What the player to move does, seeing everything. Of several equally good cards people play the cheap one. */
function wisest(e: Ending): Card {
  const legal = legalCards(e.hands[toPlay(e)], e.trick, e.game).sort(modest(e.game));
  const worth = valuesOf(e, legal);
  return legal[worth.indexOf((toPlay(e) === e.declarer ? Math.max : Math.min)(...worth))]!;
}

function askEnding(e: Ending, step: number, place: Place, r: Random): LastQuestion | null {
  const { game, declarer } = e;
  const legal = legalCards(e.hands[0], e.trick, game);
  if (legal.length < 3) return null;
  let closed: LastQuestion['closed'] = null;
  if (step >= 2) {
    const facts = factsFor(e, r);
    if (!facts?.length) return null;
    closed = { unseen: sortHand([...e.hands[1], ...e.hands[2]], game), facts };
  }
  const left = sumPoints([...e.hands.flat(), ...e.trick]);
  const mine = (declarerPoints: number): number => (declarer === 0 ? declarerPoints : left - declarerPoints);
  // The big solver is quick to tell which endings are worth a closer look.
  const worth = valuesOf(e, legal).map(mine);
  const [top, second] = [...worth].sort((a, b) => b - a) as [number, number];
  if (top === second) return null;
  const answer = legal[worth.indexOf(top)]!;
  if (bySize(legal, game).indexOf(answer) !== { top: 0, middle: 1, bottom: 2 }[place]) return null;
  const [fewest, most] = KEEP[Math.min(step, KEEP.length) - 1]!;
  if (legal.every((c) => pointsOf(c) >= pointsOf(answer)) && !chance(r, fewest)) return null;
  if (legal.every((c) => pointsOf(c) <= pointsOf(answer)) && !chance(r, most)) return null;
  // One card reaches the target, every other one falls short.
  const need = int(r, Math.max(second + 1, top - 6), top);
  if (need < 5) return null;
  const lines = new Map(
    [...linesOf(e)].map(([c, line]) => [c, { points: mine(line.points), cards: line.cards }]),
  );
  return {
    game,
    declarer,
    ending: e,
    hand: sortHand(e.hands[0], game),
    legal,
    need,
    left,
    answer,
    lines,
    closed,
  };
}

const points = (n: number): string => (n === 0 ? 'no points' : n === 1 ? '1 point' : `${n} points`);
/** The card that won a trick. */
const taker = (t: PlayedTrick): Card => t.cards[(t.winner - t.leader + 3) % 3]!;
const isOurs = (q: LastQuestion, s: Seat): boolean => (s === q.declarer) === (q.declarer === 0);
const tricksAfter = (q: LastQuestion, card: Card): PlayedTrick[] =>
  tricksOf(q.ending, q.lines.get(card)!.cards);

/** What becomes of the trick you play this card to. The sentence goes on after "it". */
function firstTrick(q: LastQuestion, first: PlayedTrick, next: PlayedTrick | undefined): string {
  const { game, ending } = q;
  const against = ([1, 2] as const).filter((s) => !isOurs(q, s)).flatMap((s) => ending.hands[s]);
  const trumps = against.filter((c) => isTrump(c, game));
  const drawn = trumps.length > 0 && trumps.every((c) => first.cards.includes(c));
  const [by, won] = [SEAT_NAME[first.winner], cardText(taker(first))];
  if (first.winner === 0)
    return `it takes ${points(first.points)} at once${drawn ? ', and nobody has a trump against you any more' : ''}`;
  if (isOurs(q, first.winner))
    return `${by}, your partner, takes the trick with ${won}, ${points(first.points)}`;
  if (drawn && isTrump(taker(first), game)) return `${by} spends ${won} on it, the last trump against you`;
  return `${by} takes the trick${next && isOurs(q, next.winner) ? ' and has to lead next' : ''}`;
}

/**
 * How it goes on after a card, with the best play by everybody: what becomes of this trick, and which cards bring your
 * side points afterwards. That is the reason why one card is better than another.
 */
export function storyOf(q: LastQuestion, card: Card): string {
  const [first, ...rest] = tricksAfter(q, card);
  const start = firstTrick(q, first!, rest[0]);
  const mine = rest.filter((t) => isOurs(q, t.winner));
  if (!mine.length) {
    const alone = q.declarer === 0;
    return isOurs(q, first!.winner)
      ? `${start}, and the rest goes to ${alone ? 'them' : SEAT_NAME[q.declarer]}.`
      : `${start}, and after that ${alone ? 'you' : 'the two of you'} get nothing.`;
  }
  const takes = mine.map((t, i) => {
    const whose =
      t.winner === 0 ? '' : i > 0 && mine[i - 1]!.winner === t.winner ? 'their ' : 'your partner’s ';
    return `${whose}${cardText(taker(t))} ${i === 0 ? 'takes ' : ''}${t.points}`;
  });
  return mine[0] === rest[0]
    ? `${start}. Then ${list(takes)}.`
    : `${start}, and in the last trick ${takes[0]}.`;
}

/** Why the answer works, or what is wrong with the chosen card and what the answer brings. */
export function whyLast(q: LastQuestion, chosen: Card): string {
  const [x, good] = [cardText(chosen), cardText(q.answer)];
  const brings = `${good} brings ${points(q.lines.get(q.answer)!.points)}`;
  if (chosen === q.answer)
    return `${brings}: ${storyOf(q, chosen)} Every other card stops short of ${q.need}.`;
  const short = `${x} gets you only ${q.lines.get(chosen)!.points} of the ${q.need} you need`;
  const [mine, best] = [tricksAfter(q, chosen)[0]!, tricksAfter(q, q.answer)[0]!];
  // The same card takes the trick either way, only for less.
  if (!isOurs(q, best.winner) && taker(mine) === taker(best) && best.points < mine.points)
    return `${short}. ${SEAT_NAME[best.winner]} takes this trick with ${cardText(taker(best))} either way: ${points(mine.points)} with ${x}, only ${best.points} with ${good}.`;
  return `${short}: ${storyOf(q, chosen)} ${brings}: ${storyOf(q, q.answer)}`;
}

/** The facts as sentences, one per player. */
export function factText(q: LastQuestion): string[] {
  if (!q.closed) return [];
  return ([1, 2] as const).flatMap((seat): string[] => {
    const leads = q.closed!.facts.filter((f) => f.seat === seat).map((f) => leadName(f.lead, q.game));
    return leads.length ? [`${SEAT_NAME[seat]} has no ${list(leads, 'or')} left.`] : [];
  });
}
