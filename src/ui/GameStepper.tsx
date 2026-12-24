/** Steps through an annotated game: table, hands, running count and the thoughts behind every card. */
import { useMemo, useState } from 'preact/hooks';
import { saying } from '../content/sayings.ts';
import { replay, type Walkthrough } from '../content/walkthrough.ts';
import {
  type Card,
  GAME_NAME_DE,
  type GameState,
  GRAND,
  knowledge,
  NULL,
  pointsBySide,
  rng,
  type Seat,
  shuffled,
  sortHand,
  spokenBid,
  sumPoints,
  viewOf,
} from '../engine/index.ts';
import { Hand } from './cards.tsx';
import { rich } from './rich.tsx';
import { SpeakButton } from './speak.tsx';
import { TrickTable } from './TrickTable.tsx';

const SEATS: readonly Seat[] = [0, 1, 2];

/** The answers in an order that is mixed but always the same for the same step. */
function mixed(id: string, step: number, n: number): number[] {
  let h = step + 1;
  for (const ch of id) h = (Math.imul(h, 31) + ch.charCodeAt(0)) >>> 0;
  return shuffled(
    Array.from({ length: n }, (_, k) => k),
    rng(h),
  );
}
const cap = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

function bidNotes(g: GameState): [string, string, string] {
  const said: [string, string, string] = ['', '', ''];
  for (const e of g.bidding.history) {
    const word = e.kind === 'pass' ? 'weg' : e.kind === 'hold' ? 'ja' : spokenBid(e.value);
    said[e.seat] = said[e.seat] ? `${said[e.seat]}, ${word}` : cap(word);
  }
  return said.map((s) => (s ? `“${s}”` : '')) as [string, string, string];
}

export function GameStepper({ game: w, onDone }: { game: Walkthrough; onDone?: () => void }) {
  const states = useMemo(() => replay(w), [w]);
  const [i, setI] = useState(0);
  const [open, setOpen] = useState(false);
  const [answer, setAnswer] = useState<number | null>(null);
  const step = w.steps[i]!;
  const asking = !!step.ask && answer === null;
  // While a question is open, the table still shows the position before the step.
  const g = states[asking ? i : i + 1]!;
  // Before the announcement, sort the way most people hold a new hand: jacks first, then the suits.
  const contractGame = g.contract?.game ?? GRAND;
  const declared = g.contract !== null;

  const trick: { cards: [Card | null, Card | null, Card | null]; leader: Seat | null; winner: Seat | null } =
    {
      cards: [null, null, null],
      leader: null,
      winner: null,
    };
  const played = !asking && step.do !== undefined && g.tricks.length > states[i]!.tricks.length;
  const shown = g.trick.length ? { leader: g.leader, cards: g.trick } : played ? g.tricks.at(-1) : undefined;
  if (shown) {
    shown.cards.forEach((c, k) => {
      trick.cards[(shown.leader + k) % 3] = c;
    });
    trick.leader = shown.leader;
    if ('winner' in shown) trick.winner = (shown as { winner: Seat }).winner;
  }

  const side = pointsBySide(g);
  const mineIsDeclarer = g.declarer === 0;
  const skatPoints = g.phase === 'play' || g.phase === 'done' ? sumPoints(g.skat) : 0;
  const mine = mineIsDeclarer ? side.declarer + skatPoints : side.defenders;
  const theirs = mineIsDeclarer ? side.defenders : side.declarer;
  const k = declared ? knowledge(viewOf(g, 0)) : null;
  const names = SEATS.map((s) => (
    <>
      {['You', 'Left', 'Right'][s]}
      {g.declarer === s && <span class="tt-decl">declarer</span>}
    </>
  )) as unknown as [string, string, string];

  const go = (n: number): void => {
    setI(n);
    setAnswer(null);
    if (n === w.steps.length - 1) onDone?.();
  };

  return (
    <div class="gs">
      <div class="table gs-table">
        <div class="gs-info num">
          <span>{declared ? `${GAME_NAME_DE[contractGame]}` : 'Before the game'}</span>
          {declared && contractGame !== NULL && (
            <>
              <span>
                {mineIsDeclarer ? 'You' : 'You two'} <b>{mine}</b>
              </span>
              <span>
                {mineIsDeclarer ? 'They' : 'Declarer'} <b>{theirs}</b>
              </span>
              <span>
                Trumps out <b>{k!.trumpsOut.length}</b>
              </span>
            </>
          )}
        </div>
        {open && (
          <div class="gs-open">
            {([1, 2] as Seat[]).map((s) => (
              <div key={s}>
                <p class="cap">{s === 1 ? 'Left' : 'Right'}</p>
                <Hand cards={sortHand(g.hands[s], contractGame)} size={44} align="left" />
              </div>
            ))}
          </div>
        )}
        <TrickTable
          cards={trick.cards}
          names={names}
          {...(g.phase === 'play' || g.phase === 'done' ? {} : { notes: bidNotes(g) })}
          leader={trick.leader}
          winner={trick.winner}
          size="clamp(60px, 17vw, 78px)"
        />
        <div class="gs-hand">
          {g.hands[0].length > 0 ? (
            <Hand cards={sortHand(g.hands[0], contractGame)} size="clamp(58px, 17vw, 74px)" />
          ) : (
            <p class="cap">All cards are played.</p>
          )}
        </div>
      </div>
      <div class="gs-text" aria-live="polite">
        <p class="gs-count num">
          Step {i + 1} of {w.steps.length}
        </p>
        {step.ask && (
          <div class="gs-ask">
            <p class="q">{rich(step.ask.q)}</p>
            <div class="opts">
              {mixed(w.id, i, step.ask.options.length).map((n) => {
                const o = step.ask!.options[n]!;
                return (
                  <button
                    key={`${i}-${n}`}
                    type="button"
                    class={`opt${answer !== null && o.right ? ' right' : ''}${answer === n && !o.right ? ' wrong' : ''}`}
                    disabled={answer !== null}
                    onClick={() => setAnswer(n)}
                  >
                    <span>{rich(o.text)}</span>
                  </button>
                );
              })}
            </div>
            {answer !== null && <p class="fb">{rich(step.ask.options[answer]!.why)}</p>}
          </div>
        )}
        {!asking && (
          <>
            <p>{rich(step.text)}</p>
            {step.think && <p class="gs-think">{rich(step.think)}</p>}
            {step.say && <StepSaying id={step.say} />}
          </>
        )}
        <div class="gs-nav">
          <button type="button" class="btn" disabled={i === 0} onClick={() => go(i - 1)}>
            Back
          </button>
          <button
            type="button"
            class="btn primary"
            disabled={asking || i === w.steps.length - 1}
            onClick={() => go(i + 1)}
          >
            Next
          </button>
          <label class="gs-toggle">
            <input type="checkbox" checked={open} onChange={(e) => setOpen(e.currentTarget.checked)} /> show
            their cards
          </label>
        </div>
      </div>
    </div>
  );
}

function StepSaying({ id }: { id: string }) {
  const s = saying(id);
  return (
    <p class="gs-say">
      <SpeakButton text={s.de} />
      <q lang="de">{s.de}</q> <span>{s.en}</span>
    </p>
  );
}
