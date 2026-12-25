/** Opening leads by kind of card, as measured by the lab: better or worse than a small card from a long suit. */
import data from '../../../data/lab/sayings.json' with { type: 'json' };
import { Both } from '../both.tsx';
import { glossed } from '../gloss.tsx';

export interface LeadRow {
  lead: string;
  /** Win chance of the defenders minus the one after a small card from a long suit, 0.057 = 5.7 points of a hundred. */
  diff: number;
  se: number | null;
}
interface CardLead {
  id: string;
  openCards: { all: { n: number; leads: LeadRow[] } };
}

export const cardLeads = (): CardLead['openCards']['all'] =>
  (data.tests.find((t) => t.id === 'card-lead') as unknown as CardLead).openCards.all;

/** Our words for the lab's groups. */
const NAME: Record<string, readonly [en: string, de: string]> = {
  'singleton (not an ace)': ['single card', 'blanke Karte'],
  ace: ['ace', 'Ass'],
  'king or queen': ['king or queen', 'König oder Dame'],
  'dud from three or more cards': ['small, from length', 'klein, von langer Farbe'],
  'dud from a doubleton': ['small, from two', 'klein, von zweien'],
  'ten without the ace': ['ten without the ace', 'Zehn ohne das Ass'],
};

/** Width of one point of a hundred and place of the zero line (see kontra.css), in per cent of the track. */
const POINT = 7;
const ZERO = 28;

export const signed = (x: number): string =>
  Math.abs(x) < 0.0005 ? '0' : `${x > 0 ? '+' : '−'}${Math.abs(100 * x).toFixed(1)}`;

export function LeadChart() {
  const { n, leads } = cardLeads();
  const worst = Math.max(...leads.map((l) => l.se ?? 0));
  return glossed(
    <figure class="leads num">
      <ul>
        {[...leads]
          .sort((a, b) => b.diff - a.diff)
          .map((l) => (
            <li key={l.lead}>
              <span>
                <Both en={NAME[l.lead]![0]} de={NAME[l.lead]![1]} />
              </span>
              <span class="leads-track">
                {l.diff !== 0 && (
                  <span
                    class={l.diff > 0 ? 'up' : 'down'}
                    style={{ width: `${Math.abs(100 * l.diff) * POINT}%` }}
                  />
                )}
                <b style={{ left: `calc(${ZERO + Math.max(0, 100 * l.diff * POINT)}% + 8px)` }}>
                  {signed(l.diff)}
                </b>
              </span>
            </li>
          ))}
      </ul>
      <figcaption>
        First card of the defenders against a suit game: how many more (or fewer) of a hundred games they win
        than with a small card from a long suit. {n.toLocaleString('en-US')} simulated deals, open cards after
        the lead; give or take {(100 * worst).toFixed(0)}.
      </figcaption>
    </figure>,
  );
}
