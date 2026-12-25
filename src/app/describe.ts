/** Puts a position into plain words, using only what the player at that seat may know. */
import type { BidAdvice, DeclareAdvice, PlayAdvice } from '../ai/types.ts';
import {
  cardText,
  GAME_NAME,
  GAME_NAME_DE,
  GRAND,
  gameValue,
  isVoid,
  knowledge,
  NULL,
  positionOf,
  RAMSCH,
  type Seat,
  sortHand,
  TRUMP,
  type View,
} from '../engine/index.ts';

const NAME = ['You', 'Left player', 'Right player'];
const LEADS = ['diamonds', 'hearts', 'spades', 'clubs', 'trumps'];
const pct = (x: number): string => `${Math.round(x * 100)}%`;

export function describePosition(
  v: View,
  advice?: PlayAdvice | null,
  names: readonly string[] = NAME,
): string {
  const who = (s: Seat): string => (s === v.seat ? 'You' : names[s]!);
  const lines: string[] = [];
  const seats = ([0, 1, 2] as Seat[]).map((s) => `${who(s)} = ${positionOf(s, v.dealer)}`).join(', ');
  lines.push(`Seats: ${seats}.`);
  const said = v.bidding.history.map(
    (e) =>
      `${who(e.seat)}: ${e.kind === 'pass' ? 'pass' : e.kind === 'hold' ? `yes to ${e.value}` : e.value}`,
  );
  if (said.length) lines.push(`Auction: ${said.join('; ')}.`);
  if (v.contract && v.declarer !== null) {
    const c = v.contract;
    const extras = [
      c.hand && 'hand',
      c.schneiderAnnounced && 'Schneider announced',
      c.schwarzAnnounced && 'Schwarz announced',
      c.ouvert && 'open',
    ]
      .filter(Boolean)
      .join(', ');
    lines.push(
      `Game: ${GAME_NAME[c.game]} (${GAME_NAME_DE[c.game]})${extras ? `, ${extras}` : ''}, declarer ${who(v.declarer)}, bid ${v.bid}.`,
    );
  }
  const game = v.contract?.game ?? 4;
  if (v.kontra)
    lines.push(
      `Kontra by ${who(v.kontra.by)}${v.kontra.re ? ', answered with Re' : ''}: the game counts ${v.kontra.re ? 'four times' : 'double'}.`,
    );
  if (game === RAMSCH)
    lines.push(
      'Game: Ramsch, a house rule. Everybody passed, so everybody plays alone; only jacks are trumps; whoever ends with the most card points pays them; the skat goes to the last trick.',
    );
  for (const seat of v.shoved) lines.push(`${who(seat)} handed the skat on unseen, which doubles the deal.`);
  if (v.passed) lines.push(`You handed on ${v.passed.map((c) => cardText(c)).join(' ')}.`);
  lines.push(
    `Your hand: ${sortHand(v.hand, game)
      .map((c) => cardText(c))
      .join(' ')}.`,
  );
  if (v.skat) lines.push(`You put away: ${v.skat.map((c) => cardText(c)).join(' ')}.`);
  else if (v.passed) lines.push(`You handed on: ${v.passed.map((c) => cardText(c)).join(' ')}.`);
  if (v.shoved.length)
    lines.push(`Handed on unseen by ${v.shoved.map(who).join(' and ')}: counts ×${2 ** v.shoved.length}.`);
  if (v.phase === 'play' || v.phase === 'done') {
    v.tricks.forEach((t, i) => {
      const cards = t.cards.map((c, k) => `${who(((t.leader + k) % 3) as Seat)} ${cardText(c)}`).join(', ');
      lines.push(`Trick ${i + 1}: ${cards}. Won by ${who(t.winner)}, ${t.points} points.`);
    });
    if (v.trick.length)
      lines.push(
        `Current trick: ${v.trick.map((c, k) => `${who(((v.leader + k) % 3) as Seat)} ${cardText(c)}`).join(', ')}. You are next.`,
      );
    else if (v.phase === 'play') lines.push('You are on lead.');
    const k = knowledge(v);
    if (game !== NULL) {
      const points =
        game === RAMSCH
          ? ([0, 1, 2] as Seat[]).map((s) => `${who(s)} ${k.points[s]}`).join(', ')
          : `declarer ${k.declarerPoints}, defenders ${k.defenderPoints}`;
      lines.push(`Points in tricks: ${points}${k.skatPoints === null ? '' : `; skat ${k.skatPoints}`}.`);
      lines.push(`Trumps not yet seen by you: ${k.trumpsOut.map((c) => cardText(c)).join(' ') || 'none'}.`);
    }
    for (const s of [0, 1, 2] as Seat[]) {
      if (s === v.seat) continue;
      // In a suit game the trump suit is counted under trumps, and in Null there are none.
      const out = LEADS.filter(
        (_, l) =>
          isVoid(k, s, l as 0 | 1 | 2 | 3 | 4) &&
          !(game < GRAND && l === game) &&
          !(l === TRUMP && game === NULL),
      );
      if (out.length) lines.push(`${who(s)} has none left of: ${out.join(', ')}.`);
    }
  }
  if (advice?.options.length)
    lines.push(
      `Simulation over ${advice.samples} possible layouts, chance that ${game === RAMSCH ? 'somebody else pays' : 'your side wins'} after each card: ${advice.options
        .map((o) => `${cardText(o.card)} ${pct(o.win)}`)
        .join(', ')}.`,
    );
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
