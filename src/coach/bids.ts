/** The auction and the skat: what the hand is worth, how far to go, and whether to look. Sections 2 and 3 of docs/knowledge.md. */

import type { BidAdvice, SkatAdvice } from '../ai/types.ts';
import {
  type Card,
  contract,
  DECK,
  type Game,
  GRAND,
  gameValue,
  highestBidOf,
  legalBidActions,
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
import { cap, cards, gameName, list, nameOf, num, t, vary } from './words.ts';

/** A game that pays by itself, a bid that needs the choice after the skat, or a hand that passes. */
type Stand = 'sound' | 'thin' | 'pass';

/** Tens and kings that win tricks because everything above them is in the same hand. The rule of five leaves them out. */
const behindAces = (hand: readonly Card[]): Card[] =>
  ([3, 2, 1, 0] as Suit[]).flatMap((s) => {
    const has = (r: number): boolean => hand.includes(s * 8 + r);
    if (!has(RA) || !has(R10)) return [];
    return [R10, ...(has(RK) ? [RK] : [])].map((r) => s * 8 + r);
  });

const LESS_THAN_PROMISED = 'this one wins less often than the rule promises.';

/** The count of the hand for one game. */
function countReason(v: View, game: Game, stand: Stand): Reason | null {
  const c = handCount(v.hand, game, isForehand(v));
  if (!c?.lines.length) return null;
  const total = half(c.total);
  if (game === GRAND) {
    const extra = behindAces(v.hand);
    const behind = `${cards(extra)} behind your ${new Set(extra.map((x) => x >> 3)).size > 1 ? 'aces' : 'ace'}`;
    const sound = stand === 'sound';
    return {
      id: 'rule-of-five',
      text: `Rule of five: ${countText(c)}. That makes **${total}**. ${
        c.total >= 6
          ? sound
            ? 'From six on you play a Grand.'
            : `Six is the mark. On paper it is a Grand, but ${LESS_THAN_PROMISED}`
          : c.total >= 5
            ? sound && extra.length
              ? `Five is worth a thought, and the rule does not even see ${behind}.`
              : 'Five is worth a thought, six is a Grand.'
            : sound
              ? extra.length
                ? `Five is the usual mark. But the rule does not see ${behind}, and ${extra.length > 1 ? 'they win tricks' : 'it wins a trick'} too.`
                : 'Five is the usual mark, but it is only a rule of thumb, and with the skat this hand does better.'
              : stand === 'thin'
                ? 'Five is the least, so by itself it is not a Grand.'
                : 'Five would be the least for a Grand.'
      }`,
      weight: 0.8,
    };
  }
  return {
    id: 'hand-count',
    text: `Count the hand for ${gameName(game)}: ${countText(c)}. That makes **${total}**. ${
      c.total >= 8.5
        ? stand !== 'sound'
          ? `8½ is the mark. On paper it is a game, but ${LESS_THAN_PROMISED}`
          : c.total >= 11
            ? '8½ is the mark. From eleven on you may even think about a hand game.'
            : '8½ is the mark, so this is a game.'
        : stand === 'pass'
          ? '8½ would be the mark.'
          : stand === 'sound'
            ? '8½ is the mark, and the two cards of the skat usually bring the rest.'
            : `8½ is the mark, so by itself it is not ${c.total > 7 ? 'quite a game' : 'a game yet'}.`
    }`,
    weight: 0.8,
  };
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
  let tooHigh = 0;
  let skats = 0;
  let worst = now;
  unseen.forEach((a, k) => {
    for (const b of unseen.slice(k + 1)) {
      const x = worth([a, b]);
      skats++;
      if (x < end) tooHigh++;
      worst = Math.min(worst, x);
    }
  });
  return {
    id: 'without-trap',
    text: `You are without ${num(m.count)}. If ${guilty.length === 1 ? t(guilty[0]!) : `one of ${cards(guilty)}`} lies in the skat, ${now} shrinks, at worst to ${worst}. In ${pct(tooHigh / skats)} of all deals a bid of ${end} turns out too high that way.`,
    weight: 0.55,
  };
}

/** "Renate and Jupp", or "Both others" at a table without names. */
function bidders(v: View, names?: Names): string {
  const known = ([1, 2] as const).map((d) => nameOf(names, ((v.seat + d) % 3) as Seat));
  return known[0] && known[1] ? `${known[0]} and ${known[1]}` : 'Both others';
}

function othersBid(v: View): number {
  return ([0, 1, 2] as Seat[]).filter((s) => s !== v.seat && highestBidOf(v.bidding, s) > 0).length;
}

type Bid = BidAdvice['games'][number];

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
}

/**
 * The game to talk about when `next` is the number in question: the safest one that carries it. A dearer one takes its
 * place only if it is as good as certain, and a Grand only if it passes its own count. If no single game carries the
 * number, the one that wins most often among those that are dear enough. A Null only if it is one.
 */
export function bidPlan(v: View, advice: BidAdvice, next: number): BidPlan | null {
  const counted = (g: Bid): boolean =>
    g.game !== GRAND || (handCount(v.hand, GRAND, isForehand(v))?.total ?? 0) >= 5;
  /** The first of these filters that leaves something. */
  const pick = (pool: readonly Bid[], ...tests: ((g: Bid) => boolean)[]): readonly Bid[] =>
    tests.reduce((left, test) => {
      const some = left.filter(test);
      return some.length ? some : left;
    }, pool);
  const carry = advice.games.filter((g) => g.limit > 0 && g.limit >= next);
  let best: Bid | undefined;
  if (carry.length) {
    const pool = pick(carry, counted);
    const top = Math.max(...pool.map((g) => g.win));
    const asGood = pool.filter((g) => g.win === top || (g.win >= 0.9 && g.win >= top - 0.1));
    best = [...asGood].sort((x, y) => y.value - x.value || y.win - x.win)[0];
  } else {
    const far = Math.max(0, ...advice.games.map((g) => g.limit));
    const pool = pick(
      advice.games,
      (g) => g.game !== NULL || g.win >= 0.5,
      counted,
      (g) => g.limit === far,
      (g) => g.value >= next,
    );
    best = [...pool].sort((x, y) => y.win - x.win)[0];
  }
  if (!best) return null;
  const { value } = best;
  const carries = (g: Bid): number => Math.min(g.value, g.limit);
  const more = advice.games
    .filter((g) => g !== best && carries(g) > value && g.win >= 0.5)
    .sort((x, y) => carries(y) - carries(x) || y.win - x.win)[0];
  return { best, more, covers: value, thin: advice.limit > 0 && best.limit === 0 };
}

/** "clubs", "a Grand" */
const aGame = (g: Game): string => (g < GRAND ? gameName(g) : `a ${gameName(g)}`);

export function explainBid(v: View, advice: BidAdvice, names?: Names): CoachNote {
  const b = v.bidding;
  const s = salted(v);
  const { limit } = advice;
  const reasons: Reason[] = [];
  const thinking: string[] = [];
  const options = legalBidActions(b);
  const asks = options.some((a) => a.type === 'hold');
  const next = b.stage === 'fore-alone' ? 18 : asks ? b.value : (minimumCall(b) ?? 999);
  const plan = bidPlan(v, advice, next);
  if (!plan) return { headline: 'Pass', reasons, thinking };
  const { best, more, covers, thin } = plan;
  const name = gameName(best.game);
  const c = handCount(v.hand, best.game, isForehand(v));
  const go = limit >= next;
  // The computer goes beyond what the cards cover because it counts on the skat. That is a bet, and the note has to
  // say so: a hand worth 20 is never a hand for 30.
  const end = Math.min(limit, covers);

  let headline: string;
  const say = asks ? `Say *ja* to ${next}` : `Say ${next}`;
  if (limit === 0) headline = 'Pass';
  else if (!go) headline = `Pass, ${next} is beyond this hand`;
  else if (next > covers) headline = `${say} only if you dare, ${name} covers ${covers}`;
  else if (next > 18 && next > best.limit) headline = `${say} only if you dare, the skat has to help`;
  else if (thin)
    headline = b.stage === 'fore-alone' ? 'Play for 18, but it is close' : `${say}, but do not fight for it`;
  else if (b.stage === 'fore-alone') headline = 'Play for 18';
  else if (next < end) headline = `${say}, up to ${end}`;
  else headline = limit > covers ? `${say}, ${name} covers no more` : `${say}, no further`;

  const stand: Stand = limit === 0 ? 'pass' : thin ? 'thin' : 'sound';
  const cr = countReason(v, best.game, stand);
  if (cr) reasons.push(cr);
  if (best.game === NULL && best.win >= 0.5) {
    const holes = nullHoles(v.hand).sort((x, y) => y - x);
    const spots = `${holes.length === 1 ? 'spot is' : 'spots are'} ${cards(holes)}`;
    reasons.push({
      id: 'null-hand',
      text: `${
        !holes.length
          ? 'Low cards and no gaps: this hand can duck.'
          : stand === 'sound'
            ? `Low cards: this hand can duck most of the time. The weak ${spots}, and you may still put two cards away.`
            : `For a Null the weak ${spots}, and you may put away ${holes.length > 2 ? 'no more than two cards' : 'two cards'}.`
      } Null is always worth 23, open 46, whatever the jacks do.`,
      weight: 0.7,
    });
  }
  if (limit > 0) {
    // What a thin hand lives on: the games that are still dear enough, and not hopeless.
    const open = advice.games
      .filter((g) => g.value >= next && (g === best || g.win >= 0.3))
      .sort((x, y) => y.win - x.win);
    const choice = list(open.map((g) => `${aGame(g.game)} (${g.value})`));
    const beyond = !more
      ? ' Beyond that you would bet on two cards you have not seen: one more jack, or a dearer game.'
      : more.win < best.win - 0.01
        ? ` ${cap(aGame(more.game))} would be worth ${more.value}, but it wins less often, about ${pct(more.win)}.`
        : ` ${cap(aGame(more.game))} would be worth ${more.value} and wins about ${pct(more.win)}: think of it if they push you.`;
    const tail = !go
      ? thin && open.length
        ? ` Only ${choice} would still cover ${next}.`
        : ` ${next} is more than that.`
      : thin && next <= covers
        ? open.length > 1
          ? ` At ${next} you still have the choice between ${choice}, and that is what speaks for a bid.`
          : ' Nothing else is in sight yet, so the skat has to bring something.'
        : limit < covers
          ? ` Stop at ${limit} all the same: with the wrong card in the skat it is worth less.`
          : limit === covers
            ? best.game === NULL
              ? ''
              : ` That is as far as ${name} carries you without help from the skat.`
            : `${best.game === NULL ? '' : ` ${cap(name)} covers ${covers} and no more.`}${beyond}`;
    reasons.push(
      valueReason(
        v.hand,
        contract(best.game, best.game === NULL && best.value === 46 ? { ouvert: true } : {}),
        tail,
      ),
    );
  }
  const trap = limit > 0 ? withoutTrap(v, best.game, thin && go ? next : end) : null;
  if (trap) reasons.push(trap);
  const wins = `about ${pct(best.win)}`;
  reasons.push({
    id: 'two-of-three',
    text: `A lost game costs double, so you need to win two out of three. ${
      stand === 'pass'
        ? best.win < BREAK_EVEN
          ? `${cap(name)} comes to ${wins}, and nothing else here gets there either.`
          : `${cap(name)} comes to ${wins}. That is the line itself, so there is nothing to gain by bidding.`
        : stand === 'thin'
          ? `${cap(name)} by itself comes to ${wins}${
              go
                ? '. But you choose after you have seen the skat, and that just about makes up for it.'
                : `, and at ${next} there is too little left to choose from.`
            }`
          : best.win >= BREAK_EVEN
            ? `${cap(asGame(best.game))} this hand wins ${wins} of the time once you have the skat.`
            : `${cap(asGame(best.game))} this hand wins ${wins} of the time. That is close enough, because the skat may still turn up a better game.`
    }`,
    weight: 0.65,
  });
  const n = othersBid(v);
  if (n === 2)
    reasons.push({
      id: 'no-three-games',
      text: `${bidders(v, names)} have been bidding. Trumps will split badly and your aces will be trumped, so take something off your estimate.`,
      saying: 'keine-drei-spiele',
      weight: 0.5,
    });
  reasons.sort((a, z) => z.weight - a.weight);

  thinking.push(`What could I play? ${shape(v.hand, best.game)}`);
  if (c) {
    const mark = best.game === GRAND ? 5 : 8.5;
    thinking.push(
      `I count ${half(c.total)}. The mark is ${best.game === GRAND ? 'five, better six' : '8½'}.${limit > 0 && c.total < mark ? ' The skat has to bring the rest.' : ''}`,
    );
  }
  if (limit > 0) {
    thinking.push(
      thin
        ? `Nothing here is a game by itself, ${
            go
              ? 'but there are two more cards to come. That is worth a look, not a fight.'
              : `and ${next} is too dear for a look at two cards.`
          }`
        : limit < covers
          ? `Worth ${covers} on paper, but I stop at ${limit}. I fix that now, not when somebody pushes me.`
          : limit === covers
            ? vary(s, 'limit', [
                `Worth ${covers}. So ${covers} is my limit, and I know it before I open my mouth.`,
                `${covers} is as far as I go. I fix that now, not when somebody pushes me.`,
              ])
            : more
              ? `Worth ${covers}. Above that it would have to be ${aGame(more.game)}, and that is another decision.`
              : `Worth ${covers}. Up to there I am safe. Above it I would be bidding on two cards I have not seen.`,
    );
    if (!go && thin) thinking.push('I am out.');
    else if (!go)
      thinking.push(
        `The bidding asks for ${next}. ${next > covers ? 'More than the hand is worth' : 'That is past my limit'}, so I am out.`,
      );
    else if (next > covers)
      thinking.push(
        `${next} is more than my cards cover. That is a bet on the skat, and at ${limit} it ends.`,
      );
  } else thinking.push('Not enough for eighteen. Two deals out of three I defend anyway.');
  const saying =
    limit === 0
      ? vary(s, 'pass', ['fahrradklingel', bestLength(v.hand) <= 3 ? 'von-jedem-dorf' : 'fahrradklingel'])
      : n === 2
        ? 'keine-drei-spiele'
        : trap || thin || (limit > covers && !more)
          ? 'nicht-auf-den-skat'
          : undefined;
  return { headline, reasons: reasons.slice(0, 4), thinking, ...(saying ? { saying } : {}) };
}

const bestLength = (hand: readonly Card[]): number =>
  Math.max(...([0, 1, 2, 3] as Suit[]).map((s) => suitIn(hand, s === 0 ? 1 : 0, s).length));

/** Hand game or pick up? */
export function explainSkat(v: View, advice: SkatAdvice): CoachNote {
  const hand = advice.hand;
  const reasons: Reason[] = [];
  if (advice.pickup || !hand) {
    reasons.push({
      id: 'pick-up',
      text: 'Two more cards to choose from, two bad ones away and their points in safety. That is worth more than the extra step for a hand game.',
      weight: 0.7,
    });
    return {
      headline: 'Pick up the skat',
      reasons,
      thinking: [
        'Is the hand strong enough to play as it is? Not without a doubt.',
        'Then I take the two cards.',
      ],
    };
  }
  const name = gameName(hand.contract.game);
  const c = handCount(v.hand, hand.contract.game, isForehand(v));
  if (c)
    reasons.push({
      id: hand.contract.game === GRAND ? 'rule-of-five' : 'hand-count',
      text:
        hand.contract.game === GRAND
          ? `Rule of five: the hand counts **${half(c.total)}** as it is. ${c.total >= 6 ? 'From six on it is a Grand, with or without the skat.' : 'Six is a Grand.'}`
          : `The hand counts **${half(c.total)}** for ${name}. ${
              c.total >= 11
                ? 'From eleven on a hand game usually brings more than two new cards.'
                : c.total >= 9
                  ? 'Players start thinking about a hand game at nine, and this one wins often enough without the skat.'
                  : 'Nine is the usual mark for a hand game, but this one wins often enough without the skat.'
            }`,
      weight: 0.7,
    });
  reasons.push(
    hand.contract.game === NULL
      ? {
          id: 'value',
          text: `*${gameValue(v.hand, hand.contract).spoken}*. Without a look at the skat a Null is worth 35 instead of 23, open 59 instead of 46.`,
          weight: 0.6,
          saying: 'hand-allerhand',
        }
      : { ...valueReason(v.hand, hand.contract, ' Hand adds one step.'), saying: 'hand-allerhand' },
  );
  return {
    headline: `Leave the skat, play ${name} hand`,
    reasons,
    thinking: [
      `What would the skat give me? The hand already wins ${pct(hand.win)} of the time.`,
      'So I take the extra step and leave the two cards where they are.',
    ],
    saying: 'hand-allerhand',
  };
}
