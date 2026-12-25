/** After the last trick: the result on a beer mat, then the game trick by trick with all cards open. */
import type { ComponentChildren, CSSProperties } from 'preact';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { Ai, OpenValue } from '../../ai/types.ts';
import { type Verdict as Judgment, type MoveReview, reviewKontra, summarize } from '../../coach/index.ts';
import {
  type Action,
  type Card,
  cardText,
  type GameState,
  NULL,
  POSITION_DE,
  positionOf,
  type Seat,
  sortHand,
  sumPoints,
  toAct,
  tournamentScores,
  viewOf,
} from '../../engine/index.ts';
import { LEVELS, level } from '../../lessons/levels.ts';
import { Both } from '../../ui/both.tsx';
import { CardRef, Hand } from '../../ui/cards.tsx';
import { Scope } from '../../ui/gloss.tsx';
import { rich } from '../../ui/rich.tsx';
import { Ask } from '../ask.tsx';
import { reached } from '../learn-next.ts';
import { useProgress } from '../progress.ts';
import { Verdict } from './Board.tsx';
import { Bars, factsFor, Note, noteFor, playRows, QUESTIONS, rowsFor, SayingLine } from './Coach.tsx';
import { dealNumber } from './deal-number.ts';
import { Face } from './Face.tsx';
import { Icon } from './icons.tsx';
import { NAMES, nameOf, PEOPLE, type Regular } from './people.ts';
import { RamschMat } from './RamschMat.tsx';
import { Bust, type Mood } from './Regulars.tsx';
import { wordFor } from './review.ts';
import {
  type Deal,
  declarerGoal,
  goalOf,
  type Move,
  positionBefore,
  replayLog,
  type TableState,
} from './state.ts';
import type { Table } from './table.ts';
import { chantEn, gameEn, list, signed } from './words.ts';

/** The color of each game, as on the mats of the levels. */
const FIELD = ['#f39a00', '#c8102e', '#00713a', '#17130f', '#5b2a6e', '#1c4f9c', '#00696f'];

/** Points of both sides on one bar with the numbers that matter. */
function PointBar({ mine, goal }: { mine: number; goal: number | null }) {
  return (
    <div class="pl-pointbar num" role="img" aria-label={`Your side ${mine}, the other side ${120 - mine}`}>
      <span style={{ width: `${(mine / 120) * 100}%` }} />
      {goal !== null && <i style={{ left: `${(goal / 120) * 100}%` }}>{goal}</i>}
    </div>
  );
}

const NOT_COUNTED: Record<NonNullable<Deal['practice']>, string> = {
  again: 'You knew these cards, so this one is not written down.',
  seat: 'You knew these cards, so this one is not written down.',
  rewind: 'Played on after going back, so the first result stands.',
  puzzle: 'A puzzle, so it is not written down.',
};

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
      {([1, 2] as Regular[]).map((x) => (
        <Bust key={x} seat={x} label={false} mood={mood(x)} />
      ))}
    </div>
  );
}

/** What the learner's cards add up to, and the way down to them: on a phone the review lies below the edge of the screen. */
const Jump = ({ sum, onJump }: { sum: string; onJump: () => void }) => (
  <button type="button" class="pl-jump" onClick={onJump}>
    <span>
      <Both side en="Your cards" de="deine Karten" />: {sum}
    </span>
    <Icon name="next" />
  </button>
);

function ResultMat({ s, g, jump }: { s: TableState; g: GameState; jump: ComponentChildren }) {
  const r = g.result;
  const says = s.bubbles.filter((b) => b?.say);
  const talk = says.map((b) => (
    <p key={b!.n} class="pl-matsay">
      <small>{nameOf(b!.seat)}:</small>
      <SayingLine id={b!.say!} />
    </p>
  ));
  if (g.ramsch?.result)
    return (
      <RamschMat
        g={g}
        r={g.ramsch.result}
        faces={<Faces g={g} />}
        talk={
          <>
            {jump}
            {talk}
          </>
        }
        note={s.deal?.practice ? NOT_COUNTED[s.deal.practice] : null}
        T={rich}
      />
    );
  if (!r || g.declarer === null)
    return (
      <Scope class="pl-mat" style={{ '--field': '#1c4f9c' } as CSSProperties}>
        <Faces g={g} />
        <h2 lang="de" tabIndex={-1}>
          Eingepasst
        </h2>
        <p class="pl-matline">Everybody passed. No game, no score, the next dealer deals.</p>
        {talk}
      </Scope>
    );
  const c = g.contract!;
  const me = g.declarer === 0;
  const won = me ? r.won : !r.won;
  const mine = me ? r.declarerPoints : r.defenderPoints;
  const partner = ([1, 2] as Regular[]).find((x) => x !== g.declarer)!;
  const t = tournamentScores(g.declarer, 3, r);
  const isNull = c.game === NULL;
  // Whoever gives up has lost at the plain value; the points in the settlement are only a stand-in.
  const gaveUp = s.deal?.log.at(-1)?.type === 'concede';
  return (
    <Scope class="pl-mat" style={{ '--field': FIELD[c.game] } as CSSProperties}>
      <Faces g={g} />
      <h2 lang="de" tabIndex={-1}>
        {won ? 'Gewonnen' : 'Verloren'}
      </h2>
      <p class="pl-matline">
        {gaveUp ? (
          `You gave up in trick ${g.tricks.length + 1}. The game counts as lost.`
        ) : (
          <>
            {me
              ? r.won
                ? 'You played alone and won.'
                : 'You played alone and lost.'
              : r.won
                ? `${PEOPLE[g.declarer as Regular].name} got away with it.`
                : `You and ${PEOPLE[partner].name} beat ${PEOPLE[g.declarer as Regular].name}.`}{' '}
            {r.reason}
          </>
        )}
      </p>
      {!isNull && !gaveUp && (
        <>
          <p class="pl-score num">
            <span>
              <b>{mine}</b> {me ? 'you' : `you and ${PEOPLE[partner].name}`}
            </span>
            <span>
              <b>{120 - mine}</b> {me ? 'they' : PEOPLE[g.declarer as Regular].name}
            </span>
          </p>
          <PointBar mine={mine} goal={goalOf(g)} />
          {me && !g.pickedUp && (
            <p class="pl-small num">
              {mine - sumPoints(g.skat)} in tricks, {sumPoints(g.skat)} in the skat that nobody has seen.
            </p>
          )}
        </>
      )}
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
      {g.kontra && (
        <p class="pl-chantline">
          <b lang="de">{g.kontra.re ? `Kontra, Re: mal ${r.factor}` : `Kontra: mal ${r.factor}`}</b>
          <small>
            {nameOf(g.kontra.by)} said Kontra{g.kontra.re ? `, ${nameOf(g.declarer)} answered Re` : ''}:
            counts ×{r.factor}
          </small>
        </p>
      )}
      <dl class="pl-value num">
        <div>
          <dt>
            <Both en="Score sheet" de="Spielliste" />
          </dt>
          <dd>
            <b>{signed(r.score)}</b> {me ? 'you' : PEOPLE[g.declarer as Regular].name}
            {s.deal?.practice ? (
              <small>{NOT_COUNTED[s.deal.practice]}</small>
            ) : (
              !r.won && (
                <small>
                  A lost game counts double{g.kontra ? `, and that times ${r.factor}` : ''}: {r.value.value} ×
                  2{r.factor > 1 ? ` × ${r.factor}` : ''}.
                </small>
              )
            )}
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
            {([0, 1, 2] as Seat[])
              .filter((x) => t[x] !== 0)
              .map((x) => `${signed(t[x]!)} ${x === 0 ? 'you' : nameOf(x)}`)
              .join(', ')}
          </dd>
        </div>
      </dl>
      {jump}
      {talk}
    </Scope>
  );
}

const TONE: Record<Judgment, string> = {
  best: 'good',
  good: 'good',
  slip: 'soso',
  mistake: 'bad',
  blunder: 'bad',
};

const Dot = ({ r }: { r: MoveReview | null }) => (
  <span
    class={`pl-dot ${!r ? 'none' : r.wasteful ? 'waste' : TONE[r.verdict]}`}
    role="img"
    aria-label={r ? wordFor(r) : 'not judged'}
  />
);

/** All thirty-two cards as they were dealt. */
function AllHands({ g }: { g: GameState }) {
  const game = g.contract?.game ?? 4;
  const put = g.pickedUp ? g.skat : null;
  return (
    <div class="pl-hands">
      {([0, 1, 2] as Seat[]).map((s) => (
        <div key={s}>
          <p>
            <b>{nameOf(s)}</b>
            {g.declarer === s && g.result ? (
              <small>
                {' '}
                <Both side en="played alone" de="Alleinspieler" />
              </small>
            ) : null}
          </p>
          <Hand cards={sortHand(g.dealt.hands[s], game)} size="clamp(44px, 13cqw, 60px)" align="left" />
        </div>
      ))}
      <div class="pl-skats">
        <div>
          <p>
            <b lang="de">Skat</b>
          </p>
          <Hand cards={sortHand(g.dealt.skat, game)} size="clamp(44px, 13cqw, 60px)" align="left" />
        </div>
        {put && (
          <div>
            <p>
              <b>
                <Both side en="Put away" de="gedrückt" />
              </b>
            </p>
            <Hand cards={sortHand(put, game)} size="clamp(44px, 13cqw, 60px)" align="left" />
          </div>
        )}
      </div>
    </div>
  );
}

/** With all cards open and nobody erring: what each card would have led to. */
function OpenCards({ g, ai, played }: { g: GameState; ai: Ai; played: Card | null }) {
  const [values, setValues] = useState<OpenValue[] | null | 'none'>(null);
  useEffect(() => {
    let live = true;
    setValues(null);
    ai.openValues(g).then(
      (v) => live && setValues(v.length ? v : 'none'),
      () => live && setValues('none'),
    );
    return () => {
      live = false;
    };
  }, [g, ai]);
  if (values === 'none') return null;
  const me = g.declarer === 0;
  const isNull = g.contract!.game === NULL;
  const goal = declarerGoal(g);
  const groups = new Map<number, Card[]>();
  if (values)
    for (const v of values) groups.set(v.declarerPoints, [...(groups.get(v.declarerPoints) ?? []), v.card]);
  const sorted = [...groups].sort((a, b) => (me ? b[0] - a[0] : a[0] - b[0]));
  return (
    <section class="pl-open">
      <h3>
        <Both side en="With open cards" de="mit offenen Karten" />
      </h3>
      {values === null ? (
        <p class="pl-small">
          <Both side en="Counting …" de="rechnet …" />
        </p>
      ) : (
        <ul class="num">
          {sorted.map(([p, cs]) => {
            const mine = isNull ? 0 : me ? p : 120 - p;
            const made = isNull ? p === 0 : goal !== null && p >= goal;
            return (
              <li key={p}>
                <b>{isNull ? (p === 0 ? 'Null holds' : 'Null breaks') : mine}</b>
                <span>
                  {sortHand(cs, g.contract!.game).map((c) => (
                    <span key={c} class={c === played ? 'yours' : ''}>
                      <CardRef c={c} />{' '}
                    </span>
                  ))}
                </span>
                {(isNull || goal !== null) && <small>{made === me ? 'wins' : 'loses'}</small>}
              </li>
            );
          })}
        </ul>
      )}
      <p class="pl-small">
        {isNull ? 'What each card leads to' : 'Points for your side after each card'}, if everybody saw all
        hands and nobody erred. You could not know this; it shows what was possible.
      </p>
    </section>
  );
}

const bare = (s: string): string =>
  s
    .toLowerCase()
    .replace(/[^\p{L}\p{N}♦♥♠♣]+/gu, ' ')
    .trim();

export function MoveDetail({
  d,
  m,
  ai,
  onReplay,
}: {
  d: Deal;
  m: Move;
  /** Only after the deal: solves the position with all cards open. */
  ai?: Ai | undefined;
  onReplay?: (() => void) | undefined;
}) {
  const g = useMemo(() => positionBefore(d, m), [d.base, d.log, m.at]);
  const r = m.review;
  const a = m.action;
  const game = g.contract?.game ?? 4;
  const played = a.type === 'play' ? a.card : null;
  const better = r?.better !== undefined && r.better !== played ? r.better : null;
  const gone: readonly Card[] =
    a.type === 'push' ? a.cards : a.type === 'declare' && a.discard ? a.discard : [];
  const note = useMemo(() => (m.advice ? noteFor(g, m.advice) : null), [g, m.advice]);
  const v = viewOf(g, 0);
  const advice = m.advice;
  const chances = advice && rowsFor(advice, g.ramsch !== null);
  const bars =
    chances && advice.kind === 'play' ? { ...chances, rows: playRows(advice, played ?? undefined) } : chances;
  // The verdict often quotes its first reason; once is enough.
  const reasons = (r?.reasons ?? []).filter((x) => !bare(r!.text).includes(bare(x.text)));
  const said = r?.saying ?? r?.reasons.find((x) => x.saying)?.saying;
  return (
    <Scope class="pl-detail">
      <div class="pl-before">
        {g.trick.length > 0 && (
          <div class="pl-ontable">
            {g.trick.map((c, i) => (
              <figure key={c}>
                <span class="card">
                  <Face c={c} />
                </span>
                <figcaption>
                  {nameOf(((g.leader + i) % 3) as Seat)}
                  {i === 0 ? ' led' : ''}
                </figcaption>
              </figure>
            ))}
          </div>
        )}
        <div class="pl-row marked" style={{ '--n': Math.max(2, g.hands[0].length) } as CSSProperties}>
          {sortHand(g.hands[0], game).map((c) => {
            const mark = c === played || gone.includes(c) ? 'yours' : c === better ? 'better' : '';
            return (
              <span key={c} class={`card ${mark}`}>
                <Face c={c} />
              </span>
            );
          })}
        </div>
        {(better !== null || played !== null || gone.length > 0) && (
          <p class="pl-legend">
            <span class="yours">
              {a.type === 'push' ? (
                <Both side en="you handed on" de="weitergegeben" />
              ) : gone.length ? (
                <Both side en="you put away" de="gedrückt" />
              ) : (
                <Both side en="you played" de="gespielt" />
              )}
            </span>
            {better !== null && (
              <span class="better">
                <Both side en="better" de="besser" />
              </span>
            )}
          </p>
        )}
      </div>
      {r ? (
        <>
          <p class={`pl-verdict ${TONE[r.verdict]}`}>
            <Verdict r={r} both /> {rich(r.text)}
          </p>
          {reasons.length > 0 && (
            <ul class="pl-reasons">
              {reasons.map((x) => (
                <li key={x.id}>{rich(x.text)}</li>
              ))}
            </ul>
          )}
          {said && <SayingLine id={said} />}
        </>
      ) : (
        <p class="pl-small">The coach has not judged this one.</p>
      )}
      {note && (
        <details class="pl-more">
          <summary>
            <Both en="What the coach would have thought" de="so hätte der Trainer gedacht" />
          </summary>
          <Note note={note} />
        </details>
      )}
      {bars && bars.rows.length > 1 && (
        <section class="pl-chances">
          <h3>{bars.title}</h3>
          <Bars rows={bars.rows} label={bars.title} />
          {bars.small && <p class="pl-small">{bars.small}</p>}
        </section>
      )}
      {ai && a.type === 'play' && v.phase === 'play' && toAct(g) === 0 && (
        <OpenCards g={g} ai={ai} played={played} />
      )}
      {onReplay && (
        <button type="button" class="btn" onClick={onReplay}>
          <Both side en="Go back here and play on" de="ab hier weiterspielen" />
        </button>
      )}
      <Ask
        key={`${d.base.seed}/${m.id}`}
        facts={() => {
          const did = whatHappened(a);
          return `${factsFor(g, m.advice)}\n${did}${r ? ` The coach's verdict: ${wordFor(r)}. ${r.text}` : ''}`;
        }}
        suggestions={
          a.type === 'play'
            ? [
                'Why was my card worse?',
                'What could I know about the other hands?',
                'What would a club player think here?',
              ]
            : QUESTIONS[m.advice?.kind ?? 'bid']
        }
      />
    </Scope>
  );
}

/** The learner's decision for a question to Claude. */
function whatHappened(a: Action): string {
  const cards = (list: readonly Card[]): string => list.map((c) => cardText(c)).join(' ');
  switch (a.type) {
    case 'play':
      return `The learner played ${cardText(a.card)}.`;
    case 'declare':
      return `The learner announced ${gameEn(a.contract)}${a.discard ? ` and put away ${cards(a.discard)}` : ''}.`;
    case 'push':
      return `The learner handed on ${cards(a.cards)}.`;
    case 'bid':
      return `The learner said ${a.value}.`;
    default:
      return `The learner's word: ${a.type}.`;
  }
}

/** Word, declaration or card in a few words, for the list of decisions before the first trick. */
function moveText(m: Move, g: GameState): ComponentChildren {
  const a = m.action;
  switch (a.type) {
    case 'bid':
      return `You said ${a.value}`;
    case 'hold':
      return `You said yes to ${g.bidding.value}`;
    case 'pass':
      return g.bidding.value ? `You passed at ${g.bidding.value}` : 'You passed';
    case 'pickup':
      return 'You picked up the skat';
    case 'declare':
      return a.discard ? (
        <>
          You played {gameEn(a.contract)} and put away <CardRef c={a.discard[0]} />{' '}
          <CardRef c={a.discard[1]} />
        </>
      ) : (
        `You played ${gameEn(a.contract)}`
      );
    case 'push':
      return (
        <>
          You handed on <CardRef c={a.cards[0]} /> <CardRef c={a.cards[1]} />
        </>
      );
    case 'shove':
      return 'You handed the skat on unseen';
    case 'kontra':
      return 'You said Kontra';
    case 're':
      return 'You answered Re';
    case 'concede':
      return 'You gave up';
    default:
      return '';
  }
}

function TrickList({
  g,
  d,
  open,
  onOpen,
  detail,
}: {
  g: GameState;
  d: Deal;
  open: number | null;
  onOpen: (id: number | null) => void;
  detail: (m: Move) => ComponentChildren;
}) {
  const start = d.base.tricks.length;
  return (
    <ol class="pl-tricks num" start={1}>
      {g.tricks.map((t, i) => {
        const at = (s: Seat): Card => t.cards[(s - t.leader + 3) % 3]!;
        const m = d.moves.find((x) => x.action.type === 'play' && x.action.card === at(0)) ?? null;
        const mine = g.ramsch ? t.winner === 0 : (t.winner === g.declarer) === (g.declarer === 0);
        const on = m !== null && open === m.id;
        return (
          <li key={i} class={on ? 'on' : ''}>
            <button
              type="button"
              class="pl-trickrow"
              disabled={!m}
              aria-expanded={on}
              aria-label={`Trick ${i + 1}, ${m?.review ? wordFor(m.review) : i < start ? 'before the puzzle' : 'not judged'}`}
              onClick={() => m && onOpen(on ? null : m.id)}
            >
              <span class="n">{i + 1}</span>
              {([1, 2, 0] as Seat[]).map((s) => (
                <span
                  key={s}
                  class={`c on-card${s === t.leader ? ' lead' : ''}${s === t.winner ? ' took' : ''}`}
                >
                  <CardRef c={at(s)} />
                </span>
              ))}
              <span class={`p ${mine ? 'ours' : 'theirs'}`}>{t.points}</span>
              <Dot r={m?.review ?? null} />
            </button>
            {on && m && detail(m)}
          </li>
        );
      })}
    </ol>
  );
}

/** The coach's word on a Kontra or a Re that the learner did not say, if it would have paid. */
function MissedChance({ d, g }: { d: Deal; g: GameState }) {
  const { chance } = d;
  const review = useMemo(() => {
    if (!chance || (g.kontra && (g.kontra.by === 0 || g.kontra.re))) return null;
    const before = replayLog(d.base, d.log.slice(0, chance.at));
    return reviewKontra(viewOf(before, 0), false, chance.data, NAMES);
  }, [chance, d.base, d.log, g.kontra]);
  if (!review || review.verdict === 'best' || review.verdict === 'good') return null;
  return (
    <section>
      <h2>{g.declarer === 0 ? 'Re' : 'Kontra'}</h2>
      <p class={`pl-verdict ${TONE[review.verdict]}`}>
        <Verdict r={review} both /> {rich(review.text)}
      </p>
      {review.reasons.length > 0 && (
        <ul class="pl-reasons">
          {review.reasons.map((x) => (
            <li key={x.id}>{rich(x.text)}</li>
          ))}
        </ul>
      )}
    </section>
  );
}

export function Result({
  table,
  ai,
  onSheet,
  onLeave,
}: {
  table: Table;
  ai: Ai;
  onSheet: () => void;
  onLeave?: (() => void) | undefined;
}) {
  const s = table.state;
  const g = s.game!;
  const d = s.deal!;
  const [open, setOpen] = useState<number | null>(null);
  const plays = d.moves.filter((m) => m.action.type === 'play');
  // Giving up stands on the mat already.
  const others = d.moves.filter((m) => m.action.type !== 'play' && m.action.type !== 'concede');
  const puzzle = d.practice === 'puzzle';
  const judged = (list: readonly Move[]): MoveReview[] =>
    list.map((m) => m.review).filter((r): r is MoveReview => r !== null);
  const { good, wasteful, slip, mistake } = summarize(judged(plays)).counts;
  const p = useProgress();
  const opened = LEVELS.filter((l) => l.n === 1 || reached(l.id, p)).map((l) => l.id);
  const habits = summarize(judged(d.moves), opened).habits;
  // Something went wrong, but the reason belongs to a lesson still to come: name it, and leave it at that.
  const later = habits.length ? null : (summarize(judged(d.moves)).habits[0] ?? null);
  const detail = (m: Move): ComponentChildren => (
    <MoveDetail d={d} m={m} ai={ai} onReplay={() => table.rewind(m.id)} />
  );
  const unjudged = plays.filter((m) => !m.advice).length;
  const first = plays.find((m) => m.review && TONE[m.review.verdict] === 'bad');
  const sum = [
    good && `${good} good`,
    wasteful && `${wasteful} wasteful`,
    slip && `${slip} ${slip === 1 ? 'slip' : 'slips'}`,
    mistake && `${mistake} ${mistake === 1 ? 'mistake' : 'mistakes'}`,
  ].filter((x): x is string => !!x);
  /** The number of the trick in which a card was played. */
  const trickOf = (m: Move): number => positionBefore(d, m).tricks.length + 1;
  const look = useRef<HTMLDivElement>(null);
  const toReview = (): void => look.current?.scrollIntoView({ block: 'start' });
  // The cards are gone, and the focus with them: put it on the result instead of nowhere.
  const top = useRef<HTMLDivElement>(null);
  useEffect(() => {
    top.current?.querySelector<HTMLElement>('.pl-mat h2')?.focus({ preventScroll: true });
  }, []);
  return (
    <div class="pl-result" ref={top}>
      <div class="pl-scroll">
        <div class="pl-resulttop">
          <ResultMat s={s} g={g} jump={sum.length > 0 && <Jump sum={list(sum)} onJump={toReview} />} />
          <div class="pl-again">
            {first && (
              <button type="button" onClick={() => table.rewind(first.id)}>
                <Both en={`Try trick ${trickOf(first)} again`} de={`Stich ${trickOf(first)} noch einmal`} />
              </button>
            )}
            <button type="button" onClick={() => table.again()}>
              <Both en="Same cards again" de="dieselben Karten" />
            </button>
            {!puzzle &&
              ([1, 2] as Regular[]).map((k) => (
                <button type="button" key={k} onClick={() => table.playAs(k)}>
                  <Both en={`Play ${PEOPLE[k].name}'s cards`} de={`Karten von ${PEOPLE[k].name}`} />
                </button>
              ))}
            <button type="button" onClick={onSheet}>
              <Both en="Score sheet" de="Spielliste" />
            </button>
            {!puzzle && (
              <button type="button" onClick={() => table.leave()}>
                <Both en="Other settings" de="andere Einstellungen" />
              </button>
            )}
          </div>
          {g.seed > 0 && (
            <p class="pl-dealno num">
              <Both side en={`Deal number ${dealNumber(g.seed, g.dealer)}`} de="Spielnummer" />, you in{' '}
              <span lang="de">{POSITION_DE[positionOf(0, g.dealer)]}</span>
            </p>
          )}
        </div>
        <div class="pl-look" ref={look}>
          {plays.length > 0 && (
            <section>
              <h2>
                <Both side en="Your cards" de="deine Karten" />
              </h2>
              <p>
                {sum.length ? `${list(sum)} out of ${plays.length}. ` : ''}
                {unjudged
                  ? `The coach is still looking at ${unjudged === plays.length ? 'them' : unjudged}.`
                  : first
                    ? 'Tap a trick to see what was better and why.'
                    : 'Tap a trick to see why.'}
              </p>
              {habits.length > 0 && (
                <Scope class="pl-habits">
                  <h3>
                    <Both
                      side
                      en={habits.length === 1 ? 'One thing to work on' : 'Two things to work on'}
                      de="daran arbeiten"
                    />
                  </h3>
                  {habits.map((h) => (
                    <p key={h.id}>
                      {rich(h.rule)} <a href={`#train-${h.level}`}>Practice in level {level(h.level).n}</a>
                    </p>
                  ))}
                </Scope>
              )}
              {later && (
                <Scope class="pl-habits">
                  <h3>
                    <Both side en="Something for later" de="für später" />
                  </h3>
                  <p>
                    {rich(later.rule)} That is the subject of level {level(later.level).n}.
                  </p>
                </Scope>
              )}
              <div class="pl-trickhead" aria-hidden="true">
                <span class="n" />
                <span>{PEOPLE[1].name}</span>
                <span>{PEOPLE[2].name}</span>
                <span>You</span>
                <span class="p">
                  <Both en="pts" de="Aug." />
                </span>
              </div>
              <TrickList g={g} d={d} open={open} onOpen={setOpen} detail={detail} />
              <Scope as="p" class="pl-small">
                Underlined: led. Framed: took the trick. The mark is what the coach thinks of your card:
              </Scope>
              <p class="pl-small pl-marks" aria-hidden="true">
                {(
                  [
                    ['good', 'good', 'gut'],
                    ['waste', 'wasteful', 'verschenkt'],
                    ['soso', 'a slip', 'ungenau'],
                    ['bad', 'a mistake', 'Fehler'],
                  ] as const
                ).map(([mark, word, de]) => (
                  <span key={mark}>
                    <span class={`pl-dot ${mark}`} />
                    <Both side en={word} de={de} />
                  </span>
                ))}
              </p>
            </section>
          )}
          <MissedChance d={d} g={g} />
          {others.length > 0 && (
            <section>
              <h2>
                <Both side en="Before the first card" de="vor der ersten Karte" />
              </h2>
              <ol class="pl-tricks pl-words">
                {others.map((m) => (
                  <li key={m.id} class={open === m.id ? 'on' : ''}>
                    <button
                      type="button"
                      class="pl-trickrow"
                      aria-expanded={open === m.id}
                      onClick={() => setOpen(open === m.id ? null : m.id)}
                    >
                      <span class="w">{moveText(m, positionBefore(d, m))}</span>
                      <Dot r={m.review} />
                    </button>
                    {open === m.id && detail(m)}
                  </li>
                ))}
              </ol>
            </section>
          )}
          <section>
            <h2>
              <Both side en="Who had what" de="wer was hatte" />
            </h2>
            <AllHands g={g} />
          </section>
          {d.heard.length > 0 && (
            <section>
              <h2>
                <Both side en="Heard at the table" de="am Tisch gehört" />
              </h2>
              {d.heard.map((h) => (
                <SayingLine key={h.id} id={h.id} />
              ))}
            </section>
          )}
          {onLeave && (
            <button type="button" class="btn" onClick={onLeave}>
              {puzzle ? (
                <Both side en="Back to the puzzle" de="zurück" />
              ) : (
                <Both side en="Leave the table" de="aufstehen" />
              )}
            </button>
          )}
        </div>
      </div>
      <div class="pl-resultgo">
        <button
          type="button"
          class="pl-big yes full"
          onClick={() => (puzzle && onLeave ? onLeave() : void table.next())}
        >
          <b lang="de">{puzzle && onLeave ? 'Zurück' : 'Geben'}</b>
          <span>{puzzle && onLeave ? 'back to the puzzle' : 'next deal'}</span>
        </button>
      </div>
    </div>
  );
}
