/** Level 8: which card to throw away in a Ramsch, and Kontra or not. */
import { useEffect, useMemo, useState } from 'preact/hooks';
import type { KontraAdvice, PlayAdvice } from '../../../ai/types.ts';
import { explainKontra } from '../../../coach/index.ts';
import { SEAT_NAME } from '../../../content/labels.ts';
import {
  type Card,
  forehand,
  nextSeat,
  RAMSCH,
  SUIT_NAME,
  seatTally,
  sumPoints,
} from '../../../engine/index.ts';
import { Both, Count, Label } from '../../../ui/both.tsx';
import { SuitIcon } from '../../../ui/cards.tsx';
import { rich } from '../../../ui/rich.tsx';
import { Choices, Frame, Waiting } from '../frame.tsx';
import type { Position } from '../gen/cards.ts';
import { gameWord, gameWordDe } from '../gen/common.ts';
import { doubling, type KontraQuestion, kontraQuestion, stillOut, throwQuestion } from '../gen/ramsch.ts';
import { kontraAdvice, opinionInRamsch, playAdvice, stakes } from '../judge.ts';
import { ChoiceHand, cardFeedback, useCardChoice } from '../one-card.tsx';
import { CardRows, CardTag, GameChip, OnTable } from '../parts.tsx';
import { type DrillProps, type Run, type Spec, useRun } from '../run.ts';

interface Props<Q, J> {
  run: Run<Q, J>;
  q: Q;
}

// ------------------------------------------------------------------------------------ which card is the danger

const THROW: Spec<Position, PlayAdvice> = {
  id: 'which-card-is-the-danger',
  steps: ['one full to find', 'several to choose from', 'the trick is not decided'],
  make: throwQuestion,
  judge: (q) => playAdvice(q.view),
  worth: (_, a) => stakes(a) >= 0.06,
};

export function WhichCardIsTheDanger(p: DrillProps) {
  const run = useRun(THROW, p);
  return <Throw key={run.n} run={run} q={run.q} />;
}

function Throw({ run, q }: Props<Position, PlayAdvice>) {
  const { view } = q;
  const advice = run.judged;
  const opine = useMemo(
    () => (advice ? (c: Card) => opinionInRamsch(view, c, advice) : null),
    [view, advice],
  );
  const choice = useCardChoice(run, view, q.legal, opine);
  const last = view.trick.length === 2;
  const { points } = seatTally(view.tricks);
  const pot = sumPoints(view.trick);
  return (
    <Frame
      run={run}
      task="A Ramsch, and you cannot follow suit. What do you throw?"
      panel={
        choice.chosen !== null ? (
          <Waiting />
        ) : (
          <p class="d-hint">
            {last
              ? 'The trick belongs to somebody else. Which card would hurt you most later?'
              : `${SEAT_NAME[nextSeat(0)]} still plays after you. Which card would hurt you most later?`}
          </p>
        )
      }
      feedback={cardFeedback(run.outcome, choice)}
    >
      <p class="d-info num">
        <GameChip game={RAMSCH} />
        <span>
          Trick {view.tricks.length + 1}, {pot === 0 ? 'nothing' : pot} in it.
        </span>
        {SEAT_NAME.map((name, s) => (
          <Count key={name} of={name} n={points[s]!} side />
        ))}
      </p>
      <OnTable cards={view.trick} leader={view.leader} />
      <table class="d-out num">
        <caption>
          <Both en="Still out in your suits" de="Noch draußen in deinen Farben" side />
        </caption>
        <tbody>
          {stillOut(view).map(({ suit, cards }) => (
            <tr key={suit}>
              <th scope="row">
                <SuitIcon suit={suit} />
                <span class="vh">{SUIT_NAME[suit]}</span>
              </th>
              <td>
                {cards.length ? (
                  cards.map((c) => <CardTag key={c} c={c} />)
                ) : (
                  <Both en="none" de="keine" side />
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <ChoiceHand
        choice={choice}
        outcome={run.outcome}
        hand={q.hand}
        legal={q.legal}
        legend={
          <Both
            en="How often you get away without paying, in 100 deals, against the best card"
            de="Wie oft du ohne Zahlen davonkommst, in 100 Spielen"
          />
        }
      />
    </Frame>
  );
}

// -------------------------------------------------------------------------------------------- Kontra or not

const KONTRA: Spec<KontraQuestion, KontraAdvice> = {
  id: 'kontra-or-not',
  steps: ['clear cases', 'nearer to the line'],
  make: kontraQuestion,
  judge: (q) => kontraAdvice(q.view),
  worth: (_, a, step) => {
    const off = Math.abs(a.declarerWins - a.even);
    return step <= 1 ? off >= 0.2 : off >= 0.08 && off <= 0.25;
  },
  tries: 6,
};

export function KontraOrNot(p: DrillProps) {
  const run = useRun(KONTRA, p);
  return <Double key={run.n} run={run} q={run.q} />;
}

/** The three players in the order in which they play to the first trick. */
function Order({ q }: { q: KontraQuestion }) {
  const { state } = q;
  const first = forehand(state.dealer);
  const { game } = state.contract!;
  return (
    <ol class="d-order">
      {[first, nextSeat(first), state.dealer].map((s, i) => (
        <li key={s} class={s === state.declarer ? 'is-decl' : undefined}>
          <b>
            <Label en={SEAT_NAME[s]} side />
          </b>
          <span>
            {s === state.declarer ? (
              <Both en={`plays ${gameWord(game)}`} de={`spielt ${gameWordDe(game)}`} />
            ) : s === 0 ? (
              <Both en="defend" de="bist Gegenspieler" />
            ) : (
              <Both en="your partner" de="dein Partner" />
            )}
          </span>
          {i === 0 && (
            <span>
              <Label en={s === 0 ? 'lead' : 'leads'} />
            </span>
          )}
        </li>
      ))}
    </ol>
  );
}

const ANSWERS = [
  { key: 'kontra', label: <Both en="Double" de="Kontra" /> },
  { key: 'silent', label: <Both en="Play on" de="Weiterspielen" /> },
];

function Double({ run, q }: Props<KontraQuestion, KontraAdvice>) {
  const [said, setSaid] = useState<boolean | null>(null);
  const advice = run.judged;
  const judged = said !== null && advice ? doubling(said, advice) : null;
  const outcome = judged?.outcome;
  useEffect(() => {
    // The computer may have made up its mind long before the learner has, or only afterwards.
    if (outcome && !run.outcome) run.answer(outcome);
  }, [outcome, run]);
  const { contract: c, bid } = q.state;
  const won = Math.round(100 * (advice?.declarerWins ?? 0));
  const even = Math.round(100 * (advice?.even ?? 2 / 3));
  return (
    <Frame
      run={run}
      task="You defend. Do you double before the first card?"
      panel={
        said !== null ? (
          <Waiting />
        ) : (
          <Choices cols={2} items={ANSWERS} onPick={(i) => setSaid(i === 0)} label="Double or play on" />
        )
      }
      feedback={
        run.outcome !== null && judged && advice
          ? {
              verdict: judged.verdict,
              why: (
                <>
                  <div
                    class="say-it-bar num"
                    role="img"
                    aria-label={`The declarer wins ${won} of 100. Even is at ${even}.`}
                  >
                    <i style={{ width: `${won}%` }} />
                    <span style={{ left: `${even}%` }} />
                  </div>
                  <p>
                    The declarer wins about <b class="num">{won}</b> of 100. The line is at{' '}
                    <b class="num">{even}</b>.
                  </p>
                  <p>{rich(explainKontra(q.view, advice).reasons[0]?.text ?? '')}</p>
                </>
              ),
            }
          : null
      }
    >
      <Order q={q} />
      <p class="d-info">
        <GameChip game={c!.game} />
        <span class="num">
          bid <b>{bid}</b>
        </span>
      </p>
      <CardRows cards={q.hand} />
    </Frame>
  );
}
