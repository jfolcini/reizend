/** Naming the game: which one, what goes into the skat, and what was wrong with another choice. */
import { estimateWin, schneiderChance } from '../ai/handEval.ts';
import type { DeclareAdvice, GameEstimate } from '../ai/types.ts';
import {
  type Card,
  type Contract,
  cap,
  type Game,
  GRAND,
  gameValue,
  list,
  NULL,
  nullHoles,
  R10,
  RA,
  rankOf,
  type Suit,
  sumPoints,
  type View,
} from '../engine/index.ts';
import { discardFaults, discardPoints, whatLeaks } from './discard.ts';
import { BREAK_EVEN, isForehand, pct, percent, shape, suitIn, trumpsIn, valueReason } from './hands.ts';
import { compose } from './reasons.ts';
import type { CoachNote, MoveReview, Names, Reason, Verdict } from './types.ts';
import { cards, gameName, num, pts, suitName } from './words.ts';

const contractName = (c: Contract): string =>
  `${gameName(c.game)}${c.ouvert && c.game === NULL ? ' *ouvert*' : ''}${c.hand ? ' hand' : ''}`;

const sameCards = (a: readonly Card[] | null, b: readonly Card[] | null): boolean =>
  a === b || (!!a && !!b && a.length === b.length && a.every((c) => b.includes(c)));

/** Does the game cover the bid, would Schneider make it cover, or not even that? */
const cover = (known: readonly Card[], c: Contract, bid: number): 'yes' | 'schneider' | 'no' =>
  gameValue(known, c).value >= bid
    ? 'yes'
    : gameValue(known, c, { schneider: true }).value >= bid
      ? 'schneider'
      : 'no';

const inTheSkat = (put: readonly Card[]): string =>
  sumPoints(put)
    ? `That puts ${pts(sumPoints(put))} into the skat for good`
    : 'They carry no points, and I will not miss them';

/** Is it dear enough for the bid? */
function enough(v: View, covers: ReturnType<typeof cover>): string {
  if (covers === 'yes') return v.bid ? ` Enough for your ${v.bid}.` : '';
  return ` Not enough for your ${v.bid}${
    covers === 'schneider'
      ? ': only Schneider can save it'
      : ', and not even Schneider would save it. It is the one that loses least'
  }.`;
}

/** Why not the dearer game that is on the list as well? */
function whyNotDearer(best: GameEstimate, options: readonly GameEstimate[]): Reason | null {
  const other = options.find((o) => o.contract.game !== best.contract.game);
  if (!other || other.value <= best.value) return null;
  const [name, rival] = [contractName(best.contract), cap(contractName(other.contract))];
  const reason = (text: string): Reason => ({ id: 'safe-before-dear', text, weight: 0.6 });
  if (percent(other.win) < percent(best.win))
    return reason(
      `${rival} would be worth ${other.value}, but it wins ${pct(other.win)} of the time instead of ${pct(best.win)}. A lost game costs double, so on average ${name} brings more.`,
    );
  // A dearer game that wins as often can only come second if both lose money.
  return other.win < BREAK_EVEN
    ? reason(
        `${rival} would be worth ${other.value}, but nothing here wins two times out of three. A lost game costs double, so the cheaper one loses less: ${name}.`,
      )
    : null;
}

/** Null, open or hidden: with a hole in the hand the two numbers belong side by side. */
function openOrHidden(v: View, best: GameEstimate, options: readonly GameEstimate[]): Reason | null {
  const { contract: c, discard } = best;
  if (c.game !== NULL) return null;
  const reason = (text: string): Reason => ({ id: 'open-or-hidden', text, weight: 0.55 });
  const put: readonly Card[] = discard ?? [];
  const holes = nullHoles(
    v.hand.filter((x) => !put.includes(x)),
    put,
  );
  if (!holes.length)
    return c.ouvert
      ? reason('Nobody can catch this hand, so it may lie open: 46 instead of 23 for the same tricks.')
      : null;
  const others = options.filter((o) => o.contract.game === NULL && o.contract.ouvert !== c.ouvert);
  const other = others.find((o) => sameCards(o.discard, discard)) ?? others[0];
  if (!other) return null;
  const [open, hidden] = c.ouvert ? [best, other] : [other, best];
  // Nobody asks about open cards with a hand like that.
  if (open.win < 0.5) return null;
  const both = `With open cards it wins about ${percent(open.win)} of 100 and pays ${open.value}, hidden about ${percent(hidden.win)} and pays ${hidden.value}.`;
  return reason(
    c.ouvert
      ? `${both} On average open brings clearly more.`
      : `${both} The defenders would see ${cards(holes)} at once, and on average open is not clearly better.`,
  );
}

/** Where a hand with trumps loses: in the suits without an ace, then behind the aces. */
function whereItLoses(hand: readonly Card[], game: Game): string {
  const suits = ([3, 2, 1, 0] as Suit[]).filter((s) => s !== game && suitIn(hand, game, s).length > 0);
  if (!suits.length) return 'I hold nothing but trumps.';
  const weak = suits.filter((s) => rankOf(suitIn(hand, game, s)[0]!) !== RA);
  if (weak.length)
    return `Which suits have no ace? ${cap(list(weak.map(suitName)))}: ${cards(weak.flatMap((s) => suitIn(hand, game, s)))}. That is where I lose first.`;
  // Behind an ace only the ten is as good as the ace itself.
  const behind = suits.flatMap((s) => suitIn(hand, game, s).slice(1)).filter((c) => rankOf(c) !== R10);
  return behind.length
    ? `Every side suit I hold has its ace. What can lose is what stands behind the aces: ${cards(behind)}.`
    : 'Every side suit I hold has its ace, and nothing small stands behind one.';
}

/** What is missing after the two cards are away. */
function whatIsNeeded(game: Game, put: readonly Card[], covers: ReturnType<typeof cover>): string {
  if (game === NULL)
    return 'Can they catch me anywhere? I look at the low cards of every suit, not at the high ones.';
  if (covers === 'yes') return `Then I need ${61 - sumPoints(put)} more from ten tricks.`;
  return covers === 'schneider'
    ? `Only Schneider covers my bid, so I need ${90 - sumPoints(put)} more from ten tricks.`
    : 'I have bid too high, and no number of points repairs that. The next time I stop earlier.';
}

/** Takes the names like the others. So far nothing in these texts speaks of a single player. */
export function explainDeclare(v: View, advice: DeclareAdvice, _names?: Names): CoachNote {
  const best = advice.options[0];
  if (!best) return { headline: 'Nothing to declare', reasons: [], thinking: [] };
  const { game } = best.contract;
  const put = best.discard ?? [];
  const covers = cover(v.hand, best.contract, v.bid);
  const dearer = covers === 'yes' ? whyNotDearer(best, advice.options) : null;
  const open = openOrHidden(v, best, advice.options);
  const reasons: Reason[] = [
    ...(put.length ? discardPoints(v.hand, game, put) : []),
    valueReason(v.hand, best.contract, enough(v, covers)),
    ...(dearer ? [dearer] : []),
    ...(open ? [open] : []),
    {
      id: 'two-of-three',
      text: `It wins about ${pct(best.win)} of the time. ${best.win >= BREAK_EVEN ? 'Two out of three is the line.' : 'That is below two out of three, but the least bad choice.'}`,
      weight: 0.4,
    },
  ];
  return {
    headline: `${cap(contractName(best.contract))}${put.length ? `, put ${cards(put)} away` : ''}`,
    reasons: reasons.sort((x, y) => y.weight - x.weight).slice(0, 4),
    thinking: [
      `What do I play? ${game === NULL ? 'Null. High cards count nothing there, low ones everything.' : shape(v.hand, game)}`,
      ...(put.length && game !== NULL
        ? [whereItLoses(v.hand, game), `What goes? ${cards(put)}. ${inTheSkat(put)}.`]
        : []),
      whatIsNeeded(game, put, covers),
    ],
    ...(put.length ? { saying: 'soldat' } : {}),
  };
}

// ---------------------------------------------------------------------------------------------------------
// What was named and put away

/** A declaration as somebody makes it. */
interface Choice {
  contract: Contract;
  discard: [Card, Card] | null;
}
type Outlook = Pick<GameEstimate, 'win' | 'value'>;

const sameContract = (a: Contract, b: Contract): boolean =>
  a.game === b.game &&
  a.hand === b.hand &&
  a.ouvert === b.ouvert &&
  a.schneiderAnnounced === b.schneiderAnnounced &&
  a.schwarzAnnounced === b.schwarzAnnounced;

/** The quick estimate, for choices the computer player has not looked at. */
function guess(v: View, { contract: c, discard }: Choice): number {
  const ten = discard ? v.hand.filter((x) => !discard.includes(x)) : v.hand;
  const win = estimateWin(ten, c.game, {
    forehand: isForehand(v),
    skatPoints: discard ? sumPoints(discard) : 8,
    ...(discard ? { skat: discard } : {}),
    open: c.ouvert,
  });
  if (c.game === NULL || !c.schneiderAnnounced) return win;
  // Announced Schneider needs 90 points. Schwarz needs every trick, and that is as much rarer again.
  return c.schwarzAnnounced ? schneiderChance(schneiderChance(win)) : schneiderChance(win);
}

/** Moves a chance by the step that the quick estimate sees from one choice to another. In odds, because then it stays a chance. */
function moved(win: number, from: number, to: number): number {
  const odds = (x: number): number => {
    const p = Math.min(0.99, Math.max(0.01, x));
    return p / (1 - p);
  };
  const now = (odds(win) * odds(to)) / odds(from);
  return now / (1 + now);
}

/** All choices on one scale: the numbers of the computer player, or its best number moved by what the quick estimate says. */
function outlookOf(v: View, x: Choice, { options }: DeclareAdvice): Outlook {
  const { value } = gameValue(v.hand, x.contract);
  const listed = options.find((o) => sameContract(o.contract, x.contract) && sameCards(o.discard, x.discard));
  if (listed) return { win: listed.win, value };
  const best = options[0]!;
  return { win: Math.min(best.win, moved(best.win, guess(v, best), guess(v, x))), value };
}

const worth = (g: Outlook): number => g.value * (3 * g.win - 2);
/** Points on the sheet given away, as win chance of the better game. */
const given = (better: Outlook, mine: Outlook): number =>
  Math.max(0, (worth(better) - worth(mine)) / (3 * Math.max(better.value, 18)));
const verdictFor = (lost: number): Verdict =>
  lost <= 0.03 ? 'good' : lost <= 0.09 ? 'slip' : lost <= 0.22 ? 'mistake' : 'blunder';
const isPraise = (x: Verdict): boolean => x === 'best' || x === 'good';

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
  const dearer = `it is worth ${best.value} instead of ${mine.value}`;
  if (best.value > mine.value && gap >= 0 && gap < 4)
    return `${b} was the better game: it wins just as often, and ${dearer}.`;
  if (gap > 0)
    return `${b} was the better game: it wins about ${y} of the time, ${a} ${x}${best.value >= 1.5 * mine.value ? `, and ${dearer}` : ''}.`;
  if (best.value > mine.value)
    return `${b} was the better game: it wins ${gap > -12 ? 'a little ' : ''}less often, ${y} against ${x}, but ${dearer}.`;
  return `Neither game wins two times out of three here, and a lost game costs double. ${b} is the cheaper one, so it loses less.`;
}

/** What two choices of cards differ by, in wins. Not worth a word below three. */
const priceOf = (better: Outlook, mine: Outlook): string => {
  const cost = Math.round(100 * (better.win - mine.win));
  return cost >= 3 ? `Your choice wins about ${cost} deals less in 100.` : '';
};

type Judged = Omit<MoveReview, 'lostPoints'>;

/** Named what the cards cannot be worth. */
function reviewOverbid(v: View, x: Choice, best: GameEstimate, mine: Outlook): Judged {
  const saved = cover(v.hand, x.contract, v.bid) === 'schneider';
  const faults = discardFaults(v.hand, x.contract.game, x.discard ?? [], best.discard ?? []);
  const lost = given(best, { ...mine, win: Math.min(mine.win, 0.05) });
  return {
    verdict: verdictFor(lost),
    lost: best.win,
    ...compose(
      '',
      `${cap(contractName(x.contract))} is worth ${mine.value} on these cards, and you have bid ${v.bid}. That is *überreizt*: ${saved ? 'lost unless Schneider saves you' : 'lost, and not even Schneider would save it'}.${faults[0] ? ` ${faults[0].text}` : ''}`,
    ),
    reasons: discardPoints(v.hand, best.contract.game, best.discard ?? []).slice(0, 3),
    broke: ['overbid', ...faults.map((f) => f.id)],
  };
}

/** Another game than the best one. What was put away for it is only worth a word if it was wrong for this game too. */
function reviewGame(v: View, x: Choice, best: GameEstimate, mine: Outlook): Judged {
  const lost = given(best, mine);
  const verdict = verdictFor(lost);
  if (isPraise(verdict)) return praiseOf(v, x, verdict);
  const faults = discardFaults(v.hand, x.contract.game, x.discard ?? [], best.discard ?? []);
  return {
    verdict,
    lost: Math.max(0, best.win - mine.win),
    ...compose(
      '',
      [betterGame(v.hand, x.contract, mine, best), faults[0]?.text].filter(Boolean).join(' '),
      priceOf(best, mine),
    ),
    reasons: discardPoints(v.hand, best.contract.game, best.discard ?? []).slice(0, 3),
    broke: ['choice-of-game', ...faults.map((f) => f.id)],
  };
}

/** "The right two cards", or "The right game" if the skat was left alone. */
const rightCards = (x: Choice): string => (x.discard ? 'The right two cards.' : 'The right game.');

/** The game and the cards are right, and only the announcement is another one: open or hidden, Schneider or not. */
function reviewAnnouncement(v: View, x: Choice, best: GameEstimate, mine: Outlook): Judged {
  const { contract: named } = x;
  const reasons = discardPoints(v.hand, named.game, x.discard ?? []).slice(0, 3);
  const rates = `about ${pct(best.win)} of the time, ${named.ouvert ? 'open' : 'hidden'} ${pct(mine.win)}`;
  if (named.game === NULL && !named.ouvert) {
    // Nothing is lost by playing hidden, only an extra not taken.
    const ten = v.hand.filter((c) => !x.discard?.includes(c));
    const more = `${best.value} instead of ${mine.value}`;
    const why = nullHoles(ten, x.discard ?? []).length
      ? `You could play it open for ${more}: it wins ${rates}, so on average that brings more.`
      : `This hand cannot be caught, so play it open: ${more}.`;
    return { verdict: 'good', lost: 0, ...compose(rightCards(x), why), reasons };
  }
  const lost = given(best, mine);
  const verdict = verdictFor(lost);
  if (isPraise(verdict)) return praiseOf(v, x, verdict);
  const need = named.schwarzAnnounced ? 'all ten tricks' : '90 points instead of 61';
  const why =
    named.game === NULL
      ? `But not with open cards. ${whatLeaks(
          v.hand.filter((c) => !x.discard?.includes(c)),
          x.discard ?? [],
        )} Everybody sees it, and hidden it wins ${rates}.`
      : `But you announced it higher than it is: now you need ${need}, and that is rare with these cards.`;
  return {
    verdict,
    lost: Math.max(0, best.win - mine.win),
    ...compose(rightCards(x), `${why} A lost game costs double.`),
    reasons,
    broke: ['choice-of-game'],
  };
}

/** The right game with other cards in the skat. Compared with the best pair for the game as it was announced. */
function reviewDiscard(v: View, x: Choice, advice: DeclareAdvice, mine: Outlook): Judged {
  const best = advice.options[0]!;
  const peer: Choice = advice.options.find((o) => sameContract(o.contract, x.contract)) ?? {
    contract: x.contract,
    discard: best.discard,
  };
  const rival = outlookOf(v, peer, advice);
  const verdict = verdictFor(given(rival, mine));
  if (isPraise(verdict)) return praiseOf(v, x, verdict);
  const away = peer.discard ?? [];
  const reasons = discardPoints(v.hand, x.contract.game, away).slice(0, 3);
  const faults = discardFaults(v.hand, x.contract.game, x.discard ?? [], away);
  const open =
    best.contract.ouvert && !x.contract.ouvert && sameCards(away, best.discard)
      ? ` Then you can even play it open, ${best.value} instead of ${mine.value}.`
      : '';
  return {
    verdict,
    lost: Math.max(0, rival.win - mine.win),
    ...compose(
      `Better: put ${cards(away)} away.`,
      `${faults[0]?.text ?? reasons[0]?.text ?? ''}${open}`.trim(),
      priceOf(rival, mine),
    ),
    reasons,
    broke: faults.map((f) => f.id),
  };
}

function praiseOf(v: View, x: Choice, verdict: Verdict): Judged {
  const praise = x.discard ? discardPoints(v.hand, x.contract.game, x.discard) : [];
  return {
    verdict,
    lost: 0,
    ...compose(
      verdict === 'best' ? 'Exactly that.' : 'Good.',
      praise[0]?.text ?? `${cap(contractName(x.contract))} is the game for this hand.`,
    ),
    reasons: praise.slice(0, 3),
  };
}

function judged(v: View, x: Choice, advice: DeclareAdvice): Judged {
  const best = advice.options[0]!;
  const same = sameCards(x.discard, best.discard);
  if (same && sameContract(x.contract, best.contract)) return praiseOf(v, x, 'best');
  const mine = outlookOf(v, x, advice);
  if (mine.value < v.bid) return reviewOverbid(v, x, best, mine);
  if (x.contract.game !== best.contract.game) return reviewGame(v, x, best, mine);
  return same ? reviewAnnouncement(v, x, best, mine) : reviewDiscard(v, x, advice, mine);
}

/**
 * The game, the announcement and the two cards are three decisions. Each gets its own word, so that nobody is told to do
 * what they have done.
 */
export function reviewDeclare(v: View, chosen: Choice, advice: DeclareAdvice): MoveReview {
  const { broke, ...rest } = judged(v, chosen, advice);
  return { ...rest, lostPoints: 0, ...(broke ? { broke: [...new Set(broke)] } : {}) };
}
