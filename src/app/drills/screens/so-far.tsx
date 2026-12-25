/** Where the deal stands, as somebody at the table would know it: points of both sides, trumps out, aces and tens. */
import { knowledge, sumPoints, type View } from '../../../engine/index.ts';
import { Fulls } from '../../seen.tsx';
import { GameChip } from '../parts.tsx';

export function SoFar({ view }: { view: View }) {
  const k = knowledge(view);
  const pot = sumPoints(view.trick);
  return (
    <div class="d-sofar num">
      <p class="d-info">
        <GameChip game={k.game} />
        <span>
          Trick {view.tricks.length + 1}
          {view.trick.length > 0 && `, ${pot === 0 ? 'nothing' : pot} in it`}
        </span>
      </p>
      <p>
        You two <b>{k.defenderPoints}</b>, declarer <b>{k.declarerPoints}</b>, trumps out{' '}
        <b>{k.trumpsOut.length}</b>
      </p>
      <p class="d-fulls">
        <Fulls v={view} />
        <span>
          white: still out
          <br />
          framed: yours, faded: gone
        </span>
      </p>
    </div>
  );
}
