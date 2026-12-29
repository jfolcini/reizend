/**
 * Strength of the computer players.
 *
 *   node scripts/bench-ai.ts self [deals] [strength] [layouts]      one strength against itself: win rates, calibration
 *   node scripts/bench-ai.ts duel <a> <b> [deals] [layouts]         duplicate match: every deal is played six times
 *   node scripts/bench-ai.ts ramsch <a> <b> [deals] [plain|push]    the same in deals that nobody wants to play
 *   node scripts/bench-ai.ts kontra [times] [strength]              what Kontra and Re bring: such games played with and without a word
 *   node scripts/bench-ai.ts time [deals] [slowdown]                time per decision with the settings of the app; with a slowdown of
 *                                                                   5 the budgets are cut to a fifth and the times multiplied by 5,
 *                                                                   which shows what a device five times slower would do
 *
 * In a duel each deal is played with one seat taken by `a` and two by `b`, and the other way round, for each of the three seats.
 * The cards are the same for everybody, so the luck of the deal cancels. Reported is the score per deal of a single
 * seat, a minus b: on a tournament sheet (value ± 50 for the declarer, 40 for each defender of a lost game), in a Ramsch on the pub
 * sheet against the average of the two others.
 *
 * The master level normally thinks up to a second per card. [layouts] caps the layouts per card so that a few hundred deals
 * take minutes, not hours; results for the full level can only be better. A Ramsch is always played with all layouts of the app.
 */
import { DirectAi, LEVELS } from '../src/ai/direct.ts'
import type { DeclareAdvice, Strength } from '../src/ai/types.ts'
import {
  type Action,
  announcements,
  apply,
  GAME_NAME,
  type GameState,
  highestBidOf,
  NULL,
  newGame,
  PUB_RULES,
  positionOf,
  type Seat,
  toAct,
  tournamentScores,
  type View,
  viewOf,
} from '../src/engine/index.ts'

type Players = [Strength, Strength, Strength]
const SEATS: readonly Seat[] = [0, 1, 2]
const NO_LIMIT = Number.POSITIVE_INFINITY

/** Takes the clock away, so that a busy machine changes nothing, and caps the layouts of the master instead. */
function limit(layouts: number): void {
  for (const level of Object.values(LEVELS)) {
    level.play = { ...level.play, budget: NO_LIMIT }
    level.declare = { ...level.declare, budget: NO_LIMIT }
    level.ramsch = { ...level.ramsch, budget: NO_LIMIT }
    level.kontra = { ...level.kontra, budget: NO_LIMIT }
  }
  LEVELS.master.play = {
    ...LEVELS.master.play,
    layouts,
    deals: Math.max(500, 40 * layouts),
    exact: 3,
  }
}

/** Mean and standard error. */
function mean(x: readonly number[]): { m: number; se: number } {
  const m = x.reduce((a, b) => a + b, 0) / Math.max(1, x.length)
  const v = x.reduce((a, b) => a + (b - m) ** 2, 0) / Math.max(1, x.length - 1)
  return { m, se: Math.sqrt(v / Math.max(1, x.length)) }
}
const show = (x: readonly number[], factor = 1, digits = 1): string => {
  const { m, se } = mean(x)
  return `${(factor * m).toFixed(digits)} ± ${(factor * se).toFixed(digits)}`
}

/** Plays on from any point of a deal. */
async function playOn(
  start: GameState,
  players: Players,
  ai: DirectAi,
  watch?: (v: View, a: Action, d?: DeclareAdvice) => void,
): Promise<GameState> {
  let g = start
  for (let seat = toAct(g); g.phase !== 'done' && seat !== null; seat = toAct(g)) {
    const v = viewOf(g, seat)
    if (g.phase === 'declare' && watch) {
      const advice = await ai.declare(v, players[seat])
      const best = advice.options[0]!
      const a: Action = { type: 'declare', contract: best.contract, discard: best.discard! }
      watch(v, a, advice)
      g = apply(g, a)
      continue
    }
    const a = await ai.act(v, players[seat])
    watch?.(v, a)
    g = apply(g, a)
  }
  return g
}
const newDeal = (seed: number): GameState => newGame(seed, (seed % 3) as Seat)

async function self(deals: number, strength: Strength, layouts: number): Promise<void> {
  limit(layouts)
  const ai = new DirectAi()
  interface Row {
    kind: string
    seat: string
    rivals: number
    said: number
    won: number
    score: number
  }
  const rows: Row[] = []
  let passed = 0
  for (let i = 0; i < deals; i++) {
    let said = Number.NaN
    const g = await playOn(
      newDeal(1_000_000 + i),
      [strength, strength, strength],
      ai,
      (_v, _a, d) => {
        if (d) said = d.options[0]!.win
      },
    )
    if (!g.result || g.declarer === null) {
      passed++
      continue
    }
    const c = g.contract!
    const kind = `${GAME_NAME[c.game]}${c.hand ? ' hand' : ''}${c.game === NULL && c.ouvert ? ' open' : ''}`
    const rivals = SEATS.filter((s) => s !== g.declarer && highestBidOf(g.bidding, s) > 0).length
    rows.push({
      kind,
      seat: positionOf(g.declarer, g.dealer),
      rivals,
      said,
      won: g.result.won ? 1 : 0,
      score: g.result.score,
    })
  }
  console.log(`${strength}, ${layouts} layouts per card, ${deals} deals`)
  console.log(`passed in ${((100 * passed) / deals).toFixed(1)}%`)
  console.log(
    `declarers win ${show(
      rows.map((r) => r.won),
      100,
    )} %`,
  )
  const by = (label: string, key: (r: Row) => string): void => {
    for (const k of [...new Set(rows.map(key))].toSorted()) {
      const r = rows.filter((x) => key(x) === k)
      const said = r.filter((x) => !Number.isNaN(x.said))
      const estimate =
        said.length > 0 ? `   expected ${(100 * mean(said.map((x) => x.said)).m).toFixed(0)} %` : ''
      console.log(
        `  ${label} ${k.padEnd(12)} ${String(r.length).padStart(4)} games   won ${show(
          r.map((x) => x.won),
          100,
        ).padStart(11)} %${estimate}   score ${show(r.map((x) => x.score))}`,
      )
    }
  }
  by('game', (r) => r.kind)
  by('seat', (r) => r.seat)
  by('rivals', (r) => String(r.rivals))
  by('said', (r) =>
    Number.isNaN(r.said) ? 'hand game' : `${Math.min(9, Math.floor(r.said * 10))}0s %`,
  )
}

/** One deal, played so that each strength holds every hand once alone against two of the other. Returns a minus b per deal and seat. */
async function sixTimes(
  a: Strength,
  b: Strength,
  score: (players: Players) => Promise<readonly number[]>,
): Promise<number> {
  let sum = 0
  for (const s of SEATS)
    for (const [one, two] of [
      [a, b],
      [b, a],
    ] as const) {
      const players: Players = [two, two, two]
      players[s] = one
      const sheet = await score(players)
      const own = sheet[s] ?? 0
      // The single player against the average of the two others.
      const others = (sheet.reduce((x, y) => x + y, 0) - own) / 2
      sum += (one === a ? 1 : -1) * (own - others)
    }
  return sum / 6
}

async function duel(a: Strength, b: Strength, deals: number, layouts: number): Promise<void> {
  limit(layouts)
  const ai = new DirectAi()
  const difference: number[] = []
  for (let i = 0; i < deals; i++)
    difference.push(
      await sixTimes(a, b, async (players) => {
        const g = await playOn(newDeal(2_000_000 + i), players, ai)
        return g.result && g.declarer !== null ? tournamentScores(g.declarer, 3, g.result) : []
      }),
    )
  console.log(
    `${a} against ${b}: ${show(difference)} points per deal and seat (${deals} deals, each played six times)`,
  )
}

/** The auction, with everybody at club level: how the deal stands when the first card or the skat is due. */
async function auction(
  g: GameState,
  ai: DirectAi,
  strength: Strength = 'club',
): Promise<GameState> {
  let h = g
  for (let seat = toAct(h); h.phase === 'bidding' && seat !== null; seat = toAct(h))
    h = apply(h, await ai.act(viewOf(h, seat), strength))
  return h
}

async function ramsch(
  a: Strength,
  b: Strength,
  deals: number,
  kind: 'plain' | 'push',
): Promise<void> {
  limit(LEVELS.master.play.layouts)
  const ai = new DirectAi()
  const difference: number[] = []
  for (let seed = 4_000_000; difference.length < deals; seed++) {
    const g = await auction(
      newGame(seed, (seed % 3) as Seat, undefined, { kontra: 'off', ramsch: kind }),
      ai,
    )
    if (!g.ramsch) continue // Somebody wants to play alone.
    difference.push(
      await sixTimes(
        a,
        b,
        async (players) => (await playOn(g, players, ai)).ramsch?.result?.scores ?? [],
      ),
    )
  }
  console.log(
    `${a} against ${b} in a Ramsch (${kind}): ${show(difference)} points per deal and seat (${deals} deals, each played six times)`,
  )
}

/** Asks both defenders for a Kontra, then the declarer for a Re. Null if nobody says a word. */
async function speak(g: GameState, strength: Strength, ai: DirectAi): Promise<GameState | null> {
  for (const a of announcements(g)) {
    if (a.type !== 'kontra' || !(await ai.kontra(viewOf(g, a.seat), strength)).say) continue
    const doubled = apply(g, a)
    const answer = await ai.kontra(viewOf(doubled, g.declarer!), strength)
    return answer.say ? apply(doubled, { type: 're' }) : doubled
  }
  return null
}

async function kontra(times: number, strength: Strength): Promise<void> {
  limit(20)
  const ai = new DirectAi()
  const players: Players = [strength, strength, strength]
  const rows: { quiet: boolean; loud: boolean; re: boolean; earned: number }[] = []
  let games = 0
  for (let seed = 5_000_000; rows.length < times; seed++) {
    let g = await auction(newGame(seed, (seed % 3) as Seat, undefined, PUB_RULES), ai, strength)
    if (g.declarer === null) continue
    while (g.phase === 'skat' || g.phase === 'declare')
      g = apply(g, await ai.act(viewOf(g, g.declarer!), strength))
    if (g.phase !== 'play') continue // Overbid with the skat in hand.
    games++
    const doubled = await speak(g, strength, ai)
    if (!doubled) continue
    const quiet = (await playOn({ ...g, rules: { ...g.rules, kontra: 'off' } }, players, ai))
      .result!
    const loud = (await playOn(doubled, players, ai)).result!
    rows.push({
      quiet: quiet.won,
      loud: loud.won,
      re: doubled.kontra?.re ?? false,
      earned: quiet.score - loud.score,
    })
  }
  type Row = (typeof rows)[number]
  const share = (of: readonly Row[], test: (r: Row) => boolean): string => {
    const hits = of.map((r) => (test(r) ? 1 : 0))
    return hits.length > 0 ? `${show(hits, 100)} %` : 'no game'
  }
  const answered = rows.filter((r) => r.re)
  console.log(
    `${strength}: Kontra in ${((100 * rows.length) / games).toFixed(1)} % of ${games} games`,
  )
  console.log(
    `  declarer wins ${share(rows, (r) => r.quiet)} if nobody says it, ${share(rows, (r) => r.loud)} once it has been said`,
  )
  console.log(
    `  Re in ${share(rows, (r) => r.re)}, and then he wins ${share(answered, (r) => r.loud)}`,
  )
  console.log(
    `  a Kontra earns the defenders ${show(rows.map((r) => r.earned))} points, Re and everything else included`,
  )
}

async function time(deals: number, slowdown: number): Promise<void> {
  for (const level of Object.values(LEVELS)) {
    level.play = { ...level.play, budget: level.play.budget / slowdown }
    level.declare = { ...level.declare, budget: level.declare.budget / slowdown }
  }
  const ai = new DirectAi()
  for (const strength of ['beginner', 'club', 'master'] as const) {
    const times = new Map<string, number[]>()
    for (let i = -2; i < deals; i++) {
      let g = newGame(3_000_000 + i, (Math.abs(i) % 3) as Seat)
      while (g.phase !== 'done') {
        const v = viewOf(g, toAct(g)!)
        const kind =
          g.phase === 'play' ? (g.tricks.length < 3 ? 'card, tricks 1-3' : 'card, later') : g.phase
        const start = performance.now()
        const a = await ai.act(v, strength)
        // The first two deals only warm up the compiler.
        const ms = slowdown * (performance.now() - start)
        if (i >= 0) times.set(kind, [...(times.get(kind) ?? []), ms])
        g = apply(g, a)
      }
    }
    for (const [kind, x] of times) {
      x.sort((a, b) => a - b)
      const at = (q: number): string =>
        x[Math.min(x.length - 1, Math.floor(q * x.length))]!.toFixed(1)
      console.log(
        `${strength.padEnd(9)} ${kind.padEnd(17)} mean ${mean(x).m.toFixed(1).padStart(6)} ms   median ${at(0.5).padStart(6)}   ` +
          `95% ${at(0.95).padStart(6)}   max ${at(1).padStart(6)}   (${x.length})`,
      )
    }
  }
}

const [mode = 'self', first, second, third, fourth] = process.argv.slice(2)
const strengthOf = (text: string | undefined, usual: Strength): Strength => {
  if (text === undefined) return usual
  if (text === 'beginner' || text === 'club' || text === 'master') return text
  throw new Error(`"${text}" is not a strength: beginner, club or master.`)
}
switch (mode) {
  case 'time': {
    await time(Number(first ?? 20), Number(second ?? 1))
    break
  }
  case 'duel': {
    await duel(
      strengthOf(first, 'master'),
      strengthOf(second, 'club'),
      Number(third ?? 100),
      Number(fourth ?? 20),
    )
    break
  }
  case 'ramsch': {
    await ramsch(
      strengthOf(first, 'master'),
      strengthOf(second, 'club'),
      Number(third ?? 100),
      fourth === 'push' ? 'push' : 'plain',
    )
    break
  }
  case 'kontra': {
    await kontra(Number(first ?? 100), strengthOf(second, 'club'))
    break
  }
  case 'self': {
    await self(Number(first ?? 200), strengthOf(second, 'master'), Number(third ?? 20))
    break
  }
  default: {
    throw new Error(`"${mode}" is not a mode. The top of this file lists them.`)
  }
}
