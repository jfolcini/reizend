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
import { Icon } from './icons.tsx';
import { NAMES } from './people.ts';
import { stake } from './review.ts';
import { type Advice, adviceAction } from './state.ts';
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
    // The cards are compared with the open count, but what stands beside them is a forecast.
    win: o.chance ?? o.win,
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

/** What the coach would do, as an action the learner can take over, and what it says on the button. */
export function suggestion(g: GameState, advice: Advice): { action: Action; label: string } | null {
  const a = adviceAction(g, advice);
  if (!a) return null;
  switch (a.type) {
    case 'pass':
    case 'hold':
    case 'bid': {
      if (!legalBidActions(g.bidding).some((x) => x.type === a.type)) return null;
      const n = stake(viewOf(g, 0), a);
      return {
        action: a,
        label: a.type === 'pass' ? 'Pass' : a.type === 'hold' ? `Say yes to ${n}` : `Say ${n}`,
      };
    }
    case 'pickup':
      return { action: a, label: 'Pick up the skat' };
    case 'declare':
      return {
        action: a,
        label: a.discard
          ? `${cap(gameEn(a.contract))}, put away ${sortHand(a.discard, a.contract.game)
              .map((c) => cardText(c))
              .join(' ')}`
          : `Play ${gameEn(a.contract)}`,
      };
    case 'play':
      return { action: a, label: `Play ${cardText(a.card)}` };
    default:
      return null;
  }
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

const Reasons = ({ list }: { list: CoachNote['reasons'] }) =>
  list.length > 0 ? (
    <ul class="pl-reasons">
      {list.map((r) => (
        <li key={r.id}>{rich(r.text)}</li>
      ))}
    </ul>
  ) : null;

const Thoughts = ({ list }: { list: readonly string[] }) => (
  <ol>
    {list.map((t) => (
      <li key={t}>{rich(t)}</li>
    ))}
  </ol>
);

/** Headline, reasons, sayings and the chain of thoughts. */
export function Note({ note }: { note: CoachNote }) {
  const said = note.saying ?? note.reasons.find((r) => r.saying)?.saying;
  return (
    <div class="pl-note">
      <p class="pl-headline">{rich(note.headline)}</p>
      <Reasons list={note.reasons} />
      {known(said) && <SayingLine id={said} />}
      {note.thinking.length > 0 && (
        <div class="pl-think">
          <h3>How a player gets there</h3>
          <Thoughts list={note.thinking} />
        </div>
      )}
    </div>
  );
}

/** What is open stays open for the next decision. On a wide screen there is room for everything. */
const unfolded: Record<string, boolean | undefined> = {};
function Fold({ id, title, children }: { id: string; title: string; children: ComponentChildren }) {
  const wide = typeof matchMedia === 'function' && matchMedia('(min-width: 860px)').matches;
  return (
    <details
      class="pl-fold"
      open={unfolded[id] ?? wide}
      onToggle={(e) => {
        unfolded[id] = e.currentTarget.open;
      }}
    >
      <summary>
        {title}
        <Icon name="next" />
      </summary>
      {children}
    </details>
  );
}

/** The answer on one screen: what to do and the main reason. The thoughts behind it unfold. */
function Answer({ note }: { note: CoachNote }) {
  const said = note.saying ?? note.reasons.find((r) => r.saying)?.saying;
  const rest = note.reasons.slice(1);
  return (
    <div class="pl-note">
      <p class="pl-headline">{rich(note.headline)}</p>
      <Reasons list={note.reasons.slice(0, 1)} />
      {known(said) && <SayingLine id={said} />}
      {note.thinking.length > 0 || rest.length > 0 ? (
        <Fold id="thinking" title="How a player gets there">
          <Thoughts list={note.thinking} />
          <Reasons list={rest} />
        </Fold>
      ) : null}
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
        <div class="pl-answer" aria-live="polite">
          <Answer note={note} />
          {bars && bars.rows.length > 0 && (
            <Fold id="odds" title={bars.title}>
              <Bars rows={bars.rows} label={bars.title} />
              {bars.small && <p class="pl-small">{bars.small}</p>}
            </Fold>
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
