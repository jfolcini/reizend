/**
 * Runs the computer player off the main thread. One request at a time, first come, first served, except that a player at
 * the table goes before advice: `act` overtakes waiting hints and tells a running one to come to an end.
 */

import type { Reply, Request } from './client.ts';
import { DirectAi } from './direct.ts';

interface Scope {
  onmessage: ((e: { data: Request }) => void) | null;
  postMessage: (message: Reply) => void;
}
const scope = globalThis as unknown as Scope;

/** Hands control back for a moment, so that new messages are seen. */
const channel = new MessageChannel();
let wake: (() => void) | null = null;
channel.port1.onmessage = () => wake?.();
const pause = (): Promise<void> =>
  new Promise((resolve) => {
    wake = resolve;
    channel.port2.postMessage(0);
  });

const ai = new DirectAi(pause);
const queue: Request[] = [];
let busy: Request | null = null;

async function work(): Promise<void> {
  if (busy) return;
  for (busy = queue.shift() ?? null; busy; busy = queue.shift() ?? null) {
    const { id, method, args } = busy;
    try {
      const run = ai[method] as (...a: unknown[]) => Promise<unknown>;
      scope.postMessage({ id, result: await run.apply(ai, args) });
    } catch (e) {
      scope.postMessage({ id, error: e instanceof Error ? e.message : String(e) });
    }
  }
}

scope.onmessage = ({ data }) => {
  if (data.method === 'hurry') {
    ai.hurry();
    return;
  }
  if (data.method === 'act') {
    const at = queue.findIndex((r) => r.method !== 'act');
    queue.splice(at < 0 ? queue.length : at, 0, data);
    if (busy && busy.method !== 'act') ai.hurry();
  } else queue.push(data);
  void work();
};
scope.postMessage({ id: 0, result: 'ready' });
