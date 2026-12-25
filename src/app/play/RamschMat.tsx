/** The result of a Ramsch on a beer mat: three players, three piles of points, and one of them pays. */
import type { ComponentChildren, CSSProperties } from 'preact';
import type { GameState, RamschResult, Seat } from '../../engine/index.ts';
import { Both } from '../../ui/both.tsx';
import { Scope } from '../../ui/gloss.tsx';
import { rich } from '../../ui/rich.tsx';
import { nameOf } from './people.ts';
import { list, signed } from './words.ts';

const SEATS: readonly Seat[] = [0, 1, 2];
/** "You have", "Renate has" */
const has = (seats: readonly Seat[]): string =>
  `${list(seats.map(nameOf))} ${seats.length > 1 || seats[0] === 0 ? 'have' : 'has'}`;

/** One word for the learner: how did it go for you? */
function verdict(r: RamschResult): string {
  if (r.march !== null) return 'Durchmarsch';
  return r.losers.includes(0) ? 'Verloren' : 'Davongekommen';
}

function story(r: RamschResult): string {
  if (r.march !== null)
    return `${has([r.march])} taken all ten tricks. That turns everything round: plus 120.`;
  if (!r.losers.length) return 'Forty points each. Nobody pays.';
  const level = r.losers.length > 1 ? ', level at the top. Both pay' : ' the most points and';
  const pays = r.losers.length > 1 ? '' : r.losers[0] === 0 ? ' pay' : ' pays';
  return `${has(r.losers)}${level}${pays}.`;
}

/** Why it counts more than once. */
function reasons(g: GameState, r: RamschResult): string[] {
  const shoved = g.ramsch?.shoved ?? [];
  const maiden = r.virgins.length === 1 ? r.virgins[0]! : null;
  return [
    ...(shoved.length ? [`${list(shoved.map(nameOf))} handed the skat on unseen`] : []),
    ...(maiden !== null ? [`${nameOf(maiden)} took no trick (*Jungfrau*)`] : []),
  ];
}

export function RamschMat({
  g,
  r,
  faces,
  talk,
  note,
}: {
  g: GameState;
  r: RamschResult;
  faces: ComponentChildren;
  talk: ComponentChildren;
  /** Why this deal is not written down, if it is not. */
  note: string | null;
}) {
  const why = reasons(g, r);
  const most = Math.max(...r.points);
  return (
    <Scope class="pl-mat" style={{ '--field': '#00696f' } as CSSProperties}>
      {faces}
      <h2 lang="de" tabIndex={-1}>
        {verdict(r)}
      </h2>
      <p class="pl-matline">{story(r)}</p>
      <ul class="pl-three num">
        {SEATS.map((s) => (
          <li key={s} class={r.points[s] === most && r.march === null ? 'most' : ''}>
            <span>{nameOf(s)}</span>
            <span class="track" aria-hidden="true">
              <span style={{ width: `${Math.max(1, (r.points[s] / 120) * 100)}%` }} />
            </span>
            <b>{r.points[s]}</b>
          </li>
        ))}
      </ul>
      <dl class="pl-value num">
        <div>
          <dt>
            <Both en="Score sheet" de="Spielliste" />
          </dt>
          <dd>
            {r.scores.some((x) => x !== 0)
              ? SEATS.filter((s) => r.scores[s] !== 0)
                  .map((s) => `${signed(r.scores[s])} ${s === 0 ? 'you' : nameOf(s)}`)
                  .join(', ')
              : 'nothing'}
            {r.factor > 1 && (
              <small>
                Counts ×{r.factor}: {rich(list(why))}.
              </small>
            )}
            {note && <small>{note}</small>}
          </dd>
        </div>
        <div>
          <dt lang="de">Skat</dt>
          <dd>{has([g.tricks.at(-1)!.winner])} taken the last trick, and the two cards with it.</dd>
        </div>
      </dl>
      {talk}
    </Scope>
  );
}
