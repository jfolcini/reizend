/**
 * Talks to the computer player in its worker. If there is no worker, if it cannot start (some hosts forbid blob workers)
 * or if it dies, the same code runs in the page, in short slices so that the page stays usable. Callers never notice.
 */
import type { Action, GameState, View } from '../engine/index.ts';
import { DirectAi } from './direct.ts';
import type {
  Ai,
  BidAdvice,
  DeclareAdvice,
  KontraAdvice,
  OpenValue,
  PlayAdvice,
  PushAdvice,
  SkatAdvice,
  Strength,
} from './types.ts';

export type Method = 'bid' | 'skat' | 'declare' | 'push' | 'kontra' | 'play' | 'act' | 'openValues' | 'hurry';
export interface Request {
  id: number;
  method: Method;
  args: unknown[];
}
export interface Reply {
  id: number;
  result?: unknown;
  error?: string;
}
interface Waiting extends Request {
  resolve: (value: unknown) => void;
  reject: (reason: Error) => void;
}

/** A worker that has not said hello after this many milliseconds will not come. */
const PATIENCE = 8000;

const inPage = (): DirectAi => new DirectAi(() => new Promise((resolve) => setTimeout(resolve, 0)));

export class WorkerAi implements Ai {
  private worker: Worker | null = null;
  private local: DirectAi | null = null;
  private ready = false;
  private closed = false;
  private readonly waiting = new Map<number, Waiting>();
  private nextId = 1;
  private timer: ReturnType<typeof setTimeout> | undefined;

  /** `source` delivers the worker's code; tests pass their own, the app uses the bundled one. */
  constructor(
    source: () => Promise<string> = async () => (await import('virtual:ai-worker')).default,
    start: (code: string) => Worker = startFromBlob,
  ) {
    source()
      .then((code) => {
        if (this.closed) return;
        const worker = start(code);
        this.worker = worker;
        worker.onmessage = (e: MessageEvent<Reply>) => this.receive(e.data);
        worker.onerror = () => this.giveUp();
        worker.onmessageerror = () => this.giveUp();
        this.timer = setTimeout(() => {
          if (!this.ready) this.giveUp();
        }, PATIENCE);
      })
      .catch(() => this.giveUp());
  }

  private receive(reply: Reply): void {
    if (reply.id === 0) {
      this.ready = true;
      clearTimeout(this.timer);
      for (const w of this.waiting.values()) this.send(w);
      return;
    }
    const w = this.waiting.get(reply.id);
    if (!w) return;
    this.waiting.delete(reply.id);
    if (reply.error === undefined) w.resolve(reply.result);
    else w.reject(new Error(reply.error));
  }

  private send(w: Request): void {
    this.worker!.postMessage({ id: w.id, method: w.method, args: w.args } satisfies Request);
  }

  /** Continues in the page, starting with everything the worker still owes. */
  private giveUp(): void {
    if (this.local || this.closed) return;
    clearTimeout(this.timer);
    this.worker?.terminate();
    this.worker = null;
    this.local = inPage();
    const open = [...this.waiting.values()];
    this.waiting.clear();
    for (const w of open) this.runHere(w).then(w.resolve, w.reject);
  }

  private runHere(r: Pick<Request, 'method' | 'args'>): Promise<unknown> {
    const run = this.local![r.method] as (...a: unknown[]) => Promise<unknown>;
    return run.apply(this.local, r.args);
  }

  private ask<T>(method: Method, ...args: unknown[]): Promise<T> {
    if (this.closed) return Promise.reject(new Error('The computer player has left the table.'));
    if (this.local) return this.runHere({ method, args }) as Promise<T>;
    return new Promise<T>((resolve, reject) => {
      const w: Waiting = {
        id: this.nextId++,
        method,
        args,
        resolve: resolve as (v: unknown) => void,
        reject,
      };
      this.waiting.set(w.id, w);
      if (this.ready) this.send(w);
    });
  }

  bid = (v: View, s?: Strength): Promise<BidAdvice> => this.ask('bid', v, s);
  skat = (v: View, s?: Strength): Promise<SkatAdvice> => this.ask('skat', v, s);
  declare = (v: View, s?: Strength): Promise<DeclareAdvice> => this.ask('declare', v, s);
  push = (v: View, s?: Strength): Promise<PushAdvice> => this.ask('push', v, s);
  kontra = (v: View, s?: Strength): Promise<KontraAdvice> => this.ask('kontra', v, s);
  play = (v: View, s?: Strength): Promise<PlayAdvice> => this.ask('play', v, s);
  act = (v: View, s?: Strength): Promise<Action> => this.ask('act', v, s);
  openValues = (g: GameState): Promise<OpenValue[]> => this.ask('openValues', g);

  hurry(): void {
    if (this.local) this.local.hurry();
    else if (this.ready) this.send({ id: -1, method: 'hurry', args: [] });
  }

  dispose(): void {
    this.closed = true;
    clearTimeout(this.timer);
    this.worker?.terminate();
    this.worker = null;
    this.local?.dispose();
    for (const w of this.waiting.values()) w.reject(new Error('The computer player has left the table.'));
    this.waiting.clear();
  }
}

function startFromBlob(code: string): Worker {
  const url = URL.createObjectURL(new Blob([code], { type: 'text/javascript' }));
  const worker = new Worker(url);
  // The worker has the address by now; keep it a moment longer for browsers that load lazily.
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return worker;
}

/** The computer player for the app: in a worker where there are workers, otherwise right here. */
export const createAi = (): Ai =>
  typeof Worker === 'undefined' || typeof document === 'undefined' ? new DirectAi() : new WorkerAi();
