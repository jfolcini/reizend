import type { GameState } from '../../engine/index.ts';

export interface PlayScreenProps {
  /** Start from this position (a puzzle played out) instead of a fresh deal. Seat 0 is the learner. */
  from?: GameState;
  /** Called when the learner leaves the table. */
  onLeave?: () => void;
}

export function PlayScreen(_: PlayScreenProps) {
  return <p>The table is being set.</p>;
}
