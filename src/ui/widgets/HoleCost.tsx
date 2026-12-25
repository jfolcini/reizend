/** Null: how often a hand with exactly one hole goes down when somebody else leads. */
import { parseCards } from '../../engine/index.ts';
import { Ranks } from '../cards.tsx';
import { glossed } from '../gloss.tsx';

export interface HoleRow {
  label: string;
  /** The ten cards that were tested; the skat was ♠K ♥A. */
  cards: string;
  /** Losses per 100 deals with players who do not see the cards. */
  played: number;
  /** Losses per 100 deals if everybody saw everything. */
  open: number;
}

/**
 * Method: sampling players on all three seats (lab/lesson-grand.sh, 12 layouts per decision), 4,000 random deals per row,
 * half from middlehand and half from rearhand; standard error at most 1. `open` is the open-card solver on 4,000 deals.
 */
export const HOLE_ROWS: readonly HoleRow[] = [
  { label: 'lone 8', cards: 'S8 HJ H9 H7 C10 C8 C7 DJ D8 D7', played: 7, open: 28 },
  { label: '7 10', cards: 'S10 S7 HJ H9 H7 C10 C8 C7 D8 D7', played: 28, open: 47 },
  { label: '7 J', cards: 'SJ S7 HJ H9 H7 C10 C8 C7 D8 D7', played: 48, open: 77 },
  { label: 'lone 9', cards: 'S9 HJ H9 H7 C10 C8 C7 DJ D8 D7', played: 52, open: 69 },
  { label: 'lone 10', cards: 'S10 HJ H9 H7 C10 C8 C7 DJ D8 D7', played: 75, open: 88 },
];
export const HOLE_SKAT = 'SK HA';
export const holeCards = (r: HoleRow): number[] => parseCards(r.cards);

export const HoleCost = () =>
  glossed(
    <figure>
      <ul class="bars" aria-label="Lost Null games out of 100 by kind of hole">
        {HOLE_ROWS.map((r) => (
          <li key={r.label}>
            <span>
              <Ranks>{r.label}</Ranks>
            </span>
            <span class="track">
              <span class="fill" style={{ width: `${r.played * 0.86}%` }} />
              <span class="val num">{r.played}</span>
            </span>
          </li>
        ))}
      </ul>
      <figcaption style={{ marginTop: '12px' }}>
        Lost games out of 100 when the other cards are watertight and somebody else leads. Simulation: 4,000
        deals per row, three computer players who do not see each other’s cards. The error is about one.
      </figcaption>
    </figure>,
  );
