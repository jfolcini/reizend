/**
 * One or two sentences before the first card: who plays what, and what that means for you. Whoever has skipped the
 * auction learns it here, and has perhaps never seen a Grand or a Null. Tiny markup of ui/rich.tsx, two lines on a phone.
 */
import {
  cardText,
  GAME_NAME,
  type GameState,
  GRAND,
  NULL,
  nextSeat,
  refusedAtOnce,
  type Seat,
  SUIT_SYMBOL,
  sortHand,
  viewOf,
  whyNotKontra,
} from '../../engine/index.ts';
import { nameOf, PEOPLE, type Regular, verb } from './people.ts';

/** Before a Schieberamsch, while the skat goes round. */
export function pushText(g: GameState): string {
  const seat = g.ramsch?.turn ?? null;
  if (seat === null) return '';
  if (seat !== 0) return `Everybody has passed: *Ramsch*. ${nameOf(seat)} has the skat now.`;
  const next = seat === g.dealer ? 'put two cards back' : `hand two cards on to ${nameOf(nextSeat(seat))}`;
  return `Everybody has passed: *Ramsch*. Look at the skat and ${next}, or hand it on unseen and double the deal?`;
}

/** A defender may say Kontra until his first card, and nobody asks him: so he has to know it, and why he may not. */
function doublingText(g: GameState): string {
  if (g.declarer === 0 || g.rules.kontra === 'off' || g.hands[0].length < 10) return '';
  if (whyNotKontra(viewOf(g, 0)) === null) return ' *Kontra* only before your first card.';
  return g.rules.kontra === 'bidders' && refusedAtOnce(g.bidding, 0, g.dealer) === 18
    ? ' You passed at 18, so no *Kontra* for you.'
    : '';
}

/** Who has doubled, and what the answer was. Null as long as nobody has. */
function doubledText(g: GameState): string | null {
  const { kontra, declarer } = g;
  if (!kontra || declarer === null) return null;
  if (kontra.re)
    return `${verb(declarer, 'have answered', 'answers')} with *Re*: the game counts four times.`;
  const said = `${verb(kontra.by, 'have said', 'has said')} *Kontra*: the game counts double.`;
  // The declarer has played on since, so no Re will come.
  return declarer !== 0 && g.hands[declarer].length < kontra.left
    ? `${said} No *Re* from ${nameOf(declarer)}.`
    : said;
}

/** Somebody has doubled the learner's game. */
export const kontraText = (by: Seat): string =>
  `${nameOf(by)} says *Kontra*: the game counts double. Answer *Re* only if you still expect to win two times out of three.`;

export function openingText(g: GameState): string {
  const c = g.contract;
  if (g.ramsch) {
    const n = 2 ** g.ramsch.shoved.length;
    return `Everybody has passed: *Ramsch*. Only the jacks are trumps, and the most points lose${
      n > 1 ? `, **${n}** times over` : ''
    }.`;
  }
  if (!c || g.declarer === null) return '';
  const doubled = doubledText(g);
  if (doubled) return doubled;
  const { game } = c;
  const what = game < 4 ? `${SUIT_SYMBOL[game]} ${GAME_NAME[game]}` : game === GRAND ? 'Grand' : 'Null';
  const how = c.ouvert ? ' with open cards' : c.hand ? ' with the skat closed' : '';
  const order = 'No trumps, and the ten ranks under the jack.';
  const jacks = game === GRAND ? ' Only the jacks are trumps.' : '';
  if (g.declarer === 0) {
    if (game === NULL) return `You play **${what}**${how} and win if you take no trick. ${order}`;
    const goal = c.schwarzAnnounced
      ? 'have to take every trick'
      : `need ${c.schneiderAnnounced ? 90 : 61} points`;
    const put = g.pickedUp
      ? ` ${sortHand(g.skat, game)
          .map((x) => cardText(x))
          .join(' ')} ${jacks ? 'are put away.' : 'are put away and count for you.'}`
      : '';
    return `You play **${what}** alone${how} and ${goal}.${jacks}${put}`;
  }
  const d = PEOPLE[g.declarer as Regular];
  const kontra = doublingText(g);
  if (game === NULL)
    return `${d.name} plays **${what}**${how} and must not take a single trick. ${order}${kontra}`;
  return `${d.name} plays **${what}** alone${how}.${jacks} You and ${PEOPLE[g.declarer === 1 ? 2 : 1].name} try to stop ${d.object}.${kontra}`;
}
