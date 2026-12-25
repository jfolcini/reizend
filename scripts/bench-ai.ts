/**
 * Strength of the computer players.
 *
 *   node scripts/bench-ai.ts self [deals] [strength] [layouts]      one strength against itself: win rates, calibration
 *   node scripts/bench-ai.ts duel <a> <b> [deals] [layouts]         duplicate match: every deal is played six times
 *   node scripts/bench-ai.ts time [deals] [slowdown]                time per decision with the settings of the app; with a slowdown of
 *                                                                   5 the budgets are cut to a fifth and the times multiplied by 5,
 *                                                                   which shows what a device five times slower would do
 *
 * In a duel each deal is played with one seat taken by `a` and two by `b`, and the other way round, for each of the three seats.
 * The cards are the same for everybody, so the luck of the deal cancels. Reported is the score per deal of a single
 * seat, a minus b, on a tournament sheet (value ± 50 for the declarer, 40 for each defender of a lost game).
 *
 * The master level normally thinks up to a second per card. [layouts] caps the layouts per card so that a few hundred deals
 * take minutes, not hours; results for the full level can only be better.
 */
import { DirectAi, LEVELS } from '../src/ai/direct.ts';
import type { DeclareAdvice, Strength } from '../src/ai/types.ts';
import {
  type Action,
  apply,
  GAME_NAME,
  type GameState,
  highestBidOf,
  NULL,
  newGame,
  positionOf,
  type Seat,
  toAct,
  tournamentScores,
  type View,
  viewOf,
} from '../src/engine/index.ts';

const [mode = 'self', ...rest] = process.argv.slice(2);

function limit(layouts: number): void {
  LEVELS.master.play = {
    ...LEVELS.master.play,
    layouts,
    deals: Math.max(500, 40 * layouts),
    exact: 3,
    budget: 1e9,
  };
  LEVELS.master.declare = { ...LEVELS.master.declare, budget: 1e9 };
  LEVELS.club.play = { ...LEVELS.club.play, budget: 1e9 };
}

/** Mean and standard error. */
function mean(x: readonly number[]): { m: number; se: number } {
  const m = x.reduce((a, b) => a + b, 0) / Math.max(1, x.length);
  const v = x.reduce((a, b) => a + (b - m) ** 2, 0) / Math.max(1, x.length - 1);
  return { m, se: Math.sqrt(v / Math.max(1, x.length)) };
}
const show = (x: readonly number[], factor = 1, digits = 1): string => {
  const { m, se } = mean(x);
  return `${(factor * m).toFixed(digits)} ± ${(factor * se).toFixed(digits)}`;
};

async function play(
  seed: number,
  players: readonly [Strength, Strength, Strength],
  ai: DirectAi,
  watch?: (v: View, a: Action, d?: DeclareAdvice) => void,
): Promise<GameState> {
  let g = newGame(seed, (seed % 3) as Seat);
  while (g.phase !== 'done') {
    const seat = toAct(g)!;
    const v = viewOf(g, seat);
    if (g.phase === 'declare' && watch) {
      const advice = await ai.declare(v, players[seat]);
      const best = advice.options[0]!;
      const a: Action = { type: 'declare', contract: best.contract, discard: best.discard! };
      watch(v, a, advice);
      g = apply(g, a);
      continue;
    }
    const a = await ai.act(v, players[seat]);
    watch?.(v, a);
    g = apply(g, a);
  }
  return g;
}

async function self(deals: number, strength: Strength, layouts: number): Promise<void> {
  limit(layouts);
  const ai = new DirectAi();
  interface Row {
    kind: string;
    seat: string;
    rivals: number;
    said: number;
    won: number;
    score: number;
  }
  const rows: Row[] = [];
  let passed = 0;
  for (let i = 0; i < deals; i++) {
    let said = Number.NaN;
    const g = await play(1_000_000 + i, [strength, strength, strength], ai, (_v, _a, d) => {
      if (d) said = d.options[0]!.win;
    });
    if (!g.result || g.declarer === null) {
      passed++;
      continue;
    }
    const c = g.contract!;
    const kind = `${GAME_NAME[c.game]}${c.hand ? ' hand' : ''}${c.game === NULL && c.ouvert ? ' open' : ''}`;
    const rivals = ([0, 1, 2] as Seat[]).filter(
      (s) => s !== g.declarer && highestBidOf(g.bidding, s) > 0,
    ).length;
    rows.push({
      kind,
      seat: positionOf(g.declarer, g.dealer),
      rivals,
      said,
      won: g.result.won ? 1 : 0,
      score: g.result.score,
    });
  }
  console.log(`${strength}, ${layouts} layouts per card, ${deals} deals`);
  console.log(`passed in ${((100 * passed) / deals).toFixed(1)}%`);
  console.log(
    `declarers win ${show(
      rows.map((r) => r.won),
      100,
    )} %`,
  );
  const by = (label: string, key: (r: Row) => string): void => {
    for (const k of [...new Set(rows.map(key))].sort()) {
      const r = rows.filter((x) => key(x) === k);
      const said = r.filter((x) => !Number.isNaN(x.said));
      const estimate = said.length
        ? `   expected ${(100 * mean(said.map((x) => x.said)).m).toFixed(0)} %`
        : '';
      console.log(
        `  ${label} ${k.padEnd(12)} ${String(r.length).padStart(4)} games   won ${show(
          r.map((x) => x.won),
          100,
        ).padStart(11)} %${estimate}   score ${show(r.map((x) => x.score))}`,
      );
    }
  };
  by('game', (r) => r.kind);
  by('seat', (r) => r.seat);
  by('rivals', (r) => String(r.rivals));
  by('said', (r) => (Number.isNaN(r.said) ? 'hand game' : `${Math.min(9, Math.floor(r.said * 10))}0s %`));
}

async function duel(a: Strength, b: Strength, deals: number, layouts: number): Promise<void> {
  limit(layouts);
  const ai = new DirectAi();
  const difference: number[] = [];
  for (let i = 0; i < deals; i++) {
    let sum = 0;
    for (const s of [0, 1, 2] as Seat[])
      for (const [one, two] of [
        [a, b],
        [b, a],
      ] as const) {
        const players = [two, two, two] as [Strength, Strength, Strength];
        players[s] = one;
        const g = await play(2_000_000 + i, players, ai);
        if (!g.result || g.declarer === null) continue;
        const score = tournamentScores(g.declarer, 3, g.result);
        const others = (score.reduce((x, y) => x + y, 0) - score[s]!) / 2;
        // The single player against the average of the two others.
        sum += (one === a ? 1 : -1) * (score[s]! - others);
      }
    difference.push(sum / 6);
  }
  console.log(
    `${a} against ${b}: ${show(difference)} points per deal and seat (${deals} deals, each played six times)`,
  );
}

async function time(deals: number, slowdown: number): Promise<void> {
  for (const level of Object.values(LEVELS)) {
    level.play = { ...level.play, budget: level.play.budget / slowdown };
    level.declare = { ...level.declare, budget: level.declare.budget / slowdown };
  }
  const ai = new DirectAi();
  for (const strength of ['beginner', 'club', 'master'] as const) {
    const times = new Map<string, number[]>();
    for (let i = -2; i < deals; i++) {
      let g = newGame(3_000_000 + i, (Math.abs(i) % 3) as Seat);
      while (g.phase !== 'done') {
        const v = viewOf(g, toAct(g)!);
        const kind =
          g.phase === 'play' ? (g.tricks.length < 3 ? 'card, tricks 1-3' : 'card, later') : g.phase;
        const start = performance.now();
        const a = await ai.act(v, strength);
        // The first two deals only warm up the compiler.
        const ms = slowdown * (performance.now() - start);
        if (i >= 0) times.set(kind, [...(times.get(kind) ?? []), ms]);
        g = apply(g, a);
      }
    }
    for (const [kind, x] of times) {
      x.sort((a, b) => a - b);
      const at = (q: number): string => x[Math.min(x.length - 1, Math.floor(q * x.length))]!.toFixed(1);
      console.log(
        `${strength.padEnd(9)} ${kind.padEnd(17)} mean ${mean(x).m.toFixed(1).padStart(6)} ms   median ${at(0.5).padStart(6)}   ` +
          `95% ${at(0.95).padStart(6)}   max ${at(1).padStart(6)}   (${x.length})`,
      );
    }
  }
}

if (mode === 'time') await time(Number(rest[0] ?? 20), Number(rest[1] ?? 1));
else if (mode === 'duel')
  await duel(rest[0] as Strength, rest[1] as Strength, Number(rest[2] ?? 100), Number(rest[3] ?? 20));
else await self(Number(rest[0] ?? 200), (rest[1] ?? 'master') as Strength, Number(rest[2] ?? 20));
