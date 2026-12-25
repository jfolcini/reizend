/**
 * What the table expects. When the numbers are close, a player should play the card everybody would play, because
 * the partner reads it that way. `convention` gives every card a small bonus or malus in percentage points of win
 * chance. The habits are those of docs/knowledge.md, sections 5 to 8; the sizes are our own judgement: large enough
 * to decide between near-equals, too small to outvote a real difference.
 */
import {
  type Card,
  isFull,
  isJack,
  isTrump,
  isVoid,
  type Knowledge,
  leadOf,
  NULL,
  nextSeat,
  nullRank,
  pointsOf,
  R9,
  R10,
  RA,
  RQ,
  rankOf,
  type Seat,
  type Suit,
  strength,
  suitOf,
  TRUMP,
  type View,
  winningIndex,
} from '../engine/index.ts';

/** Nobody else can still hold a higher card of the same suit. */
export const isBoss = (c: Card, k: Knowledge): boolean =>
  !k.unseen.some((x) => leadOf(x, k.game) === leadOf(c, k.game) && strength(x, k.game) > strength(c, k.game));

const lengthOf = (v: View, k: Knowledge, c: Card): number =>
  v.hand.filter((x) => leadOf(x, k.game) === leadOf(c, k.game)).length;

/** Suits the partner has led, and whether the declarer had none of them left. */
function partnerSuits(v: View, k: Knowledge): Map<number, boolean> {
  const out = new Map<number, boolean>();
  for (const t of v.tricks) {
    if (t.leader === v.seat || t.leader === v.declarer) continue;
    const lead = leadOf(t.cards[0]!, k.game);
    if (lead !== TRUMP) out.set(lead, isVoid(k, v.declarer!, lead));
  }
  return out;
}

const bothFullsGone = (v: View, k: Knowledge, suit: Suit): boolean =>
  ![RA, R10].some((r) => k.unseen.includes(suit * 8 + r) || v.hand.includes(suit * 8 + r));

/** Preference for a card in percentage points; 0 is neutral. Only differences between cards matter. */
export function convention(v: View, k: Knowledge, c: Card): number {
  if (v.declarer === null) return 0;
  const mine = v.seat === v.declarer;
  if (k.game === NULL) return mine ? nullDeclarer(v, c) : nullDefender(v, k, c);
  if (v.trick.length === 0) return mine ? declarerLead(v, k, c) : defenderLead(v, k, c);
  return mine ? declarerFollow(v, k, c) : defenderFollow(v, k, c);
}

function defenderLead(v: View, k: Knowledge, c: Card): number {
  const { game } = k;
  // Trump leads do the declarer's work.
  if (isTrump(c, game)) return -5 - 0.1 * pointsOf(c);
  const suit = suitOf(c);
  const length = lengthOf(v, k, c);
  const rank = rankOf(c);
  const boss = isBoss(c, k);
  const declarerNext = nextSeat(v.seat) === v.declarer;
  let score = 0;
  if (game === 4) {
    // Against a Grand: aces, then what they have set up. Without an ace the strongest suit, to find the partner's.
    // With open cards another lead looks about 8 points better, because one would know where the partner is strong.
    // At the table nobody does, and there the ace is as good as anything (data/lab/sayings.json). So make up for it.
    if (boss && isFull(c)) return 8 + 0.4 * length - (rank === R10 ? 1.5 : 0);
    score += 0.5 * length;
  } else {
    // Short to the friend, long to the foe.
    score += declarerNext ? 0.8 * (Math.min(length, 5) - 2) : 0.8 * (3 - length);
  }
  if (rank === R10 && !boss) score -= 3;
  // Holding both, lead the ace: the ten alone would tell the partner that the ace is still out.
  if (rank === R10 && v.hand.includes(c + 1)) score -= 1.5;
  if (rank === RQ && declarerNext) score -= 1;
  if (rank === R9) score -= 0.3;
  // Leading the small card of ten-small bares the ten.
  if (length === 2 && rank < RQ && v.hand.includes(suit * 8 + R10) && !isBoss(suit * 8 + R10, k)) score -= 2;
  const partner = partnerSuits(v, k);
  if (partner.has(suit)) score += partner.get(suit) ? -0.5 : 1.5;
  if (bothFullsGone(v, k, suit) && !isVoid(k, v.declarer!, suit)) score -= 1.5;
  return score;
}

function defenderFollow(v: View, k: Knowledge, c: Card): number {
  const { game } = k;
  const pts = pointsOf(c);
  const winner = ((v.leader + winningIndex(v.trick, game)) % 3) as Seat;
  const takes = winningIndex([...v.trick, c], game) === v.trick.length;
  const declarerDone = !k.playersAfter.includes(v.declarer!);
  const trump = isTrump(c, game);

  if (winner !== v.declarer && declarerDone) return onOurTrick(v, k, c, takes);
  if (winner !== v.declarer) {
    // Partner leads, declarer plays last: no need to trump a card that may hold by itself.
    return takes && trump && leadOf(v.trick[0]!, game) !== TRUMP && isBoss(v.trick[0]!, k) ? -3 : 0;
  }
  if (takes) {
    if (declarerDone && k.playersAfter.length === 0) return 1 + (trump && !isJack(c) ? 0.15 * pts : 0);
    // Second hand high: take it, and the partner can add points.
    return 1.5;
  }
  return onHisTrick(v, k, c);
}

/** The trick belongs to the partner and the declarer has played. Put points on it and leave it alone otherwise. */
function onOurTrick(v: View, k: Knowledge, c: Card, takes: boolean): number {
  const trump = isTrump(c, k.game);
  const plainLed = leadOf(v.trick[0]!, k.game) !== TRUMP;
  let score = 0.3 * pointsOf(c);
  if (takes && trump && plainLed) score -= 5;
  else if (takes && !isFull(c)) score -= 1;
  if (isJack(c) && plainLed) score -= 3;
  if (trump) return score;
  if (rankOf(c) === RA && !v.hand.includes(c - 1) && k.unseen.includes(c - 1)) score -= 1.5;
  if (rankOf(c) === R10 && k.unseen.includes(c + 1)) score += 1;
  return score;
}

/** The trick is his. If the partner cannot take it either, the smallest card with no points; clear short suits first. */
function onHisTrick(v: View, k: Knowledge, c: Card): number {
  const partnerCan = k.playersAfter.length > 0;
  const score = -(partnerCan ? 0.12 : 0.3) * pointsOf(c);
  if (leadOf(c, k.game) === leadOf(v.trick[0]!, k.game)) return score;
  if (isTrump(c, k.game)) return score - 2;
  const length = lengthOf(v, k, c);
  const ten = suitOf(c) * 8 + R10;
  const baresTen = length === 2 && c !== ten && v.hand.includes(ten) && !isBoss(ten, k);
  return score - 0.4 * (length - 1) - (baresTen ? 1.5 : 0) - (isBoss(c, k) && isFull(c) ? 2 : 0);
}

/**
 * The declarer has no partner to understand him, so habit counts for little here; more of it was tried and cost him a point and a half
 * per game (docs/ai.md). A mild preference for drawing trumps stays, because the lab finds the saying true (data/lab/sayings.json)
 * and it is what the table expects; it neither helps nor hurts the player measurably.
 */
const TRUMP_FIRST = 1;

function declarerLead(v: View, k: Knowledge, c: Card): number {
  const { game } = k;
  const boss = isBoss(c, k);
  if (isTrump(c, game)) {
    if (k.trumpsOut.length === 0) return -0.5;
    // Trump is the soul of the game, as long as there is enough of it. Not the ace or ten into a missing jack.
    if (!boss && isFull(c)) return -1.5;
    return game !== 4 && v.hand.filter((x) => isTrump(x, game)).length >= 5 ? TRUMP_FIRST : 0;
  }
  return boss && isFull(c) ? 0.3 : 0;
}

function declarerFollow(v: View, k: Knowledge, c: Card): number {
  const { game } = k;
  const takes = winningIndex([...v.trick, c], game) === v.trick.length;
  // Do not waste a jack where a smaller trump does it, nor a trump on a trick that is lost anyway.
  if (takes) return v.trick.length === 2 && isJack(c) ? -0.3 - 0.1 * suitOf(c) : 0;
  return isTrump(c, game) && leadOf(v.trick[0]!, game) !== TRUMP ? -0.5 : 0;
}

function nullDefender(v: View, k: Knowledge, c: Card): number {
  const suit = suitOf(c);
  const length = lengthOf(v, k, c);
  if (v.trick.length === 0) {
    // The hole is where we are short: a singleton at once, else the smallest card of the shortest suit.
    let score = 1.2 * (4 - length) - 0.3 * nullRank(c);
    if (length > 1 && v.hand.includes(suit * 8)) score -= 1;
    const partner = partnerSuits(v, k);
    if (partner.has(suit)) score += partner.get(suit) ? -2 : 2;
    return score;
  }
  const declarerPlayed = !k.playersAfter.includes(v.declarer!);
  if (leadOf(c, NULL) !== leadOf(v.trick[0]!, NULL)) {
    // Throw away the highest card of a suit the partner may attack, best a short one.
    return 0.3 * nullRank(c) - 0.5 * (length - 1);
  }
  return declarerPlayed ? 0.2 * nullRank(c) : -0.1 * nullRank(c);
}

function nullDeclarer(v: View, c: Card): number {
  if (v.trick.length === 0) return -0.3 * nullRank(c);
  return 0.3 * nullRank(c);
}
