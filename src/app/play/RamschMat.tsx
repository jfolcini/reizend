/** The result of a Ramsch on a beer mat: three players, three piles of points, and one of them pays. */
import type { ComponentChildren } from 'preact';
import {
  type Card,
  cardText,
  type GameState,
  type RamschResult,
  type Seat,
  sumPoints,
} from '../../engine/index.ts';
import { Both } from '../../ui/both.tsx';
import { Scope } from '../../ui/gloss.tsx';
import { rich } from '../../ui/rich.tsx';
import { Headline } from './Headline.tsx';
import { nameOf, namesOf } from './people.ts';
import { list, signed } from './words.ts';

const SEATS: readonly Seat[] = [0, 1, 2];
const cardsOf = (cards: readonly Card[]): string => cards.map((c) => cardText(c)).join(' ');
/** "You have", "Renate has" */
const has = (seats: readonly Seat[]): string =>
  `${namesOf(seats)} ${seats.length > 1 || seats[0] === 0 ? 'have' : 'has'}`;

/** One word for the learner: how did it go for you? */
function verdict(r: RamschResult): { de: string; en: string } {
  if (r.march !== null) return { de: 'Durchmarsch', en: 'every trick for one player' };
  return r.losers.includes(0)
    ? { de: 'Verloren', en: 'lost: you pay' }
    : { de: 'Davongekommen', en: 'you got away with it' };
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
    ...(shoved.length ? [`${namesOf(shoved)} handed the skat on unseen`] : []),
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
  const last = g.tricks.at(-1)!;
  // No points is not enough for a Jungfrau: one empty trick, and it is gone.
  const almost = r.points[0] === 0 && !r.virgins.includes(0) && r.march === null;
  return (
    <Scope class="pl-mat" style={{ '--field': '#00696f' }}>
      {faces}
      <Headline {...verdict(r)} />
      <p class="pl-matline">
        {story(r)}
        {almost && rich(' You have no points, but a trick, so you were no *Jungfrau*.')}
      </p>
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
          <dd>
            {has([last.winner])} taken the last trick, and the skat with it: {rich(cardsOf(g.skat))},{' '}
            {sumPoints(g.skat)} points.
          </dd>
        </div>
      </dl>
      {talk}
    </Scope>
  );
}
