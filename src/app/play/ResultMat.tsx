/** The result on a beer mat. */
import type { ComponentChildren } from 'preact';
import {
  type Contract,
  type GameState,
  NULL,
  reasonOf,
  type Seat,
  type Settlement,
  sumPoints,
  tournamentScores,
} from '../../engine/index.ts';
import { Both } from '../../ui/both.tsx';
import { Scope } from '../../ui/gloss.tsx';
import { SayingLine } from './Coach.tsx';
import { Headline } from './Headline.tsx';
import { nameOf, type Regular } from './people.ts';
import { RamschMat } from './RamschMat.tsx';
import { Bust, type Mood } from './Regulars.tsx';
import { type Deal, goalOf, type TableState } from './state.ts';
import { chantEn, signed } from './words.ts';

/** The color of each game, as on the mats of the levels. */
const FIELD = ['#f39a00', '#c8102e', '#00713a', '#17130f', '#5b2a6e', '#1c4f9c', '#00696f'];
const NOBODY = '#1c4f9c';
const SEATS: readonly Seat[] = [0, 1, 2];
const REGULARS: readonly Regular[] = [1, 2];

const NOT_COUNTED: Record<NonNullable<Deal['practice']>, string> = {
  again: 'You knew these cards, so this one is not written down.',
  seat: 'You knew these cards, so this one is not written down.',
  rewind: 'Played on after going back, so the first result stands.',
  puzzle: 'A puzzle, so it is not written down.',
};

/** A finished game with a declarer, and everything that is said about it. */
interface Finished {
  g: GameState;
  r: Settlement;
  c: Contract;
  declarer: Seat;
  /** The learner has played alone. */
  me: boolean;
  /** Given up: lost at the plain value, and the points in the settlement are only a stand-in. */
  gaveUp: boolean;
  practice: Deal['practice'];
}

/** How the two regulars take the result. */
function Faces({ g }: { g: GameState }) {
  const mood = (x: Regular): Mood => {
    const ramsch = g.ramsch?.result;
    if (ramsch)
      return ramsch.scores[x] < 0 || (ramsch.march !== null && ramsch.march !== x) ? 'sour' : 'glad';
    if (!g.result || g.declarer === null) return 'calm';
    return (x === g.declarer) === g.result.won ? 'glad' : 'sour';
  };
  return (
    <div class="pl-faces" aria-hidden="true">
      {REGULARS.map((x) => (
        <Bust key={x} seat={x} label={false} mood={mood(x)} />
      ))}
    </div>
  );
}

/** Who has won against whom. */
function outcome({ g, r, declarer, me, gaveUp }: Finished): string {
  if (gaveUp) return `You gave up in trick ${g.tricks.length + 1}. The game counts as lost.`;
  if (me)
    return `You played alone and ${r.won ? 'won' : 'lost'}. ${g.contract ? reasonOf(r, g.contract, g.bid, 'You') : r.reason}`;
  const alone = nameOf(declarer);
  if (r.won) return `${alone} got away with it. ${r.reason}`;
  return `You and ${nameOf(partnerOf(declarer))} beat ${alone}. ${r.reason}`;
}
const partnerOf = (declarer: Seat): Regular => (declarer === 1 ? 2 : 1);

/** Points of both sides, on one bar with the number that matters. */
function Score({ g, r, declarer, me }: Finished) {
  const mine = me ? r.declarerPoints : r.defenderPoints;
  const goal = goalOf(g);
  const skat = sumPoints(g.skat);
  return (
    <>
      <p class="pl-score num">
        <span>
          <b>{mine}</b> {me ? 'you' : `you and ${nameOf(partnerOf(declarer))}`}
        </span>
        <span>
          <b>{120 - mine}</b> {me ? 'they' : nameOf(declarer)}
        </span>
      </p>
      <div class="pl-pointbar num" role="img" aria-label={`Your side ${mine}, the other side ${120 - mine}`}>
        <span style={{ width: `${(mine / 120) * 100}%` }} />
        {goal !== null && <i style={{ left: `${(goal / 120) * 100}%` }}>{goal}</i>}
      </div>
      {me && !g.pickedUp && (
        <p class="pl-small num">
          {mine - skat} in tricks, {skat} in the skat that nobody has seen.
        </p>
      )}
    </>
  );
}

/** How the value is said at the table, in both languages. */
function Chant({ g, r, c, declarer }: Finished) {
  const { kontra } = g;
  return (
    <>
      <p class="pl-chantline">
        <b lang="de">
          {r.value.spoken}
          {r.overbid ? '. Überreizt.' : ''}
        </b>
        <small>
          {chantEn(r.value, c)}
          {r.overbid ? `. That does not cover the bid of ${g.bid}, so it counts as ${r.value.value}.` : ''}
        </small>
      </p>
      {kontra && (
        <p class="pl-chantline">
          <b lang="de">{`${kontra.re ? 'Kontra, Re' : 'Kontra'}: mal ${r.factor}`}</b>
          <small>
            {nameOf(kontra.by)} said Kontra{kontra.re ? `, ${nameOf(declarer)} answered Re` : ''}: counts ×
            {r.factor}
          </small>
        </p>
      )}
    </>
  );
}

/** Why it is not written down, or why so much. */
function remark({ g, r, practice }: Finished): string | null {
  if (practice) return NOT_COUNTED[practice];
  if (r.won) return null;
  const kontra = g.kontra ? `, and that times ${r.factor}` : '';
  const times = r.factor > 1 ? ` × ${r.factor}` : '';
  return `A lost game counts double${kontra}: ${r.value.value} × 2${times}.`;
}

/** What goes on the sheet, in the pub and in a tournament. */
function Written(f: Finished) {
  const { g, r, declarer } = f;
  const t = tournamentScores(declarer, 3, r);
  const note = remark(f);
  return (
    <dl class="pl-value num">
      <div>
        <dt>
          <Both en="Score sheet" de="Spielliste" />
        </dt>
        <dd>
          <b>{signed(r.score)}</b> {f.me ? 'you' : nameOf(declarer)}
          {note && <small>{note}</small>}
        </dd>
      </div>
      <div>
        <dt>
          <Both
            en={g.kontra ? 'Tournament, without Kontra' : 'Tournament'}
            de={g.kontra ? 'Turnier, ohne Kontra' : 'Turnier'}
          />
        </dt>
        <dd>
          {SEATS.filter((x) => t[x] !== 0)
            .map((x) => `${signed(t[x] ?? 0)} ${x === 0 ? 'you' : nameOf(x)}`)
            .join(', ')}
        </dd>
      </div>
    </dl>
  );
}

const WON = { de: 'Gewonnen', en: 'you win' };
const LOST = { de: 'Verloren', en: 'you lose' };

const Mat = ({
  g,
  field,
  title,
  children,
}: {
  g: GameState;
  field: string;
  title: { de: string; en: string };
  children: ComponentChildren;
}) => (
  <Scope class="pl-mat" style={{ '--field': field }}>
    <Faces g={g} />
    <Headline {...title} />
    {children}
  </Scope>
);

/** `jump`: the way down to the review. */
export function ResultMat({ s, g, jump }: { s: TableState; g: GameState; jump: ComponentChildren }) {
  const practice = s.deal?.practice ?? null;
  const said = s.bubbles.flatMap((b) => (b?.say ? [{ n: b.n, seat: b.seat, id: b.say }] : []));
  const below = (
    <>
      {jump}
      {said.map(({ n, seat, id }) => (
        <p key={n} class="pl-matsay">
          <small>{nameOf(seat)}:</small>
          <SayingLine id={id} />
        </p>
      ))}
    </>
  );
  if (g.ramsch?.result)
    return (
      <RamschMat
        g={g}
        r={g.ramsch.result}
        faces={<Faces g={g} />}
        talk={below}
        note={practice && NOT_COUNTED[practice]}
      />
    );
  const { result: r, declarer, contract: c } = g;
  if (!r || declarer === null || !c)
    return (
      <Mat g={g} field={NOBODY} title={{ de: 'Eingepasst', en: 'passed in' }}>
        <p class="pl-matline">Everybody passed. No game, no score, the next dealer deals.</p>
        {below}
      </Mat>
    );
  const me = declarer === 0;
  const gaveUp = s.deal?.log.at(-1)?.type === 'concede';
  const f: Finished = { g, r, c, declarer, me, gaveUp, practice };
  return (
    <Mat g={g} field={FIELD[c.game] ?? NOBODY} title={r.won === me ? WON : LOST}>
      <p class="pl-matline">{outcome(f)}</p>
      {c.game !== NULL && !gaveUp && <Score {...f} />}
      <Chant {...f} />
      <Written {...f} />
      {below}
    </Mat>
  );
}
