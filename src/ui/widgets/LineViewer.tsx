/** Plays short, commented lines of one deal with all cards open, so that two ways of playing it can be compared. */
import { useMemo, useState } from 'preact/hooks';
import {
  apply,
  type Card,
  contract,
  type Game,
  type GameState,
  NULL,
  newGame,
  parseCards,
  pointsBySide,
  type Seat,
  sortHand,
  sumPoints,
} from '../../engine/index.ts';
import { Both, Label } from '../both.tsx';
import { Hand } from '../cards.tsx';
import { glossed } from '../gloss.tsx';
import { rich } from '../rich.tsx';
import { TrickTable } from '../TrickTable.tsx';

export interface DealtHands {
  /** Seat 0 is you, 1 sits to your left, 2 to your right. */
  hands: readonly [string, string, string];
  skat: string;
  game: Game;
  declarer: Seat;
}

export interface PlayedLine {
  label: string;
  de: string;
  /** Who leads to the first trick. */
  leader: Seat;
  /** The cards in the order played. */
  play: string;
  /** One comment per trick. */
  notes: readonly string[];
}

/** The position before the first card and after every trick. Throws if a card is not legal. */
export function playLine(d: DealtHands, line: Pick<PlayedLine, 'leader' | 'play'>): GameState[] {
  const hands = d.hands.map(parseCards) as [Card[], Card[], Card[]];
  const skat = parseCards(d.skat) as [Card, Card];
  const fresh = newGame(0, ((line.leader + 2) % 3) as Seat, { hands, skat });
  let g: GameState = {
    ...fresh,
    phase: 'play',
    declarer: d.declarer,
    bid: 18,
    pickedUp: true,
    contract: contract(d.game),
  };
  const states = [g];
  for (const card of parseCards(line.play)) {
    g = apply(g, { type: 'play', card });
    if (g.trick.length === 0) states.push(g);
  }
  return states;
}

/** Card points of the declarer (skat included) and of the defenders. */
export function count(g: GameState): { declarer: number; defenders: number } {
  const p = pointsBySide(g);
  return { declarer: p.declarer + sumPoints(g.skat), defenders: p.defenders };
}

const NAMES = ['You', 'Left', 'Right'] as const;

export function LineViewer({ deal, lines }: { deal: DealtHands; lines: readonly PlayedLine[] }) {
  const [tab, setTab] = useState(0);
  const [n, setN] = useState(0);
  const line = lines[tab]!;
  const states = useMemo(() => playLine(deal, line), [deal, line]);
  const g = states[n]!;
  const last = n > 0 ? g.tricks.at(-1)! : null;
  const cards: [Card | null, Card | null, Card | null] = [null, null, null];
  last?.cards.forEach((c, i) => {
    cards[(last.leader + i) % 3] = c;
  });
  const p = count(g);
  const mine = deal.declarer === 0 ? p.declarer : p.defenders;
  const theirs = deal.declarer === 0 ? p.defenders : p.declarer;
  const goal = deal.declarer === 0 ? 61 : 60;
  const leader = last ? last.leader : line.leader;
  const names = ([0, 1, 2] as Seat[]).map((s) => (
    <>
      {NAMES[s]}
      {deal.declarer === s && s !== 0 && <span class="tt-decl">declarer</span>}
      {leader === s && <span class="tt-lead">{s === 0 ? 'lead' : 'leads'}</span>}
    </>
  )) as unknown as [string, string, string];
  return glossed(
    <div class="table lv">
      <fieldset class="seg" aria-label="Choose a line">
        {lines.map((l, i) => (
          <button
            type="button"
            key={l.label}
            aria-pressed={i === tab}
            onClick={() => {
              setTab(i);
              setN(0);
            }}
          >
            <Both en={l.label} de={l.de} />
          </button>
        ))}
      </fieldset>
      {deal.game !== NULL && (
        <div class="lv-count num">
          <p>
            <span>
              You <b>{mine}</b>
            </span>
            <span>
              They <b>{theirs}</b>
            </span>
          </p>
          <div class="lv-bar" aria-hidden="true">
            <span class="me" style={{ width: `${(mine / 120) * 100}%` }} />
            <span class="them" style={{ width: `${(theirs / 120) * 100}%` }} />
            <i style={{ left: `${(goal / 120) * 100}%` }} />
          </div>
        </div>
      )}
      <div class="lv-others">
        {([1, 2] as Seat[]).map((s) => (
          <Hand
            key={s}
            cards={sortHand(g.hands[s], deal.game)}
            size={44}
            align="left"
            label={`${NAMES[s]} holds`}
          />
        ))}
      </div>
      <TrickTable cards={cards} names={names} winner={last?.winner ?? null} size="clamp(56px, 16vw, 72px)" />
      <div class="lv-mine">
        {g.hands[0].length > 0 ? (
          <Hand cards={sortHand(g.hands[0], deal.game)} size="clamp(54px, 16vw, 68px)" label="Your hand" />
        ) : (
          <p class="cap">All cards are played.</p>
        )}
      </div>
      <p class="lv-note" aria-live="polite">
        {rich(line.notes[n] ?? '')}
      </p>
      <div class="lv-nav">
        <button type="button" class="btn" disabled={n === 0} onClick={() => setN(n - 1)}>
          <Label en="Back" />
        </button>
        <button
          type="button"
          class="btn primary"
          disabled={n === states.length - 1}
          onClick={() => setN(n + 1)}
        >
          <Label en="Next trick" />
        </button>
      </div>
    </div>,
  );
}
