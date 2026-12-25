/** With or without how many? Pictures of the run at the top of the trumps, and an endless little exercise. */
import { useState } from 'preact/hooks';
import {
  type Card,
  cardText,
  contract,
  type Game,
  gameValue,
  isJack,
  matadors,
  rng,
  SUIT_NAME,
  SUIT_SYMBOL,
  type Suit,
  sortHand,
  trumpOrder,
} from '../../engine/index.ts';
import { Label } from '../both.tsx';
import { Hand, PlayingCard } from '../cards.tsx';
import { useFocusOn } from '../focus.ts';
import { glossed, Scope } from '../gloss.tsx';
import { AnswerMark } from '../mark.tsx';
import { rich } from '../rich.tsx';

export interface MatadorQuestion {
  game: Suit;
  /** The trumps in hand, in sorted order. */
  trumps: Card[];
}

/** The jacks somebody holds, as a string over ♣♠♥♦, weighted towards the runs beginners get wrong. */
const PATTERNS = [
  '1000',
  '0100',
  '1100',
  '1011',
  '1010',
  '0111',
  '0110',
  '0010',
  '0011',
  '1110',
  '1101',
  '0001',
  '1111',
  '0000',
  '0101',
  '1001',
];

export function matadorQuestion(seed: number): MatadorQuestion {
  const random = rng(seed * 6007 + 5);
  const pick = <X,>(a: readonly X[]): X => a[Math.floor(random() * a.length)]!;
  for (;;) {
    const game = Math.floor(random() * 4) as Suit;
    const order = trumpOrder(game);
    const p = pick(PATTERNS);
    const jacks = order.slice(0, 4).filter((_, i) => p[i] === '1');
    const n = Math.max(3, Math.floor(random() * 3) + 5 - jacks.length);
    const rest = order.slice(4);
    const suit: Card[] = [];
    while (suit.length < n) {
      const c = pick(rest);
      if (!suit.includes(c)) suit.push(c);
    }
    const trumps = sortHand([...jacks, ...suit], game as Game);
    if (matadors(trumps, game).count <= 5) return { game, trumps };
  }
}

const cap = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

/** Top trumps side by side: held ones as cards, missing ones as ghosts, counted from ♣J down. */
export function RunPicture({ trumps, game, show }: { trumps: readonly Card[]; game: Game; show?: number }) {
  const m = matadors(trumps, game);
  const order = trumpOrder(game).slice(0, show ?? Math.max(4, m.count + 1));
  return glossed(
    <div class="run">
      {order.map((c, i) => (
        <span key={c}>
          <PlayingCard c={c} dim={!trumps.includes(c)} />
          <span class={`calc-tick num${i < m.count ? '' : ' off'}`}>{i < m.count ? i + 1 : ''}</span>
        </span>
      ))}
    </div>,
  );
}

/** "♣J is there, ♠J is missing: with 1." */
export function whyMatadors(trumps: readonly Card[], game: Game): string {
  const m = matadors(trumps, game);
  const order = trumpOrder(game);
  const run = order.slice(0, m.count).map((c) => cardText(c));
  const stop = order[m.count];
  const list = run.length > 1 ? `${run.slice(0, -1).join(' ')} and ${run.at(-1)}` : run[0]!;
  const be = run.length > 1 ? 'are' : 'is';
  const end =
    stop === undefined ? '' : m.with ? `, ${cardText(stop)} is missing` : `, ${cardText(stop)} is your first`;
  const lost = trumps.filter((c) => isJack(c) && !order.slice(0, m.count).includes(c));
  const extra =
    m.with && lost.length
      ? ` ${lost.map((c) => cardText(c)).join(' and ')} below the gap ${lost.length > 1 ? 'do' : 'does'} not count.`
      : '';
  return `${list} ${be} ${m.with ? 'there' : 'missing'}${end}: **${m.with ? 'with' : 'without'} ${m.count}**.${extra}`;
}

export function MatadorDrill({ first = 1 }: { first?: number }) {
  const [seed, setSeed] = useState(first);
  const [picked, setPicked] = useState<{ with: boolean; count: number } | null>(null);
  const [streak, setStreak] = useState(0);
  const { game, trumps } = matadorQuestion(seed);
  const m = matadors(trumps, game);
  const v = gameValue(trumps, contract(game));
  const right = picked !== null && picked.with === m.with && picked.count === m.count;
  const head = useFocusOn<HTMLParagraphElement>(seed, true, true);
  const onward = useFocusOn<HTMLButtonElement>(picked, picked !== null);
  const row = (w: boolean) => (
    <fieldset class="mat-row" aria-label={w ? 'with' : 'without'}>
      <span class="mat-word">
        <Label en={w ? 'with' : 'without'} />
      </span>
      {[1, 2, 3, 4, 5].map((n) => {
        const hit = picked !== null && w === m.with && n === m.count;
        const miss = picked !== null && !right && picked.with === w && picked.count === n;
        return (
          <button
            type="button"
            key={n}
            class={`num${hit ? ' right' : ''}${miss ? ' wrong' : ''}`}
            aria-label={`${w ? 'with' : 'without'} ${n}`}
            disabled={picked !== null}
            onClick={() => {
              setPicked({ with: w, count: n });
              setStreak(w === m.with && n === m.count ? streak + 1 : 0);
            }}
          >
            {n}
            {hit ? <AnswerMark is="right" /> : miss ? <AnswerMark is="wrong" /> : null}
          </button>
        );
      })}
    </fieldset>
  );
  return (
    <Scope class="quiz matdrill" page={seed}>
      <p class="count num">{streak > 1 ? `${streak} in a row` : 'As often as you like'}</p>
      <p class="q" ref={head} tabIndex={-1}>
        {rich(
          `${SUIT_SYMBOL[game]} ${cap(SUIT_NAME[game]!)} are trumps, and these are yours. With or without how many?`,
        )}
      </p>
      <div class="cards">
        <Hand cards={trumps} size={66} align="left" label="your trumps" />
      </div>
      <div class="mat-opts">
        {row(true)}
        {row(false)}
      </div>
      <div aria-live="polite" class="mat-fb">
        {picked !== null && (
          <>
            <RunPicture trumps={trumps} game={game} />
            <p class="fb">
              <b class={right ? '' : 'no'}>
                <Label en={right ? 'Right.' : 'No.'} side />
              </b>{' '}
              {rich(whyMatadors(trumps, game))} In {SUIT_NAME[game]} that makes {m.count} + 1 steps times{' '}
              {v.base}: <span class="num">{v.value}</span>.
            </p>
            <button
              type="button"
              class="btn primary next"
              ref={onward}
              onClick={() => {
                setSeed(seed + 1);
                setPicked(null);
              }}
            >
              <Label en="Next hand" />
            </button>
          </>
        )}
      </div>
    </Scope>
  );
}
