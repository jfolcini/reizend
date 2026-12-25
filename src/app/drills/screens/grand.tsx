/** Level 6: which game, and is this Null suit watertight? */
import { useEffect, useMemo, useState } from 'preact/hooks';
import type { BidAdvice } from '../../../ai/types.ts';
import {
  type Card,
  cardText,
  type Game,
  NULL,
  nextSeat,
  SUIT_NAME,
  type Suit,
  sortHand,
  suitOf,
} from '../../../engine/index.ts';
import { Both } from '../../../ui/both.tsx';
import type { Outcome } from '../climb.ts';
import { Choices, Frame, Waiting } from '../frame.tsx';
import { cap, gameWord, playedAs } from '../gen/common.ts';
import {
  attack,
  type GameQuestion,
  gameQuestion,
  onAverage,
  type WaterQuestion,
  waterQuestion,
  waterSaying,
  whyWater,
} from '../gen/grand.ts';
import { bidAdvice } from '../judge.ts';
import { Bill, CardRows, CardTag, GameChoices } from '../parts.tsx';
import { type DrillProps, type Run, type Spec, useRun } from '../run.ts';

interface Props<Q, J = null> {
  run: Run<Q, J>;
  q: Q;
}

const pct = (x: number): string => `${Math.round(100 * x)}%`;

// ----------------------------------------------------------------------------------------- which game is it

const GAME: Spec<GameQuestion, BidAdvice> = {
  id: 'grand-or-suit',
  steps: ['one stands out', 'two come close'],
  make: gameQuestion,
  judge: (q) => bidAdvice(q.view),
  // The first step has a clear answer, the second one two that compete.
  worth: (_, a, step) => {
    const [best, second] = prospects(a);
    const gap = best!.brings - second!.brings;
    return best!.brings >= 3 && (step <= 1 ? gap >= 10 : gap >= 2 && gap <= 14);
  },
  tries: 8,
};

export function WhichGame(p: DrillProps) {
  const run = useRun(GAME, p);
  return <Which key={run.n} run={run} q={run.q} />;
}

export interface Prospect {
  game: Game;
  value: number;
  win: number;
  /** Average score per deal: a loss counts double. */
  brings: number;
}

/** All games by what they bring on average, best first. */
export function prospects(a: BidAdvice): Prospect[] {
  return a.games
    .map((g) => ({ game: g.game, value: g.value, win: g.win, brings: onAverage(g.value, g.win) }))
    .sort((x, y) => y.brings - x.brings);
}

/** Close enough to the best game to count as right: a point or two a deal is within the noise. */
export function gameOutcome(chosen: Game, all: readonly Prospect[]): Outcome {
  const best = all[0]!;
  const mine = all.find((x) => x.game === chosen);
  if (!mine) return 'wrong';
  const lost = best.brings - mine.brings;
  if (lost <= 1.5) return 'right';
  return lost <= 5 && mine.brings > 0 ? 'close' : 'wrong';
}

const gameIn = (all: readonly Prospect[], g: Game | null): number => all.findIndex((x) => x.game === g);
export function signed(x: number): string {
  const n = Math.round(x);
  return n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '0';
}

/** Two chances that are the same for all practical purposes. */
const SAME = 0.03;

export function whyGame(chosen: Game, all: readonly Prospect[]): string {
  const best = all[0]!;
  const other = chosen === best.game ? all[1]! : all.find((x) => x.game === chosen)!;
  const [a, b] = [playedAs(best), playedAs(other)];
  const pays = `${best.value} instead of ${other.value}`;
  if (Math.abs(best.win - other.win) < SAME && best.value > other.value)
    return `As ${b} the hand wins about as often, but ${a} pays ${pays}.`;
  if (best.win >= other.win && best.value >= other.value)
    return `As ${a} the hand wins ${pct(best.win)}, as ${b} only ${pct(other.win)}, and it pays ${pays}.`;
  if (best.win >= other.win)
    return `As ${b} it would pay ${other.value} instead of ${best.value}, but it wins only ${pct(other.win)}, and a lost game costs double.`;
  if (best.value < other.value)
    return `As ${b} the hand wins a little more often, ${pct(other.win)} against ${pct(best.win)}. But neither pays in the long run, and the dearer game loses more.`;
  return `As ${b} the hand is safer, ${pct(other.win)} against ${pct(best.win)}. But ${a} pays ${pays}, and in the long run that is more.`;
}

function Which({ run, q }: Props<GameQuestion, BidAdvice>) {
  const [chosen, setChosen] = useState<Game | null>(null);
  const { judged } = run;
  const all = useMemo(() => judged && prospects(judged), [judged]);
  const outcome = chosen !== null && all ? gameOutcome(chosen, all) : null;
  useEffect(() => {
    if (outcome && !run.outcome) run.answer(outcome);
  }, [outcome, run]);
  const done = run.outcome !== null && all !== null && chosen !== null;
  const forehand = nextSeat(q.view.dealer) === 0;
  // The four best, and in any case the one that was chosen.
  const shown = all?.filter((x, i) => i < 3 || x.game === chosen || (i === 3 && gameIn(all, chosen) < 4));
  return (
    <Frame
      run={run}
      task={
        <>
          Which game does this hand want to be?
          <small>
            {forehand ? 'You are forehand and would lead.' : 'Somebody else would lead.'} You will still pick
            up the skat.
          </small>
        </>
      }
      panel={chosen === null ? <GameChoices onPick={setChosen} /> : <Waiting />}
      feedback={
        done
          ? {
              answer: gameWord(run.outcome === 'right' ? chosen : all[0]!.game),
              why: whyGame(chosen, all),
              say: all[0]!.game === NULL ? 'null-ist-gut' : null,
            }
          : null
      }
    >
      <CardRows cards={q.hand} />
      {done && (
        <Bill
          title={<Both en="Points per deal in the long run" de="Punkte pro Spiel auf Dauer" />}
          rows={shown!.map((x) => ({
            key: String(x.game),
            text: (
              <>
                {cap(playedAs(x))}{' '}
                <small>
                  {x.value}, wins {pct(x.win)}
                </small>
              </>
            ),
            value: signed(x.brings),
          }))}
        />
      )}
    </Frame>
  );
}

// ---------------------------------------------------------------------------------------------- watertight

const WATER: Spec<WaterQuestion, null> = {
  id: 'watertight',
  steps: ['two or three cards', 'three to five cards', 'a whole hand'],
  make: waterQuestion,
};

export function IsItWatertight(p: DrillProps) {
  const run = useRun(WATER, p);
  return <Water key={run.n} run={run} q={run.q} />;
}

/** Their leads on top, your answers below. The last pair shows where it breaks. */
function Attack({ suit }: { suit: readonly Card[] }) {
  const line = attack(suit);
  return (
    <table class="d-attack">
      <tbody>
        <tr>
          <th scope="row">
            <Both en="They lead" de="Die anderen spielen aus" />
          </th>
          {line.map((d) => (
            <td key={d.led}>
              <CardTag c={d.led} />
            </td>
          ))}
        </tr>
        <tr>
          <th scope="row">
            <Both en="You play" de="Du spielst" />
          </th>
          {line.map((d) => (
            <td key={d.led}>
              <CardTag c={d.mine} class={d.under ? '' : 'over'} />
            </td>
          ))}
        </tr>
      </tbody>
    </table>
  );
}

/** One suit of the hand: a button to say that it leaks, and afterwards what became of it. */
function OneSuit({
  suit,
  cards,
  said,
  onPick,
}: {
  suit: Suit;
  cards: readonly Card[];
  /** Null before the answer. */
  said: 'leak' | 'not' | 'rest' | null;
  onPick: () => void;
}) {
  if (!cards.length) return <p class="none">no {SUIT_NAME[suit]}</p>;
  const inside = <CardRows cards={cards} cols={cards.length} label={SUIT_NAME[suit]!} />;
  const n = { '--n': cards.length };
  if (said !== null)
    return (
      <div class={said} style={n}>
        {inside}
      </div>
    );
  return (
    <button
      type="button"
      style={n}
      aria-label={`${SUIT_NAME[suit]}: ${cards.map((c) => cardText(c)).join(' ')}`}
      onClick={onPick}
    >
      {inside}
    </button>
  );
}

function Water({ run, q }: Props<WaterQuestion>) {
  const [chosen, setChosen] = useState<Suit | null>(null);
  const done = run.outcome !== null;
  const whole = q.suits.length > 1;
  const inSuit = (s: Suit): Card[] => q.hand.filter((c) => suitOf(c) === s);
  const answer = (s: Suit | null): void => {
    setChosen(s);
    run.answer(s === q.leak ? 'right' : 'wrong');
  };
  // The suit to explain: the one that leaks, or the one that was suspected without reason.
  const shown = q.leak ?? chosen ?? q.suits[0]!;
  const text =
    whole && q.leak !== null && chosen !== null && chosen !== q.leak
      ? `${cap(SUIT_NAME[chosen]!)} hold: ${inSuit(chosen)
          .map((c) => cardText(c))
          .join(' ')}. ${whyWater(inSuit(q.leak))}`
      : whole && q.leak === null && chosen === null
        ? 'In every suit you can go under: seven, at most nine, at most jack, at most king, counted from below.'
        : whyWater(inSuit(shown));
  return (
    <Frame
      run={run}
      task={
        whole ? (
          <>
            You play Null. Which suit leaks?
            <small>Tap the suit in which they can force a trick on you.</small>
          </>
        ) : (
          <>
            You play Null. Is this suit watertight?
            <small>Whatever they lead and however the rest lies.</small>
          </>
        )
      }
      panel={
        whole ? (
          <button type="button" class="btn d-go" onClick={() => answer(null)}>
            <Both en="None, the hand is watertight" de="Keine, das Blatt ist sicher" />
          </button>
        ) : (
          <Choices
            cols={2}
            items={[
              { key: 'yes', label: <Both en="Watertight" de="Sicher" /> },
              { key: 'no', label: <Both en="It leaks" de="Nicht sicher" /> },
            ]}
            onPick={(i) => answer(i === 0 ? null : q.suits[0]!)}
          />
        )
      }
      feedback={
        done
          ? {
              says:
                q.leak === null
                  ? `${whole ? 'the hand' : 'it'} is watertight`
                  : whole
                    ? `${SUIT_NAME[q.leak]} leak`
                    : 'it leaks',
              why: text,
              say: waterSaying(inSuit(shown)),
            }
          : null
      }
    >
      {whole ? (
        <div class="d-clusters">
          {([3, 2, 1, 0] as Suit[]).map((s) => (
            <OneSuit
              key={s}
              suit={s}
              cards={sortHand(inSuit(s), NULL)}
              said={done ? (s === q.leak ? 'leak' : s === chosen ? 'not' : 'rest') : null}
              onPick={() => answer(s)}
            />
          ))}
        </div>
      ) : (
        <CardRows cards={q.hand} cols={q.hand.length} label="your cards in this suit" />
      )}
      {done && (!whole || q.leak !== null || chosen !== null) && <Attack suit={inSuit(shown)} />}
    </Frame>
  );
}
