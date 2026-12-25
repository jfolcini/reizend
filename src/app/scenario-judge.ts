/** Compares the learner's answer with the options of a puzzle, and plays the rest of the deal. No DOM. */
import { pickCards, type Scenario, type ScenarioOption } from '../content/scenario.ts';
import { parseActions } from '../content/walkthrough.ts';
import {
  type Action,
  apply,
  type Card,
  cardText,
  DECK,
  type Game,
  type GameState,
  GRAND,
  isTrump,
  knowledge,
  leadOf,
  NULL,
  pointsOf,
  RAMSCH,
  type RamschResult,
  rng,
  type Seat,
  shuffled,
  spokenBid,
  strength,
  type Trick,
  toAct,
  viewOf,
} from '../engine/index.ts';
import { gameDe } from './play/words.ts';
import type { Verdict } from './train-select.ts';

export type Answer =
  | { kind: 'play'; card: Card }
  /** Two cards put away, or handed on in a Schieberamsch. `game` is null when the question already fixes it. */
  | { kind: 'discard'; cards: readonly [Card, Card]; game: Game | null }
  /** A bid, a word like Kontra or one of the written options, by its `pick`. */
  | { kind: 'say'; pick: string };

export interface Judged {
  verdict: Verdict;
  /** What a good player says about the learner's choice. */
  why: string;
  /** The option that was hit, directly or through an equal card. */
  option: ScenarioOption | null;
  best: ScenarioOption;
}

/**
 * The order of the buttons. The authors write the best option first, so the order in the file must not show:
 * a bid goes yes, numbers, pass; a word comes before silence; numbers go up; everything else is shuffled, the same
 * way every time.
 */
export function optionOrder(s: Scenario): ScenarioOption[] {
  const n = (o: ScenarioOption): number => Number(o.pick);
  if (s.kind === 'bid') {
    const rank = (o: ScenarioOption): number => (o.pick === 'hold' ? 0 : o.pick === 'pass' ? 1e6 : n(o));
    return [...s.options].sort((a, b) => rank(a) - rank(b));
  }
  if (s.kind === 'kontra')
    return [...s.options].sort((a, b) => Number(a.pick === 'silent') - Number(b.pick === 'silent'));
  if (s.options.every((o) => Number.isFinite(n(o)))) return [...s.options].sort((a, b) => n(a) - n(b));
  const seed = [...s.id].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619), 2166136261);
  return shuffled(
    s.options.map((_, i) => i),
    rng(seed),
  ).map((i) => s.options[i]!);
}

const GAME_LETTERS = 'DHSCGN';

/** The game letter at the end of a discard option, if it has one. */
export function gameOf(pick: string): Game | null {
  const letter = pick.split(/\s+/).find((w) => w.length === 1);
  const g = letter ? GAME_LETTERS.indexOf(letter) : -1;
  return g < 0 ? null : (g as Game);
}

/** Does the learner have to name a game with the two cards? Not if every option plays the same one. */
export const asksForGame = (s: Scenario): boolean =>
  s.kind === 'discard' && new Set(s.options.map((o) => gameOf(o.pick))).size > 1;

/**
 * Two cards of one hand are equal when nothing that is still in play ranks between them and both are worth
 * the same: ♥7 and ♥8, or ♠J and ♥J. Whoever plays the other one of the two has made the same play.
 */
export function equalCards(g: GameState, a: Card, b: Card): boolean {
  if (a === b) return true;
  const game = g.contract?.game;
  if (game === undefined || leadOf(a, game) !== leadOf(b, game)) return false;
  if (game !== NULL && pointsOf(a) !== pointsOf(b)) return false;
  const v = viewOf(g, 0);
  const abroad = new Set([...knowledge(v).unseen, ...(v.open ?? []), ...v.trick]);
  const lo = Math.min(strength(a, game), strength(b, game));
  const hi = Math.max(strength(a, game), strength(b, game));
  return !DECK.some(
    (c) =>
      abroad.has(c) &&
      leadOf(c, game) === leadOf(a, game) &&
      strength(c, game) > lo &&
      strength(c, game) < hi,
  );
}

const sameTwo = (a: readonly Card[], b: readonly Card[]): boolean =>
  a.length === b.length && a.every((c) => b.includes(c));

export function judge(s: Scenario, g: GameState, a: Answer): Judged {
  const best = s.options.find((o) => o.verdict === 'best')!;
  const hit = (option: ScenarioOption, why = option.why): Judged => ({
    verdict: option.verdict,
    why,
    option,
    best,
  });
  const miss = (why: string): Judged => ({ verdict: 'bad', why, option: null, best });

  if (a.kind === 'say') {
    const o = s.options.find((x) => x.pick === a.pick);
    return o ? hit(o) : miss('That is not on offer here.');
  }

  if (a.kind === 'play') {
    const exact = s.options.find((o) => pickCards(o.pick)[0] === a.card);
    if (exact) return hit(exact);
    const same = s.options.find((o) => equalCards(g, pickCards(o.pick)[0]!, a.card));
    if (same) {
      const named = cardText(pickCards(same.pick)[0]!);
      return hit(same, `${cardText(a.card)} and ${named} are the same card here. ${same.why}`);
    }
    return miss(s.otherwise ?? 'There is a better card.');
  }

  const cardsOf = (o: ScenarioOption): Card[] => pickCards(o.pick);
  const exact = s.options.find((o) => {
    const game = gameOf(o.pick);
    return sameTwo(cardsOf(o), a.cards) && (game === null || a.game === null || game === a.game);
  });
  if (exact) return hit(exact);
  const rightCards = s.options.some((o) => o.verdict === 'best' && sameTwo(cardsOf(o), a.cards));
  const rightGame =
    a.game !== null && s.options.some((o) => o.verdict === 'best' && gameOf(o.pick) === a.game);
  if (s.kind === 'push') return miss(s.otherwise ?? 'There is a better pair to hand on.');
  if (rightCards) return miss('The two cards are right, the game is not.');
  if (rightGame) return miss(`${s.otherwise ?? 'The game is right, the two cards are not.'}`);
  return miss(s.otherwise ?? 'Neither the cards nor the game are what a club player would choose here.');
}

/** What can be said about a game that has been named, and what is said by saying nothing. */
const WORDS: Record<string, { en: string; de: string }> = {
  kontra: { en: 'Double', de: 'Kontra' },
  re: { en: 'Double again', de: 'Re' },
  silent: { en: 'Play on', de: 'Weiterspielen' },
};

/** What a bid or a word looks like on its button. */
export function sayLabel(pick: string, g: GameState): { en: string; de: string } {
  if (WORDS[pick]) return WORDS[pick];
  if (pick === 'pass') return { en: 'Pass', de: 'Weg' };
  if (pick === 'hold') return { en: `Yes to ${g.bidding.value}`, de: 'Ja' };
  const n = Number(pick);
  return Number.isFinite(n) ? { en: `Say ${n}`, de: cap(spokenBid(n)) } : { en: pick, de: '' };
}

const cap = (x: string): string => x.charAt(0).toUpperCase() + x.slice(1);

/** One step of the rest of the deal. */
export interface Frame {
  state: GameState;
  text: string;
  /** The trick that was completed in this step, if one was. */
  trick: Trick | null;
}

const WHO = ['you', 'Left', 'Right'] as const;

/** "Left leads ♥A, you give ♥7, Right trumps with ♦10. 21 points for you." */
export function trickText(t: Trick, game: Game, declarer: Seat | null): string {
  const lead = leadOf(t.cards[0]!, game);
  const parts = t.cards.map((c, i) => {
    const seat = ((t.leader + i) % 3) as Seat;
    const me = seat === 0;
    const verb =
      i === 0
        ? me
          ? 'lead'
          : 'leads'
        : leadOf(c, game) === lead
          ? me
            ? 'play'
            : 'plays'
          : isTrump(c, game)
            ? me
              ? 'trump with'
              : 'trumps with'
            : me
              ? 'throw'
              : 'throws';
    return `${WHO[seat]} ${verb} ${cardText(c)}`;
  });
  const said = `${cap(parts.join(', '))}.`;
  if (game === NULL) return `${said} ${t.winner === 0 ? 'You take' : `${WHO[t.winner]} takes`} the trick.`;
  const points = t.points === 0 ? 'No points' : t.points === 1 ? '1 point' : `${t.points} points`;
  if (game === RAMSCH) return `${said} ${points} for ${WHO[t.winner]}.`;
  const ours = declarer === 0 ? t.winner === 0 : t.winner !== declarer;
  return `${said} ${points} for ${
    declarer === 0 ? (ours ? 'you' : 'them') : ours ? 'your side' : 'the declarer'
  }.`;
}

/** How a Ramsch has ended: "Final count, with the skat: you 24, Left 61, Right 35. Left pays 61." */
export function ramschText({ points, losers, march, factor, scores }: RamschResult): string {
  const count = `Final count, with the skat: ${points.map((p, s) => `${WHO[s]} ${p}`).join(', ')}.`;
  if (march !== null)
    return `${count} ${cap(WHO[march])} ${march === 0 ? 'have' : 'has'} all ten tricks: plus ${scores[march]}.`;
  if (!losers.length) return `${count} All level, nobody pays.`;
  const pays = losers.length > 1 || losers[0] === 0 ? 'pay' : 'pays';
  const twice = factor > 1 ? `, times ${factor}` : '';
  return `${count} ${cap(losers.map((s) => WHO[s]).join(' and '))} ${pays} ${points[losers[0]!]}${twice}.`;
}

/** "Left says 20.", "You pass.": what somebody says or does before the first card. Giving up is told by the result. */
function actionText(a: Action, before: GameState): string {
  const seat = a.type === 'kontra' ? a.seat : (toAct(before) ?? before.declarer ?? 0);
  const who = cap(WHO[seat]);
  const does = (you: string, they: string): string => `${who} ${seat === 0 ? you : they}`;
  switch (a.type) {
    case 'bid':
      return `${does('say', 'says')} ${a.value}.`;
    case 'hold':
      return `${does('say', 'says')} yes.`;
    case 'pass':
      return `${does('pass', 'passes')}.`;
    case 'pickup':
      return `${does('pick', 'picks')} up the skat.`;
    case 'kontra':
      return `${does('say', 'says')} *Kontra*.`;
    case 're': {
      const declarer = before.declarer ?? 0;
      return `${cap(WHO[declarer])} ${declarer === 0 ? 'say' : 'says'} *Re*.`;
    }
    case 'shove':
      return `${does('hand', 'hands')} the skat on unseen.`;
    case 'push':
      return `${does('hand', 'hands')} on ${seat === 0 ? cardsText(a.cards) : 'two cards'}.`;
    case 'declare': {
      const away = a.discard && seat === 0 ? `put ${cardsText(a.discard)} away and ` : '';
      return `${who} ${away}${seat === 0 ? 'announce' : 'announces'} *${gameDe(a.contract)}*.`;
    }
    default:
      return '';
  }
}

const cardsText = (cards: readonly Card[]): string => cards.map((c) => cardText(c)).join(' ');

/** What the end of a deal adds to its last trick: who pays, or the reason and the count. */
function ending(g: GameState): string {
  if (g.ramsch?.result) return ramschText(g.ramsch.result);
  if (!g.result) return '';
  const { declarerPoints, defenderPoints, reason } = g.result;
  if (g.contract?.game === NULL) return reason;
  return `${reason} ${declarerPoints} to ${defenderPoints} for the final count.`;
}

/** How the deal goes on after the best choice: the auction or announcement in one step, then trick by trick. */
export function framesAfter(s: Scenario, from: GameState): Frame[] {
  if (!s.after) return [];
  const frames: Frame[] = [];
  let g = from;
  let talk: string[] = [];
  const flush = (): void => {
    const said = talk.filter(Boolean).join(' ');
    if (said) frames.push({ state: g, text: said, trick: null });
    talk = [];
  };
  for (const a of parseActions(s.after)) {
    const before = g;
    if (a.type === 'play') flush();
    else talk.push(actionText(a, before));
    g = apply(before, a);
    const trick = g.tricks.at(-1);
    if (trick && g.tricks.length > before.tricks.length)
      frames.push({ state: g, text: trickText(trick, g.contract!.game, g.declarer), trick });
  }
  flush();
  // A deal that stops in the middle of a trick still shows its last cards.
  if (g.trick.length) frames.push({ state: g, text: '', trick: null });
  const last = frames.at(-1);
  if (last) last.text = `${last.text} ${ending(g)}`.trim();
  return frames;
}

/** Sort order for the hand on display: the trump suit if there is one, else the jacks first. */
export const sortGame = (g: GameState): Game => g.contract?.game ?? GRAND;
