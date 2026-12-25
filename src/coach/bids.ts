/** Before the first card: what the hand is worth, how far to go, what to put away. Sections 2 to 4 of docs/knowledge.md. */

import { countGrand, countSuitGame, type HandCount } from '../ai/handcount.ts';
import { estimateWin } from '../ai/handEval.ts';
import type { BidAdvice, DeclareAdvice, GameEstimate, SkatAdvice } from '../ai/types.ts';
import {
  type Card,
  type Contract,
  contract,
  DECK,
  type Game,
  GRAND,
  gameValue,
  highestBidOf,
  isTrump,
  leadOf,
  legalBidActions,
  matadors,
  minimumCall,
  NULL,
  nextSeat,
  nullHoles,
  nullRank,
  R10,
  RA,
  RK,
  rankOf,
  type Seat,
  type Suit,
  sumPoints,
  type View,
} from '../engine/index.ts';
import type { CoachNote, MoveReview, Names, Reason, Verdict } from './types.ts';
import { cap, cards, count, gameName, list, nameOf, num, pts, suitName, t, vary } from './words.ts';

/** Losing costs double, so a game has to win two times out of three. */
export const BREAK_EVEN = 2 / 3;

/** Never "0%" or "100%": these are estimates. */
const percent = (x: number): number => Math.min(99, Math.max(1, Math.round(100 * x)));
const pct = (x: number): string => `${percent(x)}%`;
const half = (n: number): string => {
  const w = Math.floor(n);
  return n === w ? String(w) : `${w || ''}½`;
};
const isForehand = (v: View): boolean => v.seat === nextSeat(v.dealer);
const salted = (v: View): { salt: number } => ({
  salt: v.hand.reduce((h, c) => Math.imul(h ^ (c + 1), 0x01000193) >>> 0, 17 + v.dealer),
});
const trumpsIn = (hand: readonly Card[], game: Game): Card[] => hand.filter((c) => isTrump(c, game));
const suitIn = (hand: readonly Card[], game: Game, s: Suit): Card[] =>
  hand
    .filter((c) => leadOf(c, game) === s)
    .sort((a, b) => (game === NULL ? nullRank(b) - nullRank(a) : rankOf(b) - rankOf(a)));

export const handCount = (hand: readonly Card[], game: Game, forehand: boolean): HandCount | null =>
  game === NULL ? null : game === GRAND ? countGrand(hand, forehand) : countSuitGame(hand, game, forehand);

/** "in clubs", "as a Grand" */
const asGame = (g: Game): string => (g < GRAND ? `in ${gameName(g)}` : `as a ${gameName(g)}`);

/** "6 for the trumps, 1 more for the trump ace, 1 for hearts" */
function countText(c: HandCount): string {
  return list(
    c.lines.map((l) => {
      const n = half(l.points);
      const side = l.label.match(/^side strength in (\w+)/);
      if (side) return `${n} for ${side[1]}`;
      if (l.label.startsWith('trump ace')) return `${n} more for the trump ace`;
      if (l.label.startsWith('trump ten')) return `${n} more for the trump ten`;
      if (l.label.startsWith('jack of clubs')) return `${n} more for ♣J`;
      if (l.label.startsWith('forehand')) return `${n} for the lead`;
      if (l.label.includes('sure jack'))
        return `${n} for ${l.points === 1 ? 'a sure jack trick' : 'sure jack tricks'}`;
      if (l.label.includes('ace')) return `${n} for ${l.points === 1 ? 'the ace' : 'the aces'}`;
      if (l.label.includes('jack')) return `${n} for ${l.points === 1 ? 'the jack' : 'the jacks'}`;
      return `${n} for the ${l.label.replace(/^\d+ /, '')}`;
    }),
  );
}

/** A game that pays by itself, a bid that needs the choice after the skat, or a hand that passes. */
type Stand = 'sound' | 'thin' | 'pass';

/** Tens and kings that win tricks because everything above them is in the same hand. The rule of five leaves them out. */
const behindAces = (hand: readonly Card[]): Card[] =>
  ([3, 2, 1, 0] as Suit[]).flatMap((s) => {
    const has = (r: number): boolean => hand.includes((s * 8 + r) as Card);
    if (!has(RA) || !has(R10)) return [];
    return [R10, ...(has(RK) ? [RK] : [])].map((r) => (s * 8 + r) as Card);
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

function valueReason(cardsKnown: readonly Card[], c: Contract, after = ''): Reason {
  const val = gameValue(cardsKnown, c);
  return {
    id: 'value',
    text:
      c.game === NULL
        ? `*${val.spoken}*. The value is fixed, the skat cannot change it.${after}`
        : `*${val.spoken}*.${after}`,
    weight: 0.6,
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
  Math.max(...([0, 1, 2, 3] as Suit[]).map((s) => suitIn(hand, 0 === s ? 1 : 0, s).length));

/** "Six trumps in clubs with ♣J ♠J, and ♥A outside." */
function shape(hand: readonly Card[], game: Game): string {
  if (game === NULL) return 'Null: my cards are more low than high.';
  const trumps = trumpsIn(hand, game).sort((a, b) => b - a);
  const jacks = trumps.filter((c) => c % 8 === 7);
  const aces = hand.filter((c) => rankOf(c) === RA && !isTrump(c, game));
  const outside = aces.length ? `${cards(aces)} outside` : 'no ace outside';
  if (game === GRAND)
    return `Grand: ${jacks.length ? cards(jacks) : 'no jack'}, ${aces.length ? `plus ${cards(aces)}` : 'no ace'}.`;
  return `${cap(gameName(game))}: ${count(trumps.length, 'trump')}${jacks.length ? ` with ${cards(jacks)}` : ', no jack'}, ${outside}.`;
}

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

// ---------------------------------------------------------------------------------------------------------
// Putting two cards away

interface Put {
  id: string;
  text: string;
  weight: number;
}

/** The cards of a Null hand on which the declarer can still be caught, in a sentence. */
export function whatLeaks(hand: readonly Card[], put: readonly Card[] = []): string {
  const holes = nullHoles(hand, put).sort((a, b) => b - a);
  if (!holes.length) return 'What stays can go under in every suit.';
  return `The weak ${holes.length === 1 ? 'spot that stays is' : 'spots that stay are'} ${list(holes.map(t))}.`;
}

/** Side suits I still hold in which the defenders have the highest card. An ace in my own skat is out of their reach. */
const openSuits = (ten: readonly Card[], game: Game, put: readonly Card[]): Suit[] =>
  ([3, 2, 1, 0] as Suit[]).filter((s) => {
    if (s === game) return false;
    const top = suitIn(ten, game, s)[0];
    return top !== undefined && DECK.some((c) => leadOf(c, game) === s && c > top && !put.includes(c));
  });

/** What a discard achieves, in the order of thought of the knowledge base. */
export function discardPoints(twelve: readonly Card[], game: Game, put: readonly Card[]): Put[] {
  const out: Put[] = [];
  const ten = twelve.filter((c) => !put.includes(c));
  if (game === NULL) {
    const high = [...put].sort((a, b) => nullRank(b) - nullRank(a));
    out.push({
      id: 'null-discard-high',
      text: `${cards(high)} ${high.length === 1 ? 'was' : 'were'} hard to duck with. ${whatLeaks(ten, put)}`,
      weight: 0.7,
    });
    return out;
  }
  const suits = ([3, 2, 1, 0] as Suit[]).filter((s) => game === GRAND || s !== game);
  const voids = suits.filter((s) => suitIn(twelve, game, s).length > 0 && suitIn(ten, game, s).length === 0);
  const tens = put.filter(
    (c) => rankOf(c) === R10 && !isTrump(c, game) && !twelve.includes((c >> 3) * 8 + RA),
  );
  if (tens.length)
    out.push({
      id: 'save-the-ten',
      text: `${cards(tens)} ${tens.length === 1 ? 'is' : 'are'} safe in the skat. In your hand ${cards(tens.map((c) => (c >> 3) * 8 + RA))} would catch ${tens.length === 1 ? 'it' : 'them'}.`,
      weight: 0.75,
    });
  // The ace goes and the ten stays: eleven points safe, and the ten does the ace's job.
  const traded = put.filter((c) => rankOf(c) === RA && !isTrump(c, game) && ten.includes(c - 1));
  if (traded.length) {
    const one = traded.length === 1;
    out.push({
      id: 'ace-away',
      text: `${cards(traded)} ${one ? 'is' : 'are'} safe in the skat, and ${cards(traded.map((c) => c - 1))} ${one ? 'does its job in your hand: it is the highest one left' : 'do their job in your hand: they are the highest ones left'}.`,
      weight: 0.72,
    });
  }
  if (voids.length) {
    const gone = voids.flatMap((s) => suitIn(twelve, game, s));
    out.push({
      id: 'empty-a-suit',
      text: `${cards(gone)} ${gone.length === 1 ? 'goes' : 'go'}, and you have no ${list(voids.map(suitName), 'and no')} left: as soon as somebody leads one, you can trump or throw a loser.`,
      weight: 0.8,
    });
  }
  const aces = suits
    .map((s) => suitIn(ten, game, s))
    .filter((x) => x.length && rankOf(x[0]!) === RA)
    .map((x) => x.filter((c, i) => rankOf(c) === RA || (i === 1 && rankOf(c) === R10)));
  if (aces.length)
    out.push({
      id: 'keep-aces',
      text: `${cards(aces.flat())} ${aces.flat().length === 1 ? 'stays' : 'stay'}: ${aces.flat().length === 1 ? 'it wins a trick by itself' : 'they win tricks by themselves'}.`,
      weight: 0.55,
    });
  const sum = sumPoints(put);
  if (sum >= 7)
    out.push({
      id: 'points-in-the-skat',
      text: `${sum} points are safe in the skat.`,
      weight: 0.5,
    });
  const open = openSuits(ten, game, put);
  if (open.length === 1)
    out.push({
      id: 'one-open-suit',
      text: `Only in ${suitName(open[0]!)} do the defenders still hold the highest card. A suit like that usually costs a trick, often a fat one.`,
      weight: 0.45,
    });
  return out.sort((a, b) => b.weight - a.weight);
}

/** What is wrong with a discard. */
function discardFaults(
  twelve: readonly Card[],
  game: Game,
  put: readonly Card[],
  better: readonly Card[],
): Put[] {
  const out: Put[] = [];
  if (game === NULL) return out;
  for (const c of put) {
    if (better.includes(c)) continue;
    if (isTrump(c, game))
      out.push({
        id: 'never-a-trump',
        text:
          game === GRAND
            ? `${t(c)} is one of four trumps in a Grand. Jacks stay in your hand.`
            : `${t(c)} is a trump. Length is what wins suit games, so trumps stay in your hand.`,
        weight: 0.9,
      });
    // With the ten still in hand the ace may go: the ten takes over its job.
    else if (rankOf(c) === RA && (put.includes(c - 1) || !twelve.includes(c - 1)))
      out.push({
        id: 'keep-aces',
        text: `${t(c)} usually wins a trick by itself, with points from both defenders on it.`,
        weight: 0.85,
      });
  }
  const ten = twelve.filter((c) => !put.includes(c));
  const suits = ([3, 2, 1, 0] as Suit[]).filter((s) => game === GRAND || s !== game);
  for (const s of suits) {
    const x = suitIn(ten, game, s);
    const ace = s * 8 + RA;
    if (x.length && rankOf(x[0]!) === R10 && x.length <= 2 && better.includes(x[0]!) && !put.includes(ace))
      out.push({
        id: 'save-the-ten',
        text: `${t(x[0]!)} is still in your hand${x.length === 1 ? ' on its own' : ''} with ${t(ace)} out. In the skat its ten points were safe.`,
        weight: 0.75,
      });
  }
  const voidsOf = (p: readonly Card[]): Suit[] =>
    suits.filter(
      (s) =>
        suitIn(twelve, game, s).length > 0 && twelve.every((c) => leadOf(c, game) !== s || p.includes(c)),
    );
  const emptied = voidsOf(better);
  if (!voidsOf(put).length && emptied.length) {
    const gone = better.filter((c) => !isTrump(c, game) && emptied.includes((c >> 3) as Suit));
    out.push({
      id: 'empty-a-suit',
      text: `You could have emptied ${list(emptied.map(suitName))} with ${cards(gone)}. A suit you are out of can be trumped.`,
      weight: 0.7,
    });
  }
  return out.sort((a, b) => b.weight - a.weight);
}

const contractName = (c: Contract): string =>
  `${gameName(c.game)}${c.ouvert && c.game === NULL ? ' *ouvert*' : ''}${c.hand ? ' hand' : ''}`;

/** Does the game cover the bid, would Schneider make it cover, or not even that? */
const cover = (known: readonly Card[], c: Contract, bid: number): 'yes' | 'schneider' | 'no' =>
  gameValue(known, c).value >= bid
    ? 'yes'
    : gameValue(known, c, { schneider: true }).value >= bid
      ? 'schneider'
      : 'no';

/** Takes the names like the others. So far nothing in these texts speaks of a single player. */
export function explainDeclare(v: View, advice: DeclareAdvice, _names?: Names): CoachNote {
  const best = advice.options[0];
  if (!best) return { headline: 'Nothing to declare', reasons: [], thinking: [] };
  const { game } = best.contract;
  const put = best.discard ?? [];
  const reasons: Reason[] = put.length ? discardPoints(v.hand, game, put) : [];
  const covers = cover(v.hand, best.contract, v.bid);
  const name = contractName(best.contract);
  reasons.push(
    valueReason(
      v.hand,
      best.contract,
      covers === 'yes'
        ? v.bid
          ? ` Enough for your ${v.bid}.`
          : ''
        : ` Not enough for your ${v.bid}${covers === 'schneider' ? ': only Schneider can save it' : ', and not even Schneider would save it. It is the one that loses least'}.`,
    ),
  );
  const other = advice.options.find((o) => o.contract.game !== game);
  if (other && covers === 'yes' && other.value > best.value) {
    const rival = cap(contractName(other.contract));
    if (Math.round(100 * other.win) < Math.round(100 * best.win))
      reasons.push({
        id: 'safe-before-dear',
        text: `${rival} would be worth ${other.value}, but it wins ${pct(other.win)} of the time instead of ${pct(best.win)}. A lost game costs double, so on average ${name} brings more.`,
        weight: 0.6,
      });
    // A dearer game that wins as often can only come second if both lose money.
    else if (other.win < BREAK_EVEN)
      reasons.push({
        id: 'safe-before-dear',
        text: `${rival} would be worth ${other.value}, but nothing here wins two times out of three. A lost game costs double, so the cheaper one loses less: ${name}.`,
        weight: 0.6,
      });
  }
  reasons.push({
    id: 'two-of-three',
    text: `It wins about ${pct(best.win)} of the time. ${best.win >= BREAK_EVEN ? 'Two out of three is the line.' : 'That is below two out of three, but the least bad choice.'}`,
    weight: 0.4,
  });
  reasons.sort((a, b) => b.weight - a.weight);
  const thinking = [
    `What do I play? ${game === NULL ? 'Null. High cards count nothing there, low ones everything.' : shape(v.hand, game)}`,
  ];
  if (put.length && game !== NULL) {
    const suits = ([3, 2, 1, 0] as Suit[]).filter((s) => s !== game && suitIn(v.hand, game, s).length > 0);
    const weak = suits.filter((s) => rankOf(suitIn(v.hand, game, s)[0]!) !== RA);
    // Behind an ace only the ten is as good as the ace itself.
    const behind = suits
      .filter((s) => !weak.includes(s))
      .flatMap((s) => suitIn(v.hand, game, s).slice(1))
      .filter((c) => rankOf(c) !== R10);
    thinking.push(
      weak.length
        ? `Which suits have no ace? ${cap(list(weak.map(suitName)))}: ${cards(weak.flatMap((s) => suitIn(v.hand, game, s)))}. That is where I lose first.`
        : behind.length
          ? `Every side suit I hold has its ace. What can lose is what stands behind the aces: ${cards(behind)}.`
          : suits.length
            ? 'Every side suit I hold has its ace, and nothing small stands behind one.'
            : 'I hold nothing but trumps.',
    );
    thinking.push(
      `What goes? ${cards(put)}. ${sumPoints(put) ? `That puts ${pts(sumPoints(put))} into the skat for good` : 'They carry no points, and I will not miss them'}.`,
    );
  }
  thinking.push(
    game === NULL
      ? 'Can they catch me anywhere? I look at the low cards of every suit, not at the high ones.'
      : covers === 'yes'
        ? `Then I need ${61 - sumPoints(put)} more from ten tricks.`
        : covers === 'schneider'
          ? `Only Schneider covers my bid, so I need ${90 - sumPoints(put)} more from ten tricks.`
          : 'I have bid too high, and no number of points repairs that. The next time I stop earlier.',
  );
  return {
    headline: `${cap(name)}${put.length ? `, put ${cards(put)} away` : ''}`,
    reasons: reasons.slice(0, 4),
    thinking,
    ...(put.length ? { saying: 'soldat' } : {}),
  };
}

const samePut = (a: readonly Card[] | null, b: readonly Card[] | null): boolean =>
  (a === null && b === null) || (!!a && !!b && a.length === b.length && a.every((c) => b.includes(c)));
const sameContract = (a: Contract, b: Contract): boolean =>
  a.game === b.game &&
  a.hand === b.hand &&
  a.ouvert === b.ouvert &&
  a.schneiderAnnounced === b.schneiderAnnounced &&
  a.schwarzAnnounced === b.schwarzAnnounced;

function guess(v: View, c: Contract, put: readonly Card[] | null): number {
  const ten = put ? v.hand.filter((x) => !put.includes(x)) : v.hand;
  return estimateWin(ten, c.game, {
    forehand: isForehand(v),
    skatPoints: put ? sumPoints(put) : 8,
    ...(put ? { skat: put } : {}),
    open: c.ouvert,
  });
}

/** Why one game was better than another: it wins more often, or it is worth more, or it loses less. */
function betterGame(
  hand: readonly Card[],
  chosen: Contract,
  mine: Pick<GameEstimate, 'win' | 'value'>,
  best: GameEstimate,
): string {
  const [a, b] = [contractName(chosen), cap(contractName(best.contract))];
  const [x, y] = [pct(mine.win), pct(best.win)];
  const gap = percent(best.win) - percent(mine.win);
  const [n, m] = [trumpsIn(hand, chosen.game).length, trumpsIn(hand, best.contract.game).length];
  if (gap > 0 && chosen.game < GRAND && best.contract.game < GRAND && n < m)
    return `${b} gives you ${num(m)} trumps, ${a} only ${num(n)}. Length wins suit games.`;
  const worth = `it is worth ${best.value} instead of ${mine.value}`;
  if (best.value > mine.value && gap >= 0 && gap < 4)
    return `${b} was the better game: it wins just as often, and ${worth}.`;
  if (gap > 0)
    return `${b} was the better game: it wins about ${y} of the time, ${a} ${x}${best.value >= 1.5 * mine.value ? `, and ${worth}` : ''}.`;
  if (best.value > mine.value)
    return `${b} was the better game: it wins ${gap > -12 ? 'a little ' : ''}less often, ${y} against ${x}, but ${worth}.`;
  return `Neither game wins two times out of three here, and a lost game costs double. ${b} is the cheaper one, so it loses less.`;
}

export function reviewDeclare(
  v: View,
  chosen: { contract: Contract; discard: [Card, Card] | null },
  advice: DeclareAdvice,
): MoveReview {
  const best = advice.options[0]!;
  const val = gameValue(v.hand, chosen.contract).value;
  const listed = advice.options.find(
    (o) => sameContract(o.contract, chosen.contract) && samePut(o.discard, chosen.discard),
  );
  const isBest = listed === best;
  // Compare on one scale: with the numbers of the computer player if it looked at this choice, else with the quick estimate.
  const win =
    listed?.win ??
    Math.min(
      best.win,
      best.win - guess(v, best.contract, best.discard) + guess(v, chosen.contract, chosen.discard),
    );
  const over = val < v.bid;
  const worth = (g: Pick<GameEstimate, 'win' | 'value'>): number => g.value * (3 * g.win - 2);
  const mine: Pick<GameEstimate, 'win' | 'value'> = { win: over ? Math.min(win, 0.05) : win, value: val };
  // Points on the sheet given away, expressed as win chance of the best game.
  const lost = isBest ? 0 : Math.max(0, (worth(best) - worth(mine)) / (3 * Math.max(best.value, 18)));
  const verdict: Verdict = isBest
    ? 'best'
    : lost <= 0.03
      ? 'good'
      : lost <= 0.09
        ? 'slip'
        : lost <= 0.22
          ? 'mistake'
          : 'blunder';
  const put = chosen.discard ?? [];
  const bestPut = best.discard ?? [];
  const praise = put.length ? discardPoints(v.hand, chosen.contract.game, put) : [];
  const better = bestPut.length ? discardPoints(v.hand, best.contract.game, bestPut) : [];
  const toReasons = (x: Put[]): Reason[] => x.slice(0, 3);
  if (verdict === 'best' || verdict === 'good') {
    const lead = verdict === 'best' ? 'Exactly that.' : 'Good.';
    return {
      verdict,
      lost: Math.max(0, best.win - win),
      lostPoints: 0,
      text: `${lead} ${praise[0]?.text ?? `${cap(contractName(chosen.contract))} is the game for this hand.`}`,
      reasons: toReasons(praise),
    };
  }
  const parts: string[] = [];
  const broke: string[] = [];
  if (over) {
    parts.push(
      `${cap(contractName(chosen.contract))} is worth ${val} on these cards, and you have bid ${v.bid}. That is *überreizt*: ${cover(v.hand, chosen.contract, v.bid) === 'schneider' ? 'lost unless Schneider saves you' : 'lost, and not even Schneider would save it'}.`,
    );
    broke.push('overbid');
  } else if (chosen.contract.game !== best.contract.game) {
    parts.push(betterGame(v.hand, chosen.contract, mine, best));
    broke.push('choice-of-game');
  }
  const faults =
    chosen.contract.game === NULL ? [] : discardFaults(v.hand, chosen.contract.game, put, bestPut);
  if (faults[0]) parts.push(faults[0].text);
  broke.push(...faults.map((f) => f.id));
  if (!over && chosen.contract.game === best.contract.game && bestPut.length)
    parts.push(
      `Better: put ${cards(bestPut)} away.${!faults.length && better[0] ? ` ${better[0].text}` : ''}`,
    );
  const cost = Math.round(100 * Math.max(0, best.win - mine.win));
  if (cost >= 3 && !over) parts.push(`That costs about ${cost} wins in 100.`);
  return {
    verdict,
    lost: Math.max(0, best.win - mine.win),
    lostPoints: 0,
    text:
      parts.join(' ') ||
      `${cap(contractName(best.contract))} with ${cards(bestPut)} in the skat was stronger.`,
    reasons: toReasons(better),
    broke: [...new Set(broke)],
  };
}
