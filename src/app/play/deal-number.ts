/**
 * The number under which a deal can be played again, by the same learner or by a friend: the cards, and in the last digit
 * the seat. 1 is forehand, 2 middlehand, 3 rearhand.
 */
import { forehand, middlehand, type Position, positionOf, type Seat } from '../../engine/index.ts';

const SEATS: readonly Position[] = ['forehand', 'middlehand', 'rearhand'];
const ALL: readonly Seat[] = [0, 1, 2];

export const dealNumber = (seed: number, dealer: Seat): string =>
  `${seed}${SEATS.indexOf(positionOf(0, dealer)) + 1}`;

export interface NumberedDeal {
  seed: number;
  dealer: Seat;
}

/** What a learner has typed. Null if it is not the number of a deal. */
export function readDealNumber(text: string): NumberedDeal | null {
  const [, cards, seat] = /^\s*0*([1-9]\d{0,8})([123])\s*$/.exec(text) ?? [];
  if (!cards || !seat) return null;
  const position = SEATS[Number(seat) - 1];
  const dealer = ALL.find(
    (d) => (position === 'forehand' ? forehand(d) : position === 'middlehand' ? middlehand(d) : d) === 0,
  );
  return dealer === undefined ? null : { seed: Number(cards), dealer };
}
