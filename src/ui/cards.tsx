/** Playing cards, drawn from scratch as SVG so that every page can show any card at any size. */
import { type ComponentChildren, type CSSProperties, createContext, type JSX } from 'preact';
import { useContext } from 'preact/hooks';
import {
  type Card,
  cardName,
  cardNameDe,
  R7,
  R8,
  R9,
  R10,
  RA,
  RANK_LABEL,
  RANK_LABEL_DE,
  RJ,
  RK,
  RQ,
  rankOf,
  type Suit,
  suitOf,
} from '../engine/cards.ts';
import { GermanWords } from './gloss.tsx';
import { type Stop, useRoving } from './roving.ts';

/** Which letters are printed on the court cards: J Q K A or the B D K A of a German deck. */
export const GermanLetters = createContext(false);

/** What a screen reader says for a card: "jack of clubs, Kreuz-Bube". The German goes with the words in the text. */
export function useCardName(): (c: Card) => string {
  const german = useContext(GermanWords);
  return (c) => (german ? `${cardName(c)}, ${cardNameDe(c)}` : cardName(c));
}

/** Suit outlines on a 24 × 24 grid: diamonds, hearts, spades, clubs. */
export const SUIT_PATH: readonly string[] = [
  'M12 1.4c2 4.2 4.9 7.7 8.6 10.6-3.7 2.9-6.6 6.4-8.6 10.6-2-4.2-4.9-7.7-8.6-10.6C7.1 9.100 10 5.600 12 1.400z',
  'M12 21.600C5.200 16 2 12.300 2 8.300 2 5.100 4.300 2.800 7.200 2.800c2 0 3.800 1.100 4.800 3 1-1.900 2.800-3 4.800-3 2.900 0 5.200 2.300 5.200 5.500 0 4-3.200 7.700-10 13.300z',
  'M12 1.700C9 6.400 2.800 9.400 2.800 14.200c0 2.700 2 4.600 4.400 4.600 1.500 0 2.800-.7 3.600-1.900-.2 2.100-.9 3.700-2.300 5.300h7c-1.400-1.600-2.100-3.200-2.300-5.300.8 1.200 2.100 1.900 3.600 1.900 2.400 0 4.400-1.900 4.400-4.600C21.200 9.400 15 6.400 12 1.700z',
  'M12 1.800a4.800 4.800 0 0 0-4.200 7.100 4.800 4.800 0 1 0 3 7.700c-.2 2.300-.9 4-2.300 5.600h7c-1.400-1.600-2.100-3.300-2.300-5.600a4.800 4.800 0 1 0 3-7.700A4.800 4.800 0 0 0 12 1.800z',
];

const SUIT_WORD = ['diamonds', 'hearts', 'spades', 'clubs'];
const CARD_COLOR = ['#dc7a00', '#c8102e', '#00713a', '#17130f'];

/** A suit symbol that sits in running text and takes the suit's color. `silent` if its name stands beside it anyway. */
export const SuitIcon = ({ suit, plain, silent }: { suit: Suit; plain?: boolean; silent?: boolean }) => (
  <svg
    class={plain ? 'suit' : `suit s${suit}`}
    viewBox="0 0 24 24"
    role="img"
    aria-label={SUIT_WORD[suit]}
    aria-hidden={silent}
  >
    <path d={SUIT_PATH[suit]} />
  </svg>
);

/** A card named in running text: "♣J". */
export const CardRef = ({ c }: { c: Card }) => {
  const german = useContext(GermanLetters);
  return (
    <span class="cardref">
      <SuitIcon suit={suitOf(c)} />
      {(german ? RANK_LABEL_DE : RANK_LABEL)[rankOf(c)]}
    </span>
  );
};

/** Ranks in a row in running text, "A 10 K Q 9 8 7", with the letters of the deck. */
export const Ranks = ({ children }: { children: string }) => {
  const german = useContext(GermanLetters);
  return (
    <span class="ranks">{german ? children.replace(/[JQ]/g, (x) => (x === 'J' ? 'B' : 'D')) : children}</span>
  );
};

const pip = (suit: Suit, x: number, y: number, size: number, flip = false): JSX.Element => (
  <path
    key={`${x}-${y}`}
    d={SUIT_PATH[suit]}
    transform={`translate(${x} ${y}) ${flip ? 'rotate(180)' : ''} scale(${size / 24}) translate(-12 -12)`}
  />
);

/** Pip positions; negative y is measured from the bottom and drawn upside down. */
const L = 36;
const R = 64;
const M = 50;
const PIPS: Record<number, [number, number, boolean?][]> = {
  [R7]: [
    [L, 34],
    [R, 34],
    [M, 53],
    [L, 72],
    [R, 72],
    [L, 110, true],
    [R, 110, true],
  ],
  [R8]: [
    [L, 34],
    [R, 34],
    [M, 53],
    [L, 72],
    [R, 72],
    [M, 91, true],
    [L, 110, true],
    [R, 110, true],
  ],
  [R9]: [
    [L, 32],
    [R, 32],
    [L, 58],
    [R, 58],
    [M, 72],
    [L, 86, true],
    [R, 86, true],
    [L, 112, true],
    [R, 112, true],
  ],
  [R10]: [
    [L, 32],
    [R, 32],
    [M, 45],
    [L, 58],
    [R, 58],
    [L, 86, true],
    [R, 86, true],
    [M, 99, true],
    [L, 112, true],
    [R, 112, true],
  ],
};

/** Jack, queen and king as simple half figures. The robe carries the suit color. */
function Court({ rank, suit }: { rank: number; suit: Suit }) {
  const robe = CARD_COLOR[suit]!;
  const gold = '#f2b632';
  const skin = '#f3c9a4';
  const hair =
    rank === RJ
      ? suit === 3
        ? '#b9b2a6'
        : ['#c9772b', '#7a4a24', '#d9a441', ''][suit]!
      : rank === RQ
        ? '#8a4b1f'
        : '#6d6459';
  return (
    <g transform="translate(55 78)">
      <rect x="-31" y="-54" width="62" height="102" rx="6" fill={robe} opacity=".1" />
      <clipPath id={`k${suit}${rank}`}>
        <rect x="-31" y="-60" width="62" height="108" rx="6" />
      </clipPath>
      <g clip-path={`url(#k${suit}${rank})`}>
        {rank === RQ && <path d="M-20-16C-22-40 22-40 20-16L23 22H-23z" fill={hair} />}
        {/* robe with shoulders */}
        <path d="M-40 50C-38 20-22 10-9 8L0 16 9 8C22 10 38 20 40 50z" fill={robe} />
        <path d="M0 16 9 8C22 10 38 20 40 50H0z" fill="#000" opacity=".16" />
        {/* neck and face */}
        <path d="M-7-4H7V9L0 16-7 9z" fill={skin} />
        <path d="M-7 1C-3 5 3 5 7 1V5C3 8-3 8-7 5z" fill="#000" opacity=".14" />
        <path d="M-13-24C-13-34 13-34 13-24V-12C13-3 6 3 0 3S-13-3-13-12z" fill={skin} />
        <circle cx="-4.600" cy="-13" r="1.700" fill="#17130f" />
        <circle cx="4.600" cy="-13" r="1.700" fill="#17130f" />
        <path
          d="M-7.200-17.200C-6-18.400-3.600-18.400-2.600-17.600M7.200-17.200C6-18.400 3.600-18.400 2.600-17.600"
          stroke={hair}
          stroke-width="1.500"
          stroke-linecap="round"
          fill="none"
        />
        <path
          d="M-3.500-4.500C-1.500-3 1.500-3 3.500-4.500"
          stroke="#a3402f"
          stroke-width="1.700"
          stroke-linecap="round"
          fill="none"
        />
        {rank === RJ && (
          <>
            <path d="M-14-13C-17-34-4-35 0-33 8-36 17-32 14-13L11-23C5-22-4-23-9-27L-11-22z" fill={hair} />
            {suit === 3 && (
              <path
                d="M-8-7.500C-5-10-2-9.500 0-8 2-9.500 5-10 8-7.500 5-4.500 2-5 0-6-2-5-5-4.500-8-7.500z"
                fill={hair}
              />
            )}
            <path d="M-19-31C-14-46 12-47 19-31 8-35-8-35-19-31z" fill={robe} />
            <path d="M12-37C18-52 26-54 30-52 28-45 22-38 14-34z" fill={gold} />
            <path d="M-14 11-3 27M14 11 3 27" stroke={gold} stroke-width="3" />
          </>
        )}
        {rank === RQ && (
          <>
            <path d="M-13-17C-13-29-5-30 0-31 5-30 13-29 13-17 9-25 4-27 0-27S-9-25-13-17z" fill={hair} />
            <path d="M-15-29-17-45-8-37 0-49 8-37 17-45 15-29C5-32-5-32-15-29z" fill={gold} />
            <circle cx="0" cy="-49" r="2.800" fill={robe} />
            <path d="M-11 10C-6 20 6 20 11 10" stroke={gold} stroke-width="3" fill="none" />
            <circle cx="0" cy="19" r="3.400" fill={gold} />
          </>
        )}
        {rank === RK && (
          <>
            <path
              d="M-13-13C-13-4-12 13 0 15 12 13 13-4 13-13 11-7 7-7.500 4-8.500H-4C-7-7.500-11-7-13-13z"
              fill={hair}
            />
            <path
              d="M-3.500-3.500C-1.500-2.500 1.500-2.500 3.500-3.500"
              stroke="#7a2a1e"
              stroke-width="1.700"
              stroke-linecap="round"
              fill="none"
            />
            <path d="M-16-27V-46L-8-39-4-49H4L8-39 16-46V-27C6-30-6-30-16-27z" fill={gold} />
            <path d="M-16-32C-6-35 6-35 16-32V-27C6-30-6-30-16-27z" fill={robe} />
            <path d="M-22 13-9 9-4 30-14 48H-24zM22 13 9 9 4 30 14 48H24z" fill="#fff" opacity=".9" />
          </>
        )}
      </g>
    </g>
  );
}

export interface CardFaceProps {
  c: Card;
  german?: boolean;
}

/** The bare SVG of a card face. */
export function CardFace({ c, german }: CardFaceProps) {
  const ctx = useContext(GermanLetters);
  const s = suitOf(c);
  const r = rankOf(c);
  const label = ((german ?? ctx) ? RANK_LABEL_DE : RANK_LABEL)[r]!;
  const color = CARD_COLOR[s]!;
  const corner = (
    <g>
      <text
        x="14.500"
        y="26"
        font-size={label === '10' ? 25 : 28}
        font-weight="600"
        text-anchor="middle"
        letter-spacing={label === '10' ? '-2.500' : '0'}
        font-family="Fira Sans, Segoe UI, Roboto, Arial, sans-serif"
      >
        {label}
      </text>
      {pip(s, 14.5, 41, 20)}
    </g>
  );
  return (
    <svg viewBox="0 0 100 144" aria-hidden="true" fill={color}>
      <rect
        x=".6"
        y=".6"
        width="98.800"
        height="142.800"
        rx="9"
        fill="#fff"
        stroke="#17130f"
        stroke-opacity=".28"
        stroke-width="1.200"
      />
      {r === RA && pip(s, 50, 72, 50)}
      {PIPS[r]?.map(([x, y, flip]) => pip(s, x, y, 18.5, flip))}
      {(r === RJ || r === RQ || r === RK) && <Court rank={r} suit={s} />}
      {corner}
      {r <= R9 || r === R10 || r === RA ? <g transform="rotate(180 50 72)">{corner}</g> : null}
    </svg>
  );
}

/** Card back in the blue of the course, with a lozenge pattern. */
const CardBackFace = () => (
  <svg viewBox="0 0 100 144" aria-hidden="true">
    <rect
      x=".6"
      y=".6"
      width="98.800"
      height="142.800"
      rx="9"
      fill="#fff"
      stroke="#17130f"
      stroke-opacity=".28"
      stroke-width="1.200"
    />
    <rect x="7" y="7" width="86" height="130" rx="5" fill="#1c4f9c" />
    <path
      d={[0, 1, 2, 3, 4]
        .flatMap((y) =>
          [0, 1, 2].map((x) => `M${21.5 + x * 28.5} ${8.5 + y * 25.4}l10 12.700-10 12.700-10-12.700z`),
        )
        .join('')}
      fill="#fff"
      opacity=".22"
    />
  </svg>
);

export interface PlayingCardProps {
  c: Card | null;
  onClick?: (() => void) | undefined;
  /** Raised, as when picked. */
  up?: boolean | undefined;
  dim?: boolean | undefined;
  win?: boolean | undefined;
  disabled?: boolean | undefined;
  pressed?: boolean | undefined;
  german?: boolean;
  class?: string;
  style?: CSSProperties;
  /** For the keyboard, if the card is a button in a hand. */
  stop?: Stop;
}

/** One card. `null` shows the back. With `onClick` it is a button. Size it with the CSS variable --cw. */
export function PlayingCard({
  c,
  onClick,
  up,
  dim,
  win,
  disabled,
  pressed,
  german,
  class: k,
  style,
  stop,
}: PlayingCardProps) {
  const nameOf = useCardName();
  const cls = ['card', up && 'up', dim && 'dim', win && 'win', k].filter(Boolean).join(' ');
  const face =
    c === null ? <CardBackFace /> : <CardFace c={c} {...(german === undefined ? {} : { german })} />;
  const name = c === null ? 'face-down card' : nameOf(c);
  if (onClick)
    return (
      <button
        type="button"
        class={cls}
        style={style}
        onClick={onClick}
        disabled={disabled}
        aria-label={name}
        aria-pressed={pressed}
        {...stop}
      >
        {face}
      </button>
    );
  return (
    <span class={cls} style={style} role="img" aria-label={name}>
      {face}
    </span>
  );
}

export interface HandProps {
  cards: readonly (Card | null)[];
  /** Card width in px or any CSS length. */
  size?: number | string;
  onPick?: ((c: Card) => void) | undefined;
  picked?: readonly Card[];
  dim?: readonly Card[];
  win?: readonly Card[];
  disabled?: boolean;
  align?: 'center' | 'left';
  label?: string;
  /** A span where only text may stand, as in the line that opens a <details>. */
  as?: 'div' | 'span';
}

/** As many cards as a phone can show side by side with enough of each to hit it. More than that get two rows there. */
const ONE_ROW = 6;

/** A fanned hand that overlaps as much as the width demands. Cards appear in the order given. */
export function Hand({
  cards,
  size = 72,
  onPick,
  picked = [],
  dim = [],
  win = [],
  disabled,
  align,
  label,
  as: Box = 'div',
}: HandProps) {
  const cw = typeof size === 'number' ? `${size}px` : size;
  const flat = !onPick && picked.length === 0;
  const half = !flat && cards.length > ONE_ROW ? Math.ceil(cards.length / 2) : null;
  const roving = useRoving(cards, (c) => c !== null && !dim.includes(c));
  return (
    <Box
      class={`hand${flat ? ' flat' : ''}${half ? ' long' : ''}${align === 'left' ? ' left' : ''}`}
      style={{ '--n': Math.max(cards.length, 2), '--half': half, '--cw': cw }}
      role="group"
      aria-label={label ?? 'hand of cards'}
    >
      {cards.map((c, i) => (
        <PlayingCard
          key={c ?? `back${i}`}
          c={c}
          up={c !== null && picked.includes(c)}
          dim={c !== null && dim.includes(c)}
          win={c !== null && win.includes(c)}
          pressed={onPick && c !== null ? picked.includes(c) : undefined}
          {...(half && i >= half ? { class: 'low' } : {})}
          disabled={disabled}
          onClick={onPick && c !== null ? () => onPick(c) : undefined}
          {...(onPick && c !== null ? { stop: roving(c) } : {})}
        />
      ))}
    </Box>
  );
}

export interface TrickSlot {
  c: Card | null;
  who: ComponentChildren;
  note?: ComponentChildren;
  win?: boolean;
}

/** Up to three cards side by side with a caption each, for explanations. */
export const TrickRow = ({ slots, size = 84 }: { slots: readonly TrickSlot[]; size?: number | string }) => (
  <div class="trick" style={{ '--cw': typeof size === 'number' ? `${size}px` : size }}>
    {slots.map((s, i) => (
      <figure key={i}>
        <PlayingCard c={s.c} win={s.win} />
        <figcaption>
          {s.who}
          {s.note && <small>{s.note}</small>}
        </figcaption>
      </figure>
    ))}
  </div>
);
