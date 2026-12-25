/**
 * The game without a picture. Deals, lets the two computer players act at a readable pace, remembers the
 * learner's decisions and takes them back, and collects the coach's opinion in the background.
 *
 * A deal is a starting position plus a log of actions, so any earlier moment can be rebuilt. Everything that
 * makes running work obsolete (a card, a take-back, a new deal) raises `turn`; whoever comes back from an
 * `await` and finds another number there simply stops.
 */
import { SimpleAi } from '../../ai/index.ts';
import type { Ai, PlayAdvice, Strength } from '../../ai/types.ts';
import { type MoveReview, reviewDeclare, reviewPlay } from '../../coach/index.ts';
import {
  type Action,
  apply,
  cardName,
  type GameState,
  newGame,
  nextSeat,
  type Seat,
  toAct,
  tournamentScores,
  viewOf,
} from '../../engine/index.ts';
import type { GameRecord, Settings } from '../progress.ts';
import { memoryQuestion, quizTricks } from './memory.ts';
import { limitFor, NAMES, nameOf, nextWord, type Regular, verb } from './people.ts';
import { reviewBid, reviewSkat, tally } from './review.ts';
import {
  type Advice,
  actionCode,
  adviceAction,
  type Bubble,
  callsOf,
  type Deal,
  type Move,
  type Pace,
  type Prefs,
  positionBefore,
  replayLog,
  type Saved,
  sheetRow,
  skipping,
  type TableState,
  turned,
  wordOf,
} from './state.ts';
import { type Occasion, occasions, speak, verdicts } from './talk.ts';
import { gameDe, gameEn } from './words.ts';

export interface Deps {
  ai: Ai;
  /** With the two choices that may still be open made for the learner. */
  settings: () => Settings & { strength: Strength; auction: 'skip' | 'bid' };
  random: () => number;
  pace: (s: Settings['speed']) => Pace;
  /** How long to wait for a computer player before the rule-of-thumb player steps in. */
  patience: number;
  save: (s: Saved) => void;
  recordGame: (g: GameRecord) => void;
  recordDrill: (id: string, right: boolean, streak: number) => void;
}

const RECENT = 16;
/** Fewer layouts than this, and only because somebody was in a hurry, are not enough to judge a card. */
const ENOUGH = 60;
const SILENT = [null, null, null] as const;

const inTime = <X>(p: Promise<X>, ms: number): Promise<X> =>
  new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('No answer in time.')), ms);
    p.then(resolve, reject).finally(() => clearTimeout(t));
  });

export class Table {
  state: TableState;
  private readonly deps: Deps;
  private readonly simple = new SimpleAi();
  private readonly listeners = new Set<() => void>();
  private turn = 0;
  private count = 0;
  private skip: (() => void) | null = null;
  /** A saying was just heard: give it a moment before the next card. */
  private linger = 0;
  private asleep = false;
  /** What the regulars did in positions of this deal, so that a take-back does not change their minds. */
  private replies = new Map<string, Action>();
  private opinions = new Map<string, Promise<Advice>>();
  private limits = new Map<Seat, number>();
  /** Positions the coach had finished thinking about. */
  private considered = new Set<string>();
  /** Cards played while the coach was still counting. They are judged again when there is time. */
  private rushed: { id: number; game: GameState }[] = [];
  private reviewing: Promise<void> | null = null;
  /** Shorter after a computer player has failed to answer, so that a broken one does not hold up every move. */
  private patience: number;

  constructor(deps: Deps, saved?: Saved | null) {
    this.deps = deps;
    this.patience = deps.patience;
    let deal = saved?.deal ?? null;
    let game: GameState | null = null;
    let bubbles: TableState['bubbles'] = SILENT;
    if (deal)
      try {
        game = replayLog(deal.base, deal.log);
        bubbles = callsOf(game, () => ++this.count);
      } catch {
        deal = game = null;
      }
    this.state = {
      deal,
      game,
      done: null,
      thinking: null,
      shuffling: false,
      advice: null,
      bubbles,
      quiz: null,
      sheet: saved?.sheet ?? [],
      prefs: { wish: 'any', test: false, voice: false, ...saved?.prefs },
      dealer: saved?.dealer ?? (Math.floor(deps.random() * 3) as Seat),
      recent: saved?.recent ?? [],
      streaks: saved?.streaks ?? {},
      event: '',
    };
    this.count += deal?.moves.length ? Math.max(...deal.moves.map((m) => m.id)) : 0;
  }

  // -- outside view -----------------------------------------------------------------------------------------

  subscribe(f: () => void): () => void {
    this.listeners.add(f);
    return () => this.listeners.delete(f);
  }

  /** What has to survive a reload. */
  snapshot(): Saved {
    const { deal, sheet, prefs, dealer, recent, streaks } = this.state;
    return { v: 1, deal, sheet, prefs, dealer, recent, streaks };
  }

  /** The deal is finished and the last trick has been taken away. */
  get over(): boolean {
    return this.state.game?.phase === 'done' && !this.state.done;
  }

  get myTurn(): boolean {
    const { game, quiz } = this.state;
    return !!game && !quiz && !skipping(this.state) && toAct(game) === 0;
  }

  get canTakeBack(): boolean {
    return (this.state.deal?.moves.length ?? 0) > 0;
  }

  // -- dealing ----------------------------------------------------------------------------------------------

  /** A new deal. Without a number the cards are shuffled until the wish fits. */
  async next(opts: { seed?: number; dealer?: Seat } = {}): Promise<void> {
    this.flush();
    const my = ++this.turn;
    this.skip?.();
    const dealer = opts.dealer ?? this.state.dealer;
    this.forget();
    let { seed } = opts;
    if (seed === undefined) {
      this.set({
        shuffling: true,
        deal: null,
        game: null,
        done: null,
        thinking: null,
        advice: null,
        quiz: null,
        bubbles: SILENT,
        event: 'Shuffling.',
      });
      seed = await this.findSeed(dealer, () => my === this.turn);
      if (my !== this.turn) return;
    }
    this.begin(newGame(seed, dealer), null, opts.seed !== undefined);
  }

  /** The same cards once more. The others play as before as long as you do. */
  again(): void {
    const d = this.state.deal;
    if (!d) return;
    this.flush();
    const { base } = d;
    this.begin(
      d.practice === 'puzzle' ? base : newGame(base.seed, base.dealer, base.dealt),
      d.practice === 'puzzle' ? 'puzzle' : 'again',
    );
  }

  /** The same deal from another chair: you get the cards seat `k` had. */
  playAs(k: 1 | 2): void {
    const d = this.state.deal;
    if (!d) return;
    this.flush();
    this.forget();
    this.begin(turned(d.base, k), 'seat');
  }

  /** Start in the middle of a given game. With `start` false the table waits for `wake`. */
  playFrom(g: GameState, start = true): void {
    this.forget();
    if (!start) this.asleep = true;
    this.begin(g, 'puzzle');
  }

  /** Put the cards away and go back to the choices before a deal. */
  leave(): void {
    this.flush();
    this.turn++;
    this.skip?.();
    this.forget();
    this.set({
      deal: null,
      game: null,
      done: null,
      thinking: null,
      shuffling: false,
      advice: null,
      quiz: null,
      bubbles: SILENT,
      event: '',
    });
  }

  private forget(): void {
    // New ones, not emptied ones: an answer that is still on its way must not land in the next deal.
    this.replies = new Map();
    this.opinions = new Map();
    this.limits = new Map();
    this.considered = new Set();
    this.rushed = [];
  }

  /** Waits for a computer player, but not for ever. */
  private async wait<X>(p: Promise<X>, times = 1): Promise<X> {
    try {
      const x = await inTime(p, this.patience * times);
      this.patience = this.deps.patience;
      return x;
    } catch (e) {
      this.patience = Math.max(this.patience / 4, Math.min(600, this.deps.patience));
      throw e;
    }
  }

  private begin(base: GameState, practice: Deal['practice'], given = practice !== null): void {
    const { random, settings } = this.deps;
    const skip = base.phase === 'bidding' && settings().auction === 'skip';
    const deal: Deal = {
      base,
      log: [],
      moves: [],
      practice,
      scored: false,
      recorded: false,
      closed: false,
      takenBack: 0,
      talkLeft: random() < 0.4 ? 2 : 1,
      heard: [],
      quizAfter: quizTricks(random),
      lastQuiz: '',
      skip,
      given,
    };
    this.linger = 0;
    this.set({
      deal,
      game: base,
      done: null,
      thinking: null,
      shuffling: false,
      advice: null,
      quiz: null,
      bubbles: callsOf(base, () => ++this.count),
      event: skip ? 'Shuffling.' : 'New cards.',
    });
    void this.run();
  }

  private newSeed = (): number => 1 + Math.floor(this.deps.random() * 99_999);

  /** Looks for a deal that fits the wish: quickly by rule of thumb, then with the real estimate. */
  private async findSeed(dealer: Seat, live: () => boolean): Promise<number> {
    const { wish } = this.state.prefs;
    if (wish === 'any') return this.newSeed();
    const until = Date.now() + 5000;
    let candidate = 0;
    for (let i = 0; i < 400 && live(); i++) {
      const seed = this.newSeed();
      const g = newGame(seed, dealer);
      const quick = await Promise.all(
        ([0, 1, 2] as Seat[]).map(async (s) => (await this.simple.bid(viewOf(g, s))).limit),
      );
      const others = Math.max(quick[1]!, quick[2]!);
      if (wish === 'alone' ? quick[0]! < 18 || quick[0]! <= others : others < 18 || quick[0]! >= others)
        continue;
      candidate = seed;
      if (Date.now() > until) break;
      this.limits = new Map();
      try {
        const mine = (await this.wait(this.deps.ai.bid(viewOf(g, 0), 'master'))).limit;
        if (wish === 'alone' ? mine < 18 : mine >= others) continue;
        const top = Math.max(await this.limitOf(g, 1), await this.limitOf(g, 2));
        if (wish === 'alone' ? mine > top : top >= 18 && mine < top) return seed;
      } catch {
        break;
      }
    }
    this.limits = new Map();
    return candidate || this.newSeed();
  }

  // -- the learner ------------------------------------------------------------------------------------------

  /** The learner's word, declaration or card. Returns the reason if it is not possible. */
  act(a: Action): string | null {
    const { game: g, deal: d, quiz, done } = this.state;
    if (!g || !d || quiz || skipping(this.state)) return 'Not now.';
    if (toAct(g) !== 0 && !(a.type === 'concede' && g.declarer === 0)) return 'It is not your turn yet.';
    try {
      apply(g, a);
    } catch (e) {
      return (e as Error).message;
    }
    if (done && this.quizDue()) {
      // The table has a question first; the trick is cleared away at once and the question appears.
      this.skip?.();
      return null;
    }
    this.turn++;
    this.skip?.();
    const move: Move = { id: ++this.count, at: d.log.length, action: a, advice: null, review: null };
    const key = this.key();
    this.commit(a, 0, move);
    if (a.type !== 'concede') void this.judge(move, g, key);
    void this.run();
    return null;
  }

  /** Back to the learner's previous decision, whatever has happened since. */
  takeBack(): void {
    const m = this.state.deal?.moves.at(-1);
    if (m) this.rewind(m.id);
  }

  /** Back to one particular decision. After the deal has been scored this is practice. */
  rewind(id: number): void {
    const d = this.state.deal;
    const m = d?.moves.find((x) => x.id === id);
    if (!d || !m) return;
    this.flush();
    this.turn++;
    this.skip?.();
    const log = d.log.slice(0, m.at);
    const game = replayLog(d.base, log);
    const scored = this.state.deal!.scored;
    this.linger = 0;
    this.set({
      deal: {
        ...this.state.deal!,
        log,
        moves: d.moves.filter((x) => x.at < m.at),
        practice: scored ? 'rewind' : d.practice,
        closed: false,
        takenBack: d.takenBack + 1,
      },
      game,
      done: null,
      thinking: null,
      advice: null,
      quiz: null,
      bubbles: callsOf(game, () => ++this.count),
      event: 'Taken back.',
    });
    void this.run();
  }

  /** Ends the current pause. */
  hurry(): void {
    this.linger = 0;
    this.skip?.();
  }

  /** Removes what has been read. A word of the auction stays as long as the auction runs. */
  hush(n: number): void {
    const auction = this.state.game?.phase !== 'play';
    const bubbles = this.state.bubbles.map((b) =>
      b?.n !== n ? b : b.call && auction ? (b.say ? { ...b, say: null } : b) : null,
    ) as [Bubble | null, Bubble | null, Bubble | null];
    if (bubbles.some((b, i) => b !== this.state.bubbles[i])) this.set({ bubbles });
  }

  /** Somebody at the table comments on the silence. */
  nudge(): void {
    if (this.myTurn && this.state.game?.phase === 'play' && !this.state.bubbles.some((b) => b?.say))
      this.talk([{ cue: 'slow', by: [2, 1], chance: 1 }], true);
  }

  answer(i: number): void {
    const { quiz, streaks, deal } = this.state;
    if (!quiz || quiz.picked !== null || !deal) return;
    const right = i === quiz.q.answer;
    const streak = right ? (streaks[quiz.q.id] ?? 0) + 1 : 0;
    this.set({ quiz: { ...quiz, picked: i }, streaks: { ...streaks, [quiz.q.id]: streak } });
    this.deps.recordDrill(quiz.q.id, right, streak);
  }

  closeQuiz(): void {
    if (!this.state.quiz) return;
    this.set({ quiz: null });
    void this.run();
  }

  setPrefs(p: Partial<Prefs>): void {
    this.set({ prefs: { ...this.state.prefs, ...p } });
  }

  clearSheet(): void {
    this.set({ sheet: [] });
  }

  // -- the loop ---------------------------------------------------------------------------------------------

  /** Stop while nobody is looking (another tab of the app is open). */
  sleep(): void {
    this.asleep = true;
    this.turn++;
    this.skip?.();
    this.set({ thinking: null });
  }

  /** Go on, also after a reload. */
  wake(): void {
    this.asleep = false;
    if (this.state.shuffling) this.set({ shuffling: false });
    const { deal, game } = this.state;
    if (!deal || !game) return;
    // Opinions that had not arrived before the page went away.
    for (const m of deal.moves)
      if (!m.advice && m.action.type !== 'concede') {
        const before = positionBefore(deal, m);
        void this.judge(m, before, this.key(m.at));
      }
    void this.run();
  }

  private async run(): Promise<void> {
    if (this.asleep) return;
    const my = ++this.turn;
    const live = (): boolean => my === this.turn;
    if (!(await this.clearTrick(live))) return;
    for (;;) {
      const g = this.state.game;
      if (!g || this.state.quiz) return;
      const { deal } = this.state;
      // Nobody wanted these cards, and the learner has not seen them: deal again.
      if (g.phase === 'done' && g.declarer === null && deal?.skip && !deal.given) return void this.next();
      if (g.phase === 'done') return this.finish();
      const seat = toAct(g)!;
      if (skipping(this.state)) {
        const a = seat === 0 ? await this.standIn(g) : await this.reply(g, seat);
        if (!live()) return;
        this.commit(a, seat);
        continue;
      }
      if (seat === 0) {
        const key = this.key();
        const base = this.state.deal?.base;
        this.opinion(g, key).then((advice) => {
          if (this.state.deal?.base !== base || this.key() !== key || !this.myTurn) return;
          this.set({ advice });
          void this.reconsider();
        });
        return;
      }
      this.set({ thinking: seat });
      const pace = this.deps.pace(this.deps.settings().speed);
      const [a] = await Promise.all([
        this.reply(g, seat),
        this.pause(g.phase === 'bidding' ? pace.word : pace.card),
      ]);
      if (!live()) return;
      this.commit(a, seat);
      if (!(await this.clearTrick(live))) return;
    }
  }

  /** Lets a finished trick lie for a moment and moves it to the winner. False if somebody else has taken over. */
  private async clearTrick(live: () => boolean): Promise<boolean> {
    const { done } = this.state;
    if (!done) return live();
    const pace = this.deps.pace(this.deps.settings().speed);
    await this.pause(pace.trick);
    if (!live()) return false;
    this.set({ done: { ...done, leaving: true } });
    await this.pause(pace.sweep);
    if (!live()) return false;
    // The announcement has been read by now.
    const bubbles = this.state.bubbles.map((b) => (b?.call ? (b.say ? { ...b, call: null } : null) : b));
    this.set({ done: null, bubbles: bubbles as [Bubble | null, Bubble | null, Bubble | null] });
    if (!this.quizDue()) return true;
    const { game, deal } = this.state;
    const q = memoryQuestion(viewOf(game!, 0), this.deps.random, deal!.lastQuiz);
    const n = game!.tricks.length;
    this.set({
      deal: {
        ...deal!,
        quizAfter: deal!.quizAfter.filter((x) => x > n),
        lastQuiz: q?.id ?? deal!.lastQuiz,
      },
      quiz: q ? { q, picked: null } : null,
    });
    return !q;
  }

  private quizDue(): boolean {
    const { prefs, deal, game } = this.state;
    if (!prefs.test || !this.deps.settings().tracker || !deal || game?.phase !== 'play') return false;
    const n = game.tricks.length;
    return deal.quizAfter.some((x) => x <= n) && game.trick.length === 0;
  }

  private pause(ms: number): Promise<void> {
    const wait = ms > 0 ? ms + this.linger : 0;
    this.linger = 0;
    if (wait === 0) return Promise.resolve();
    return new Promise((resolve) => {
      const end = (): void => {
        clearTimeout(timer);
        if (this.skip === end) this.skip = null;
        resolve();
      };
      const timer = setTimeout(end, wait);
      this.skip = end;
    });
  }

  /** Identifies a position within the deal. */
  private key(at = this.state.deal?.log.length ?? 0): string {
    return (this.state.deal?.log.slice(0, at) ?? []).map(actionCode).join(' ');
  }

  private async reply(g: GameState, seat: Regular): Promise<Action> {
    const key = this.key();
    const { replies } = this;
    const known = replies.get(key);
    if (known) return known;
    const v = viewOf(g, seat);
    let a: Action;
    try {
      const { ai, settings } = this.deps;
      a =
        g.phase === 'bidding'
          ? nextWord(g.bidding, await this.limitOf(g, seat))
          : await this.wait(ai.act(v, settings().strength));
      apply(g, a);
    } catch {
      a = await this.simple.act(v);
    }
    replies.set(key, a);
    return a;
  }

  /** Speaks for the learner in a skipped auction, picks up the skat and names the game. */
  private async standIn(g: GameState): Promise<Action> {
    const a = adviceAction(g, await this.opinion(g, this.key()));
    try {
      if (a) {
        apply(g, a);
        return a;
      }
    } catch {
      /* the rule-of-thumb player always finds something legal */
    }
    return this.simple.act(viewOf(g, 0));
  }

  /** How high a regular goes with these cards. Decided once per deal. */
  private async limitOf(g: GameState, seat: Regular): Promise<number> {
    const { limits } = this;
    const known = limits.get(seat);
    if (known !== undefined) return known;
    const { ai, settings } = this.deps;
    const limit = limitFor(seat, await this.wait(ai.bid(viewOf(g, seat), settings().strength)));
    limits.set(seat, limit);
    return limit;
  }

  /** What the coach thinks about a position in which the learner decides. */
  private opinion(g: GameState, key: string): Promise<Advice> {
    const { considered } = this;
    let p = this.opinions.get(key);
    if (!p) {
      p = this.consider(g);
      this.opinions.set(key, p);
      p.then(() => considered.add(key));
    }
    return p;
  }

  private async consider(g: GameState): Promise<Advice> {
    const v = viewOf(g, 0);
    const ask = async (ai: Ai): Promise<Advice> => {
      if (g.phase === 'bidding') return { kind: 'bid', data: await ai.bid(v, 'master') };
      if (g.phase === 'skat') return { kind: 'skat', data: await ai.skat(v, 'master') };
      if (g.phase === 'declare') return { kind: 'declare', data: await ai.declare(v, 'master') };
      return { kind: 'play', data: await ai.play(v, 'master') };
    };
    try {
      return await this.wait(ask(this.deps.ai), 2);
    } catch {
      return ask(this.simple);
    }
  }

  private async judge(move: Move, g: GameState, key: string): Promise<void> {
    const base = this.state.deal?.base;
    const inHurry = !this.considered.has(key);
    const advice = await this.opinion(g, key);
    if (this.state.deal?.base !== base) return;
    if (inHurry && advice.kind === 'play' && thin(advice.data)) {
      this.rushed.push({ id: move.id, game: g });
      if (this.over) void this.reconsider();
    } else this.attach(move.id, g, advice);
  }

  private attach(id: number, g: GameState, advice: Advice): void {
    const d = this.state.deal;
    const move = d?.moves.find((m) => m.id === id);
    if (!d || !move) return;
    let review: MoveReview | null = null;
    try {
      review = judgement(g, move.action, advice);
    } catch {
      /* the coach has nothing to say about this one */
    }
    this.set({ deal: { ...d, moves: d.moves.map((m) => (m.id === id ? { ...m, advice, review } : m)) } });
  }

  /** Judges the rushed cards with a full count while nobody is waiting. Stops as soon as somebody plays on. */
  private reconsider(): Promise<void> {
    this.reviewing ??= this.judgeAgain().finally(() => {
      this.reviewing = null;
    });
    return this.reviewing;
  }

  private async judgeAgain(): Promise<void> {
    const base = this.state.deal?.base;
    while (this.rushed.length && this.state.deal?.base === base) {
      const { turn } = this;
      const { id, game } = this.rushed[0]!;
      const there = this.state.deal?.moves.some((m) => m.id === id);
      const advice = there ? await this.consider(game) : null;
      if (this.state.deal?.base !== base) return;
      // Interrupted once more: leave it for the next quiet moment.
      if (advice?.kind === 'play' && turn !== this.turn && thin(advice.data)) return;
      this.rushed.shift();
      if (advice) this.attach(id, game, advice);
    }
  }

  // -- applying an action -----------------------------------------------------------------------------------

  private commit(a: Action, seat: Seat, move?: Move): void {
    const before = this.state.game!;
    const d = this.state.deal!;
    const game = apply(before, a);
    const last = game.tricks.length > before.tricks.length ? game.tricks.at(-1)! : null;
    this.set({
      deal: { ...d, log: [...d.log, a], moves: move ? [...d.moves, move] : d.moves },
      game,
      done: last
        ? {
            leader: last.leader,
            cards: last.cards,
            winner: last.winner,
            points: last.points,
            leaving: false,
          }
        : null,
      thinking: null,
      advice: null,
      bubbles: this.heardAfter(seat, a, game),
      event: eventOf(seat, a, game),
    });
    if (a.type !== 'concede' && !skipping({ deal: d, game: before }))
      this.talk(occasions(before, seat, a, game));
  }

  private heardAfter(seat: Seat, a: Action, game: GameState): TableState['bubbles'] {
    const out = [...this.state.bubbles] as [Bubble | null, Bubble | null, Bubble | null];
    const put = (call: Bubble['call']): void => {
      out[seat] = { n: ++this.count, seat, call, say: null };
    };
    if (a.type === 'bid' || a.type === 'hold' || a.type === 'pass')
      put(wordOf(seat, a.type, a.type === 'bid' ? a.value : game.bidding.value));
    if (a.type === 'pickup') return SILENT;
    if (a.type === 'declare') {
      out[0] = out[1] = out[2] = null;
      put({ de: gameDe(game.contract!), en: gameEn(game.contract!) });
    }
    return out;
  }

  /** One or two sayings per deal, no more. `extra` may use the second one even if the deal had only one. */
  private talk(all: readonly Occasion[], extra = false): void {
    const d = this.state.deal;
    if (!d || (extra ? d.heard.length > 1 : d.talkLeft <= 0)) return;
    const { chatter, coarse } = this.deps.settings();
    const line = speak(all, { chatter, coarse, recent: this.state.recent, random: this.deps.random });
    if (!line) return;
    const bubbles = [...this.state.bubbles] as [Bubble | null, Bubble | null, Bubble | null];
    const old = bubbles[line.seat];
    bubbles[line.seat] = {
      n: ++this.count,
      seat: line.seat,
      call: old?.call ?? null,
      say: line.saying.id,
    };
    this.linger = 1100;
    this.set({
      bubbles,
      recent: [...this.state.recent, line.saying.id].slice(-RECENT),
      deal: {
        ...d,
        talkLeft: d.talkLeft - 1,
        heard: [...d.heard, { seat: line.seat, id: line.saying.id }],
      },
    });
  }

  // -- the end ----------------------------------------------------------------------------------------------

  private finish(): void {
    const { game: g, deal: d, sheet } = this.state;
    if (!g || !d) return;
    if (!d.closed) {
      const counts = !d.scored && !d.practice;
      this.set({
        deal: { ...d, closed: true, scored: d.scored || counts },
        ...(counts ? { sheet: [...sheet, sheetRow(g, d.takenBack)], dealer: nextSeat(g.dealer) } : {}),
        event: g.result
          ? `${nameOf(g.declarer!)} played alone and ${g.result.won ? 'won' : 'lost'}. ${g.result.reason}`
          : 'Everybody passed.',
      });
      this.talk(verdicts(g), true);
    }
    void this.settle();
  }

  /** Lets the coach finish, so that all verdicts go into the history as well, and then writes the deal down. */
  private async settle(): Promise<void> {
    const base = this.state.deal?.base;
    await Promise.allSettled([...this.opinions.values()]);
    while (this.rushed.length && this.over && this.state.deal?.base === base) await this.reconsider();
    const d = this.state.deal;
    if (d?.base === base && d?.closed) this.flush();
  }

  /** Writes a finished deal into the history, once. */
  private flush(): void {
    const { deal: d, game: g } = this.state;
    if (!d || !g || !d.scored || d.recorded) return;
    const r = g.result;
    const plays = d.moves.filter((m) => m.action.type === 'play').map((m) => m.review);
    this.set({ deal: { ...d, recorded: true } });
    this.deps.recordGame({
      seed: g.seed,
      dealer: g.dealer,
      at: Date.now(),
      declarer: r ? g.declarer : null,
      won: r?.won ?? false,
      scores: (r ? tournamentScores(g.declarer!, 3, r) : [0, 0, 0]) as [number, number, number],
      verdicts: tally(plays),
    });
  }

  private set(patch: Partial<TableState>): void {
    const old = this.state;
    this.state = { ...old, ...patch };
    const s = this.state;
    if (
      s.deal !== old.deal ||
      s.sheet !== old.sheet ||
      s.prefs !== old.prefs ||
      s.dealer !== old.dealer ||
      s.streaks !== old.streaks
    )
      this.deps.save(this.snapshot());
    for (const f of [...this.listeners]) f();
  }
}

const thin = (a: PlayAdvice): boolean => a.samples > 0 && a.samples < ENOUGH && a.options.length > 1;

/** The coach's verdict on one decision. */
export function judgement(g: GameState, a: Action, advice: Advice): MoveReview | null {
  const v = viewOf(g, 0);
  if (advice.kind === 'bid' && (a.type === 'bid' || a.type === 'hold' || a.type === 'pass'))
    return reviewBid(v, a, advice.data);
  if (advice.kind === 'skat') return reviewSkat(v, a, advice.data);
  if (advice.kind === 'declare' && a.type === 'declare')
    return reviewDeclare(v, { contract: a.contract, discard: a.discard ?? null }, advice.data);
  if (advice.kind === 'play' && a.type === 'play') return reviewPlay(v, a.card, advice.data, NAMES);
  return null;
}

function eventOf(seat: Seat, a: Action, g: GameState): string {
  switch (a.type) {
    case 'bid':
      return `${verb(seat, 'say', 'says')} ${a.value}.`;
    case 'hold':
      return `${verb(seat, 'say', 'says')} yes to ${g.bidding.value}.`;
    case 'pass':
      return `${verb(seat, 'pass', 'passes')}.`;
    case 'pickup':
      return `${verb(seat, 'pick', 'picks')} up the skat.`;
    case 'declare':
      return `${verb(seat, 'play', 'plays')} ${gameEn(a.contract)}.`;
    case 'concede':
      return `${verb(seat, 'give', 'gives')} up.`;
    case 'kontra':
      return `${verb(seat, 'say', 'says')} Kontra.`;
    case 're':
      return `${verb(seat, 'answer', 'answers')} with Re.`;
    case 'push':
      return `${verb(seat, 'pass', 'passes')} two cards on.`;
    case 'shove':
      return `${verb(seat, 'pass', 'passes')} the skat on unseen.`;
    case 'play': {
      const t = g.trick.length === 0 ? g.tricks.at(-1) : undefined;
      const card = `${verb(seat, 'play', 'plays')} the ${cardName(a.card)}.`;
      return t ? `${card} ${verb(t.winner, 'take', 'takes')} the trick, ${t.points} points.` : card;
    }
  }
}
