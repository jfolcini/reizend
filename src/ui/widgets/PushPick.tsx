/** Schieberamsch: twelve cards, two are handed on. Every pair is judged by what goes and by what stays behind. */
import { useMemo, useState } from 'preact/hooks';
import data from '../../../data/lab/ramsch-hands.json' with { type: 'json' };
import {
  type Card,
  cardText,
  isJack,
  parseCards,
  RAMSCH,
  RANK_LABEL,
  rankOf,
  type Suit,
  sortHand,
  suitOf,
} from '../../engine/index.ts';
import { Both, Label, Nth } from '../both.tsx';
import { Hand } from '../cards.tsx';
import { useFocusOn } from '../focus.ts';
import { Scope } from '../gloss.tsx';
import { rich } from '../rich.tsx';

export interface PushHand {
  cards: string;
  /** Said after the choice, whatever it was. */
  why: string;
}

const HANDED_ON: Readonly<Record<string, number>> = data.worth.handedOn;
const LEFT_BEHIND: Readonly<Record<string, number>> = data.worth.leftBehind;
const label = (c: Card): string => RANK_LABEL[rankOf(c)]!;
/** What it is worth to hold these cards of one suit and no others of it. */
const suitWorth = (cards: readonly Card[]): number =>
  LEFT_BEHIND[
    [...cards]
      .sort((a, b) => a - b)
      .map(label)
      .join(' ') || 'nothing'
  ]!;

/** Worth of handing on these two, in points on the sheet. Only differences between pairs of the same hand mean anything. */
export function pushWorth(twelve: readonly Card[], away: readonly Card[]): number {
  const gone = away.reduce((sum, c) => sum + HANDED_ON[label(c)]!, 0);
  return [...new Set(away.map(suitOf))].reduce((sum, s: Suit) => {
    const suit = twelve.filter((c) => suitOf(c) === s && !isJack(c));
    return sum + suitWorth(suit.filter((c) => !away.includes(c))) - suitWorth(suit);
  }, gone);
}

/** All pairs without a jack, the best first. */
export function rankPushes(twelve: readonly Card[]): { away: Card[]; worth: number }[] {
  const plain = twelve.filter((c) => !isJack(c));
  return plain
    .flatMap((a, i) => plain.slice(i + 1).map((b) => ({ away: [a, b], worth: pushWorth(twelve, [a, b]) })))
    .sort((a, b) => b.worth - a.worth);
}

/** So close to the best that nobody could tell the difference. The coach at the table draws the same line. */
export const CLOSE = 5;
const both = (cards: readonly Card[]): string =>
  sortHand([...cards], RAMSCH)
    .map((c) => cardText(c))
    .join(' and ');

export function PushPick({ hands }: { hands: readonly PushHand[] }) {
  const [k, setK] = useState(0);
  const [picked, setPicked] = useState<readonly Card[]>([]);
  const [shown, setShown] = useState(false);
  const h = hands[k]!;
  const cards = useMemo(() => sortHand(parseCards(h.cards), RAMSCH), [h]);
  const best = useMemo(() => rankPushes(cards)[0]!, [cards]);
  const behind = shown ? Math.round(best.worth - pushWorth(cards, picked)) : 0;
  const good = behind <= CLOSE;
  const head = useFocusOn<HTMLParagraphElement>(k, true, true);
  const again = (): void => {
    setShown(false);
    setPicked([]);
  };
  const tap = (c: Card): void => {
    if (isJack(c)) return;
    setPicked(picked.includes(c) ? picked.filter((x) => x !== c) : [...picked.slice(-1), c]);
  };
  return (
    <Scope class="quiz pushpick" page={k}>
      <p class="count num">
        <Nth what="Hand" n={k + 1} of={hands.length} side />
      </p>
      <p class="q" ref={head} tabIndex={-1}>
        Twelve cards, you have looked at the skat. Which two do you hand on?
      </p>
      <div class="cards">
        <Hand
          cards={shown ? cards.filter((c) => !picked.includes(c)) : cards}
          size={62}
          align="left"
          label="your cards"
          picked={shown ? [] : [...picked]}
          onPick={shown ? undefined : tap}
        />
      </div>
      <div aria-live="polite">
        {shown ? (
          <>
            <p class="fb">
              <b class={good ? '' : 'no'}>
                <Label en={good ? 'Yes.' : 'Not the best.'} side />
              </b>{' '}
              {behind === 0
                ? 'There is no better pair.'
                : rich(
                    `${good ? 'As good as' : `About ${behind} points worse on your sheet than`} ${both(best.away)}.`,
                  )}
            </p>
            <p class="fb">{rich(h.why)}</p>
          </>
        ) : (
          <p class="fb cap">Tap two cards. Jacks stay with you, that is the rule.</p>
        )}
      </div>
      <div class="pushpick-nav">
        {shown ? (
          <>
            <button type="button" class="btn" onClick={again}>
              <Label en="Try again" />
            </button>
            <button
              type="button"
              class="btn primary"
              onClick={() => {
                again();
                setK((k + 1) % hands.length);
              }}
            >
              <Label en={k + 1 < hands.length ? 'Next hand' : 'From the start'} />
            </button>
          </>
        ) : (
          <button
            type="button"
            class="btn primary"
            disabled={picked.length !== 2}
            onClick={() => setShown(true)}
          >
            <Both en="Hand them on" de="Weitergeben" />
          </button>
        )}
      </div>
    </Scope>
  );
}
