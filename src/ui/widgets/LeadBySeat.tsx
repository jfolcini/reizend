/** Opening lead: the same thirty cards, once with the declarer right after you and once with him last. */
import { useState } from 'preact/hooks';
import { LEAD_CHOICES, LEAD_DEAL, type LeadLine } from '../../content/games/kontra.ts';
import type { LabelText } from '../../content/labels.ts';
import { type Card, HEARTS, leadOf, parseCards, trickPoints, winningIndex } from '../../engine/index.ts';
import { Both, Label } from '../both.tsx';
import { Hand, PlayingCard } from '../cards.tsx';
import { glossed } from '../gloss.tsx';
import { rich } from '../rich.tsx';
import { TrumpChip } from './Spot.tsx';

export type LeadSeat = 'next' | 'last';
/** Who plays when: you lead, then either the declarer or your partner. */
export const ORDER: Record<LeadSeat, readonly [LabelText, LabelText, LabelText]> = {
  next: ['You', 'Declarer', 'Partner'],
  last: ['You', 'Partner', 'Declarer'],
};

export interface LeadOutcome {
  cards: Card[];
  winner: number;
  points: number;
  /** True if the first trick goes to the defenders. */
  ours: boolean;
}

export function leadOutcome(l: LeadLine, seat: LeadSeat): LeadOutcome {
  const cards = parseCards(l.cards);
  const winner = winningIndex(cards, HEARTS);
  return { cards, winner, points: trickPoints(cards), ours: ORDER[seat][winner] !== 'Declarer' };
}

const YOURS = parseCards(LEAD_DEAL.you);
/** Which of the four choices a card of the hand belongs to. */
const choiceOf = (c: Card): number =>
  LEAD_CHOICES.findIndex((x) => leadOf(parseCards(x.next.cards)[0]!, HEARTS) === leadOf(c, HEARTS));

function Panel({ seat, line }: { seat: LeadSeat; line: LeadLine | null }) {
  const o = line && leadOutcome(line, seat);
  const beaten = !!line && line.ours >= 60;
  return glossed(
    <div class="lbs-panel">
      <h2>
        {seat === 'next' ? (
          <Both en="The declarer plays next" de="Der Alleinspieler kommt als Nächster" />
        ) : (
          <Both en="The declarer plays last" de="Der Alleinspieler kommt zuletzt" />
        )}
      </h2>
      <div class="trick lbs-trick">
        {ORDER[seat].map((who, i) => (
          <figure key={who}>
            {o ? (
              <PlayingCard c={o.cards[i]!} win={o.winner === i} dim={o.winner !== i} />
            ) : (
              <span class="lbs-empty">{i + 1}</span>
            )}
            <figcaption class={who === 'Declarer' ? 'foe' : ''}>
              <Label en={who} />
            </figcaption>
          </figure>
        ))}
      </div>
      {line && o && (
        <>
          <p>
            <strong>
              {o.points === 0 ? 'An empty trick.' : `${o.points} for ${o.ours ? 'you two' : 'him'}.`}
            </strong>{' '}
            {rich(line.text)}
          </p>
          <p class={`lbs-end num${beaten ? ' won' : ''}`}>
            In the end <b>{line.ours}</b> for you two: {beaten ? 'he is beaten.' : 'he makes it.'}
          </p>
        </>
      )}
    </div>,
  );
}

export function LeadBySeat() {
  const [k, setK] = useState<number | null>(null);
  const choice = k === null ? null : LEAD_CHOICES[k]!;
  return glossed(
    <div class="table lbs">
      <p class="lbs-head">
        <TrumpChip game={HEARTS} />
      </p>
      <Hand
        cards={YOURS}
        size="clamp(54px, 16vw, 76px)"
        align="left"
        onPick={(c) => setK(choiceOf(c))}
        picked={k === null ? [] : YOURS.filter((c) => choiceOf(c) === k)}
        label="your ten cards, tap the suit you would lead"
      />
      <p class="lbs-ask">
        {choice ? (
          <>You lead {rich(choice.label)}. Same cards, two seats:</>
        ) : (
          <strong>You defend and lead. Tap the suit you would open.</strong>
        )}
      </p>
      <div class="lbs-panels" aria-live="polite">
        <Panel seat="next" line={choice?.next ?? null} />
        <Panel seat="last" line={choice?.last ?? null} />
      </div>
    </div>,
  );
}
