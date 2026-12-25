/** The auction: what the hand is worth, and how far to go. Section 2 of docs/knowledge.md. */
import type { BidAdvice } from '../ai/types.ts';
import {
  type Card,
  cap,
  contract,
  DECK,
  type Game,
  GRAND,
  gameValue,
  highestBidOf,
  legalBidActions,
  list,
  matadors,
  minimumCall,
  NULL,
  nullHoles,
  R10,
  RA,
  RK,
  type Seat,
  type Suit,
  type View,
} from '../engine/index.ts';
import {
  asGame,
  BREAK_EVEN,
  countText,
  covers,
  half,
  handCount,
  isForehand,
  pct,
  salted,
  shape,
  suitIn,
  valueReason,
} from './hands.ts';
import type { CoachNote, Names, Reason } from './types.ts';
import { cards, gameName, nameOf, num, t, vary } from './words.ts';

type Bid = BidAdvice['games'][number];
type HandGame = NonNullable<BidAdvice['hand']>;

/** What a bid rests on. */
export interface BidPlan {
  /** The game to talk about. */
  best: Bid;
  /** A dearer game that carries the bidding further, if there is one. */
  more: Bid | undefined;
  /** The highest number that `best` covers with the cards in hand. Beyond it: `more`, or a bet on the skat. */
  covers: number;
  /**
   * No single game pays by itself. What speaks for a bid is the choice after the skat, and that is not worth much: 3 to
   * 7 points on average, against 28 for a sound hand. Passing is no mistake.
   */
  thin: boolean;
  /** `best` covers this number only without a look at the skat. It says what the same game is worth with it. */
  byHand?: { withSkat: number };
  /** Further than `covers` with the same cards: from the hand, or a Null with open cards. */
  further?: { value: number; win: number; how: 'hand' | 'open'; game: Game };
}

/** The first of these filters that leaves something. */
const pick = (pool: readonly Bid[], ...tests: ((g: Bid) => boolean)[]): readonly Bid[] =>
  tests.reduce((left, test) => {
    const some = left.filter(test);
    return some.length ? some : left;
  }, pool);

/**
 * The game to talk about when `next` is the number in question: the safest one that carries it. A dearer one takes its
 * place only if it is as good as certain, and a Grand only if it passes its own count. If no single game carries the
 * number, the one that wins most often among those that are dear enough. A Null only if it is one.
 */
function gameFor(v: View, advice: BidAdvice, next: number): Bid | undefined {
  const counted = (g: Bid): boolean =>
    g.game !== GRAND || (handCount(v.hand, GRAND, isForehand(v))?.total ?? 0) >= 5;
  const carry = advice.games.filter((g) => g.limit > 0 && g.limit >= next);
  if (carry.length) {
    const pool = pick(carry, counted);
    const top = Math.max(...pool.map((g) => g.win));
    const asGood = pool.filter((g) => g.win === top || (g.win >= 0.9 && g.win >= top - 0.1));
    return asGood.toSorted((x, y) => y.value - x.value || y.win - x.win)[0];
  }
  const far = Math.max(0, ...advice.games.map((g) => g.limit));
  const pool = pick(
    advice.games,
    (g) => g.game !== NULL || g.win >= 0.5,
    counted,
    (g) => g.limit === far,
    (g) => g.value >= next,
  );
  return pool.toSorted((x, y) => y.win - x.win)[0];
}

/** The hand game, if it is what carries this number: dear enough, planned from here on, and no game with the skat does it better. */
function handFor(advice: BidAdvice, next: number): HandGame | null {
  const { hand } = advice;
  if (!hand || next < hand.from || next > hand.value) return null;
  const rival = advice.games.find((g) => g.limit >= next && g.value >= next && g.win >= hand.win);
  return rival ? null : hand;
}

export function bidPlan(v: View, advice: BidAdvice, next: number): BidPlan | null {
  const hand = handFor(advice, next);
  if (hand) {
    const { value: withSkat } = gameValue(v.hand, contract(hand.game));
    const best = { game: hand.game, win: hand.win, value: hand.value, limit: hand.value };
    return { best, more: undefined, covers: hand.value, thin: false, byHand: { withSkat } };
  }
  const best = gameFor(v, advice, next);
  if (!best) return null;
  const { value } = best;
  const carries = (g: Bid): number => Math.min(g.value, g.limit);
  const more = advice.games
    .filter((g) => g !== best && carries(g) > value && g.win >= 0.5)
    .toSorted((x, y) => carries(y) - carries(x) || y.win - x.win)[0];
  // A hand game is the next step only if no game with the skat goes further.
  const later = !more && advice.hand && advice.hand.value > value ? advice.hand : null;
  const further = later
    ? ({ value: later.value, win: later.win, how: 'hand', game: later.game } as const)
    : best.open
      ? ({ value: best.open.value, win: best.open.win, how: 'open', game: NULL } as const)
      : null;
  return {
    best,
    more,
    covers: value,
    thin: advice.limit > 0 && best.limit === 0,
    ...(further ? { further } : {}),
  };
}

// ---------------------------------------------------------------------------------------------------------
// The note

/** A game that pays by itself, a bid that needs the choice after the skat, or a hand that passes. */
type Stand = 'sound' | 'thin' | 'pass';

/** Everything the parts of the note look at. */
interface Case {
  v: View;
  plan: BidPlan;
  /** The number in question, and the computer's limit. */
  next: number;
  limit: number;
  /** As far as the cards themselves carry. The computer goes beyond that because it counts on the skat. */
  end: number;
  go: boolean;
  stand: Stand;
  /** "clubs", "Grand" */
  name: string;
  advice: BidAdvice;
}

/** "clubs", "a Grand" */
const aGame = (g: Game): string => (g < GRAND ? gameName(g) : `a ${gameName(g)}`);

/** Tens and kings that win tricks because everything above them is in the same hand. The rule of five leaves them out. */
const behindAces = (hand: readonly Card[]): Card[] =>
  ([3, 2, 1, 0] as Suit[]).flatMap((s) => {
    const has = (r: number): boolean => hand.includes(s * 8 + r);
    if (!has(RA) || !has(R10)) return [];
    return [R10, ...(has(RK) ? [RK] : [])].map((r) => s * 8 + r);
  });

const LESS_THAN_PROMISED = 'this one wins less often than the rule promises.';

/** What six, five or less than five mean for a Grand. */
function markOfGrand(total: number, stand: Stand, hand: readonly Card[]): string {
  const extra = behindAces(hand);
  const behind = `${cards(extra)} behind your ${new Set(extra.map((x) => x >> 3)).size > 1 ? 'aces' : 'ace'}`;
  if (total >= 6)
    return stand === 'sound'
      ? 'From six on you play a Grand.'
      : `Six is the mark. On paper it is a Grand, but ${LESS_THAN_PROMISED}`;
  if (total >= 5)
    return stand === 'sound' && extra.length
      ? `Five is worth a thought, and the rule does not even see ${behind}.`
      : 'Five is worth a thought, six is a Grand.';
  if (stand === 'sound')
    return extra.length
      ? `Five is the usual mark. But the rule does not see ${behind}, and ${extra.length > 1 ? 'they win tricks' : 'it wins a trick'} too.`
      : 'Five is the usual mark, but it is only a rule of thumb, and with the skat this hand does better.';
  return stand === 'thin'
    ? 'Five is the least, so by itself it is not a Grand.'
    : 'Five would be the least for a Grand.';
}

function markOfSuit(total: number, stand: Stand): string {
  if (total >= 8.5) {
    if (stand !== 'sound') return `8½ is the mark. On paper it is a game, but ${LESS_THAN_PROMISED}`;
    return total >= 11
      ? '8½ is the mark. From eleven on you may even think about a hand game.'
      : '8½ is the mark, so this is a game.';
  }
  if (stand === 'pass') return '8½ would be the mark.';
  return stand === 'sound'
    ? '8½ is the mark, and the two cards of the skat usually bring the rest.'
    : `8½ is the mark, so by itself it is not ${total > 7 ? 'quite a game' : 'a game yet'}.`;
}

/** The count of the hand for one game. */
function countReason({ v, plan, stand }: Case): Reason | null {
  const { game } = plan.best;
  const c = handCount(v.hand, game, isForehand(v));
  if (!c?.lines.length) return null;
  const total = half(c.total);
  return game === GRAND
    ? {
        id: 'rule-of-five',
        text: `Rule of five: ${countText(c)}. That makes **${total}**. ${markOfGrand(c.total, stand, v.hand)}`,
        weight: 0.8,
      }
    : {
        id: 'hand-count',
        text: `Count the hand for ${gameName(game)}: ${countText(c)}. That makes **${total}**. ${markOfSuit(c.total, stand)}`,
        weight: 0.8,
      };
}

function nullReason({ v, plan, stand }: Case): Reason | null {
  if (plan.best.game !== NULL || plan.best.win < 0.5) return null;
  const holes = nullHoles(v.hand).sort((x, y) => y - x);
  const spots = `${holes.length === 1 ? 'spot is' : 'spots are'} ${cards(holes)}`;
  const hand = !holes.length
    ? 'Low cards and no gaps: this hand can duck.'
    : stand === 'sound'
      ? `Low cards: this hand can duck most of the time. The weak ${spots}, and you may still put two cards away.`
      : `For a Null the weak ${spots}, and you may put away ${holes.length > 2 ? 'no more than two cards' : 'two cards'}.`;
  const worth = stand === 'pass' ? ' Null is always worth 23, open 46, whatever the jacks do.' : '';
  return { id: 'null-hand', text: `${hand}${worth}`, weight: 0.7 };
}

/** What lies beyond the number that the cards cover. */
function beyond({ plan }: Case): string {
  const { best, more, further } = plan;
  if (further?.how === 'hand')
    return ` That is the end with the skat. From the hand ${aGame(further.game)} would be worth ${further.value} and win about ${pct(further.win)}.`;
  if (further?.how === 'open')
    return ` Above ${plan.covers} it works only with open cards: worth ${further.value}, but then it wins about ${pct(further.win)} instead of ${pct(best.win)}.`;
  const end = best.game === NULL ? '' : ` ${covers(best.game, plan.covers)} and no more.`;
  if (!more)
    return `${end} Beyond that you would bet on two cards you have not seen: one more jack, or a game that is worth more.`;
  return more.win < best.win - 0.01
    ? `${end} ${cap(aGame(more.game))} would be worth ${more.value}, but it wins less often, about ${pct(more.win)}.`
    : `${end} ${cap(aGame(more.game))} would be worth ${more.value} and wins about ${pct(more.win)}: think of it if the others push you.`;
}

/** The value of the game, and what follows from it for this number. */
function worthReason(x: Case): Reason {
  const { v, plan, next, limit, go, advice, name } = x;
  const { best, thin } = plan;
  // What a thin hand lives on: the games that are still dear enough, and not hopeless.
  const open = advice.games
    .filter((g) => g.value >= next && (g === best || g.win >= 0.3))
    .toSorted((a, b) => b.win - a.win);
  const choice = list(open.map((g) => `${aGame(g.game)} (${g.value})`));
  const tail = (): string => {
    if (plan.byHand)
      return ` With the skat ${aGame(best.game)} ${best.game < GRAND ? 'are' : 'is'} worth only ${plan.byHand.withSkat}, too little for ${next}. So this bid means: you leave the skat alone.`;
    if (!go && thin && open.length) return ` Only ${choice} would still cover ${next}.`;
    if (!go) {
      const byHand = plan.further?.how === 'hand' ? ` From the hand it would be ${plan.further.value}.` : '';
      return `${byHand} ${next} is more than that.`;
    }
    if (thin && next <= plan.covers)
      return open.length > 1
        ? ` At ${next} you still have the choice between ${choice}, and that is what speaks for a bid.`
        : ' Nothing else is in sight yet, so the skat has to bring something.';
    if (limit < plan.covers)
      return ` Stop at ${limit} all the same: with the wrong card in the skat it is worth less.`;
    if (limit > plan.covers || plan.further) return beyond(x);
    return best.game === NULL ? '' : ` That is as far as ${name} carries you without help from the skat.`;
  };
  const named = contract(best.game, {
    hand: plan.byHand !== undefined,
    ouvert: best.game === NULL && best.value === 46,
  });
  return valueReason(v.hand, named, tail());
}

/**
 * "Without" hands shrink when one of the missing top trumps lies in the skat. Counted over all 231 skats, for the
 * highest bid that the note allows: two missing jacks together can make the game dearer again.
 */
function withoutTrap(v: View, game: Game, end: number): Reason | null {
  if (game === NULL) return null;
  const m = matadors(v.hand, game);
  if (m.with || m.count < 2) return null;
  const worth = (extra: readonly Card[]): number => gameValue([...v.hand, ...extra], contract(game)).value;
  const now = worth([]);
  const unseen = DECK.filter((c) => !v.hand.includes(c));
  const guilty = unseen.filter((c) => worth([c]) < end).sort((a, b) => b - a);
  if (!guilty.length) return null;
  const skats = unseen.flatMap((a, k) => unseen.slice(k + 1).map((b) => worth([a, b])));
  const tooHigh = skats.filter((x) => x < end).length;
  return {
    id: 'without-trap',
    text: `You are without ${num(m.count)}. If ${guilty.length === 1 ? t(guilty[0]!) : `one of ${cards(guilty)}`} lies in the skat, ${now} shrinks, at worst to ${Math.min(now, ...skats)}. In ${pct(tooHigh / skats.length)} of all deals a bid of ${end} turns out too high that way.`,
    weight: 0.55,
  };
}

/** Two out of three, and where this hand stands. */
function oddsReason({ plan, stand, go, next, name }: Case): Reason {
  const { best } = plan;
  const wins = `about ${pct(best.win)}`;
  const line = (): string => {
    if (plan.byHand) return `From the hand this one wins ${wins} of the time.`;
    if (stand === 'pass')
      return best.win < BREAK_EVEN
        ? `${cap(name)} comes to ${wins}, and nothing else here gets there either.`
        : `${cap(name)} comes to ${wins}. That is the line itself, so there is nothing to gain by bidding.`;
    if (stand === 'thin')
      return `${cap(name)} by itself comes to ${wins}${
        go
          ? '. But you choose after you have seen the skat, and that just about makes up for it.'
          : `, and at ${next} there is too little left to choose from.`
      }`;
    return best.win >= BREAK_EVEN
      ? `${cap(asGame(best.game))} this hand wins ${wins} of the time once you have the skat.`
      : `${cap(asGame(best.game))} this hand wins ${wins} of the time. That is close enough, because the skat may still turn up a better game.`;
  };
  return {
    id: 'two-of-three',
    text: `A lost game costs double, so you need to win two out of three. ${line()}`,
    weight: 0.65,
  };
}

/** "Renate and Jupp", or "Both others" at a table without names. */
function bidders(v: View, names?: Names): string {
  const known = ([1, 2] as const).map((d) => nameOf(names, ((v.seat + d) % 3) as Seat));
  return known[0] && known[1] ? `${known[0]} and ${known[1]}` : 'Both others';
}
const othersBid = (v: View): number =>
  ([0, 1, 2] as Seat[]).filter((s) => s !== v.seat && highestBidOf(v.bidding, s) > 0).length;

function headlineOf({ v, plan, next, limit, end, go }: Case): string {
  const { best, thin } = plan;
  const alone = v.bidding.stage === 'fore-alone';
  const asks = legalBidActions(v.bidding).some((a) => a.type === 'hold');
  const say = asks ? `Say *ja* to ${next}` : `Say ${next}`;
  if (limit === 0) return 'Pass';
  if (!go) return `Pass, ${next} is beyond this hand`;
  if (plan.byHand) return `${alone ? 'Play for 18' : say}, if you are ready to play from the hand`;
  if (next > plan.covers) {
    const { further } = plan;
    if (!further || further.value < next)
      return `${say} only if you dare, ${covers(best.game, plan.covers, false)}`;
    return further.how === 'open'
      ? `${say}, if you are ready to play with open cards`
      : `${say}, but ${covers(further.game, null, false)} it only from the hand`;
  }
  if (next > 18 && next > best.limit) return `${say} only if you dare, the skat has to help`;
  if (thin) return alone ? 'Play for 18, but it is close' : `${say}, but do not fight for it`;
  if (alone) return 'Play for 18';
  if (next < end) return `${say}, up to ${end}`;
  if (plan.further?.how === 'hand') return `${say}, the end with the skat`;
  return limit > plan.covers ? `${say}, ${covers(best.game, null, false)} no more` : `${say}, no further`;
}

/** Where I stop, and why. */
function limitThought({ v, plan, next, limit, go }: Case): string {
  const { covers: far, more, further, thin } = plan;
  if (plan.byHand)
    return `Worth ${plan.byHand.withSkat} with the skat, ${far} without it. So at ${next} I know already that I leave the two cards alone.`;
  if (thin)
    return `Nothing here is a game by itself, ${
      go
        ? 'but there are two more cards to come. That is worth a look, not a fight.'
        : `and ${next} is too much for a look at two cards.`
    }`;
  if (limit < far)
    return `Worth ${far} on paper, but I stop at ${limit}. I fix that now, not when somebody pushes me.`;
  if (further?.how === 'hand')
    return next > far && next <= further.value
      ? `Worth ${far} with the skat, ${further.value} from the hand. So at ${next} either the two cards bring something worth more, or I leave them alone.`
      : `Worth ${far} with the skat, ${further.value} from the hand. Up to ${far} I may look at the two cards, above that no longer.`;
  if (further?.how === 'open')
    return `Worth ${far}. Above that only with open cards, and that is another decision.`;
  if (limit === far)
    return vary(salted(v), 'limit', [
      `Worth ${far}. So ${far} is my limit, and I know it before I open my mouth.`,
      `${far} is as far as I go. I fix that now, not when somebody pushes me.`,
    ]);
  return more
    ? `Worth ${far}. Above that it would have to be ${aGame(more.game)}, and that is another decision.`
    : `Worth ${far}. Up to there I am safe. Above it I would be bidding on two cards I have not seen.`;
}

function thoughts(x: Case): string[] {
  const { v, plan, next, limit, go } = x;
  const { best, thin } = plan;
  const out = [`What could I play? ${shape(v.hand, best.game)}`];
  const c = handCount(v.hand, best.game, isForehand(v));
  if (c) {
    const mark = best.game === GRAND ? 5 : 8.5;
    out.push(
      `I count ${half(c.total)}. The mark is ${best.game === GRAND ? 'five, better six' : '8½'}.${limit > 0 && c.total < mark && !plan.byHand ? ' The skat has to bring the rest.' : ''}`,
    );
  }
  if (limit === 0) return [...out, 'Not enough for eighteen. Two deals out of three I defend anyway.'];
  out.push(limitThought(x));
  if (!go && thin) out.push('I am out.');
  else if (!go)
    out.push(
      `The bidding asks for ${next}. ${next > plan.covers ? 'More than the hand is worth' : 'That is past my limit'}, so I am out.`,
    );
  else if (next > plan.covers && !plan.further)
    out.push(`${next} is more than my cards cover. That is a bet on the skat, and at ${limit} it ends.`);
  return out;
}

const bestLength = (hand: readonly Card[]): number =>
  Math.max(...([0, 1, 2, 3] as Suit[]).map((s) => suitIn(hand, s === 0 ? 1 : 0, s).length));

function sayingFor({ v, plan, limit }: Case, trap: boolean): string | undefined {
  if (limit === 0)
    return vary(salted(v), 'pass', [
      'fahrradklingel',
      bestLength(v.hand) <= 3 ? 'von-jedem-dorf' : 'fahrradklingel',
    ]);
  if (othersBid(v) === 2) return 'keine-drei-spiele';
  return trap || plan.thin || (limit > plan.covers && !plan.more) ? 'nicht-auf-den-skat' : undefined;
}

export function explainBid(v: View, advice: BidAdvice, names?: Names): CoachNote {
  const b = v.bidding;
  const asks = legalBidActions(b).some((a) => a.type === 'hold');
  const next = b.stage === 'fore-alone' ? 18 : asks ? b.value : (minimumCall(b) ?? 999);
  const plan = bidPlan(v, advice, next);
  if (!plan) return { headline: 'Pass', reasons: [], thinking: [] };
  const { limit } = advice;
  const go = limit >= next || plan.byHand !== undefined;
  const x: Case = {
    v,
    plan,
    next,
    limit: plan.byHand ? Math.max(limit, next) : limit,
    end: Math.min(limit, plan.covers),
    go,
    stand: limit === 0 && !plan.byHand ? 'pass' : plan.thin ? 'thin' : 'sound',
    name: gameName(plan.best.game),
    advice,
  };
  const trap =
    limit > 0 && !plan.byHand ? withoutTrap(v, plan.best.game, plan.thin && go ? next : x.end) : null;
  const reasons = [
    countReason(x),
    nullReason(x),
    x.limit > 0 ? worthReason(x) : null,
    trap,
    oddsReason(x),
    othersBid(v) === 2
      ? {
          id: 'no-three-games',
          text: `${bidders(v, names)} have been bidding. Trumps will split badly and your aces will be trumped, so take something off your estimate.`,
          saying: 'keine-drei-spiele',
          weight: 0.5,
        }
      : null,
  ].filter((r) => r !== null);
  // At a number that only the hand game covers, that is the first thing to know.
  const main = (r: Reason): number => (plan.byHand && r.id === 'value' ? 1 : r.weight);
  const saying = sayingFor(x, trap !== null);
  return {
    headline: headlineOf(x),
    reasons: reasons.toSorted((a, z) => main(z) - main(a)).slice(0, 4),
    thinking: thoughts(x),
    ...(saying ? { saying } : {}),
  };
}
