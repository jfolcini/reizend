/** Choose one card of your hand, and hear what the coach says about it. Shared by all exercises about a single card. */
import type { ComponentChildren } from 'preact';
import { useEffect, useMemo, useState } from 'preact/hooks';
import { type Card, cardText, type View, whyIllegal } from '../../engine/index.ts';
import { Both } from '../../ui/both.tsx';
import { type Feedback, Thoughts } from './frame.tsx';
import type { CardOpinion } from './opinion.ts';
import { type CardMark, CardRows } from './parts.tsx';
import type { Run } from './run.ts';

export interface CardChoice {
  chosen: Card | null;
  choose: (c: Card) => void;
  /** Null until a card is chosen and somebody has made up their mind about it. */
  opinion: CardOpinion | null;
  /** Said when an illegal card is tapped. */
  note: string;
}

/** Tap a card; as soon as there is an opinion to be had, that is the answer. `opine` is null while the computer still counts. */
export function useCardChoice(
  run: Run<unknown, unknown>,
  view: View,
  legal: readonly Card[],
  opine: ((c: Card) => CardOpinion) | null,
): CardChoice {
  const [chosen, setChosen] = useState<Card | null>(null);
  const [note, setNote] = useState('');
  const opinion = useMemo(() => (chosen !== null && opine ? opine(chosen) : null), [chosen, opine]);
  const outcome = opinion?.outcome;
  useEffect(() => {
    if (outcome && !run.outcome) run.answer(outcome);
  }, [outcome, run]);
  const choose = (c: Card): void => {
    if (chosen !== null) return;
    if (legal.includes(c)) {
      setChosen(c);
      setNote('');
    } else setNote(whyIllegal(c, view.hand, view.trick, view.contract!.game) ?? '');
  };
  return { chosen, choose, opinion, note };
}

/** "best", "−12", "0": what a card is behind the best one. */
const tagOf = (o: CardOpinion, c: Card): string | undefined => {
  const n = o.behind.get(c);
  return c === o.best ? 'best' : n === undefined ? undefined : n > 0 ? `−${n}` : '0';
};

/** The hand to choose from; afterwards every card carries what it costs. */
export function ChoiceHand({
  choice: { chosen, choose, opinion },
  outcome,
  hand,
  legal,
  legend = (
    <Both
      en="Wins in 100 deals, against the best card"
      de="Gewonnene Spiele von 100, verglichen mit der besten Karte"
    />
  ),
}: {
  choice: CardChoice;
  outcome: Run<unknown>['outcome'];
  hand: readonly Card[];
  legal: readonly Card[];
  /** What the small numbers on the cards count. */
  legend?: ComponentChildren;
}) {
  const said = outcome !== null && chosen !== null ? opinion : null;
  const mark: CardMark | null = outcome === 'right' ? 'yes' : outcome === 'wrong' ? 'no' : null;
  const tags = new Map(
    said && said.behind.size > 0 ? hand.flatMap((c) => (tagOf(said, c) ? [[c, tagOf(said, c)!]] : [])) : [],
  );
  return (
    <div class="d-judged">
      <CardRows
        cards={hand}
        onTap={choose}
        disabled={chosen !== null}
        picked={chosen !== null && !said ? [chosen] : []}
        marks={new Map(said && mark ? [[chosen!, mark]] : [])}
        tags={tags}
        glow={(c) => c === said?.best}
        dim={(c) => !legal.includes(c)}
      />
      {tags.size > 0 && <p class="cap d-legend">{legend}</p>}
    </div>
  );
}

/** The verdict names the best card, unless another one was just as right: then the text speaks about that one. */
export function cardFeedback(
  outcome: Run<unknown>['outcome'],
  { chosen, opinion }: CardChoice,
): Feedback | null {
  if (outcome === null || !opinion) return null;
  return {
    answer: outcome === 'right' && opinion.best !== chosen ? undefined : cardText(opinion.best),
    why: opinion.text,
    say: opinion.saying,
    more: <Thoughts steps={opinion.thinking} />,
  };
}
