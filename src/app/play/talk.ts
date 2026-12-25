/**
 * When a regular may say something, and what. Sayings are picked by the cue in content/sayings.ts, and only
 * where they are true: nobody mentions a short suit that is not short, and nobody gives away a card or a count
 * that the learner could not know.
 */
import { type Cue, type Saying, sayingsFor } from '../../content/sayings.ts';
import {
  type Action,
  type Card,
  type GameState,
  GRAND,
  isFull,
  isJack,
  isTrump,
  leadOf,
  NULL,
  nextSeat,
  pointsBySide,
  R10,
  RA,
  RK,
  rankOf,
  type Seat,
  SUITS,
  suitOf,
  sumPoints,
  TRUMP,
  type Trick,
} from '../../engine/index.ts';
import { PEOPLE, type Regular } from './people.ts';

export interface Occasion {
  cue: Cue;
  /** Who could say it; the more likely speaker first. */
  by: Regular[];
  /** How well it fits, 0..1. */
  chance: number;
  /** Only these sayings of the cue are true here. */
  only?: string[];
}

const GAME_CUE: readonly Cue[] = [
  'game-diamonds',
  'game-hearts',
  'game-spades',
  'game-clubs',
  'game-grand',
  'game-null',
];
const regulars = (...seats: (Seat | null)[]): Regular[] =>
  seats.filter((s): s is Regular => s === 1 || s === 2);

/** Occasions that a single action creates, best first. */
export function occasions(before: GameState, seat: Seat, a: Action, after: GameState): Occasion[] {
  const out: Occasion[] = [];
  const add = (cue: Cue, by: Regular[], chance: number, only?: string[]): void => {
    if (by.length) out.push(only ? { cue, by, chance, only } : { cue, by, chance });
  };
  const others = regulars(1, 2).filter((s) => s !== seat);

  if (a.type === 'kontra') add('kontra', [...regulars(seat), ...others], 0.5);
  if (a.type === 're') add('re', [...regulars(seat), ...others], 0.5);
  if (a.type === 'pass') {
    if (after.ramsch) add('ramsch', regulars(1, 2), 0.5);
    const said = new Set(
      before.bidding.history.filter((e) => e.kind !== 'pass' && e.seat !== seat).map((e) => e.seat),
    );
    const silent = !before.bidding.history.some((e) => e.seat === seat && e.kind !== 'pass');
    if (said.size === 2) add('others-bid', regulars(seat), 0.5);
    // Nothing about the hand itself: that would be help for the partner.
    if (silent) add('pass', regulars(seat), 0.12, ['fahrradklingel']);
  }
  if (a.type === 'pickup' && !before.ramsch)
    add('take-skat', seat === 0 ? regulars(1, 2) : regulars(seat), 0.14, [
      seat === 0 ? 'nicht-auf-den-skat' : 'goldene-ohren',
    ]);

  if (a.type === 'declare') {
    const c = after.contract!;
    const who = regulars(seat);
    if (c.ouvert) add('game-open', others, 0.6);
    if (c.hand) add('hand-game', [...who, ...others], 0.4);
    const cue = GAME_CUE[c.game]!;
    if (c.game === NULL) {
      if (!c.ouvert) add(cue, others, 0.3, ['null-ist-gut']);
    } else if (c.game === GRAND) add(cue, others, 0.35);
    else if (c.game === 0) add(cue, others, 0.22);
    else if (c.game === 2) add(cue, who.length ? who : [], 0.25);
    else add(cue, [...who, ...others], 0.2);
    if (!c.hand) add('discard', who, 0.12);
  }
  if (a.type === 'play') (before.ramsch ? inRamsch : play)(before, seat, a.card, after, add);
  return out;
}

type Add = (cue: Cue, by: Regular[], chance: number, only?: string[]) => void;

/** Everybody for himself: whoever picks up the points gets no sympathy. */
function inRamsch(before: GameState, _seat: Seat, _c: Card, after: GameState, add: Add): void {
  if (after.tricks.length === before.tricks.length) return;
  const { winner, points } = after.tricks.at(-1)!;
  const mockers = regulars(1, 2).filter((s) => s !== winner);
  if (points >= 21) add('ramsch-trick', mockers, 0.45);
  if (before.tricks.length >= 8 && points >= 15) add('late-big-trick', mockers, 0.5);
}

function play(before: GameState, seat: Seat, c: Card, after: GameState, add: Add): void {
  const game = before.contract!.game;
  const declarer = before.declarer!;
  const defenders = ([0, 1, 2] as Seat[]).filter((s) => s !== declarer);
  const number = before.tricks.length;
  const trump = isTrump(c, game);
  const me = regulars(seat);
  const done: Trick | null = after.tricks.length > number ? after.tricks.at(-1)! : null;

  if (game === NULL) return;
  if (isJack(c) && suitOf(c) === 3) add('old-man', [...me, ...regulars(1, 2)], 0.12);

  const leads = before.trick.length === 0;
  // Only as far as the learner can tell: as declarer by counting, once they have seen the skat, and as defender by their own
  // trumps. A word about those of their partner would give them away.
  const inSight: readonly Seat[] = declarer === 0 ? defenders : [0];
  const trumpsAgainst = before.pickedUp && inSight.some((s) => before.hands[s].some((x) => isTrump(x, game)));
  if (leads && seat === declarer) {
    if (trump && number <= 3 && game < 4)
      add('draw-trump', [...me, ...regulars(...defenders)], 0.12, isJack(c) ? undefined : ['trumpf-seele']);
    if (!trump && rankOf(c) === RA && number <= 3 && game < 4 && trumpsAgainst)
      add('side-ace', regulars(...defenders), 0.3);
  }
  // A comment on the learner's lead. About their own leads they keep quiet: it would tell how long the suit is.
  if (leads && seat === 0 && seat !== declarer && number === 0 && game < 4 && !trump) {
    const length = before.hands[seat].filter((x) => leadOf(x, game) === leadOf(c, game)).length;
    if (nextSeat(seat) === declarer && length >= 4) add('lead-long', regulars(1, 2), 0.22);
    if (nextSeat(seat) !== declarer && length <= 2) add('lead-short', regulars(1, 2), 0.22);
  }
  if (leads && seat !== declarer && number > 0 && !trump) {
    // The suit of the previous trick has lost both its fulls, and the defender goes elsewhere.
    const last = before.tricks.at(-1)!;
    const suit = leadOf(last.cards[0]!, game);
    const seen = before.tricks.flatMap((t) => t.cards);
    if (
      suit !== TRUMP &&
      suit !== leadOf(c, game) &&
      last.winner === seat &&
      seen.includes(suit * 8 + RA) &&
      seen.includes(suit * 8 + R10)
    )
      add('fulls-gone', me, 0.35);
  }
  if (before.trick.length === 1 && seat !== declarer && before.leader === declarer) {
    const led = before.trick[0]!;
    if (
      !isFull(led) &&
      (rankOf(c) >= RK || isJack(c)) &&
      after.trick.length === 2 &&
      leadOf(c, game) === leadOf(led, game) &&
      rankOf(c) > rankOf(led)
    )
      add('second-hand', me, 0.18);
  }

  if (!done) return;
  const defended = done.winner !== declarer;
  const at = (s: Seat): Card => done.cards[(s - done.leader + 3) % 3]!;
  if (number >= 7 && defended && done.points >= 20) add('late-big-trick', regulars(...defenders), 0.6);
  if (defended) {
    const partner = defenders.find((s) => s !== done.winner)!;
    if (isFull(at(partner)) && !isTrump(at(partner), game))
      add('smear', regulars(partner, done.winner), done.points >= 20 ? 0.4 : 0.22);
  }
  const lead = done.cards[0]!;
  if (
    done.leader === declarer &&
    rankOf(lead) === RA &&
    !isTrump(lead, game) &&
    !defended &&
    done.cards.some((x) => rankOf(x) === RK && suitOf(x) === suitOf(lead))
  )
    add('king-falls', regulars(1, 2), 0.45);
  if (done.points >= 24) add('big-trick', regulars(done.winner, 1, 2), 0.35);
  // Only the declarer knows the skat, so only a regular who plays alone can say this before the end. In a hand game the
  // skat is closed for the declarer as well.
  const sure = (x: GameState): number => pointsBySide(x).declarer + (x.pickedUp ? sumPoints(x.skat) : 0);
  const had = sure(before);
  const has = sure(after);
  if (had < 61 && has >= 61 && after.phase === 'play')
    add(
      'sure-win',
      regulars(declarer),
      0.4,
      number <= 5 ? ['oma-blatt', 'gewonnen-verloren'] : ['gewonnen-verloren'],
    );
}

/** What the result gives occasion to say. */
export function verdicts(g: GameState): Occasion[] {
  const ramsch = g.ramsch?.result;
  if (ramsch?.march != null) return [{ cue: 'march', by: regulars(1, 2), chance: 1 }];
  if (ramsch) {
    const lucky = regulars(1, 2).filter((s) => !ramsch.losers.includes(s));
    return lucky.length ? [{ cue: 'ramsch-lost', by: lucky, chance: 0.6 }] : [];
  }
  const r = g.result;
  if (!r || g.declarer === null) return [];
  const out: Occasion[] = [];
  const both = regulars(1, 2);
  const isNull = g.contract!.game === NULL;
  if (!isNull && g.tricks.length === 10) {
    if (r.declarerPoints === 60) out.push({ cue: 'tie', by: [2, 1], chance: 1 });
    if (r.schneider) out.push({ cue: 'schneider', by: [1, 2], chance: 0.6 });
    if (r.won && r.declarerPoints <= 63) out.push({ cue: 'just-made-it', by: both, chance: 0.8 });
    // The last two tricks turned it.
    const late = g.tricks.slice(8).reduce((n, t) => n + (t.winner === g.declarer ? 0 : t.points), 0);
    if (!r.won && !r.overbid && r.defenderPoints - late < 60)
      out.push({ cue: 'lost', by: [2, 1], chance: 0.6 });
  }
  // Now the cards may be talked about: the excuse of a beaten defender with a bit of every suit.
  if (r.won && g.tricks.length === 10)
    for (const s of both) {
      if (s === g.declarer) continue;
      const hand = g.tricks.map((t) => t.cards[(s - t.leader + 3) % 3]!).filter((c) => !isJack(c));
      const least = Math.min(...SUITS.map((x) => hand.filter((c) => suitOf(c) === x).length));
      if (least >= 1)
        out.push({
          cue: 'weak-hand',
          by: [s],
          chance: 0.2,
          only: least >= 2 ? ['von-jedem-dorf', 'bunter-hund'] : ['von-jedem-dorf'],
        });
    }
  out.push({ cue: 'score', by: [1], chance: 0.1 });
  return out;
}

export interface TalkRules {
  chatter: boolean;
  coarse: boolean;
  /** Ids said lately, oldest first. */
  recent: readonly string[];
  random: () => number;
}

/** Decides whether somebody speaks up. Most of the time nobody does. */
export function speak(all: readonly Occasion[], rules: TalkRules): { seat: Regular; saying: Saying } | null {
  if (!rules.chatter) return null;
  for (const o of all) {
    if (rules.random() >= o.chance) continue;
    const by = o.by.filter((s, i) => i === 0 || rules.random() < PEOPLE[s].talk * 0.6);
    for (const seat of by) {
      const coarse = rules.coarse && PEOPLE[seat].coarse;
      const pool = sayingsFor(o.cue, coarse).filter(
        (s) => !rules.recent.includes(s.id) && (!o.only || o.only.includes(s.id)),
      );
      if (pool.length) return { seat, saying: pool[Math.floor(rules.random() * pool.length)]! };
    }
  }
  return null;
}
