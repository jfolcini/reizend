/** Where the deal stands, as somebody at the table would know it: points of both sides, trumps out, aces and tens. */
import { knowledge, sumPoints, type View } from '../../../engine/index.ts';
import { Count } from '../../../ui/both.tsx';
import { glossed } from '../../../ui/gloss.tsx';
import { Fulls } from '../../seen.tsx';
import { GameChip } from '../parts.tsx';

export function SoFar({ view }: { view: View }) {
  const k = knowledge(view);
  const pot = sumPoints(view.trick);
  return glossed(
    <div class="d-sofar num">
      <p class="d-info">
        <GameChip game={k.game} />
        <span>
          Trick {view.tricks.length + 1}
          {view.trick.length > 0 && `, ${pot === 0 ? 'nothing' : pot} in it`}
        </span>
      </p>
      <p class="d-counts">
        <Count of="You two" n={k.defenderPoints} side />
        <Count of="Declarer" n={k.declarerPoints} side />
        <Count of="Trumps out" n={k.trumpsOut.length} side />
      </p>
      <p class="d-fulls">
        <Fulls v={view} />
        <span>
          white: still out
          <br />
          framed: yours, faded: gone
        </span>
      </p>
    </div>,
  );
}
