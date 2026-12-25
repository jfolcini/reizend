/** Twelve cards, two have to go, Null is announced. Shows the holes that are left and ranks the choice. */
import { useMemo, useState } from 'preact/hooks';
import { winLogit } from '../../ai/handEval.ts';
import { type Card, cardText, NULL, nullHoles, parseCards, sortHand, toMask } from '../../engine/index.ts';
import { Label, Nth } from '../both.tsx';
import { Hand } from '../cards.tsx';
import { useFocusOn } from '../focus.ts';
import { Scope } from '../gloss.tsx';
import { rich } from '../rich.tsx';

export interface NullHand {
  cards: string;
  best: [string, string];
  why: string;
}

export const NULL_HANDS: readonly NullHand[] = [
  {
    cards: 'CA CK C10 C9 C7 S9 HQ H8 H7 DJ D8 D7',
    best: ['S9', 'HQ'],
    why: 'The ace and king of clubs look terrible and are harmless: three lower clubs stand under them. The danger is in the short suits.',
  },
  {
    cards: 'CJ C10 C8 C7 SA S9 S8 S7 HK H9 H7 D8',
    best: ['SA', 'HK'],
    why: '♥K is two steps too high for a third card. ♠A is the fourth in its suit, so it needs four rounds to go wrong, and still that is a little more likely than the seven of diamonds finding your lone ♦8.',
  },
  {
    cards: 'CQ C10 C7 S10 S8 S7 H9 H8 H7 DK D8 D7',
    best: ['CQ', 'DK'],
    why: 'Four suits with a seven in each: that is what a Null looks like. The two third cards above the jack have to go.',
  },
];

export interface NullChoice {
  away: [Card, Card];
  /** Chance to win from middlehand or rearhand. */
  win: number;
  holes: Card[];
}

/** All 66 ways to put two cards away, best first. */
export function rankNullDiscards(cards: readonly Card[]): NullChoice[] {
  const all = toMask(cards);
  const out: NullChoice[] = [];
  for (let i = 0; i < cards.length; i++)
    for (let j = i + 1; j < cards.length; j++) {
      const a = cards[i]!;
      const b = cards[j]!;
      const skat = (1 << a) | (1 << b);
      out.push({
        away: [a, b],
        win: 1 / (1 + Math.exp(-winLogit(all & ~skat, skat, NULL, false, 0))),
        holes: nullHoles(
          cards.filter((c) => c !== a && c !== b),
          [a, b],
        ),
      });
    }
  return out.sort((x, y) => y.win - x.win);
}

const list = (cards: readonly Card[]): string =>
  cards.map((c) => cardText(c)).join(cards.length === 2 ? ' and ' : ', ');

export function NullDiscard() {
  const [k, setK] = useState(0);
  const [picked, setPicked] = useState<Card[]>([]);
  const [shown, setShown] = useState(false);
  const h = NULL_HANDS[k]!;
  const cards = useMemo(() => sortHand(parseCards(h.cards), NULL), [h]);
  const ranked = useMemo(() => rankNullDiscards(cards), [cards]);
  const best = ranked[0]!;
  const mine = shown
    ? ranked.find((r) => picked.includes(r.away[0]) && picked.includes(r.away[1]))
    : undefined;
  const good = mine !== undefined && best.win - mine.win < 0.015;
  const head = useFocusOn<HTMLParagraphElement>(k, true, true);
  return (
    <Scope class="quiz nd" page={k}>
      <p class="count num">
        <Nth what="Hand" n={k + 1} of={NULL_HANDS.length} side />
      </p>
      <p class="q" ref={head} tabIndex={-1}>
        You have picked up the skat, you are going to play Null, and somebody else leads. Which two cards go
        into the skat?
      </p>
      <div class="cards">
        <Hand
          cards={mine ? cards.filter((c) => !picked.includes(c)) : cards}
          size={62}
          align="left"
          picked={mine ? mine.holes : picked}
          onPick={
            shown
              ? undefined
              : (c) =>
                  setPicked(
                    picked.includes(c) ? picked.filter((x) => x !== c) : [...picked.slice(-1), c].slice(-2),
                  )
          }
        />
      </div>
      <div aria-live="polite">
        {mine ? (
          <>
            <p class="fb">
              <b class={good ? '' : 'no'}>
                <Label en={good ? 'Yes.' : 'Not the best.'} side />
              </b>{' '}
              {rich(
                mine.holes.length === 0
                  ? 'What is left is watertight.'
                  : `What is left can still be caught at ${list(mine.holes)}.`,
              )}{' '}
              It wins about <b class="num">{Math.round(mine.win * 100)}</b> of 100.
              {!good && (
                <>
                  {' '}
                  {rich(`Without ${list(best.away)} it would be`)}{' '}
                  <b class="num">{Math.round(best.win * 100)}</b>.
                </>
              )}
            </p>
            <p class="fb">{rich(h.why)}</p>
            <p class="fb cap">Chances are estimates of our hand evaluator, fitted on simulated games.</p>
          </>
        ) : (
          <p class="fb cap">Tap two cards.</p>
        )}
      </div>
      <div class="nd-nav">
        {!shown ? (
          <button
            type="button"
            class="btn primary"
            disabled={picked.length !== 2}
            onClick={() => setShown(true)}
          >
            <Label en="Put them away" />
          </button>
        ) : (
          <>
            <button
              type="button"
              class="btn"
              onClick={() => {
                setShown(false);
                setPicked([]);
              }}
            >
              <Label en="Try again" />
            </button>
            <button
              type="button"
              class="btn primary"
              onClick={() => {
                setK((k + 1) % NULL_HANDS.length);
                setShown(false);
                setPicked([]);
              }}
            >
              <Label en={k + 1 < NULL_HANDS.length ? 'Next hand' : 'From the start'} />
            </button>
          </>
        )}
      </div>
    </Scope>
  );
}
