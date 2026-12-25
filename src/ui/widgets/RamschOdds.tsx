/** What was measured about Ramsch, as pictures: the safe forty, what a hand is worth, who is on lead, and the maxims. */
import data from '../../../data/lab/ramsch-lesson.json' with { type: 'json' };
import { RANK_LABEL } from '../../engine/index.ts';
import { Both } from '../both.tsx';
import { Ranks } from '../cards.tsx';
import { glossed } from '../gloss.tsx';
import { rich } from '../rich.tsx';

export const per100 = (share: number): number => Math.round(share * 100);
/** Points on the sheet, with a real minus sign. */
export const signed = (x: number): string => {
  const r = Math.round(x);
  return `${r < 0 ? '−' : r > 0 ? '+' : ''}${Math.abs(r)}`;
};

interface InBoth {
  en: string;
  de: string;
}
interface Row {
  /** A number needs no second language. */
  label: string | InBoth;
  /** Out of 100. */
  pays: number;
  text?: InBoth;
}
const nameOf = (label: Row['label']): string => (typeof label === 'string' ? label : label.en);
const Bars = ({ rows, name, label }: { rows: readonly Row[]; name: string; label: string }) => (
  <ul class="bars num" style={{ '--label': label }} aria-label={name}>
    {rows.map((r) => (
      <li key={nameOf(r.label)}>
        <span>{typeof r.label === 'string' ? r.label : <Both {...r.label} />}</span>
        <span class="track">
          <span class="fill" style={{ width: `calc((100% - 3.8rem) * ${r.pays / 100})` }} />
          <span class="val">{r.text ? <Both {...r.text} side /> : r.pays}</span>
        </span>
      </li>
    ))}
  </ul>
);

const own = (from: number): number =>
  per100(data.course.byOwnPoints.find((r) => r.from === from)?.pays ?? Number.NaN);
/** The first and the last row are arithmetic, the others are measured. */
export const FORTY: readonly Row[] = [
  { label: { en: '40 or less', de: '40 oder weniger' }, pays: 0, text: { en: 'never', de: 'nie' } },
  { label: { en: '41 to 45', de: '41 bis 45' }, pays: own(41) },
  { label: { en: '46 to 50', de: '46 bis 50' }, pays: own(46) },
  { label: { en: '51 to 55', de: '51 bis 55' }, pays: own(51) },
  { label: { en: '56 to 59', de: '56 bis 59' }, pays: own(56) },
  { label: { en: '60 or more', de: '60 oder mehr' }, pays: 100, text: { en: 'always', de: 'immer' } },
];
export const FortyBars = () =>
  glossed(
    <figure>
      <Bars rows={FORTY} name="How often you pay, out of 100, by the points you end up with" label="6rem" />
      <figcaption>
        How often you pay, out of 100, by the points you end up with. The first and the last line are
        arithmetic, the others come from {data.about.n.toLocaleString('en-US')} deals between three computer
        players.
      </figcaption>
    </figure>,
  );

/** Rows with enough hands behind them to be worth printing. */
const ENOUGH = 100;
export const DUDS: readonly Row[] = data.hands.duds
  .filter((r) => r.n >= ENOUGH)
  .map((r) => ({ label: String(r.count), pays: per100(r.pays) }));
export const DudOdds = () =>
  glossed(
    <figure>
      <Bars
        rows={DUDS}
        name="How often a hand pays, out of 100, by the number of duds in it"
        label="1.6rem"
      />
      <figcaption>
        How often a hand pays, out of 100, by the number of duds in it. The average is a third.
      </figcaption>
    </figure>,
  );

/** What an average hand pays: a third of the deals, and a little more because now and then two are level and both pay. */
export const AVERAGE =
  (100 * data.course.seatPays.reduce((sum, x) => sum + x, 0)) / data.course.seatPays.length;
export interface CardRow {
  rank: number;
  pays: number;
}
export const CARDS: readonly CardRow[] = data.hands.cards.map((r) => ({
  rank: r.rank,
  pays: 100 * r.pays,
}));
/** Percentage points that fill half the picture. */
const REACH = 6;

/** Every rank against the average: to the left it helps, to the right it hurts. */
export const CardOdds = () =>
  glossed(
    <figure>
      <ul class="gold num" aria-label="How often you pay with this card in your hand, out of 100">
        {CARDS.map(({ rank, pays }) => {
          const off = pays - AVERAGE;
          const share = Math.min(50, (Math.abs(off) / REACH) * 50);
          return (
            <li key={rank}>
              <b>
                <Ranks>{RANK_LABEL[rank]!}</Ranks>
              </b>
              <span class="gold-track">
                <i
                  class={off < 0 ? 'good' : 'bad'}
                  style={{ width: `${share}%`, left: off < 0 ? `${50 - share}%` : '50%' }}
                />
              </span>
              <span>{Math.round(pays)}</span>
            </li>
          );
        })}
      </ul>
      <figcaption>
        How often you pay, out of 100, if this card is among your ten. The line in the middle is the average.
        To the left a card helps, to the right it hurts.
      </figcaption>
    </figure>,
  );

/** Ten columns: whoever leads to this trick, how often do they pay in the end? */
export const HotPotato = () =>
  glossed(
    <figure>
      <ol
        class="potato num"
        aria-label="How often the player on lead pays in the end, trick by trick, out of 100"
      >
        {data.course.leaderPays.map((p, i) => (
          <li key={i}>
            <span class="potato-col">
              <b>{per100(p)}</b>
              <i aria-hidden="true" style={{ height: `${per100(p) * 1.8}px` }} />
            </span>
            <span>
              <span class="vh">trick </span>
              {i + 1}
            </span>
          </li>
        ))}
      </ol>
      <figcaption>
        Whoever leads to this trick pays in the end so often, out of 100. Below: the number of the trick.
      </figcaption>
    </figure>,
  );

export type Verdict = 'true' | 'half' | 'wrong';
export interface MaximLine {
  /** Its name in the measured data. */
  id: string;
  verdict: Verdict;
  says: string;
  text: string;
}
const VERDICT: Record<Verdict, InBoth> = {
  true: { en: 'Holds', de: 'Stimmt' },
  half: { en: 'Half true', de: 'Halb wahr' },
  wrong: { en: 'Wrong', de: 'Falsch' },
};
/** What following a maxim is worth, in points on your sheet each time. */
export const effect = (id: string): number => data.maxims.find((m) => m.id === id)?.sheet ?? Number.NaN;

export const Maxims = ({ lines }: { lines: readonly MaximLine[] }) => (
  <ul class="maxims">
    {lines.map((m) => (
      <li key={m.id}>
        <p class="maxims-says">“{rich(m.says)}”</p>
        <p class={`maxims-is ${m.verdict}`}>
          <b>
            <Both {...VERDICT[m.verdict]} side />
          </b>{' '}
          <span class="num">{signed(effect(m.id))}</span>
        </p>
        <p>{rich(m.text)}</p>
      </li>
    ))}
  </ul>
);
