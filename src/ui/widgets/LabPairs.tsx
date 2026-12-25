/** Two ways to play the same deals, as measured by the lab: win rates side by side. */

import type { ComponentChildren } from 'preact';
import data from '../../../data/lab/sayings.json' with { type: 'json' };
import { per100 } from '../../engine/index.ts';
import { Both } from '../both.tsx';
import { glossed } from '../gloss.tsx';

export interface LabGroup {
  group: string;
  first: number;
  second: number;
  diff: number;
  se: number;
  n: number;
  decided: number;
}
interface LabMode extends Omit<LabGroup, 'group'> {
  groups: LabGroup[];
}
export interface LabTest {
  id: string;
  first: string;
  second: string;
  winRateOf: string;
  /** Played out by three simulated players who do not see each other's cards. */
  played: LabMode;
  /** Open cards after the first decision: more deals, less like real life. */
  openCards: LabMode;
}

export function labTest(id: string): LabTest {
  const t = data.tests.find((x) => x.id === id);
  if (!t) throw new Error(`The lab has no test "${id}"`);
  return t as unknown as LabTest;
}

/** A group whose name starts with `start`, e.g. "5 trumps". */
export function labGroup(mode: LabMode, start: string): LabGroup {
  const g = mode.groups.find((x) => x.group.startsWith(start));
  if (!g) throw new Error(`No group "${start}"`);
  return g;
}

/** Something with a German name. */
interface Named {
  en: string;
  de: string;
}

export interface PairRow {
  title: Named;
  first: number;
  second: number;
}

export function LabPairs({
  rows,
  first,
  second,
  children,
}: {
  rows: readonly PairRow[];
  first: Named;
  second: Named;
  children: ComponentChildren;
}) {
  const bar = (label: Named, value: number, better: boolean) => (
    <div class={`pair${better ? ' better' : ''}`}>
      <dt>
        <Both {...label} />
      </dt>
      <dd>
        <span style={{ width: `${per100(value) * 0.86}%` }} />
        <b>{per100(value)}</b>
      </dd>
    </div>
  );
  return glossed(
    <figure class="pairs num">
      {rows.map((r) => (
        <div key={r.title.en}>
          <p class="pairs-t">
            <Both {...r.title} side />
          </p>
          <dl>
            {bar(first, r.first, per100(r.first) >= per100(r.second))}
            {bar(second, r.second, per100(r.second) >= per100(r.first))}
          </dl>
        </div>
      ))}
      <figcaption>{children}</figcaption>
    </figure>,
  );
}
