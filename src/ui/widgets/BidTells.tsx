/** What a bidder holds who stops at a certain number: the table from the course, checked against 12,000 simulated hands. */
import tells from '../../../data/lab/bidding-tells.json' with { type: 'json' };
import { BID_MEANS } from '../../content/glossary.ts';
import { SUIT_SYMBOL, type Suit } from '../../engine/index.ts';
import { glossed } from '../gloss.tsx';
import { rich } from '../rich.tsx';

type Stop = (typeof tells.stops)[number];
const SUIT_KEYS = ['D', 'H', 'S', 'C'] as const;

export interface TellRow {
  bid: number;
  /** What the course table says. */
  means: string;
  /** Readings by how often they were true, as whole percentages. */
  parts: { label: string; pct: number }[];
}

const pct = (x: number): number => Math.round(x * 100);
const stop = (bid: number): Stop => tells.stops.find((s) => s.stopsAt === bid)!;

/** Numbers that are rare in the simulation (fewer than 150 hands) are left out. */
export const TELL_BIDS = [18, 20, 22, 23, 24, 27, 30, 33, 36, 46, 48] as const;

export const TELLS: readonly TellRow[] = TELL_BIDS.map((bid) => {
  const s = stop(bid);
  const means = BID_MEANS[bid]!;
  const game = s.game as { grand: number; null: number; nullOpen: number };
  if (bid === 23) return { bid, means, parts: [{ label: 'Null', pct: pct(game.null) }] };
  if (bid === 46) return { bid, means, parts: [{ label: 'Null open', pct: pct(game.nullOpen) }] };
  if (bid === 48) return { bid, means, parts: [{ label: 'Grand', pct: pct(game.grand) }] };
  const suits = SUIT_KEYS.map((k, i) => ({ label: SUIT_SYMBOL[i as Suit]!, pct: pct(s.bestSuit[k]) })).sort(
    (a, b) => b.pct - a.pct,
  );
  return { bid, means, parts: suits.slice(0, bid === 36 ? 2 : 1) };
});

export const TELLS_N = tells.about.n;
/** Share of hands on which the simulated bidder says nothing at all. */
export const PASS_SHARE = pct(stop(0).share);

export function BidTells() {
  return glossed(
    <figure>
      <ul class="tells" aria-label="How often the usual reading of a bid was right">
        {TELLS.map((r) => (
          <li key={r.bid}>
            <b class="num">{r.bid}</b>
            <span class="tells-what">{rich(r.means)}</span>
            <span class="tells-bar num">
              {r.parts.map((p, i) => (
                <span key={p.label} class={i ? 'second' : undefined}>
                  <span class="tells-fill" style={{ width: `${p.pct * 0.6}%` }} />
                  <span class="tells-val">
                    {p.pct}%{r.parts.length > 1 && <> {rich(p.label)}</>}
                  </span>
                </span>
              ))}
            </span>
          </li>
        ))}
      </ul>
      <figcaption style={{ marginTop: '12px' }}>
        {TELLS_N.toLocaleString('en-US')} random hands, each bid by our computer player to its limit and no
        further. The bar shows how often the hand really had this as its best suit, or for 23, 46 and 48 as
        its game. Give or take 1 to 3.
      </figcaption>
    </figure>,
  );
}
