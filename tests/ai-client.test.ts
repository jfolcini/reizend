import { afterEach, describe, expect, it, vi } from 'vitest';
import { type Reply, type Request, WorkerAi } from '../src/ai/client.ts';
import { DirectAi } from '../src/ai/direct.ts';
import { createAi } from '../src/ai/index.ts';
import { SimpleAi } from '../src/ai/simple.ts';
import { apply, type GameState, newGame, type Seat, toAct, viewOf } from '../src/engine/index.ts';

const auction = viewOf(newGame(5, 0), 2);

/** A position after the auction, from rule-of-thumb play. */
async function inPlay(): Promise<GameState> {
  const simple = new SimpleAi();
  for (let seed = 5; ; seed++) {
    let g = newGame(seed, (seed % 3) as Seat);
    while (g.phase !== 'play' && g.phase !== 'done') g = apply(g, await simple.act(viewOf(g, toAct(g)!)));
    if (g.phase === 'play') return g; // otherwise everybody passed
  }
}

/** Stands in for a browser worker. `answer` decides what happens to each request. */
class FakeWorker {
  onmessage: ((e: { data: Reply }) => void) | null = null;
  onerror: (() => void) | null = null;
  onmessageerror: (() => void) | null = null;
  terminated = false;
  received: Request[] = [];
  /** Speaks for the worker, now or later. */
  private readonly answer: (r: Request, w: FakeWorker) => void | Promise<void>;
  constructor(answer: (r: Request, w: FakeWorker) => void | Promise<void>, hello = true) {
    this.answer = answer;
    if (hello) setTimeout(() => this.say({ id: 0, result: 'ready' }), 0);
  }
  say(data: Reply): void {
    if (!this.terminated) this.onmessage?.({ data });
  }
  postMessage(r: Request): void {
    const copy = structuredClone(r);
    this.received.push(copy);
    setTimeout(() => void this.answer(copy, this), 0);
  }
  terminate(): void {
    this.terminated = true;
  }
}
const start = (w: FakeWorker) => () => w as unknown as Worker;
const direct = new DirectAi();
const honest = async (r: Request, w: FakeWorker): Promise<void> => {
  const run = direct[r.method] as (...a: unknown[]) => Promise<unknown>;
  w.say({ id: r.id, result: structuredClone(await run.apply(direct, r.args)) });
};

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

describe('client', () => {
  it('needs no worker in Node', () => {
    expect(createAi()).toBeInstanceOf(DirectAi);
  });

  it('gives the same answers through a worker as without one', async () => {
    const worker = new FakeWorker(honest);
    const ai = new WorkerAi(async () => 'code', start(worker));
    expect(await ai.bid(auction, 'club')).toEqual(await direct.bid(auction, 'club'));
    expect(await ai.act(auction, 'beginner')).toEqual(await direct.act(auction, 'beginner'));
    const g = await inPlay();
    expect(await ai.openValues(g)).toEqual(await direct.openValues(g));
    expect(worker.received).toHaveLength(3);
    ai.dispose();
    expect(worker.terminated).toBe(true);
    await expect(ai.bid(auction)).rejects.toThrow();
  });

  it('plays on in the page if the worker cannot start', async () => {
    const refuse = (): Worker => {
      throw new Error('blocked by the content security policy');
    };
    const ai = new WorkerAi(async () => 'code', refuse);
    expect((await ai.bid(auction, 'club')).games.length).toBeGreaterThan(0);
    const noCode = new WorkerAi(() => Promise.reject(new Error('not bundled')), refuse);
    expect((await noCode.act(auction, 'beginner')).type).toMatch(/bid|pass|hold/);
  });

  it('finishes what a dying worker leaves behind', async () => {
    // Answers once, then falls over with two requests in hand.
    let answered = 0;
    const worker = new FakeWorker((r, w) => {
      if (answered++ === 0) void honest(r, w);
      else w.onerror?.();
    });
    const ai = new WorkerAi(async () => 'code', start(worker));
    const all = await Promise.all([
      ai.bid(auction, 'club'),
      ai.bid(auction, 'beginner'),
      ai.act(auction, 'club'),
    ]);
    expect(all[0]).toEqual(await direct.bid(auction, 'club'));
    expect(all[1]).toEqual(await direct.bid(auction, 'beginner'));
    expect(all[2]).toEqual(await direct.act(auction, 'club'));
    expect(worker.terminated).toBe(true);
    // And from then on without it.
    expect((await ai.skat(auction, 'beginner')).pickup).toBe(true);
  });

  it('gives up on a worker that never says hello', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    try {
      const worker = new FakeWorker(() => {}, false);
      const ai = new WorkerAi(async () => 'code', start(worker));
      const answer = ai.bid(auction, 'beginner');
      await vi.advanceTimersByTimeAsync(9000);
      expect((await answer).limit).toBeGreaterThanOrEqual(0);
      expect(worker.terminated).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });

  it('passes on errors instead of hanging', async () => {
    const worker = new FakeWorker((r, w) => w.say({ id: r.id, error: 'No game is being played.' }));
    const ai = new WorkerAi(async () => 'code', start(worker));
    await expect(ai.play(auction)).rejects.toThrow('No game is being played.');
  });
});

describe('worker', () => {
  it('answers in order, lets a player at the table go first and shortens a running hint', async () => {
    const replies: Reply[] = [];
    vi.stubGlobal('postMessage', (r: Reply) => replies.push(r));
    await import('../src/ai/worker.ts');
    expect(replies).toEqual([{ id: 0, result: 'ready' }]);
    const send = (globalThis as unknown as { onmessage: (e: { data: Request }) => void }).onmessage;
    const g = await inPlay();
    const v = viewOf(g, toAct(g)!);
    send({ data: { id: 1, method: 'play', args: [v, 'master'] } });
    send({ data: { id: 2, method: 'bid', args: [auction, 'club'] } });
    send({ data: { id: 3, method: 'play', args: [auction, 'club'] } }); // makes no sense: an error, not a crash
    send({ data: { id: 4, method: 'act', args: [v, 'beginner'] } });
    await vi.waitFor(() => expect(replies).toHaveLength(5), { timeout: 30_000 });
    expect(replies.map((r) => r.id)).toEqual([0, 1, 4, 2, 3]);
    expect((replies[1]!.result as { samples: number }).samples).toBeGreaterThan(3);
    expect(replies[4]!.error).toMatch(/No game/);
  });
});
