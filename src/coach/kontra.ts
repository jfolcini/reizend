/** Kontra for a defender, Re for the declarer: is this game worth doubling? Counted in tricks, not in feelings. */
import type { KontraAdvice } from '../ai/types.ts';
import {
  BASE_VALUE,
  type Card,
  type Contract,
  type Game,
  isTrump,
  NULL,
  nullHoles,
  R10,
  RA,
  rankOf,
  type Seat,
  sortHand,
  strength,
  trumpOrder,
  type View,
} from '../engine/index.ts';
import type { CoachNote, MoveReview, Names, Reason } from './types.ts';
import { cap, cards, count, gameName, nameOf, num, odds, seated } from './words.ts';

const trumpsIn = (hand: readonly Card[], game: Game): Card[] =>
  sortHand(
    hand.filter((c) => isTrump(c, game)),
    game,
  );

/**
 * Tricks these trumps take even if all the others are in one hand and are led from the top: every higher trump pulls the
 * smallest of mine, and whatever is highest then wins.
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

/** Matadors the game needs to cover the bid without Schneider: "with or without three". */
export function matadorsNeeded(c: Contract, bid: number): number {
  const base = BASE_VALUE[c.game];
  if (base === undefined) return 0;
  const extra =
    1 + Number(c.hand) + 2 * Number(c.schneiderAnnounced) + 2 * Number(c.schwarzAnnounced) + Number(c.ouvert);
  return Math.max(0, Math.ceil(bid / base) - extra);
}

/**
 * What a defender can tell from the bid. If the game needs three matadors and I hold one of the three highest trumps, it cannot
 * be "with three". Then it is "without three", and my partner has the others, or it is overbid. Returns the partner's cards.
 */
export function bidTells(v: View): { needed: number; mine: Card[]; partner: Card[] } | null {
  if (!v.contract || v.contract.game === NULL || v.seat === v.declarer) return null;
  const needed = matadorsNeeded(v.contract, v.bid);
  if (needed < 2) return null;
  const top = trumpOrder(v.contract.game).slice(0, needed);
  const mine = top.filter((c) => v.hand.includes(c));
  if (!mine.length) return null;
  return { needed, mine, partner: top.filter((c) => !v.hand.includes(c)) };
}

const partnerOf = (v: View): Seat => ([0, 1, 2] as Seat[]).find((s) => s !== v.seat && s !== v.declarer)!;
const EVEN_KONTRA =
  'A lost game costs twice what a won one brings. So doubling breaks even when the declarer wins two times out of three, and pays below that.';
const EVEN_RE =
  'A lost game costs twice what a won one brings. So you may be wrong one time in three and still break even with *Re*.';

function forDefender(v: View, a: KontraAdvice, names?: Names): Reason[] {
  const { game } = v.contract!;
  const out: Reason[] = [];
  if (game === NULL) {
    out.push({
      id: 'kontra-null',
      text: 'A Null is lost with a single trick. Kontra needs a suit in which you can catch the declarer: low cards, and a partner who runs out of it.',
      weight: 0.7,
    });
    return out;
  }
  const trumps = trumpsIn(v.hand, game);
  const sure = sureTrumpTricks(trumps, game);
  out.push({
    id: 'kontra-trumps',
    text: !trumps.length
      ? 'You hold no trump, so there is no trick you can count on.'
      : sure
        ? `Your ${trumps.length === 1 ? 'trump' : 'trumps'} ${cards(trumps)} ${trumps.length === 1 ? 'takes' : 'take'} ${count(sure, 'trick')} for certain, whatever the declarer does.`
        : `Your ${trumps.length === 1 ? 'trump' : 'trumps'} ${cards(trumps)} ${trumps.length === 1 ? 'takes' : 'take'} no trick for certain: ${trumps.length === 1 ? 'it falls' : 'they fall'} when the declarer draws.`,
    weight: 0.8,
  });
  const aces = v.hand.filter((c) => rankOf(c) === RA && !isTrump(c, game));
  if (aces.length)
    out.push({
      id: 'kontra-aces',
      text: `${cards(sortHand(aces, game))} outside ${aces.length === 1 ? 'is a trick' : 'are tricks'} only if the declarer has to follow. With trumps left, ${aces.length === 1 ? 'it' : 'they'} may be trumped.`,
      weight: 0.6,
    });
  const tell = bidTells(v);
  if (tell?.partner.length)
    out.push({
      id: 'kontra-bid',
      text: `The bid was ${v.bid}. ${cap(gameName(game))} covers that only with or without ${num(tell.needed)}. You hold ${cards(tell.mine)}, so either your partner has ${cards(tell.partner)}, or the game is overbid.`,
      weight: 0.9,
    });
  out.push({ id: 'kontra-even', text: EVEN_KONTRA, weight: a.say ? 0.5 : 0.45 });
  out.push({
    id: 'kontra-tells',
    text: `The word gives something away. The declarer now knows where the trumps are${nameOf(names, partnerOf(v)) ? ` and that ${nameOf(names, partnerOf(v))} is not the one who has them` : ''}.`,
    weight: 0.3,
  });
  return out;
}

function forDeclarer(v: View): Reason[] {
  const { game } = v.contract!;
  const out: Reason[] = [];
  if (game === NULL) {
    const holes = nullHoles(v.hand, v.skat ?? []);
    out.push({
      id: 're-null',
      text: holes.length
        ? `Your weak ${holes.length === 1 ? 'spot is' : 'spots are'} ${cards(holes)}. Whoever says Kontra to a Null is hoping for that.`
        : 'You can go under in every suit. Nobody can catch this hand.',
      weight: 0.8,
    });
  } else {
    const trumps = trumpsIn(v.hand, game);
    const gone = v.skat?.filter((c) => isTrump(c, game)).length ?? 0;
    const against = trumpOrder(game).length - trumps.length - gone;
    out.push({
      id: 're-trumps',
      text: `You hold ${count(trumps.length, 'trump')}, ${count(sureTrumpTricks(trumps, game), 'of them a sure trick', 'of them sure tricks')}. After a Kontra, expect the other ${num(against)} on one side.`,
      weight: 0.8,
    });
    const tops = v.hand.filter(
      (c) => !isTrump(c, game) && (rankOf(c) === RA || (rankOf(c) === R10 && v.hand.includes(c + 1))),
    );
    out.push({
      id: 're-aces',
      text: tops.length
        ? `Outside you have ${cards(sortHand(tops, game))} to win tricks with.`
        : 'Outside the trumps you have no ace, so every side suit costs you tricks.',
      weight: 0.6,
    });
  }
  out.push({ id: 're-even', text: EVEN_RE, weight: 0.5 });
  return out;
}

/** A defender who may say Kontra, or a declarer who may answer with Re. */
export function explainKontra(v: View, advice: KontraAdvice, names?: Names): CoachNote {
  if (!v.contract) return { headline: 'There is no game to double', reasons: [], thinking: [] };
  const re = v.seat === v.declarer;
  const word = re ? 'Re' : 'Kontra';
  const reasons = (re ? forDeclarer(v) : forDefender(v, advice, names))
    .sort((a, b) => b.weight - a.weight)
    .slice(0, 4);
  const chance = advice.samples > 0 ? ` I think the declarer wins this ${odds(advice.declarerWins)}.` : '';
  const by = re && v.kontra ? seated(names, v.seat, v.kontra.by, 'my') : '';
  const thinking = re
    ? [
        `${cap(by)} thinks I will lose. What could they hold? Trumps, and aces I have to follow to.`,
        advice.say ? 'My game stands against that as well.' : 'That can happen. One Kontra is dear enough.',
      ]
    : [
        `What will I take for certain? I count only that.${chance}`,
        advice.say ? 'That is enough to pay for the word.' : 'That is not enough. I keep quiet and play.',
      ];
  return { headline: advice.say ? `Say *${word}*` : `Do not say *${word}*`, reasons, thinking };
}

/** After the decision. Silence is worth a word only if the chance was clearly good. */
export function reviewKontra(v: View, said: boolean, advice: KontraAdvice, names?: Names): MoveReview {
  const re = v.seat === v.declarer;
  const word = re ? 'Re' : 'Kontra';
  const note = explainKontra(v, advice, names);
  // How far the chance lies on the right side of the even point, seen from whoever doubles.
  const margin = re ? advice.declarerWins - advice.even : advice.even - advice.declarerWins;
  const main = note.reasons[0]?.text ?? '';
  const base = { lost: 0, lostPoints: 0, reasons: note.reasons };
  if (said) {
    if (margin >= 0)
      return { ...base, verdict: 'best', text: `Right, this one was worth a ${word}. ${main}` };
    return {
      ...base,
      verdict: margin > -0.1 ? 'good' : margin > -0.2 ? 'slip' : 'mistake',
      text: margin > -0.1 ? `Daring, and close. ${main}` : `That ${word} was too thin. ${main}`,
    };
  }
  if (advice.say && margin >= 0.12)
    return { ...base, verdict: 'slip', text: `This one was worth a ${word}. ${main}` };
  return {
    ...base,
    verdict: 'best',
    text: advice.say ? `Fine without a ${word}, it was close.` : `Right to say nothing. ${main}`,
  };
}
