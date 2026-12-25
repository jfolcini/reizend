/** How games, calls and values are put into words, in both languages. */
import {
  BASE_VALUE,
  type Card,
  type Contract,
  GAME_NAME,
  GAME_NAME_DE,
  GRAND,
  NULL,
  rankOf,
  SUIT_NAME,
  SUIT_NAME_DE,
  type Suit,
  spokenBid,
  suitOf,
  type Value,
} from '../../engine/index.ts';

export const cap = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

/** "Kreuz", "Kreuz Hand", "Grand Hand, Schneider angesagt", "Null ouvert Hand": what is said at the table. */
export function gameDe(c: Contract): string {
  const name = GAME_NAME_DE[c.game]!;
  if (c.game === NULL) return `${name}${c.ouvert ? ' ouvert' : ''}${c.hand ? ' Hand' : ''}`;
  if (c.ouvert) return `${name} ouvert`;
  const said = c.schwarzAnnounced ? ', Schwarz angesagt' : c.schneiderAnnounced ? ', Schneider angesagt' : '';
  return `${name}${c.hand ? ' Hand' : ''}${said}`;
}

/** "clubs", "clubs, hand", "Null, open" */
export function gameEn(c: Contract): string {
  const name = c.game < 4 ? GAME_NAME[c.game]! : cap(GAME_NAME[c.game]!);
  if (c.game !== NULL && c.ouvert) return `${name}, open`;
  const extras = [
    c.hand && 'hand',
    c.schwarzAnnounced ? 'Schwarz announced' : c.schneiderAnnounced && 'Schneider announced',
    c.ouvert && 'open',
  ].filter(Boolean);
  return [name, ...extras].join(', ');
}

/** The chant in English: "with 1, game 2, times 12 for clubs: 24". */
export function chantEn(v: Value, c: Contract): string {
  if (c.game === NULL) return `${gameEn(c)}: always ${v.value}`;
  const steps = v.steps.map((s, i) => (i === 0 ? s.label : `${s.label} ${s.total}`)).join(', ');
  const what = c.game === GRAND ? 'Grand' : SUIT_NAME[c.game as Suit]!;
  // For an overbid game `value` is what it is written down as; the chant says what it is worth.
  const worth = v.base * v.steps.at(-1)!.total;
  return `${steps}, times ${BASE_VALUE[c.game]} for ${what}: ${worth}`;
}

const RANK_DE = ['Sieben', 'Acht', 'Neun', 'Dame', 'König', 'Zehn', 'Ass', 'Bube'] as const;
/** "Kreuz-Bube", "Herz-Zehn" */
export const cardNameDe = (c: Card): string => `${SUIT_NAME_DE[suitOf(c)]}-${RANK_DE[rankOf(c)]}`;

export const callDe = (n: number): string => cap(spokenBid(n));

/** Percent without decimals. The estimate is never certain, so it stays between 1 and 99 unless it is exact. */
export const pct = (x: number): string =>
  `${x <= 0 ? 0 : x >= 1 ? 100 : Math.min(99, Math.max(1, Math.round(x * 100)))}%`;

/** "+24", "−48" with a real minus sign. */
export const signed = (n: number): string => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '0');

export const list = (words: readonly string[], and = 'and'): string =>
  words.length <= 1 ? (words[0] ?? '') : `${words.slice(0, -1).join(', ')} ${and} ${words.at(-1)}`;
