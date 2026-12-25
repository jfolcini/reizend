/** Level 5: the first lead, what to put on partner's trick, and who has run out of what. */

import type { ComponentChildren } from 'preact';
import { useEffect, useMemo, useState } from 'preact/hooks';
import type { PlayAdvice } from '../../../ai/types.ts';
import { SEAT_NAME } from '../../../content/labels.ts';
import {
  type Card,
  cardText,
  type Game,
  type Lead,
  leadOf,
  NULL,
  nextSeat,
  onlyJacks,
  type Seat,
  type Suit,
  spokenBid,
  sumPoints,
  TRUMP,
  type View,
  whyIllegal,
} from '../../../engine/index.ts';
import { Both, Label, SuitName } from '../../../ui/both.tsx';
import { rich } from '../../../ui/rich.tsx';
import { Choices, type Feedback, Frame, Thoughts, Waiting } from '../frame.tsx';
import { gameWord, gameWordDe } from '../gen/common.ts';
import {
  type CardQuestion,
  leadName,
  leadQuestion,
  leadsOf,
  smearQuestion,
  type VoidQuestion,
  voidQuestion,
  type Who,
  whyVoid,
} from '../gen/kontra.ts';
import { type CardOpinion, costTags, opinionOn, playAdvice, stakes } from '../judge.ts';
import { CardRows, GameChip, OnTable, TrickList } from '../parts.tsx';
import { ReelTable, useReel } from '../reel.tsx';
import { type DrillProps, type Run, type Spec, useRun } from '../run.ts';
import { Asking, Watching } from './kreuz.tsx';

interface Props<Q, J = null> {
  run: Run<Q, J>;
  q: Q;
}

// ------------------------------------------------------------------------------- one card, judged by the AI

export interface CardJudgment {
  chosen: Card | null;
  choose: (c: Card) => void;
  opinion: CardOpinion | null;
  /** Said when an illegal card is tapped. */
  note: string;
}

/** Tap a card; as soon as the computer has finished counting, the coach says what he thinks of it. */
export function useCardJudgment(
  run: Run<unknown, PlayAdvice>,
  view: View,
  legal: readonly Card[],
): CardJudgment {
  const [chosen, setChosen] = useState<Card | null>(null);
  const [note, setNote] = useState('');
  const advice = run.judged;
  const opinion = useMemo(
    () => (chosen !== null && advice ? opinionOn(view, chosen, advice) : null),
    [chosen, advice],
  );
  useEffect(() => {
    if (opinion && !run.outcome) run.answer(opinion.outcome);
  }, [opinion !== null, run.outcome]);
  const choose = (c: Card): void => {
    if (chosen !== null) return;
    if (legal.includes(c)) {
      setChosen(c);
      setNote('');
    } else setNote(whyIllegal(c, view.hand, view.trick, view.contract!.game) ?? '');
  };
  return { chosen, choose, opinion, note };
}

/** The hand to choose from; afterwards every card carries what it costs. */
export function JudgedHand({
  j,
  run,
  hand,
  legal,
  legend = (
    <Both en="Wins in 100 deals, against the best card" de="Siege in 100 Spielen, gegen die beste Karte" />
  ),
}: {
  j: CardJudgment;
  run: Run<unknown, PlayAdvice>;
  hand: readonly Card[];
  legal: readonly Card[];
  /** What the small numbers on the cards count. */
  legend?: ComponentChildren;
}) {
  const done = run.outcome !== null && j.opinion !== null;
  const marks = new Map(
    done && j.chosen !== null && run.outcome !== 'close'
      ? [[j.chosen, run.outcome === 'right' ? ('yes' as const) : ('no' as const)]]
      : [],
  );
  const tags = done ? costTags(run.judged!, j.opinion!.best) : new Map<Card, string>();
  return (
    <div class="d-judged">
      <CardRows
        cards={hand}
        onTap={j.choose}
        disabled={j.chosen !== null}
        picked={j.chosen !== null && !done ? [j.chosen] : []}
        marks={marks}
        tags={tags}
        glow={(c) => done && c === j.opinion!.best}
        dim={(c) => !legal.includes(c)}
      />
      {tags.size > 0 && <p class="cap d-legend">{legend}</p>}
    </div>
  );
}

export function cardFeedback(run: Run<unknown, PlayAdvice>, j: CardJudgment): Feedback | null {
  if (run.outcome === null || !j.opinion) return null;
  const { opinion } = j;
  return {
    answer:
      opinion.best === j.chosen
        ? cardText(opinion.best)
        : run.outcome === 'right'
          ? undefined
          : cardText(opinion.best),
    why: opinion.text,
    say: opinion.saying,
    more: <Thoughts steps={opinion.thinking} />,
  };
}

// -------------------------------------------------------------------------------------------- the first lead

const LEAD: Spec<CardQuestion, PlayAdvice> = {
  id: 'first-lead',
  steps: ['against a suit', 'Grand too', 'Null too'],
  make: leadQuestion,
  judge: (q) => playAdvice(q.view),
  worth: (_, a) => stakes(a) >= 0.06,
};

export function FirstLead(p: DrillProps) {
  const run = useRun(LEAD, p);
  return <LeadOne key={run.n} run={run} q={run.q} />;
}

/** You, then the others in the order they play. The lead depends on who comes next. */
function OrderStrip({ declarer, game }: { declarer: Seat; game: Game }) {
  return (
    <ol class="d-order">
      {[0, 1, 2].map((s) => (
        <li key={s} class={s === declarer ? 'is-decl' : undefined}>
          <b>
            <Label en={SEAT_NAME[s]!} side />
          </b>
          <span>
            {s === 0 ? (
              <Label en="lead" />
            ) : s === declarer ? (
              <Both en={`plays ${gameWord(game)}`} de={`spielt ${gameWordDe(game)}`} />
            ) : (
              <Both en="your partner" de="dein Partner" />
            )}
          </span>
        </li>
      ))}
    </ol>
  );
}

function LeadOne({ run, q }: Props<CardQuestion, PlayAdvice>) {
  const j = useCardJudgment(run, q.view, q.legal);
  const { declarer, contract: c, bid } = q.state;
  const next = nextSeat(0) === declarer;
  return (
    <Frame
      run={run}
      task="You defend and lead to the first trick. Which card?"
      panel={
        j.chosen !== null ? (
          <Waiting />
        ) : (
          <p class="d-hint">
            {c!.game === NULL
              ? 'The declarer must not take a trick. Look for the hole.'
              : next
                ? 'The declarer plays right after you, your partner last.'
                : 'Your partner plays right after you, the declarer last.'}
          </p>
        )
      }
      feedback={cardFeedback(run, j)}
    >
      <OrderStrip declarer={declarer!} game={c!.game} />
      <p class="d-info">
        <GameChip game={c!.game} />
        <span class="num">
          bid <b>{bid}</b>, <i lang="de">{spokenBid(bid)}</i>
        </span>
      </p>
      <JudgedHand j={j} run={run} hand={q.hand} legal={q.legal} />
    </Frame>
  );
}

// ------------------------------------------------------------------------------------------- smear or save

const SMEAR: Spec<CardQuestion, PlayAdvice> = {
  id: 'smear-or-save',
  steps: ['you play last', 'last or in the middle', 'declarer to come'],
  make: smearQuestion,
  judge: (q) => playAdvice(q.view),
  worth: (_, a) => stakes(a) >= 0.05,
};

export function SmearOrSave(p: DrillProps) {
  const run = useRun(SMEAR, p);
  return <Smear key={run.n} run={run} q={run.q} />;
}

function Smear({ run, q }: Props<CardQuestion, PlayAdvice>) {
  const j = useCardJudgment(run, q.view, q.legal);
  const { view, state } = q;
  const { game } = state.contract!;
  const last = view.trick.length === 2;
  const points = sumPoints(view.trick);
  const ours = view.tricks.filter((t) => t.winner !== state.declarer).reduce((n, t) => n + t.points, 0);
  const theirs = view.tricks.reduce((n, t) => n + t.points, 0) - ours;
  return (
    <Frame
      run={run}
      task="Your partner is winning this trick. What do you put on it?"
      panel={
        j.chosen !== null ? (
          <Waiting />
        ) : (
          <p class="d-hint">
            {j.note
              ? rich(j.note)
              : last
                ? 'You play last: nobody can take it away any more.'
                : 'The declarer plays after you. Will the trick hold?'}
          </p>
        )
      }
      feedback={cardFeedback(run, j)}
    >
      <p class="d-info num">
        <GameChip game={game} />
        <span>
          Trick {view.tricks.length + 1}, {points === 0 ? 'nothing' : points} in it. You two <b>{ours}</b>,
          declarer <b>{theirs}</b>
        </span>
      </p>
      <OnTable
        cards={view.trick}
        leader={view.leader}
        roles={[0, 1, 2].map((s) => (s === state.declarer ? 'declarer' : 'partner'))}
      />
      <JudgedHand j={j} run={run} hand={q.hand} legal={q.legal} />
    </Frame>
  );
}

// ------------------------------------------------------------------------------------------- who is void

const VOID: Spec<VoidQuestion, null> = {
  id: 'who-is-void',
  steps: ['three tricks', 'four or five tricks', 'one player, all suits'],
  make: voidQuestion,
};

export function WhoHasNoneLeft(p: DrillProps) {
  const run = useRun(VOID, p);
  return <Voids key={run.n} run={run} q={run.q} />;
}

const WHO: readonly { id: Who; en: string; de: string; said: string }[] = [
  { id: 'left', en: 'Left', de: 'Links', said: 'the left player' },
  { id: 'right', en: 'Right', de: 'Rechts', said: 'the right player' },
  { id: 'both', en: 'Both of them', de: 'Beide', said: 'both of them' },
  { id: 'nobody', en: 'Nobody so far', de: 'Bisher keiner', said: 'nobody so far' },
];

const LeadLabel = ({ lead, game }: { lead: Lead; game: Game }) =>
  lead === TRUMP ? (
    <Both en={leadName(lead, game)} de={onlyJacks(game) ? 'Buben' : 'Trümpfe'} />
  ) : (
    <SuitName suit={lead as Suit} />
  );

function Voids({ run, q }: Props<VoidQuestion>) {
  const reel = useReel(q.tricks);
  const [picked, setPicked] = useState<Lead[]>([]);
  const done = run.outcome !== null;
  const { game } = q;
  const leads = leadsOf(game);
  const name = q.player === null ? '' : SEAT_NAME[q.player]!;
  const check = (): void =>
    run.answer(picked.length === q.out.length && picked.every((l) => q.out.includes(l)) ? 'right' : 'wrong');
  const missed = (c: Card, seat: Seat, trick: number): boolean =>
    q.misses.some(
      (m) =>
        m.trick === trick &&
        m.played === c &&
        m.seat === seat &&
        (q.player === null ? m.lead === q.lead : m.seat === q.player),
    );
  return (
    <Frame
      run={run}
      task={
        reel.watching
          ? 'Watch who cannot follow.'
          : q.player === null
            ? `Who has no ${leadName(q.lead, game)} left?`
            : `What has ${name} run out of?`
      }
      panel={
        reel.watching ? (
          <Watching reel={reel} total={q.tricks.length} hint="Look at the first card, then at the others." />
        ) : q.player === null ? (
          <Asking reel={reel}>
            <Choices
              cols={2}
              items={WHO.map((w) => ({ key: w.id, label: <Both en={w.en} de={w.de} /> }))}
              onPick={(i) => run.answer(WHO[i]!.id === q.answer ? 'right' : 'wrong')}
            />
          </Asking>
        ) : (
          <Asking reel={reel}>
            <div class="d-toggles">
              {leads.map((l) => (
                <button
                  type="button"
                  key={l}
                  aria-pressed={picked.includes(l)}
                  onClick={() =>
                    setPicked(picked.includes(l) ? picked.filter((x) => x !== l) : [...picked, l])
                  }
                >
                  <LeadLabel lead={l} game={game} />
                </button>
              ))}
              <button type="button" class="btn primary" disabled={picked.length === 0} onClick={check}>
                <Label en="Check" />
              </button>
            </div>
          </Asking>
        )
      }
      feedback={
        done
          ? {
              ...(q.player === null ? { answer: WHO.find((w) => w.id === q.answer)!.said } : {}),
              why: whyVoid(q),
            }
          : null
      }
    >
      {done ? (
        <TrickList
          tricks={q.tricks}
          declarer={q.declarer}
          strong={missed}
          lines={q.tricks.map((t) => ({
            pale: q.player === null && leadOf(t.cards[0]!, game) !== q.lead,
          }))}
        />
      ) : (
        <ReelTable tricks={q.tricks} reel={reel} hand={q.hand} game={game} declarer={q.declarer} />
      )}
    </Frame>
  );
}
