/** The coach's panel: what to have in mind, then, on request, the recommendation with reasons, thoughts and bars. */
import type { ComponentChildren } from 'preact';
import { useMemo, useState } from 'preact/hooks';
import type { DeclareAdvice } from '../../ai/types.ts';
import {
  type CoachNote,
  explainBid,
  explainDeclare,
  explainPlay,
  explainSkat,
  situation,
} from '../../coach/index.ts';
import { saying } from '../../content/sayings.ts';
import {
  type Action,
  type Card,
  cardText,
  GAME_NAME,
  type Game,
  type GameState,
  GRAND,
  legalBidActions,
  SUIT_SYMBOL,
  sortHand,
  viewOf,
} from '../../engine/index.ts';
import { rich } from '../../ui/rich.tsx';
import { SpeakButton } from '../../ui/speak.tsx';
import { Ask } from '../ask.tsx';
import { describeBidding, describeDeclaring, describePosition } from '../describe.ts';
import { useProgress } from '../progress.ts';
import { NAMES, nextWord } from './people.ts';
import { stake } from './review.ts';
import type { Advice } from './state.ts';
import { cap, gameEn, pct } from './words.ts';

export interface BarRow {
  key: string;
  label: ComponentChildren;
  /** 0..1 */
  win: number;
  note?: string;
  mark?: 'best' | 'yours' | undefined;
}

/** Horizontal bars of win chances. The number is written out, the color only repeats it. */
export function Bars({ rows, label }: { rows: readonly BarRow[]; label: string }) {
  return (
    <ul class="pl-bars num" aria-label={label}>
      {rows.map((r) => (
        <li key={r.key} class={r.mark ?? ''}>
          <span class="pl-barname">{r.label}</span>
          <span class="pl-bartrack" aria-hidden="true">
            <span style={{ width: `${Math.max(1, r.win * 100)}%` }} />
          </span>
          <b>{pct(r.win)}</b>
          {r.note && <small>{rich(r.note)}</small>}
        </li>
      ))}
    </ul>
  );
}

/** "♣ clubs" */
const gameLabel = (g: Game): string =>
  g < 4 ? `${SUIT_SYMBOL[g]} ${GAME_NAME[g]}` : g === GRAND ? 'Grand' : 'Null';

export function playRows(advice: Extract<Advice, { kind: 'play' }>, yours?: Card): BarRow[] {
  return advice.data.options.map((o, i) => ({
    key: String(o.card),
    label: rich(cardText(o.card)),
    win: o.win,
    ...(o.card === yours ? { note: 'your card' } : {}),
    mark: i === 0 ? 'best' : o.card === yours ? 'yours' : undefined,
  }));
}

const declareRows = (d: DeclareAdvice): BarRow[] =>
  d.options.slice(0, 5).map((o, i) => ({
    key: `${i}`,
    label: rich(`${gameLabel(o.contract.game)}${o.contract.ouvert ? ' open' : ''}`),
    win: o.win,
    note: o.discard
      ? `put away ${sortHand(o.discard, o.contract.game)
          .map((c) => cardText(c))
          .join(' ')}`
      : 'hand',
    mark: i === 0 ? 'best' : undefined,
  }));

export function rowsFor(advice: Advice): { rows: BarRow[]; title: string; small: string } {
  switch (advice.kind) {
    case 'bid':
      return {
        rows: [...advice.data.games]
          .sort((a, b) => b.win - a.win)
          .slice(0, 6)
          .map((g) => ({
            key: String(g.game),
            label: rich(gameLabel(g.game)),
            win: g.win,
            note: `worth ${g.value}`,
          })),
        title: 'Chance to win each game',
        small: 'Averaged over the two cards that could lie in the skat.',
      };
    case 'skat':
      return {
        rows: advice.data.hand
          ? [
              {
                key: 'hand',
                label: `${gameEn(advice.data.hand.contract)}`,
                win: advice.data.hand.win,
                note: `worth ${advice.data.hand.value}`,
              },
            ]
          : [],
        title: 'Chance to win without the skat',
        small: '',
      };
    case 'declare':
      return { rows: declareRows(advice.data), title: 'Chance to win with each choice', small: '' };
    case 'play':
      return {
        rows: playRows(advice),
        title: 'Chance that your side wins, card by card',
        small: advice.data.samples
          ? `Counted over ${advice.data.samples} ways the hidden cards could lie.`
          : 'Rule of thumb only, nothing was simulated.',
      };
  }
}

export function noteFor(g: GameState, advice: Advice): CoachNote | null {
  const v = viewOf(g, 0);
  try {
    if (advice.kind === 'bid') return explainBid(v, advice.data, NAMES);
    if (advice.kind === 'skat') return explainSkat(v, advice.data);
    if (advice.kind === 'declare') return explainDeclare(v, advice.data, NAMES);
    return explainPlay(v, advice.data, NAMES);
  } catch {
    return null;
  }
}

/** What the coach would do, as an action the learner can take over. */
export function suggestion(g: GameState, advice: Advice): { action: Action; label: string } | null {
  if (advice.kind === 'bid') {
    const a = nextWord(g.bidding, advice.data.limit);
    if (!legalBidActions(g.bidding).some((x) => x.type === a.type)) return null;
    const n = stake(viewOf(g, 0), a);
    return {
      action: a,
      label: a.type === 'pass' ? 'Pass' : a.type === 'hold' ? `Say yes to ${n}` : `Say ${n}`,
    };
  }
  if (advice.kind === 'skat')
    return advice.data.pickup || !advice.data.hand
      ? { action: { type: 'pickup' }, label: 'Pick up the skat' }
      : {
          action: { type: 'declare', contract: advice.data.hand.contract },
          label: `Play ${gameEn(advice.data.hand.contract)}`,
        };
  if (advice.kind === 'declare') {
    const o = advice.data.options[0];
    return o?.discard
      ? {
          action: { type: 'declare', contract: o.contract, discard: o.discard },
          label: `${cap(gameEn(o.contract))}, put away ${sortHand(o.discard, o.contract.game)
            .map((c) => cardText(c))
            .join(' ')}`,
        }
      : null;
  }
  const o = advice.data.options[0];
  return o ? { action: { type: 'play', card: o.card }, label: `Play ${cardText(o.card)}` } : null;
}

/** A saying that fits, in German with a button to hear it. "Polite" in the settings covers the coach as well. */
export function SayingLine({ id }: { id: string }) {
  const { settings } = useProgress();
  const s = saying(id);
  if (s.coarse && !settings.coarse) return null;
  return (
    <p class="pl-saying">
      <SpeakButton text={s.de} label={`Hear it in German: ${s.de}`} />
      <q lang="de">{s.de}</q> <span>{s.en}</span>
    </p>
  );
}

const known = (id: string | undefined): id is string => {
  if (!id) return false;
  try {
    saying(id);
    return true;
  } catch {
    return false;
  }
};

/** Headline, reasons, sayings and the chain of thoughts. */
export function Note({ note }: { note: CoachNote }) {
  const said = note.saying ?? note.reasons.find((r) => r.saying)?.saying;
  return (
    <div class="pl-note">
      <p class="pl-headline">{rich(note.headline)}</p>
      {note.reasons.length > 0 && (
        <ul class="pl-reasons">
          {note.reasons.map((r) => (
            <li key={r.id}>{rich(r.text)}</li>
          ))}
        </ul>
      )}
      {known(said) && <SayingLine id={said} />}
      {note.thinking.length > 0 && (
        <div class="pl-think">
          <h3>How a player gets there</h3>
          <ol>
            {note.thinking.map((t) => (
              <li key={t}>{rich(t)}</li>
            ))}
          </ol>
        </div>
      )}
    </div>
  );
}

/** Facts for a free question, from the learner's chair only and with the names used at this table. */
export function factsFor(g: GameState, advice: Advice | null): string {
  const v = viewOf(g, 0);
  if (advice?.kind === 'bid' || advice?.kind === 'declare') {
    return advice.kind === 'bid'
      ? describeBidding(v, advice.data, NAMES)
      : describeDeclaring(v, advice.data, NAMES);
  }
  const text = describePosition(v, advice?.kind === 'play' ? advice.data : null, NAMES);
  return advice?.kind === 'skat'
    ? `${text}\nYou won the auction for ${g.bid} and decide between picking up the skat and a hand game.`
    : text;
}

export const QUESTIONS: Record<Advice['kind'], string[]> = {
  bid: ['Why not one step higher?', 'What does this hand lack?', 'What do the bids of the others tell me?'],
  skat: ['When is a hand game right?', 'What am I hoping to find in the skat?'],
  declare: ['Why these two cards?', 'What is the plan for 61?', 'Why not another suit?'],
  play: [
    'Why is that the best card?',
    'What can I know about the other hands?',
    'What would a club player think here?',
  ],
};

export function CoachBody({
  g,
  position,
  advice,
  open,
  onOpen,
}: {
  g: GameState;
  /** Changes with every decision; a conversation about one position does not carry over to the next. */
  position: string;
  advice: Advice | null;
  open: boolean;
  onOpen: () => void;
}) {
  const facts = useMemo(() => {
    try {
      return situation(viewOf(g, 0), NAMES);
    } catch {
      return [];
    }
  }, [g]);
  const note = useMemo(() => advice && noteFor(g, advice), [g, advice]);
  const bars = advice && rowsFor(advice);
  const kind =
    advice?.kind ??
    (g.phase === 'bidding'
      ? 'bid'
      : g.phase === 'skat'
        ? 'skat'
        : g.phase === 'declare'
          ? 'declare'
          : 'play');
  return (
    <div class="pl-coach">
      {facts.length > 0 && (
        <section>
          <h3>Have this in mind</h3>
          <ul class="pl-facts">
            {facts.map((f) => (
              <li key={f}>{rich(f)}</li>
            ))}
          </ul>
        </section>
      )}
      {!open ? (
        <button type="button" class="btn primary pl-reveal" onClick={onOpen}>
          {kind === 'play' ? 'Show me the card' : 'Show me the answer'}
        </button>
      ) : !advice || !note ? (
        <p class="pl-wait" aria-live="polite">
          The coach is still counting.
        </p>
      ) : (
        <div aria-live="polite">
          <Note note={note} />
          {bars && bars.rows.length > 0 && (
            <section class="pl-chances">
              <h3>{bars.title}</h3>
              <Bars rows={bars.rows} label={bars.title} />
              {bars.small && <p class="pl-small">{bars.small}</p>}
            </section>
          )}
        </div>
      )}
      <Ask key={position} facts={() => factsFor(g, advice)} suggestions={QUESTIONS[kind]} />
    </div>
  );
}

/** Keeps "show the answer" open only for the position it was asked in. */
export function useReveal(key: string): [boolean, () => void] {
  const [at, setAt] = useState<string | null>(null);
  return [at === key, () => setAt(key)];
}

/** Does what the coach would do. */
export function TakeOver({ g, advice, onAct }: { g: GameState; advice: Advice; onAct: (a: Action) => void }) {
  const x = suggestion(g, advice);
  return x ? (
    <button type="button" class="btn primary" onClick={() => onAct(x.action)}>
      {rich(x.label)}
    </button>
  ) : null;
}
