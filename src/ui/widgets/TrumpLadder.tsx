/** Pick a trump suit and watch the eleven trumps line up; the other suits stay below. */
import { useState } from 'preact/hooks';
import { type Game, GRAND, SUIT_NAME, SUITS, trumpOrder } from '../../engine/index.ts';
import { Hand, SuitIcon } from '../cards.tsx';

export function TrumpLadder({ start = 0 as Game, grand = false }: { start?: Game; grand?: boolean }) {
  const [game, setGame] = useState<Game>(start);
  const trumps = trumpOrder(game);
  return (
    <div class="table">
      <fieldset class="seg" aria-label="Trump suit">
        {[...SUITS].reverse().map((s) => (
          <button type="button" key={s} aria-pressed={game === s} onClick={() => setGame(s)}>
            <SuitIcon suit={s} plain /> {SUIT_NAME[s]}
          </button>
        ))}
        {grand && (
          <button type="button" aria-pressed={game === GRAND} onClick={() => setGame(GRAND)}>
            Grand
          </button>
        )}
      </fieldset>
      <p class="cap" style={{ margin: '18px 0 8px' }}>
        {game === GRAND ? 'Four trumps, highest first' : 'Eleven trumps, highest first'}
      </p>
      <Hand cards={trumps} size="clamp(58px, 17vw, 84px)" align="left" />
      <p class="cap" style={{ margin: '18px 0 8px' }}>
        {game === GRAND ? 'Four side suits, seven cards each' : 'Three side suits, seven cards each'}
      </p>
      <div class="sides">
        {[...SUITS]
          .reverse()
          .filter((s) => s !== game)
          .map((s) => (
            <Hand key={s} cards={[6, 5, 4, 3, 2, 1, 0].map((r) => s * 8 + r)} size={46} align="left" />
          ))}
      </div>
    </div>
  );
}
