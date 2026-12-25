/** Puts a position into plain words, using only what the player at that seat may know. */
import type { BidAdvice, DeclareAdvice, PlayAdvice } from '../ai/types.ts';
import {
  type Card,
  cardText,
  GAME_NAME,
  GAME_NAME_DE,
  type Game,
  GRAND,
  gameValue,
  isVoid,
  type Knowledge,
  knowledge,
  type Lead,
  NULL,
  positionOf,
  RAMSCH,
  type Seat,
  sortHand,
  TRUMP,
  type View,
} from '../engine/index.ts';

const NAME = ['You', 'Left player', 'Right player'];
const SEATS: readonly Seat[] = [0, 1, 2];
const LEADS = ['diamonds', 'hearts', 'spades', 'clubs', 'trumps'];
const pct = (x: number): string => `${Math.round(x * 100)}%`;
const list = (cards: readonly Card[]): string => cards.map((c) => cardText(c)).join(' ');

/** What a seat is called in the text. */
type Who = (s: Seat) => string;
/** "You ♥A, Left player ♥7": the cards of a trick with the players who put them there. */
const played = (leader: Seat, cards: readonly Card[], who: Who): string =>
  cards.map((c, i) => `${who(((leader + i) % 3) as Seat)} ${cardText(c)}`).join(', ');

function auction(v: View, who: Who): string[] {
  const said = v.bidding.history.map(({ seat, kind, value }) => {
    const words = { pass: 'pass', hold: `yes to ${value}`, bid: value };
    return `${who(seat)}: ${words[kind]}`;
  });
  return said.length ? [`Auction: ${said.join('; ')}.`] : [];
}

function contractLines(v: View, who: Who): string[] {
  const c = v.contract;
  if (c?.game === RAMSCH)
    return [
      'Game: Ramsch, a house rule. Everybody passed, so everybody plays alone; only jacks are trumps; whoever ends with the most card points pays them; the skat goes to the last trick.',
    ];
  if (!c || v.declarer === null) return [];
  const extras = [
    c.hand && 'hand',
    c.schneiderAnnounced && 'Schneider announced',
    c.schwarzAnnounced && 'Schwarz announced',
    c.ouvert && 'open',
  ].filter(Boolean);
  const name = [`${GAME_NAME[c.game]} (${GAME_NAME_DE[c.game]})`, ...extras].join(', ');
  const lines = [`Game: ${name}, declarer ${who(v.declarer)}, bid ${v.bid}.`];
  if (v.kontra) {
    const { by, re } = v.kontra;
    lines.push(
      `Kontra by ${who(by)}${re ? ', answered with Re' : ''}: the game counts ${re ? 'four times' : 'double'}.`,
    );
  }
  return lines;
}

function ownCards(v: View, game: Game, who: Who): string[] {
  const lines = [`Your hand: ${list(sortHand(v.hand, game))}.`];
  if (v.skat) lines.push(`You put away: ${list(v.skat)}.`);
  else if (v.passed) lines.push(`You handed on: ${list(v.passed)}.`);
  if (v.shoved.length)
    lines.push(`Handed on unseen by ${v.shoved.map(who).join(' and ')}: counts ×${2 ** v.shoved.length}.`);
  return lines;
}

function tricksSoFar(v: View, who: Who): string[] {
  const lines = v.tricks.map(
    (t, i) =>
      `Trick ${i + 1}: ${played(t.leader, t.cards, who)}. Won by ${who(t.winner)}, ${t.points} points.`,
  );
  if (v.trick.length) lines.push(`Current trick: ${played(v.leader, v.trick, who)}. You are next.`);
  else if (v.phase === 'play') lines.push('You are on lead.');
  return lines;
}

/** Points and trumps, which a Null does not have. */
function count(k: Knowledge, who: Who): string[] {
  if (k.game === NULL) return [];
  const points =
    k.game === RAMSCH
      ? SEATS.map((s) => `${who(s)} ${k.points[s]}`).join(', ')
      : `declarer ${k.declarerPoints}, defenders ${k.defenderPoints}`;
  return [
    `Points in tricks: ${points}${k.skatPoints === null ? '' : `; skat ${k.skatPoints}`}.`,
    `Trumps not yet seen by you: ${list(k.trumpsOut) || 'none'}.`,
  ];
}

/** What the others can no longer hold. In a suit game the trump suit is counted under trumps, and in a Null there are none. */
function voids(v: View, k: Knowledge, who: Who): string[] {
  const kinds = LEADS.map((name, l) => ({ name, lead: l as Lead })).filter(
    ({ lead }) => !(k.game < GRAND && lead === k.game) && !(lead === TRUMP && k.game === NULL),
  );
  return SEATS.filter((s) => s !== v.seat).flatMap((s) => {
    const out = kinds.filter(({ lead }) => isVoid(k, s, lead)).map(({ name }) => name);
    return out.length ? [`${who(s)} has none left of: ${out.join(', ')}.`] : [];
  });
}

function simulation(advice: PlayAdvice, game: Game): string {
  const goal = game === RAMSCH ? 'somebody else pays' : 'your side wins';
  const chances = advice.options.map((o) => `${cardText(o.card)} ${pct(o.win)}`).join(', ');
  return `Simulation over ${advice.samples} possible layouts, chance that ${goal} after each card: ${chances}.`;
}

export function describePosition(
  v: View,
  advice?: PlayAdvice | null,
  names: readonly string[] = NAME,
): string {
  const who: Who = (s) => (s === v.seat ? 'You' : names[s]!);
  const game = v.contract?.game ?? GRAND;
  const lines = [
    `Seats: ${SEATS.map((s) => `${who(s)} = ${positionOf(s, v.dealer)}`).join(', ')}.`,
    ...auction(v, who),
    ...contractLines(v, who),
    ...ownCards(v, game, who),
  ];
  if (v.phase === 'play' || v.phase === 'done') {
    const k = knowledge(v);
    lines.push(...tricksSoFar(v, who), ...count(k, who), ...voids(v, k, who));
  }
  if (advice?.options.length) lines.push(simulation(advice, game));
  return lines.join('\n');
}

export const describeBidding = (v: View, advice: BidAdvice, names?: readonly string[]): string =>
  [
    describePosition(v, null, names),
    `Estimate: highest sensible bid ${advice.limit || 'none, pass'}. Outlook: ${advice.games
      .slice(0, 4)
      .map((g) => `${GAME_NAME[g.game]} ${pct(g.win)} (worth ${g.value})`)
      .join(', ')}.`,
  ].join('\n');

export const describeDeclaring = (v: View, advice: DeclareAdvice, names?: readonly string[]): string =>
  [
    describePosition(v, null, names),
    `Best declarations: ${advice.options
      .slice(0, 4)
      .map(
        (o) =>
          `${GAME_NAME[o.contract.game]}${o.contract.ouvert ? ' open' : ''}${o.discard ? ` putting away ${o.discard.map((c) => cardText(c)).join(' ')}` : ' hand'}: ${pct(o.win)}, ${gameValue(v.hand, o.contract).spoken}`,
      )
      .join('; ')}.`,
  ].join('\n');
