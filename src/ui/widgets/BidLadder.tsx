/** The bidding ladder and the games behind it: tap a number to see the games, tap a game to see how far it carries you. */
import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import {
  BASE_VALUE,
  BIDS,
  floorBid,
  type Game,
  GRAND,
  germanNumber,
  NULL,
  nextBid,
  nullValue,
  SUIT_NAME,
  spokenBid,
} from '../../engine/index.ts';
import { Both } from '../both.tsx';
import { SuitIcon } from '../cards.tsx';
import { glossed } from '../gloss.tsx';
import { rich } from '../rich.tsx';
import { SpeakButton } from '../speak.tsx';

const STEPS = [2, 3, 4, 5];
const ROWS: readonly Game[] = [0, 1, 2, 3, GRAND];
const NULLS: readonly { name: string; value: number; en: string; de: string }[] = [
  { name: 'Null', value: nullValue(false, false), en: 'plain', de: 'einfach' },
  { name: 'Null hand', value: nullValue(true, false), en: 'hand', de: 'Hand' },
  { name: 'Null with open cards', value: nullValue(false, true), en: 'open', de: 'ouvert' },
  { name: 'Null hand with open cards', value: nullValue(true, true), en: 'open, hand', de: 'ouvert Hand' },
];
const COUNT = ['', 'one step', 'two steps', 'three steps', 'four steps', 'five steps', 'six steps'];

/** Every game that is worth exactly `n`. */
export function gamesWorth(n: number): { game: Game; steps: number; name: string }[] {
  const out: { game: Game; steps: number; name: string }[] = [];
  for (const { name, value } of NULLS) if (value === n) out.push({ game: NULL, steps: 1, name });
  for (const g of [...ROWS].reverse()) {
    const base = BASE_VALUE[g]!;
    const max = g === GRAND ? 11 : 18;
    if (n % base === 0 && n / base >= 2 && n / base <= max)
      out.push({ game: g, steps: n / base, name: g === GRAND ? 'Grand' : SUIT_NAME[g]! });
  }
  return out;
}

const cap = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

export function bidText(n: number): string {
  const games = gamesWorth(n).map((x) =>
    x.game === NULL
      ? x.name
      : `${x.name} in ${COUNT[x.steps] ?? `${x.steps} steps`}${x.steps > 1 ? `, for example with or without ${x.steps - 1}` : ''}`,
  );
  return `${cap(games.join('; or '))}.`;
}

/** The ladder up to here fits on a phone; it goes on to 264. */
export const LADDER = BIDS.filter((b) => b <= 48);

export function BidLadder({ start = 24 }: { start?: number }) {
  const [n, setN] = useState(start);
  const cell = (v: number, label: string, small?: ComponentChildren) => (
    <button
      type="button"
      key={label}
      class={`rung num${v === n ? ' hit' : v < n ? ' under' : ''}`}
      aria-pressed={v === n}
      aria-label={`${label}: ${v}`}
      onClick={() => setN(v)}
    >
      {v}
      {small && <small>{small}</small>}
    </button>
  );
  const next = nextBid(n);
  const last = floorBid(n);
  return glossed(
    <div class="table ladder">
      <div>
        <p class="cap">
          The ladder, lowest bid first, with the word you will hear. <i lang="de">Vier</i> is 24 or 44: how
          far the auction has come tells you which.
        </p>
        <div class="rungs">
          {LADDER.map((b) => (
            <button
              type="button"
              key={b}
              class={`rung num${b === n ? ' hit' : b < n ? ' under' : ''}`}
              aria-pressed={b === n}
              onClick={() => setN(b)}
            >
              {b}
              <small lang="de">{spokenBid(b)}</small>
            </button>
          ))}
        </div>
      </div>
      <div class="ladder-text" aria-live="polite">
        <p>
          <strong class="num">{n}</strong>{' '}
          <span class="ladder-word" lang="de">
            {germanNumber(n)}
          </span>
          <SpeakButton text={germanNumber(n)} label={`Say ${n} in German`} />
        </p>
        <p>
          {rich(bidText(n))} With such a game you may go up to {last}
          {next !== null && `; at ${next} you are out`}.
        </p>
      </div>
      <div class="ladder-games">
        <p class="cap">The games behind it: base value times steps</p>
        <div class="times">
          <span />
          {STEPS.map((s) => (
            <span key={s} class="times-head num">
              × {s}
            </span>
          ))}
          {ROWS.map((g) => (
            <>
              <span class={`times-game${g === GRAND ? ' word-name' : ''}`} key={`g${g}`}>
                {g === GRAND ? 'Grand' : <SuitIcon suit={g as 0 | 1 | 2 | 3} plain />}
                <small class="num">{BASE_VALUE[g]}</small>
              </span>
              {STEPS.map((s) =>
                cell(BASE_VALUE[g]! * s, `${g === GRAND ? 'Grand' : SUIT_NAME[g]} times ${s}`),
              )}
            </>
          ))}
          <span class="times-game">Null</span>
          {NULLS.map(({ name, value, en, de }) => cell(value, name, <Both en={en} de={de} />))}
        </div>
      </div>
    </div>,
  );
}
