/**
 * Kontra for a defender, Re for the declarer: is this game worth doubling?
 *
 * The number of trumps decides, not their strength: the declarer saw which high cards were missing and has bid all the same. What nobody
 * could see is how many trumps are in one hand. The numbers behind that are in kontraOdds.ts.
 */
import type { KontraAdvice } from '../ai/types.ts';
import {
  BASE_VALUE,
  type Card,
  type Contract,
  cap,
  type Game,
  GRAND,
  gameValue,
  isJack,
  isTrump,
  leadOf,
  list,
  NULL,
  nullHoles,
  nullValue,
  R10,
  RA,
  rankOf,
  type Seat,
  type Suit,
  sortHand,
  strength,
  trumpOrder,
  type View,
} from '../engine/index.ts';
import { covers, pct, percent, trumpsIn } from './hands.ts';
import { DECLARER_WON } from './kontraOdds.ts';
import type { CoachNote, MoveReview, Names, Reason } from './types.ts';
import { cards, count, nameOf, num, seated, suitName } from './words.ts';

/**
 * What people mean when they count their sure trump tricks: those these trumps take even if all the others are in one hand and are led from
 * the top. Every higher trump pulls the smallest of mine, and whatever is highest then wins. The lab found that the count says nothing about
 * the game (kontraOdds.ts), so no note argues with it. Level 8 explains it, and `scripts/lab-kontra.ts` measures it.
 */
export function sureTrumpTricks(mine: readonly Card[], game: Game): number {
  const hand = [...mine].sort((a, b) => strength(b, game) - strength(a, game));
  const others = trumpOrder(game).filter((c) => !mine.includes(c));
  let sure = 0;
  while (hand.length) {
    const top = others[0];
    if (top === undefined || strength(hand[0]!, game) > strength(top, game)) {
      hand.shift();
      others.pop();
      sure++;
    } else {
      hand.pop();
      others.shift();
    }
  }
  return sure;
}

/** Steps of the value besides the matadors: the game itself, hand and what was announced. */
const stepsOf = (c: Contract): number =>
  1 + Number(c.hand) + 2 * Number(c.schneiderAnnounced) + 2 * Number(c.schwarzAnnounced) + Number(c.ouvert);

/** Matadors the game needs to cover the bid without Schneider: "with or without three". */
export function matadorsNeeded(c: Contract, bid: number): number {
  const base = BASE_VALUE[c.game];
  return base === undefined ? 0 : Math.max(0, Math.ceil(bid / base) - stepsOf(c));
}

/**
 * What the game is worth at least, as a defender can work it out: it has to cover the bid, and the declarer is without every top trump that
 * is in my hand.
 */
export function leastValue(v: View, c: Contract): number {
  const base = BASE_VALUE[c.game];
  if (base === undefined) return nullValue(c.hand, c.ouvert);
  const without = trumpOrder(c.game).findIndex((x) => !v.hand.includes(x));
  return base * Math.max(Math.max(1, without) + stepsOf(c), Math.ceil(v.bid / base));
}

/**
 * What a defender can tell from the bid. If the game needs three matadors and I hold one of the three highest trumps, it cannot
 * be "with three". Then it is "without three", and my partner has the others, or it is overbid. Returns the partner's cards.
 */
function bidTells(v: View): { needed: number; mine: Card[]; partner: Card[] } | null {
  if (!v.contract || v.contract.game === NULL || v.seat === v.declarer) return null;
  const needed = matadorsNeeded(v.contract, v.bid);
  if (needed < 2) return null;
  const top = trumpOrder(v.contract.game).slice(0, needed);
  const mine = top.filter((c) => v.hand.includes(c));
  if (!mine.length) return null;
  return { needed, mine, partner: top.filter((c) => !v.hand.includes(c)) };
}

// ---------------------------------------------------------------------------------------------------------
// A defender

/** Everything the reasons of a defender look at. */
interface Holding {
  v: View;
  game: Game;
  trumps: Card[];
  /** Aces outside the trumps. */
  aces: Card[];
  /** Side suits without a card. */
  empty: Suit[];
  /** The lab counted games with the skat and hidden cards only. For the others no number is quoted. */
  counted: boolean;
  a: KontraAdvice;
  names: Names | undefined;
}

function holding(v: View, c: Contract, a: KontraAdvice, names?: Names): Holding {
  const { game } = c;
  const aces = v.hand.filter((x) => rankOf(x) === RA && !isTrump(x, game));
  return {
    v,
    game,
    trumps: sortHand(trumpsIn(v.hand, game), game),
    aces: sortHand(aces, game),
    empty: ([3, 2, 1, 0] as Suit[]).filter((s) => s !== game && !v.hand.some((x) => leadOf(x, game) === s)),
    counted: !c.hand && !c.ouvert,
    a,
    names,
  };
}

/**
 * Say it, leave it, or a case in which both are fine: on paper it pays, but hardly more than the word gives away. A declarer has no such
 * case: Re doubles a game that somebody has good reasons to doubt.
 */
type Call = 'say' | 'close' | 'no';
const callOf = (a: KontraAdvice, re: boolean): Call =>
  a.say ? 'say' : !re && a.declarerWins < a.even ? 'close' : 'no';

/** What a holding means, and how many of 100 such games the declarer wins, if that was counted. */
interface News {
  text: string;
  won?: number;
}

function againstSuit(h: Holding): News {
  const { trumps, empty } = h;
  const n = trumps.length;
  if (n === 0)
    return { text: 'You hold no trump. Then somebody else has them, and often it is your partner.' };
  if (n === 1)
    return {
      text: 'One trump is better news than two or three, because your partner then has more of them. It is still not enough by itself.',
    };
  if (n < 4)
    return {
      text: `You hold ${num(n)} trumps, and that is the split every declarer hopes for.`,
      won: DECLARER_WON.twoOrThree,
    };
  if (n > 4)
    return {
      text: `You hold ${num(n)} trumps, and that is a *Kontra*. No declarer can see before the first card that so many are in one hand.`,
      won: DECLARER_WON.fiveOrMore,
    };
  return empty.length
    ? { text: withEmptySuit(h), won: DECLARER_WON.four.emptySuit }
    : {
        text: 'Four trumps are close to the line. With an empty suit beside them they would be a *Kontra*, but you have none.',
        won: DECLARER_WON.four.noEmptySuit,
      };
}

/** Four trumps and an empty suit are a Kontra, except for hands that have nothing else. */
function withEmptySuit({ trumps, aces, empty, a }: Holding): string {
  const suits = list(empty.map(suitName), 'and no');
  if (callOf(a, false) !== 'no')
    return `Four trumps and no ${suits}: that is a *Kontra*. There you trump early, and your partner can lead it again.`;
  const tops = trumps.filter((c) => isJack(c) || rankOf(c) >= R10).length;
  const weak = [
    ...(tops < 2 ? ['your trumps are low'] : []),
    ...(aces.length ? [] : ['you have no ace outside']),
  ];
  return `Four trumps and no ${suits}: as a rule that is a *Kontra*.${weak.length ? ` But ${list(weak)}.` : ''}`;
}

/** Against a Grand only the jacks are trumps, and with two of them the aces decide. */
function againstGrand({ trumps, aces }: Holding): News {
  const n = trumps.length;
  if (n < 2)
    return {
      text: `In a Grand only the jacks are trumps, and you have ${n ? 'one' : 'none'}. With so little you say nothing, however many aces you hold.`,
    };
  if (n === 2)
    return {
      text: `Two jacks are the line in a Grand, and the aces beside them count. You have ${aces.length ? count(aces.length, 'ace') : 'none'}.`,
      won: DECLARER_WON.twoJacks[aces.length === 0 ? 0 : aces.length === 1 ? 1 : 2],
    };
  return {
    text:
      n === 3
        ? 'You hold three jacks. Whoever plays a Grand like that has the long suits for it.'
        : 'All four jacks are in your hand.',
  };
}

/** Whoever is to catch a Null has to get under it. */
function againstNull({ v }: Holding): News {
  const low = sortHand(
    v.hand.filter((c) => c % 8 <= 1),
    NULL,
  );
  return {
    text: low.length
      ? `A Null is lost with one trick, and low cards catch it. You hold ${cards(low)}.`
      : 'A Null is lost with one trick, but you hold no seven and no eight to get under the declarer.',
  };
}

function newsOf(h: Holding): News {
  if (h.game === NULL) return againstNull(h);
  const news = h.game === GRAND ? againstGrand(h) : againstSuit(h);
  return h.counted ? news : { text: news.text };
}

const newsReason = (h: Holding, { text, won }: News): Reason => ({
  id: h.game === NULL ? 'kontra-null' : 'kontra-trumps',
  text: won === undefined ? text : `${text} The declarer wins ${won} of 100 such games.`,
  weight: 0.9,
});

/** High cards feel like a reason. They are none, and that needs saying. */
function pricedInReason({ game, trumps, aces, a }: Holding): Reason | null {
  if (game >= GRAND || trumps.length > 3 || a.say) return null;
  const strong = [...trumps.filter((c) => isJack(c) && c >> 3 >= 2), ...aces];
  if (!strong.length) return null;
  const [are, they] = strong.length === 1 ? ['is', 'it was'] : ['are', 'they were'];
  return {
    id: 'kontra-priced-in',
    text: `${cards(strong)} ${are} strong, but the declarer knew that ${they} missing, and has bid all the same. A *Kontra* lives on what the declarer does not know.`,
    weight: 0.8,
  };
}

function bidReason({ v, game }: Holding): Reason | null {
  const tell = bidTells(v);
  if (!tell?.partner.length) return null;
  const [mine, theirs] = [cards(tell.mine), cards(sortHand(tell.partner, game))];
  return {
    id: 'kontra-bid',
    text: `The bid was ${v.bid}. ${covers(game, null)} that only with or without ${num(tell.needed)}. You hold ${mine}, so either your partner has ${theirs}, or 61 points are not enough for the declarer.`,
    weight: 0.75,
  };
}

/** The even point in simple words, and on which side of it this game lies. */
function evenReason({ a }: Holding, { won }: News): Reason {
  // The players at the table win a few games more than those of the lab. Two numbers side by side need that said.
  const higher = won !== undefined && percent(a.declarerWins) >= won + 3;
  const here = higher
    ? `With the rest of your cards, and at this table, I would say about ${pct(a.declarerWins)}: declarers here win a little more often than in that count.`
    : `Here it is about ${pct(a.declarerWins)}.`;
  const close = callOf(a, false) === 'close';
  return {
    id: 'kontra-even',
    text: `A lost game costs twice what a won one brings. So a *Kontra* pays when the declarer wins less often than two times in three. ${here}${close ? ' It pays, but only just: the word also tells the declarer where the trumps are. Silence gives nothing away.' : ''}`,
    weight: 0.85,
  };
}

/** What it costs to be wrong. A Null has a fixed value, everything else may turn out to be worth more. */
function priceReason({ v, game, names }: Holding, c: Contract): Reason {
  const value = leastValue(v, c);
  const who = nameOf(names, v.declarer!) ?? 'the declarer';
  return {
    id: 'kontra-price',
    text: `If you are wrong, ${who} gets ${game === NULL ? '' : 'at least '}${2 * value} instead of ${value}.`,
    weight: 0.82,
  };
}

function handReason({ v }: Holding): Reason | null {
  if (!v.contract?.hand) return null;
  return {
    id: 'kontra-hand',
    text: 'The declarer has left the skat alone, so this hand was strong enough without help. That asks for more than usual.',
    weight: 0.6,
  };
}

const partnerOf = (v: View): Seat => ([0, 1, 2] as Seat[]).find((s) => s !== v.seat && s !== v.declarer)!;

/** What the word gives away, if there is anything to give away. */
function tellReason({ v, game, trumps, names }: Holding): Reason | null {
  if (game !== NULL && trumps.length < (game === GRAND ? 2 : 4)) return null;
  const partner = nameOf(names, partnerOf(v)) ?? 'your partner';
  return {
    id: 'kontra-tells',
    text:
      game === NULL
        ? `The word gives something away: ${partner} and the declarer both know now who wants to get under.`
        : `The word gives something away: the declarer now knows that the ${game === GRAND ? 'jacks' : 'trumps'} are with you and not with ${partner}.`,
    weight: 0.3,
  };
}

function defenderReasons(h: Holding, c: Contract): Reason[] {
  const news = newsOf(h);
  return [
    newsReason(h, news),
    evenReason(h, news),
    priceReason(h, c),
    pricedInReason(h),
    bidReason(h),
    handReason(h),
    tellReason(h),
  ].filter((r) => r !== null);
}

/** What the declarer cannot know about these cards. */
function whatIsNews({ v, game, trumps, empty }: Holding): string {
  if (game === NULL)
    return `Where can I get under the declarer? ${v.hand.some((c) => c % 8 <= 1) ? 'In the suits where I am low.' : 'Nowhere, really.'}`;
  const [what, line] = game === GRAND ? ['jack', 2] : ['trump', 4];
  const n = trumps.length;
  const more = n > line || (game < GRAND && n === line && empty.length > 0);
  const mine = `${n ? cap(count(n, what)) : `No ${what}`}${n === line && more ? ' and an empty suit' : ''}`;
  return `What do I know that the declarer does not? How many ${what}s I hold. ${mine}: ${
    more ? 'nobody expects that' : n === line ? 'that is close to the line' : 'nothing that hurts'
  }.`;
}

/** The last thought of a defender. */
const DECIDED: Record<Call, string> = {
  say: 'That is clearly below it. I say it.',
  close: 'That is just below it. I can say it, or keep quiet and play.',
  no: 'That is not low enough. I keep quiet and play.',
};

const defenderThinks = (h: Holding): string[] => [
  whatIsNews(h),
  `How often does the declarer win this? About ${pct(h.a.declarerWins)}, I think. Two in three is the line.`,
  DECIDED[callOf(h.a, false)],
];

// ---------------------------------------------------------------------------------------------------------
// The declarer

/** What the hand of the declarer holds against somebody who does not believe in it. */
function ownReasons(v: View, game: Game): Reason[] {
  if (game === NULL) {
    const holes = sortHand(nullHoles(v.hand, v.skat ?? []), NULL);
    const text = holes.length
      ? `Your weak ${holes.length === 1 ? 'spot is' : 'spots are'} ${cards(holes)}. Whoever says *Kontra* to a Null is hoping for that.`
      : 'You can go under in every suit. Nobody can catch this hand.';
    return [{ id: 're-null', text, weight: 0.8 }];
  }
  const what = game === GRAND ? 'jack' : 'trump';
  const mine = trumpsIn(v.hand, game).length;
  const against = missing(v, game);
  const other =
    against > 1
      ? ` Expect most of the other ${num(against)} in one hand now.`
      : against === 1
        ? ' Only one is missing.'
        : '';
  const tops = v.hand.filter(
    (c) => !isTrump(c, game) && (rankOf(c) === RA || (rankOf(c) === R10 && v.hand.includes(c + 1))),
  );
  return [
    { id: 're-trumps', text: `You hold ${count(mine, what)}.${other}`, weight: 0.8 },
    {
      id: 're-aces',
      text: tops.length
        ? `Outside you have ${cards(sortHand(tops, game))} to win tricks with.`
        : 'You have no ace outside, so every other suit costs you tricks.',
      weight: 0.6,
    },
  ];
}

/** Trumps the defenders hold together. */
const missing = (v: View, game: Game): number =>
  trumpOrder(game).length - trumpsIn(v.hand, game).length - trumpsIn(v.skat ?? [], game).length;

/** How serious a Kontra is, counted in the games in which our players said it. */
function meantReason(c: Contract): Reason | null {
  if (c.hand || c.ouvert) return null;
  const { suit, grand, null: hidden } = DECLARER_WON.doubled;
  const [what, won] =
    c.game === NULL ? ['a Null', hidden] : c.game === GRAND ? ['a Grand', grand] : ['a suit game', suit];
  return {
    id: 're-meant',
    text: `A *Kontra* is meant seriously. When a computer player says it against ${what}, the declarer wins ${won} of 100. With people it depends on who says it.`,
    weight: 0.75,
  };
}

/** A lost game counts twice, after a Kontra four times, after a Re eight times. */
function declarerPrice(v: View, c: Contract): Reason {
  const { value } = gameValue([...v.hand, ...(v.skat ?? [])], c);
  return {
    id: 're-price',
    text: `If you are wrong, the game costs you ${8 * value} instead of ${4 * value}.`,
    weight: 0.72,
  };
}

const declarerReasons = (v: View, c: Contract, a: KontraAdvice): Reason[] =>
  [
    ...ownReasons(v, c.game),
    declarerPrice(v, c),
    meantReason(c),
    {
      id: 're-even',
      text: `A lost game costs twice what a won one brings. So *Re* breaks even when you still win two times in three, and it takes some more than that to be worth it. With these cards it is about ${pct(a.declarerWins)}.`,
      weight: 0.7,
    },
  ].filter((r) => r !== null);

function declarerThinks(v: View, { game }: Contract, a: KontraAdvice, names?: Names): string[] {
  const by = v.kontra ? cap(seated(names, v.seat, v.kontra.by, 'my')) : 'Somebody';
  const n = missing(v, game);
  const what = game === GRAND ? 'jack' : 'trump';
  const given =
    game === NULL
      ? 'Low cards in my weak suits.'
      : n > 1
        ? `I put ${n === 2 ? 'both' : `all ${num(n)}`} missing ${what}s there and play the game through in my head.`
        : `At most one ${what}. So it must be the side suits.`;
  return [
    `${by} thinks I will lose. What could be in that hand? ${given}`,
    a.say
      ? 'It still stands. So I say it.'
      : `Does it still stand? About ${pct(a.declarerWins)}, and that is not enough. One *Kontra* is expensive enough.`,
  ];
}

// ---------------------------------------------------------------------------------------------------------
// The notes

/** Table music that fits the advice. The silence of a defender needs none. */
function sayingFor(re: boolean, { say, declarerWins }: KontraAdvice): { saying?: string } {
  if (re) return { saying: say ? 'jetzt-erst-recht' : 'hochmut' };
  return say ? { saying: declarerWins > 0.45 ? 'nicht-wagt' : 'wers-glaubt' } : {};
}

/** A defender who may say Kontra, or a declarer who may answer with Re. */
export function explainKontra(v: View, advice: KontraAdvice, names?: Names): CoachNote {
  const { contract: c } = v;
  if (!c) return { headline: 'There is no game to double', reasons: [], thinking: [] };
  const re = v.seat === v.declarer;
  const word = re ? 'Re' : 'Kontra';
  const h = holding(v, c, advice, names);
  const reasons = re ? declarerReasons(v, c, advice) : defenderReasons(h, c);
  const call = callOf(advice, re);
  const headline = {
    say: `Say *${word}*`,
    close: `*${word}* is close, both are fine`,
    no: `Do not say *${word}*`,
  };
  return {
    headline: headline[call],
    reasons: reasons.toSorted((a, b) => b.weight - a.weight).slice(0, 4),
    thinking: re ? declarerThinks(v, c, advice, names) : defenderThinks(h),
    ...sayingFor(re, advice),
  };
}

/** After the decision. Silence is worth a word only if the chance was clearly good. */
export function reviewKontra(v: View, said: boolean, advice: KontraAdvice, names?: Names): MoveReview {
  const re = v.seat === v.declarer;
  const word = re ? 'Re' : 'Kontra';
  const { reasons } = explainKontra(v, advice, names);
  // How far the chance lies on the right side of the even point, seen from whoever doubles.
  const margin = re ? advice.declarerWins - advice.even : advice.even - advice.declarerWins;
  const main = reasons[0]?.text ?? '';
  const judged = (verdict: MoveReview['verdict'], text: string): MoveReview => ({
    verdict,
    lost: 0,
    lostPoints: 0,
    text,
    reasons,
  });
  if (said) {
    if (advice.say) return judged('best', `Right, this one was worth a *${word}*. ${main}`);
    if (callOf(advice, re) === 'close') return judged('good', `Fine, and close. ${main}`);
    if (margin > -0.1) return judged('good', `Daring. ${main}`);
    return judged(margin > -0.2 ? 'slip' : 'mistake', `That *${word}* was too thin. ${main}`);
  }
  if (callOf(advice, re) === 'no') return judged('best', `Right to say nothing. ${main}`);
  return advice.say && margin >= 0.12
    ? judged('slip', `This one was worth a *${word}*. ${main}`)
    : judged('best', `Fine without a *${word}*, it was close.`);
}

/** What everybody knows after the word, for the list of facts during the play. */
export function kontraFact(v: View, names?: Names | null): string | null {
  const { kontra, contract: c } = v;
  if (!kontra || !c) return null;
  const four = '*Kontra* and *Re* were said: the game counts four times.';
  if (kontra.by === v.seat)
    return kontra.re ? four : 'You have said *Kontra*, so the game counts double for all three.';
  const what = c.game === NULL ? 'low cards' : c.game === GRAND ? 'jacks and aces' : 'many trumps';
  const who = v.seat === v.declarer ? cap(seated(names, v.seat, kontra.by)) : 'Your partner';
  return `${who} has said *Kontra*, so expect ${what} there.${kontra.re ? ' With *Re* the game counts four times.' : ''}`;
}
