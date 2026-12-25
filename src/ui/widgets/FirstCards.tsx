/** What to lead from what: every kind of first card with its reason, and what it was worth in either seat. */
import { Both, Label } from '../both.tsx';
import { glossed } from '../gloss.tsx';
import { rich } from '../rich.tsx';
import { DEALS, type FirstCard, firstCards, type LeaderSeat, signed } from './defense-lab.ts';

export interface Holding {
  /** Name of the kind of card in the data of the lab. */
  lead: string;
  what: string;
  why: string;
}

const SEATS = [
  ['he plays next', 'He plays next'],
  ['he plays last', 'He plays last'],
] as const satisfies readonly (readonly [LeaderSeat, string])[];

function worth(seat: LeaderSeat, lead: string): FirstCard {
  const found = firstCards(seat).find((x) => x.lead === lead);
  if (!found) throw new Error(`The lab has no first card "${lead}"`);
  return found;
}
/** Better or worse than the small card from a long suit, if that is more than chance. */
const tone = ({ diff, se }: FirstCard): string | undefined =>
  Math.abs(diff) < 2 * (se ?? 0) || diff === 0 ? undefined : diff > 0 ? 'up' : 'down';

export function FirstCards({ holdings }: { holdings: readonly Holding[] }) {
  const rows = holdings.map((h) => ({
    ...h,
    seats: SEATS.map(([seat]) => ({ seat, ...worth(seat, h.lead) })),
  }));
  const error = Math.max(...rows.flatMap((r) => r.seats.map((x) => x.se ?? 0)));
  return glossed(
    <figure class="firsts num">
      <table>
        <thead>
          <tr>
            <th scope="col">
              <Both en="You lead" de="Du spielst aus" />
            </th>
            {SEATS.map(([seat, name]) => (
              <th scope="col" key={seat}>
                <Label en={name} />
              </th>
            ))}
          </tr>
        </thead>
        {rows.map(({ lead, what, why, seats }) => (
          <tbody key={lead}>
            <tr>
              <th scope="row">{rich(what)}</th>
              {seats.map((x) => (
                <td key={x.seat} class={tone(x)}>
                  <b>{signed(x.diff)}</b>
                </td>
              ))}
            </tr>
            <tr>
              <td colSpan={3}>{rich(why)}</td>
            </tr>
          </tbody>
        ))}
      </table>
      <figcaption>
        How many more or fewer of a hundred suit games the defenders win than with a small card from a long
        suit. {DEALS.toLocaleString('en-US')} simulated deals, open cards after the lead; give or take{' '}
        {Math.ceil(100 * error)}. Colored: more than chance.
      </figcaption>
    </figure>,
  );
}
