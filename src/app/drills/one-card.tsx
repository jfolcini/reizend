/** Choose one card of your hand, and hear what the coach says about it. Shared by all exercises about a single card. */
import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import { type Card, cardText, type View, whyIllegal } from '../../engine/index.ts';
import { Both } from '../../ui/both.tsx';
import type { Outcome } from './climb.ts';
import { type Feedback, Thoughts } from './frame.tsx';
import type { CardOpinion } from './opinion.ts';
import { type CardMark, CardRows } from './parts.tsx';
import type { Run } from './run.ts';

export interface CardChoice {
  chosen: Card | null;
  choose: (c: Card) => void;
  /** Null until a card is chosen. */
  opinion: CardOpinion | null;
  /** Said when an illegal card is tapped. */
  note: string;
}

/** Tap a card, and that is the answer. */
export function useCardChoice(
  run: Run<unknown, unknown>,
  view: View,
  legal: readonly Card[],
  opine: (c: Card) => CardOpinion,
): CardChoice {
  const [chosen, setChosen] = useState<Card | null>(null);
  const [opinion, setOpinion] = useState<CardOpinion | null>(null);
  const [note, setNote] = useState('');
  const choose = (c: Card): void => {
    if (chosen !== null) return;
    if (!legal.includes(c)) {
      setNote(whyIllegal(c, view.hand, view.trick, view.contract!.game) ?? '');
      return;
    }
    const said = opine(c);
    setChosen(c);
    setOpinion(said);
    setNote('');
    run.answer(said.outcome);
  };
  return { chosen, choose, opinion, note };
}

/** What the small numbers on the cards count: wins that are missing, or deals in which you pay on top. */
export interface Scale {
  sign: '−' | '+';
  legend: ComponentChildren;
}
const WINS: Scale = {
  sign: '−',
  legend: (
    <Both
      en="Wins in 100 deals, against the best card"
      de="Gewonnene Spiele von 100, verglichen mit der besten Karte"
    />
  ),
};

const MARKS: Record<Outcome, CardMark | null> = { right: 'yes', close: null, wrong: 'no' };

/** "best", "−12", "0": what a card is behind the best one. */
const tagOf = (o: CardOpinion, c: Card, { sign }: Scale): string | undefined => {
  const n = o.behind.get(c);
  return c === o.best ? 'best' : n === undefined ? undefined : n > 0 ? `${sign}${n}` : '0';
};

/** The hand to choose from; afterwards every card carries what it costs. */
export function ChoiceHand({
  choice: { chosen, choose, opinion },
  hand,
  legal,
  scale = WINS,
}: {
  choice: CardChoice;
  hand: readonly Card[];
  legal: readonly Card[];
  scale?: Scale;
}) {
  const mark = opinion && MARKS[opinion.outcome];
  const tags = new Map<Card, string>();
  if (opinion)
    for (const c of hand) {
      const tag = tagOf(opinion, c, scale);
      if (tag) tags.set(c, tag);
    }
  return (
    <div class="d-judged">
      <CardRows
        cards={hand}
        onTap={choose}
        disabled={chosen !== null}
        marks={new Map(chosen !== null && mark ? [[chosen, mark]] : [])}
        tags={tags}
        glow={(c) => c === opinion?.best}
        dim={(c) => !legal.includes(c)}
      />
      {tags.size > 0 && <p class="cap d-legend">{scale.legend}</p>}
    </div>
  );
}

/** The verdict names the best card, unless another one was just as right: then the text speaks about that one. */
export function cardFeedback({ chosen, opinion }: CardChoice): Feedback | null {
  if (!opinion) return null;
  return {
    answer: opinion.outcome === 'right' && opinion.best !== chosen ? undefined : cardText(opinion.best),
    why: opinion.text,
    say: opinion.saying,
    more: <Thoughts steps={opinion.thinking} />,
  };
}
