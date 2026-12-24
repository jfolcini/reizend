/** Before the first card: what the hand is worth, how far to go, what to put away. Sections 2 to 4 of docs/knowledge.md. */

import { countGrand, countSuitGame, type HandCount } from '../ai/handcount.ts';
import { estimateWin } from '../ai/handEval.ts';
import type { BidAdvice, DeclareAdvice, GameEstimate, SkatAdvice } from '../ai/types.ts';
import {
  type Card,
  type Contract,
  contract,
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
  rankOf,
  type Seat,
  type Suit,
  sumPoints,
  type View,
} from '../engine/index.ts';
import { skatHolds } from './odds.ts';
import type { CoachNote, MoveReview, Names, Reason, Verdict } from './types.ts';
import { cap, cards, count, gameName, list, nameOf, num, pts, suitName, t, vary } from './words.ts';

/** Losing costs double, so a game has to win two times out of three. */
export const BREAK_EVEN = 2 / 3;

/** Never "0%" or "100%": these are estimates. */
const pct = (x: number): string => `${Math.min(99, Math.max(1, Math.round(100 * x)))}%`;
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

function countReason(v: View, game: Game, bids: boolean): Reason | null {
  const c = handCount(v.hand, game, isForehand(v));
  if (!c?.lines.length) return null;
  const total = half(c.total);
  if (game === GRAND)
    return {
      id: 'rule-of-five',
      text: `Rule of five: ${countText(c)}. That makes **${total}**. ${
        c.total >= 6
          ? 'From six on you play a Grand.'
          : c.total >= 5
            ? 'Five is worth a thought, six is a Grand.'
            : 'Five would be the least for a Grand.'
      }`,
      weight: 0.8,
    };
  return {
    id: 'hand-count',
    text: `Count the hand for ${gameName(game)}: ${countText(c)}. That makes **${total}**, and ${
      c.total >= 8.5 && !bids
        ? '8½ is the mark. On paper it is a game, but this one wins too rarely.'
        : c.total >= 9
          ? '8½ is the mark. From nine on you may even think about a hand game.'
          : c.total >= 8.5
            ? '8½ is the mark, so this is a game.'
            : bids
              ? '8½ is the mark, so it needs some help from the skat.'
              : '8½ would be the mark.'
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

/** "Without" hands shrink when one of the missing jacks lies in the skat. */
function withoutTrap(v: View, game: Game): Reason | null {
  if (game === NULL) return null;
  const m = matadors(v.hand, game);
  if (m.with || m.count < 2) return null;
  const now = gameValue(v.hand, contract(game)).value;
  const missing = [3, 2, 1, 0].slice(0, Math.min(4, m.count)).map((s) => s * 8 + 7);
  const shrunk = missing.map((c) => gameValue([...v.hand, c], contract(game)).value).filter((x) => x < now);
  if (!shrunk.length) return null;
  const worst = Math.min(...shrunk);
  return {
    id: 'without-trap',
    text: `You are without ${num(m.count)}. If ${cards(missing, 'or')} lies in the skat, ${now} shrinks, at worst to ${worst}. That happens in ${pct(skatHolds(missing.length))} of all deals, and then a bid of ${now} was too high.`,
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

/** The game to talk about: the one that carries the bid, else the one that wins most often. Null only if it is one. */
function gameInMind(advice: BidAdvice): BidAdvice['games'][number] | undefined {
  const own = advice.games.find((g) => g.limit === advice.limit && g.limit > 0);
  if (own) return own;
  const real = advice.games.filter((g) => g.game !== NULL || g.win >= 0.5);
  return (real.length ? real : [...advice.games]).sort((x, y) => y.limit - x.limit || y.win - x.win)[0];
}

export function explainBid(v: View, advice: BidAdvice, names?: Names): CoachNote {
  const b = v.bidding;
  const s = salted(v);
  const best = gameInMind(advice);
  const reasons: Reason[] = [];
  const thinking: string[] = [];
  if (!best) return { headline: 'Pass', reasons, thinking };
  const name = gameName(best.game);
  const c = handCount(v.hand, best.game, isForehand(v));
  const options = legalBidActions(b);
  const asks = options.some((a) => a.type === 'hold');
  const next = b.stage === 'fore-alone' ? 18 : asks ? b.value : (minimumCall(b) ?? 999);
  const go = advice.limit >= next;

  let headline: string;
  if (advice.limit === 0) headline = 'Pass';
  else if (!go) headline = `Pass, ${next} is beyond this hand`;
  else if (b.stage === 'fore-alone') headline = 'Play for 18';
  else if (asks)
    headline =
      advice.limit > next ? `Say *ja* to ${next}, up to ${advice.limit}` : `Say *ja* to ${next}, no further`;
  else headline = advice.limit > next ? `Say ${next}, up to ${advice.limit}` : `Say ${next}, no further`;

  const cr = countReason(v, best.game, advice.limit > 0);
  if (cr) reasons.push(cr);
  if (best.game === NULL && best.win >= 0.5)
    reasons.push({
      id: 'null-hand',
      text: 'Low cards and no gaps: this hand can duck. Null is always worth 23, open 46, whatever the jacks do.',
      weight: 0.7,
    });
  if (advice.limit > 0)
    reasons.push(
      valueReason(
        v.hand,
        contract(best.game, best.game === NULL && best.value === 46 ? { ouvert: true } : {}),
        best.game === NULL
          ? ''
          : advice.limit >= best.value
            ? ` That is as far as ${name} carries you without help from the skat.`
            : ` That is what ${name} is worth. Stop at ${advice.limit} all the same: the higher you go, the fewer games are dear enough to choose from.`,
      ),
    );
  const trap = withoutTrap(v, best.game);
  if (trap && advice.limit > 0) reasons.push(trap);
  reasons.push({
    id: 'two-of-three',
    text:
      best.win >= BREAK_EVEN
        ? `A lost game costs double, so you need to win two out of three. ${cap(asGame(best.game))} this hand wins about ${pct(best.win)} of the time once you have the skat.`
        : advice.limit > 0
          ? `A lost game costs double, so you need to win two out of three. ${cap(asGame(best.game))} it is only about ${pct(best.win)}, but the skat may offer you a better game. That is enough to go as far as ${advice.limit}.`
          : `A lost game costs double, so you need to win two out of three. Your best game, ${name}, comes to about ${pct(best.win)}.`,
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
  if (c)
    thinking.push(
      `I count ${half(c.total)}. The mark is ${best.game === GRAND ? 'five, better six' : '8½'}.`,
    );
  if (advice.limit > 0) {
    thinking.push(
      advice.limit < best.value
        ? `Worth ${best.value} on paper, but I stop at ${advice.limit}. I fix that now, not when somebody pushes me.`
        : vary(s, 'limit', [
            `Worth ${best.value}. So ${advice.limit} is my limit, and I know it before I open my mouth.`,
            `${advice.limit} is as far as I go. I fix that now, not when somebody pushes me.`,
          ]),
    );
    if (!go) thinking.push(`The bidding asks for ${next}. More than the hand is worth, so I am out.`);
  } else thinking.push('Not enough for eighteen. Two deals out of three I defend anyway.');
  const saying =
    advice.limit === 0
      ? vary(s, 'pass', ['fahrradklingel', bestLength(v.hand) <= 3 ? 'von-jedem-dorf' : 'fahrradklingel'])
      : n === 2
        ? 'keine-drei-spiele'
        : trap
          ? 'nicht-auf-den-skat'
          : undefined;
  return { headline, reasons: reasons.slice(0, 4), thinking, ...(saying ? { saying } : {}) };
}

const bestLength = (hand: readonly Card[]): number =>
  Math.max(...([0, 1, 2, 3] as Suit[]).map((s) => suitIn(hand, 0 === s ? 1 : 0, s).length));

/** "Six trumps in clubs with ♣J ♠J, and ♥A outside." */
function shape(hand: readonly Card[], game: Game): string {
  if (game === NULL) return 'Null, if anything: my cards are low, not high.';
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
          : `The hand counts **${half(c.total)}** for ${name}. From nine on a hand game is worth a thought.`,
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
      text: `The skat already holds ${sum} of your 61 points.`,
      weight: 0.5,
    });
  const open = suits.filter((s) => {
    const x = suitIn(ten, game, s);
    return x.length > 0 && rankOf(x[0]!) !== RA;
  });
  if (open.length === 1)
    out.push({
      id: 'one-open-suit',
      text: `Only one open suit is left, ${suitName(open[0]!)}. Every open suit costs a trick, usually a fat one.`,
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
    else if (rankOf(c) === RA)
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
    if (x.length && rankOf(x[0]!) === R10 && x.length <= 2 && better.includes(x[0]!))
      out.push({
        id: 'save-the-ten',
        text: `${t(x[0]!)} is still in your hand${x.length === 1 ? ' on its own' : ''} with ${t(s * 8 + RA)} out. In the skat its ten points were safe.`,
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
      text: `You could have emptied ${list(emptied.map(suitName))} with ${cards(gone)}. Now every suit you hold can cost a trick.`,
      weight: 0.7,
    });
  }
  return out.sort((a, b) => b.weight - a.weight);
}

const contractName = (c: Contract): string =>
  `${gameName(c.game)}${c.ouvert && c.game === NULL ? ' *ouvert*' : ''}${c.hand ? ' hand' : ''}`;

/** Takes the names like the others. So far nothing in these texts speaks of a single player. */
export function explainDeclare(v: View, advice: DeclareAdvice, _names?: Names): CoachNote {
  const best = advice.options[0];
  if (!best) return { headline: 'Nothing to declare', reasons: [], thinking: [] };
  const { game } = best.contract;
  const put = best.discard ?? [];
  const reasons: Reason[] = put.length ? discardPoints(v.hand, game, put) : [];
  const enough = best.value >= v.bid;
  reasons.push(
    valueReason(
      v.hand,
      best.contract,
      enough
        ? v.bid
          ? ` Enough for your ${v.bid}.`
          : ''
        : ` Not enough for your ${v.bid}: only Schneider can save it.`,
    ),
  );
  const other = advice.options.find((o) => o.contract.game !== game);
  if (other && other.value > best.value)
    reasons.push({
      id: 'safe-before-dear',
      text: `${cap(contractName(other.contract))} would be worth ${other.value}, but it wins ${pct(other.win)} of the time instead of ${pct(best.win)}. A lost game costs double, so on average ${contractName(best.contract)} brings more.`,
      weight: 0.6,
    });
  reasons.push({
    id: 'two-of-three',
    text: `It wins about ${pct(best.win)} of the time. ${best.win >= BREAK_EVEN ? 'Two out of three is the line.' : 'That is below two out of three, but the least bad choice.'}`,
    weight: 0.4,
  });
  reasons.sort((a, b) => b.weight - a.weight);
  const thinking = [`What do I play? ${shape(v.hand, game)}`];
  if (put.length && game !== NULL) {
    const suits = ([3, 2, 1, 0] as Suit[]).filter((s) => game === GRAND || s !== game);
    const weak = suits.filter((s) => {
      const x = suitIn(v.hand, game, s);
      return x.length > 0 && rankOf(x[0]!) !== RA;
    });
    thinking.push(
      weak.length
        ? `Where do I lose tricks? In ${list(weak.map(suitName))}: ${cards(weak.flatMap((s) => suitIn(v.hand, game, s)))}.`
        : 'Every side suit I hold has its ace. There is little to lose.',
    );
    thinking.push(
      `What goes? ${cards(put)}. ${sumPoints(put) ? `That puts ${pts(sumPoints(put))} into the skat for good` : 'They carry no points, and I will not miss them'}.`,
    );
  }
  thinking.push(
    game === NULL
      ? 'Can they catch me anywhere? I look at the low cards of every suit, not at the high ones.'
      : `Then I need ${61 - sumPoints(put)} more from ten tricks.`,
  );
  return {
    headline: `${cap(contractName(best.contract))}${put.length ? `, put ${cards(put)} away` : ''}`,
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
      `${cap(contractName(chosen.contract))} is worth ${val} on these cards, and you have bid ${v.bid}. That is *überreizt*: lost unless Schneider saves you.`,
    );
    broke.push('overbid');
  } else if (chosen.contract.game !== best.contract.game) {
    const a = trumpsIn(v.hand, chosen.contract.game).length;
    const b = trumpsIn(v.hand, best.contract.game).length;
    if (chosen.contract.game < 4 && best.contract.game < 4 && a < b)
      parts.push(
        `${cap(gameName(best.contract.game))} gives you ${num(b)} trumps, ${gameName(chosen.contract.game)} only ${num(a)}. Length wins suit games.`,
      );
    else
      parts.push(
        `${cap(contractName(best.contract))} was the better game: about ${pct(best.win)} against ${pct(mine.win)} for ${contractName(chosen.contract)}.`,
      );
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
