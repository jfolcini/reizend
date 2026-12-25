/** Pick up the skat or play a hand game? Decide, then compare what both are worth on average. */
import { useState } from 'preact/hooks';
import { contract, gameValue, parseCards, SUIT_NAME, type Suit, sortHand } from '../../engine/index.ts';
import { Both, Label, Nth } from '../both.tsx';
import { Hand } from '../cards.tsx';
import { useFocusOn } from '../focus.ts';
import { Scope } from '../gloss.tsx';
import { rich } from '../rich.tsx';

export interface LookHand {
  cards: string;
  game: Suit;
  /** Share of games won after picking up, and as a hand game (played out by the lab's three players). */
  pickup: number;
  hand: number;
  why: string;
}

/** Average score per game: a win brings the value, a loss costs it twice. */
export const average = (value: number, win: number): number => value * (3 * win - 2);

const signed = (n: number): string => `${n < 0 ? '−' : '+'}${Math.abs(n).toFixed(0)}`;

export function LookOrLeave({ hands }: { hands: readonly LookHand[] }) {
  const [i, setI] = useState(0);
  const [said, setSaid] = useState<'pickup' | 'hand' | null>(null);
  const h = hands[i]!;
  const cards = parseCards(h.cards);
  const rows = (['pickup', 'hand'] as const).map((id) => {
    const value = gameValue(cards, contract(h.game, { hand: id === 'hand' })).value;
    return { id, value, win: h[id], average: average(value, h[id]) };
  });
  const best = rows[0]!.average >= rows[1]!.average ? 'pickup' : 'hand';
  const head = useFocusOn<HTMLParagraphElement>(i, true, true);
  return (
    <Scope class="quiz look" page={i}>
      <p class="count num">
        <Nth what="Hand" n={i + 1} of={hands.length} side />
      </p>
      <p class="q" ref={head} tabIndex={-1}>
        You play {SUIT_NAME[h.game]}. Do you look at the skat?
      </p>
      <div class="cards">
        <Hand cards={sortHand(cards, h.game)} size={66} align="left" />
      </div>
      <div class="judge-say look-say">
        <button
          type="button"
          class={`btn${said === 'pickup' ? ' primary' : ''}`}
          aria-pressed={said === 'pickup'}
          onClick={() => setSaid('pickup')}
        >
          <Both en="Pick it up" de="Aufnehmen" />
        </button>
        <button
          type="button"
          class={`btn${said === 'hand' ? ' primary' : ''}`}
          aria-pressed={said === 'hand'}
          onClick={() => setSaid('hand')}
        >
          <Both en="Leave it" de="Hand spielen" />
        </button>
      </div>
      <div aria-live="polite">
        {said !== null && (
          <>
            <p class="fb">
              <b class={said === best ? '' : 'no'}>
                <Label en={said === best ? 'Yes.' : 'Think again.'} side />
              </b>{' '}
              {rich(h.why)}
            </p>
            <table class="facts num">
              <thead>
                <tr>
                  <th aria-label="Way to play" />
                  <th class="r">
                    <Both en="Worth" de="Wert" />
                  </th>
                  <th class="r">
                    <Both en="Wins of 100" de="gewonnen von 100" />
                  </th>
                  <th class="r">
                    <Both en="Average" de="Schnitt" />
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id} class={r.id === best ? 'pick' : ''}>
                    <td>
                      {r.id === 'pickup' ? (
                        <Both en="Picked up" de="Aufgenommen" side />
                      ) : (
                        <Both en="Hand game" de="Handspiel" side />
                      )}
                    </td>
                    <td class="r">{r.value}</td>
                    <td class="r">{Math.round(100 * r.win)}</td>
                    <td class="r">{signed(r.average)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <button
              type="button"
              class="btn next"
              onClick={() => {
                setI((i + 1) % hands.length);
                setSaid(null);
              }}
            >
              <Label en={i + 1 < hands.length ? 'Next hand' : 'From the start'} />
            </button>
          </>
        )}
      </div>
    </Scope>
  );
}
