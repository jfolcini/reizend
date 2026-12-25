import { type Card, SUIT_NAME_DE } from './cards.ts';
import { type Game, GRAND, NULL, trumpOrder } from './rules.ts';

export interface Contract {
  game: Game;
  /** Played without picking up the skat. */
  hand: boolean;
  /** Announced before the first card; only possible in a hand game. */
  schneiderAnnounced: boolean;
  schwarzAnnounced: boolean;
  /** Cards face up. In suit games and Grand this implies hand and both announcements. */
  ouvert: boolean;
}

export const contract = (game: Game, extra: Partial<Omit<Contract, 'game'>> = {}): Contract => {
  const c: Contract = {
    game,
    hand: false,
    schneiderAnnounced: false,
    schwarzAnnounced: false,
    ouvert: false,
    ...extra,
  };
  if (game !== NULL) {
    if (c.ouvert) c.schwarzAnnounced = true;
    if (c.schwarzAnnounced) c.schneiderAnnounced = true;
    if (c.schneiderAnnounced) c.hand = true;
  }
  return c;
};

/** Diamonds 9, hearts 10, spades 11, clubs 12, Grand 24. */
export const BASE_VALUE: readonly number[] = [9, 10, 11, 12, 24];

export const nullValue = (hand: boolean, ouvert: boolean): number =>
  hand ? (ouvert ? 59 : 35) : ouvert ? 46 : 23;

export interface Matadors {
  /** true = "with" (you hold the jack of clubs), false = "without". */
  with: boolean;
  count: number;
}

/**
 * Matadors ("Spitzen"): the unbroken run of top trumps, counted from the jack of clubs down,
 * that you hold ("with n") or that you are missing ("without n"). The skat counts as yours.
 */
export function matadors(cards: readonly Card[], game: Game): Matadors {
  const order = trumpOrder(game);
  const held = new Set(cards);
  const has = held.has(order[0]!);
  let n = 0;
  while (n < order.length && held.has(order[n]!) === has) n++;
  return { with: has, count: n };
}

interface Step {
  /** "with 2", "game", "hand", "Schneider", "announced" … */
  label: string;
  de: string;
  /** Running multiplier after this step, as it is spoken. */
  total: number;
}

export interface Value {
  value: number;
  multiplier: number;
  base: number;
  steps: Step[];
  /** The chant as players say it: "Mit 2, Spiel 3, Hand 4, mal Kreuz 12: 48". */
  spoken: string;
}

export interface Outcome {
  schneider?: boolean;
  schwarz?: boolean;
}

/** Value of a game given the declarer's twelve cards (hand + skat) and what was achieved. */
export function gameValue(cards: readonly Card[], c: Contract, outcome: Outcome = {}): Value {
  if (c.game === NULL) {
    const value = nullValue(c.hand, c.ouvert);
    const name = `Null${c.ouvert ? ' ouvert' : ''}${c.hand ? ' Hand' : ''}`;
    return {
      value,
      multiplier: 1,
      base: value,
      steps: [{ label: name, de: name, total: value }],
      spoken: `${name}: ${value}`,
    };
  }
  const m = matadors(cards, c.game);
  const steps: Step[] = [];
  let total = m.count;
  steps.push({
    label: `${m.with ? 'with' : 'without'} ${m.count}`,
    de: `${m.with ? 'mit' : 'ohne'} ${m.count}`,
    total,
  });
  const add = (label: string, de: string): void => {
    total += 1;
    steps.push({ label, de, total });
  };
  add('game', 'Spiel');
  if (c.hand) add('hand', 'Hand');
  const schwarz = !!outcome.schwarz || c.schwarzAnnounced;
  const schneider = !!outcome.schneider || schwarz || c.schneiderAnnounced;
  if (schneider) add('Schneider', 'Schneider');
  if (c.schneiderAnnounced) add('Schneider announced', 'angesagt');
  if (schwarz) add('Schwarz', 'Schwarz');
  if (c.schwarzAnnounced) add('Schwarz announced', 'angesagt');
  if (c.ouvert) add('open', 'ouvert');
  const base = BASE_VALUE[c.game]!;
  const value = base * total;
  const chant = steps.map((s, i) => (i === 0 ? cap(s.de) : `${s.de} ${s.total}`)).join(', ');
  const gameDe = c.game === GRAND ? 'Grand' : SUIT_NAME_DE[c.game]!;
  return { value, multiplier: total, base, steps, spoken: `${chant}, mal ${gameDe} ${base}: ${value}` };
}

const cap = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

/** Every value a game can have, in order: 18, 20, 22, 23, 24, 27, 30 … 264. These are the legal bids. */
export const BIDS: readonly number[] = (() => {
  const set = new Set<number>([23, 35, 46, 59]);
  for (let g = 0; g < 4; g++) for (let m = 2; m <= 18; m++) set.add(BASE_VALUE[g]! * m);
  for (let m = 2; m <= 11; m++) set.add(24 * m);
  return [...set].sort((a, b) => a - b);
})();

export const nextBid = (value: number): number | null => BIDS.find((b) => b > value) ?? null;
/** Largest legal bid not above `value`, or 0. */
export const floorBid = (value: number): number => BIDS.reduce((best, b) => (b <= value ? b : best), 0);

export interface Settlement {
  won: boolean;
  /** Value of the game as counted (before doubling a loss). */
  value: Value;
  /** What goes on the sheet for the declarer: +value, or −2 × value, times `factor`. */
  score: number;
  /** 2 after a Kontra, 4 after Kontra and Re. */
  factor: number;
  /** The game was worth less than the bid: "überreizt". */
  overbid: boolean;
  declarerPoints: number;
  defenderPoints: number;
  schneider: boolean;
  schwarz: boolean;
  /** One plain sentence. */
  reason: string;
}

export interface FinalTally {
  /** Card points of the declarer including the skat. */
  declarerPoints: number;
  declarerTricks: number;
  defenderTricks: number;
}

/** Scores a finished game according to the International Skat Order. `factor` is the house rule on top (Kontra, Re). */
export function settle(
  cards12: readonly Card[],
  c: Contract,
  bid: number,
  t: FinalTally,
  factor = 1,
): Settlement {
  const defenderPoints = 120 - t.declarerPoints;
  const told = (r: Omit<Settlement, 'reason'>): Settlement => ({ ...r, reason: reasonOf(r, c, bid) });
  if (c.game === NULL) {
    const won = t.declarerTricks === 0;
    const value = gameValue(cards12, c);
    return told({
      won,
      value,
      score: factor * (won ? value.value : -2 * value.value),
      factor,
      overbid: false,
      declarerPoints: t.declarerPoints,
      defenderPoints,
      schneider: false,
      schwarz: false,
    });
  }
  // A side with 30 points or fewer is Schneider; a side without a trick is Schwarz. Either way it counts.
  const schwarz = t.declarerTricks === 0 || t.defenderTricks === 0;
  const schneider = schwarz || t.declarerPoints <= 30 || defenderPoints <= 30;
  let value = gameValue(cards12, c, { schneider, schwarz });
  const keptAnnouncements =
    (!c.schneiderAnnounced || defenderPoints <= 30) && (!c.schwarzAnnounced || t.defenderTricks === 0);
  const overbid = value.value < bid;
  const won = t.declarerPoints >= 61 && keptAnnouncements && !overbid;
  if (overbid) {
    // The loss is the smallest multiple of the base value that would have covered the bid.
    const multiplier = Math.ceil(bid / value.base);
    value = { ...value, multiplier, value: multiplier * value.base };
  }
  return told({
    won,
    value,
    score: factor * (won ? value.value : -2 * value.value),
    factor,
    overbid,
    declarerPoints: t.declarerPoints,
    defenderPoints,
    schneider,
    schwarz,
  });
}

/** Why a game was won or lost, in one sentence about the declarer, or to the declarer in person. */
export function reasonOf(
  r: Omit<Settlement, 'reason'>,
  c: Contract,
  bid: number,
  who: 'The declarer' | 'You' = 'The declarer',
): string {
  const you = who === 'You';
  if (c.game === NULL)
    return r.won ? `${who} took no trick.` : you ? 'You took a trick.' : 'The declarer had to take a trick.';
  if (r.overbid) return `Overbid: the game was worth less than the ${bid} that was bid.`;
  if (r.declarerPoints === 60)
    return `Sixty each. A tie loses for ${you ? 'you, because you need 61' : 'the declarer, who needs 61'}.`;
  if (r.declarerPoints < 61) return `${who} took ${r.declarerPoints} points and needed 61.`;
  if (!r.won)
    return c.schwarzAnnounced
      ? 'Schwarz was announced but the defenders took a trick.'
      : 'Schneider was announced but the defenders got more than 30 points.';
  if (r.schwarz) return `${who} took every trick: Schwarz.`;
  return `${who} took ${r.declarerPoints} points${r.schneider ? ': the defenders are Schneider' : ''}.`;
}

/**
 * Tournament scoring (extended Seeger-Fabian): ±50 for the declarer, +40 (three players) or +30 (four) for the others.
 * Tournaments know no Kontra, so a doubled game counts once.
 */
export function tournamentScores(declarer: number, players: 3 | 4, s: Settlement): number[] {
  return Array.from({ length: players }, (_, i) => {
    if (i === declarer) return s.score / s.factor + (s.won ? 50 : -50);
    return s.won ? 0 : players === 3 ? 40 : 30;
  });
}
