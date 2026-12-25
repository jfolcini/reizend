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
  SUIT_SYMBOL,
  sortHand,
} from '../../engine/index.ts';
import { PEOPLE, type Regular } from './people.ts';

export function openingText(g: GameState): string {
  const c = g.contract;
  if (!c || g.declarer === null) return '';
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
  if (game === NULL) return `${d.name} plays **${what}**${how} and must not take a single trick. ${order}`;
  return `${d.name} plays **${what}** alone${how}.${jacks} You and ${PEOPLE[g.declarer === 1 ? 2 : 1].name} try to stop ${d.object}.`;
}
