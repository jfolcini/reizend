/** What stands on the cards and what Germans call it: "J Bube", "♣ Kreuz". One glance below a puzzle or a game. */
import { useContext } from 'preact/hooks';
import {
  R10,
  RA,
  RANK_LABEL,
  RANK_LABEL_DE,
  RANK_NAME_DE,
  RJ,
  RK,
  RQ,
  SUIT_NAME_DE,
  SUITS,
} from '../engine/cards.ts';
import { GermanLetters, SuitIcon } from './cards.tsx';
import { GermanWords } from './gloss.tsx';

/** Seven, eight and nine are read like any other number. */
const RANKS = [RJ, RA, R10, RK, RQ];
const SUITS_DOWN = [...SUITS].reverse();

export function CardLegend() {
  const letters = useContext(GermanLetters) ? RANK_LABEL_DE : RANK_LABEL;
  if (!useContext(GermanWords)) return null;
  return (
    <dl class="card-legend" aria-label="The cards in German">
      {RANKS.map((rank) => (
        <div key={letters[rank]}>
          <dt>{letters[rank]}</dt>
          <dd lang="de">{RANK_NAME_DE[rank]}</dd>
        </div>
      ))}
      {SUITS_DOWN.map((suit) => (
        <div key={suit}>
          <dt>
            <SuitIcon suit={suit} />
          </dt>
          <dd lang="de">{SUIT_NAME_DE[suit]}</dd>
        </div>
      ))}
    </dl>
  );
}
