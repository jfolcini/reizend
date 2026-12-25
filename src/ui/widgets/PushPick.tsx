/** Schieberamsch: twelve cards and four pairs to hand on. What each of them leads to was played out. */
import { useMemo, useState } from 'preact/hooks';
import data from '../../../data/lab/ramsch-hands.json' with { type: 'json' };
import { cardText, parseCards, RAMSCH, sortHand } from '../../engine/index.ts';
import { Label, Nth } from '../both.tsx';
import { Hand } from '../cards.tsx';
import { useFocusOn } from '../focus.ts';
import { Scope } from '../gloss.tsx';
import { rich } from '../rich.tsx';
import { per100 } from './RamschOdds.tsx';

export interface PushChoice {
  pair: string;
  /** How often you pay in the end, out of 100. */
  pays: number;
}
export const PUSHES: readonly { cards: string; deals: number; choices: readonly PushChoice[] }[] =
  data.pairs.map((h) => ({
    cards: h.cards,
    deals: h.deals,
    choices: h.choices.map((c) => ({ pair: c.pair, pays: per100(c.pays) })),
  }));

/** So close to the best that nobody could tell the difference; the error of each number is about four. */
export const CLOSE = 5;
export const bestPush = (choices: readonly PushChoice[]): number => Math.min(...choices.map((c) => c.pays));
const both = (pair: string): string =>
  sortHand(parseCards(pair), RAMSCH)
    .map((c) => cardText(c))
    .join(' ');

/** `why` is said after the choice, whatever it was: one text per hand. */
export function PushPick({ why }: { why: readonly string[] }) {
  const [k, setK] = useState(0);
  const [said, setSaid] = useState<string | null>(null);
  const h = PUSHES[k]!;
  const cards = useMemo(() => sortHand(parseCards(h.cards), RAMSCH), [h]);
  const best = bestPush(h.choices);
  const mine = h.choices.find((c) => c.pair === said);
  const good = mine !== undefined && mine.pays - best <= CLOSE;
  const head = useFocusOn<HTMLParagraphElement>(k, true, true);
  const onward = useFocusOn<HTMLButtonElement>(`${k}/${said}`, said !== null);
  return (
    <Scope class="quiz pushpick" page={k}>
      <p class="count num">
        <Nth what="Hand" n={k + 1} of={PUSHES.length} side />
      </p>
      <p class="q" ref={head} tabIndex={-1}>
        You are in forehand and have looked at the skat. Which two cards do you hand on?
      </p>
      <div class="cards">
        <Hand cards={cards} size={62} align="left" label="your twelve cards" />
      </div>
      {mine === undefined ? (
        <div class="pushpick-nav">
          {h.choices.map((c) => (
            <button type="button" class="btn" key={c.pair} onClick={() => setSaid(c.pair)}>
              {rich(both(c.pair))}
            </button>
          ))}
        </div>
      ) : (
        <>
          <p class="cap pushpick-cap">How often you pay in the end, out of 100:</p>
          <ul class="bars num" style={{ '--label': '4.6rem' }} aria-label="How often you pay, out of 100">
            {h.choices.map((c) => (
              <li key={c.pair} class={c.pays - best > CLOSE ? 'low' : undefined}>
                <span>{rich(both(c.pair))}</span>
                <span class="track">
                  <span class="fill" style={{ width: `${c.pays * 0.8}%` }} />
                  <span class="val">{c.pays}</span>
                </span>
              </li>
            ))}
          </ul>
          <p class="fb" aria-live="polite">
            <b class={good ? '' : 'no'}>
              <Label en={good ? 'Yes.' : 'Not the best.'} side />
            </b>{' '}
            {rich(why[k] ?? '')}
          </p>
          <button
            type="button"
            class="btn primary next"
            ref={onward}
            onClick={() => {
              setSaid(null);
              setK((k + 1) % PUSHES.length);
            }}
          >
            <Label en={k + 1 < PUSHES.length ? 'Next hand' : 'From the start'} />
          </button>
        </>
      )}
      <p class="cap say-it-source">
        Each pair was handed on in the same {h.deals} deals, played by three computer players. The error is
        about four.
      </p>
    </Scope>
  );
}
