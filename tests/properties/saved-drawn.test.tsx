/**
 * What the table finds in the store may be anything. It must neither lock the learner out nor cost more than what is broken.
 * What the coach has said is an exception: if that cannot be drawn, the cards are put away (`Guard` in play/index.tsx).
 */
import * as fc from 'fast-check';
import { renderToString } from 'preact-render-to-string';
import { beforeAll, describe, expect, it } from 'vitest';
import { readSaved, type Saved } from '../../src/app/play/saved.ts';
import { TableView } from '../../src/app/play/TableView.tsx';
import { viewOf } from '../../src/engine/index.ts';
import { playOut, ready, rig, simple } from '../helpers/table-rig.ts';
import { forAll } from './property.ts';

/** A table with a sheet and a deal in the middle of the play, as it lies in the store. */
let real = '';
beforeAll(async () => {
  const r = rig(12, {}, null, { house: { kontra: 'anyone', ramsch: 'plain' } });
  for (let i = 0; i < 3; i++) {
    await r.table.next();
    await playOut(r.table);
  }
  await r.table.next({ seed: 555, dealer: 1 });
  for (let i = 0; i < 6; i++) {
    await ready(r.table);
    if (r.table.over) break;
    r.table.act(await simple.act(viewOf(r.table.state.game!, 0)));
  }
  await ready(r.table);
  real = JSON.stringify(r.saved());
});

type Node = Record<string, unknown> | unknown[];
const isNode = (x: unknown): x is Node => typeof x === 'object' && x !== null;
/** Every place in a document, as a path. */
function places(x: unknown, path: string[] = []): string[][] {
  if (!isNode(x)) return [path];
  return [path, ...Object.entries(x).flatMap(([k, v]) => places(v, [...path, k]))];
}
/** The document with something else in one place, or with nothing there. */
function damaged(x: unknown, path: readonly string[], to: unknown): unknown {
  const [key, ...rest] = path;
  if (key === undefined) return to;
  if (Array.isArray(x)) {
    const list: unknown[] = x;
    const gone = rest.length === 0 && to === undefined;
    return list.flatMap((y, i) => (i !== Number(key) ? [y] : gone ? [] : [damaged(y, rest, to)]));
  }
  const { [key]: old, ...others } = x as Record<string, unknown>;
  return rest.length === 0 && to === undefined ? others : { ...others, [key]: damaged(old, rest, to) };
}

const nonsense = fc.oneof(
  { weight: 3, arbitrary: fc.constant(undefined) },
  fc.constantFrom(null, -1, 0, 7, 99, 1e9, '', 'x', true, [], {}, [null], [1, 2, 3]),
  fc.jsonValue({ maxDepth: 2 }),
);

/** The table comes up, can be looked at, and can be played at. */
async function works(stored: unknown, drawn = true): Promise<Saved | null> {
  const kept = readSaved(stored);
  const { table } = rig(3, {}, kept);
  const look = (): void => {
    if (drawn) expect(renderToString(<TableView table={table} />)).toContain('class="pl');
  };
  look();
  table.wake();
  if (table.state.deal) {
    await playOut(table);
    expect(table.over).toBe(true);
    look();
  }
  await table.next({ seed: 77 });
  await ready(table);
  return kept;
}

describe('a table from the store', () => {
  it('comes through unharmed if nothing is wrong with it', () => {
    const good = JSON.parse(real) as Saved;
    expect(readSaved(JSON.parse(real))).toEqual(good);
    expect(good.sheet).toHaveLength(3);
    expect(good.deal!.log.length).toBeGreaterThan(6);
  });

  it('may come from a version with other sayings: they are left out, and the cards stay', async () => {
    const good = JSON.parse(real) as Saved;
    const deal = { ...good.deal!, heard: [{ seat: 1, id: 'gone' }, ...good.deal!.heard] };
    expect(await works({ ...good, deal })).toEqual(good);
  });

  forAll('may be damaged in any one place', [fc.nat(), nonsense], async (at, to) => {
    const good = JSON.parse(real) as Saved;
    const all = places(good);
    const path = all[at % all.length]!;
    const said = ['advice', 'review', 'chance'].some((x) => path.includes(x));
    const kept = await works(damaged(good, path, to), !said);
    // What lies in another drawer is still there.
    if (path[0] !== undefined && path[0] !== 'v') {
      if (path[0] !== 'sheet') expect(kept?.sheet).toEqual(good.sheet);
      if (path[0] !== 'prefs') expect(kept?.prefs).toEqual(good.prefs);
      if (path[0] !== 'streaks') expect(kept?.streaks).toEqual(good.streaks);
    }
  });

  forAll('may be something else altogether', [fc.oneof(nonsense, fc.object({ maxDepth: 3 }))], async (x) => {
    await works(x);
    await works({ v: 1, deal: x, sheet: x, prefs: x, recent: x, streaks: x, dealer: x });
  });
});
