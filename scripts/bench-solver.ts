/**
 * Speed of the open-card solver: node scripts/bench-solver.ts [deals per game]
 * Deals come from auctions between rule-of-thumb players, so the declarer has the kind of hand people really play.
 * Times are CPU milliseconds. On a busy machine they grow; the node counts do not.
 */
import { SimpleAi } from '../src/ai/simple.ts';
import * as solver from '../src/ai/solver.ts';
import {
  apply,
  type GameState,
  GRAND,
  NULL,
  newGame,
  pointsBySide,
  type Seat,
  sumPoints,
  toAct,
  toMask,
  viewOf,
} from '../src/engine/index.ts';

const count = Number(process.argv[2] ?? 100);
const cpu = (): number => {
  const u = process.cpuUsage();
  return (u.user + u.system) / 1000;
};

const position = (g: GameState): solver.OpenPosition => ({
  game: g.contract!.game,
  declarer: g.declarer!,
  hands: [toMask(g.hands[0]), toMask(g.hands[1]), toMask(g.hands[2])],
  leader: g.leader,
  trick: g.trick,
  points: pointsBySide(g).declarer + sumPoints(g.skat),
});

const ai = new SimpleAi();
const kinds = {
  suit: [] as solver.OpenPosition[],
  Grand: [] as solver.OpenPosition[],
  Null: [] as solver.OpenPosition[],
};
for (let i = 0; Object.values(kinds).some((l) => l.length < count) && i < 60 * count; i++) {
  let g = newGame(5000 + i, (i % 3) as Seat);
  while (g.phase !== 'done' && g.phase !== 'play') g = apply(g, await ai.act(viewOf(g, toAct(g)!)));
  if (g.phase !== 'play') continue;
  const game = g.contract!.game;
  const list = game === NULL ? kinds.Null : game === GRAND ? kinds.Grand : kinds.suit;
  if (list.length < count) list.push(position(g));
}

const out = new Int32Array(32);
const jobs: [string, () => void][] = [
  ['exact value', () => solver.solve()],
  ['61 or not', () => solver.reaches(61)],
  ['61 or not, every card', () => solver.movesReaching(61)],
  ['exact, every card', () => solver.moveValues(out)],
];
for (const [kind, list] of Object.entries(kinds)) {
  for (const p of list) {
    solver.load(p);
    solver.solve();
  }
  for (const [label, job] of jobs) {
    if (kind === 'Null' && !label.includes('exact')) continue;
    const times: number[] = [];
    solver.stats.nodes = 0;
    for (const p of list) {
      const t = cpu();
      solver.load(p);
      job();
      times.push(cpu() - t);
    }
    const total = times.reduce((a, b) => a + b, 0);
    times.sort((a, b) => a - b);
    const at = (q: number): string =>
      times[Math.min(times.length - 1, Math.floor(times.length * q))]!.toFixed(2);
    console.log(
      `${kind.padEnd(6)}${label.padEnd(24)}mean ${(total / list.length).toFixed(2).padStart(6)} ms   median ${at(0.5).padStart(6)}   ` +
        `95% ${at(0.95).padStart(6)}   max ${at(1).padStart(6)}   ${Math.round(solver.stats.nodes / list.length)} positions`,
    );
  }
}
