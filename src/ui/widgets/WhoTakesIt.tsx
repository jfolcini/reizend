/** Endless "who takes the trick?" – the first skill anybody needs. */
import { useState } from 'preact/hooks';
import {
  type Card,
  DECK,
  isJack,
  isTrump,
  leadOf,
  rng,
  SUIT_NAME,
  winningIndex,
} from '../../engine/index.ts';
import { type Game, GRAND } from '../../engine/rules.ts';
import { PlayingCard, SuitIcon } from '../cards.tsx';
import { useFocusOn } from '../focus.ts';
import { rich } from '../rich.tsx';
import { whyWins } from './explain.ts';

export interface TrickQuestion {
  game: Game;
  cards: [Card, Card, Card];
}

/** Picks tricks worth asking about: jacks, ruffs, tens over kings and useless off-suit aces. */
export function trickQuestion(seed: number): TrickQuestion {
  const random = rng(seed * 7919 + 13);
  const pick = <X,>(a: readonly X[]): X => a[Math.floor(random() * a.length)]!;
  for (;;) {
    const game: Game = random() < 0.12 ? GRAND : (Math.floor(random() * 4) as Game);
    const cards = [pick(DECK), pick(DECK), pick(DECK)] as [Card, Card, Card];
    if (new Set(cards).size < 3) continue;
    const trumps = cards.filter((c) => isTrump(c, game)).length;
    const offLead = cards.filter((c) => leadOf(c, game) !== leadOf(cards[0], game)).length;
    const kind = random();
    if (kind < 0.35 && !(trumps === 1 && !isTrump(cards[0], game))) continue;
    if (kind >= 0.35 && kind < 0.6 && !cards.some(isJack)) continue;
    if (kind >= 0.6 && kind < 0.8 && !(trumps === 0 && offLead <= 1)) continue;
    if (offLead === 2 && trumps === 0) continue;
    return { game, cards };
  }
}

const SEATS = ['leads', 'second', 'last'];

export function WhoTakesIt({ first = 1, onAnswer }: { first?: number; onAnswer?: (right: boolean) => void }) {
  const [seed, setSeed] = useState(first);
  const [picked, setPicked] = useState<number | null>(null);
  const [streak, setStreak] = useState(0);
  const { game, cards } = trickQuestion(seed);
  const w = winningIndex(cards, game);
  const right = picked === w;
  const head = useFocusOn<HTMLParagraphElement>(seed, true, true);
  return (
    <div class="table who">
      <p class="whohead" ref={head} tabIndex={-1}>
        <span>
          Trump:{' '}
          {game === GRAND ? (
            <strong>only the jacks</strong>
          ) : (
            <strong class="chip on-card">
              <SuitIcon suit={game as 0 | 1 | 2 | 3} /> {SUIT_NAME[game]}
            </strong>
          )}
        </span>
        {streak > 1 && <span class="num">{streak} in a row</span>}
      </p>
      <div class="trick" style={{ '--cw': 'clamp(78px, 24vw, 104px)' }}>
        {cards.map((c, i) => (
          <figure key={c}>
            <PlayingCard
              c={c}
              onClick={() => {
                if (picked !== null) return;
                setPicked(i);
                setStreak(i === w ? streak + 1 : 0);
                onAnswer?.(i === w);
              }}
              win={picked !== null && i === w}
              dim={picked !== null && i !== w}
            />
            <figcaption>{SEATS[i]}</figcaption>
          </figure>
        ))}
      </div>
      <div class="whofoot" aria-live="polite">
        {picked === null ? (
          <p>
            Tap the card that takes the trick.
            <span class="whohint">
              {game === GRAND
                ? 'This is a Grand: the four jacks are the only trumps. Without a jack, the highest card of the suit led wins.'
                : 'Any trump beats any other suit. Without a trump, the highest card of the suit led wins.'}
            </span>
          </p>
        ) : (
          <>
            <p>
              <strong>{right ? 'Right.' : 'No.'}</strong> {rich(whyWins(cards, game))}
            </p>
            <button
              type="button"
              class="btn primary"
              onClick={() => {
                setSeed(seed + 1);
                setPicked(null);
              }}
            >
              Next trick
            </button>
          </>
        )}
      </div>
    </div>
  );
}
