/** When a Kontra pays: how often the declarer wins, by what one defender holds. Measured in whole deals with an auction. */
import data from '../../../data/lab/kontra.json' with { type: 'json' };
import { glossed } from '../gloss.tsx';
import { per100 } from './RamschOdds.tsx';

/** Out of 100. Below it doubling serves the defenders. */
export const EVEN = data.about.even * 100;
/** Suit games in which one defender was asked; every game has two of them. */
export const ASKED = data.suit.all[0]!.n;

interface Row {
  label: string;
  /** Games the declarer wins, out of 100. */
  won: number;
}
const named = (rows: readonly { hand: string; declarerWins: number }[]): Record<string, number> =>
  Object.fromEntries(rows.map((r) => [r.hand, per100(r.declarerWins)]));

export const BY_TRUMPS: readonly Row[] = data.suit.byTrumps.map((r) => ({
  label: r.hand.replace(/ trumps?$/, '').replace('0', 'none'),
  won: per100(r.declarerWins),
}));
/** Everything else the lesson quotes, by the words of the table. */
export const HOLDING = {
  ...named(data.suit.fourTrumpsBySureTricks),
  ...named(data.suit.fourTrumpsAndMore),
  ...named(data.suit.byAces),
  ...named(data.grand.byJacks),
  ...named(data.grand.twoJacksByAces),
};
export const holding = (hand: string): number => {
  const won = HOLDING[hand];
  if (won === undefined) throw new Error(`Nobody has measured "${hand}".`);
  return won;
};

export const KontraOdds = () =>
  glossed(
    <figure>
      <ul
        class="bars kontra-odds num"
        style={{ '--label': '5.6rem' }}
        aria-label="Suit games the declarer wins, out of 100, by the trumps one defender holds"
      >
        {BY_TRUMPS.map((r) => (
          <li key={r.label} class={r.won < EVEN ? 'pays' : undefined}>
            <span>{r.label}</span>
            <span class="track">
              <span class="fill" style={{ width: `${r.won}%` }} />
              <span class="line" style={{ left: `${EVEN}%` }} />
            </span>
            <b>{r.won}</b>
          </li>
        ))}
      </ul>
      <figcaption>
        The declarer wins so many suit games out of 100, by the trumps that one defender holds. The dashed
        line is two in three. Green: a Kontra pays. {data.about.n.toLocaleString('en-US')} deals, bid and
        played by three computer players. The error is about one, in the first and the last row up to four.
      </figcaption>
    </figure>,
  );
