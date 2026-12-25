/** What the simulated Ramsch deals add up to, for each of the choices that are being compared. */
import type { Seat } from '../engine/index.ts';
import * as T from './ramschTable.ts';

/** Sums by index of the choice. Divide by `share`. */
export class RamschSum {
  /** Own score minus the average of the two others. */
  readonly value: Float64Array;
  /** Own score alone. */
  readonly own: Float64Array;
  readonly pays: Float64Array;
  readonly points: Float64Array;
  /** Does not pay whatever the others do, and pays whatever anybody does. Only filled in for the last few cards. */
  readonly safe: Float64Array;
  readonly lost: Float64Array;
  share = 0;

  constructor(choices: number) {
    const zeros = (): Float64Array => new Float64Array(choices);
    this.value = zeros();
    this.own = zeros();
    this.pays = zeros();
    this.points = zeros();
    this.safe = zeros();
    this.lost = zeros();
  }

  /** Books a finished deal, which must still lie on the table of ramschTable.ts. */
  add(i: number, sheet: number, seat: Seat, share: number): void {
    const own = T.scoreOf(sheet, seat);
    // `relative` is twice the difference to the average of the others.
    this.value[i]! += (share * T.relative(sheet, seat)) / 2;
    this.own[i]! += share * own;
    if (own < 0) this.pays[i]! += share;
    this.points[i]! += share * T.points[seat]!;
  }
}
