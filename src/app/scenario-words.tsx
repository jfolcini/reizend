/** Cards, options and answers of a puzzle in words: on buttons, in the text, and as plain facts for a question to Claude. */
import type { ComponentChildren } from 'preact';
import { pickCards, type Scenario, type ScenarioOption } from '../content/scenario.ts';
import {
  type Card,
  cardNameDe,
  cardText,
  GAME_NAME,
  GAME_NAME_DE,
  type Game,
  type GameState,
} from '../engine/index.ts';
import { Both } from '../ui/both.tsx';
import { CardRef } from '../ui/cards.tsx';
import { type Answer, gameOf, sayLabel } from './scenario-judge.ts';
import { text } from './shell-text.tsx';

/** The answer is two cards of the hand: put away by the declarer, or handed on before a Ramsch. */
export const twoCards = (s: Scenario): boolean => s.kind === 'discard' || s.kind === 'push';
/** The answer is something you say. */
export const spoken = (s: Scenario): boolean => s.kind === 'bid' || s.kind === 'kontra';

const Cards = ({ cards }: { cards: readonly Card[] }) => (
  <>
    {cards.map((c, i) => (
      <span key={c}>
        {i > 0 && ' '}
        <CardRef c={c} />
      </span>
    ))}
  </>
);

const cardsText = (cards: readonly Card[]): string => cards.map((c) => cardText(c)).join(' ');
const namesDe = (cards: readonly Card[]): string => cards.map(cardNameDe).join(' und ');
const nameOfGame = (game: Game): string => (game < 4 ? GAME_NAME[game]! : GAME_NAME_DE[game]!);

/** "Play ♣A", "Kreuz-Ass spielen": what the button under the cards is about to do. */
export function ConfirmText({ s, cards, game }: { s: Scenario; cards: readonly Card[]; game: Game | null }) {
  if (s.kind === 'play')
    return (
      <Both
        en={
          <>
            Play <Cards cards={cards} />
          </>
        }
        de={`${namesDe(cards)} spielen`}
      />
    );
  if (s.kind === 'push')
    return (
      <Both
        en={
          <>
            Hand on <Cards cards={cards} />
          </>
        }
        de={`${namesDe(cards)} weitergeben`}
      />
    );
  return (
    <Both
      en={
        <>
          Put <Cards cards={cards} /> away{game !== null && `, play ${nameOfGame(game)}`}
        </>
      }
      de={`${namesDe(cards)} drücken${game === null ? '' : `, ${GAME_NAME_DE[game]} spielen`}`}
    />
  );
}

/** An option in a few words: "♦A", "♣10 ♣Q away, Karo", "Say 20". */
export function PickText({ s, o, g }: { s: Scenario; o: ScenarioOption; g: GameState }) {
  if (s.kind === 'play') return <Cards cards={pickCards(o.pick)} />;
  if (s.kind === 'discard') {
    const game = gameOf(o.pick);
    return (
      <>
        <Cards cards={pickCards(o.pick)} /> away
        {game !== null && (
          <>
            , play <i lang="de">{GAME_NAME_DE[game]}</i>
          </>
        )}
      </>
    );
  }
  if (s.kind === 'push')
    return (
      <>
        Hand on <Cards cards={pickCards(o.pick)} />
      </>
    );
  if (spoken(s)) {
    const { en, de } = sayLabel(o.pick, g);
    return (
      <>
        {en}
        {de && (
          <>
            , <i lang="de">{de}</i>
          </>
        )}
      </>
    );
  }
  return <>{text(o.pick)}</>;
}

/** What is on the button for a bid or a word. */
export const BidText = ({ pick, g }: { pick: string; g: GameState }): ComponentChildren => {
  const { en, de } = sayLabel(pick, g);
  return (
    <>
      <b>{en}</b>
      {de && (
        <span class="opt-de" lang="de">
          {de}
        </span>
      )}
    </>
  );
};

/** An option as a fact: "put ♣10 ♣Q away and play Karo". */
export function plainPick(s: Scenario, o: ScenarioOption, g: GameState): string {
  if (s.kind === 'play') return cardsText(pickCards(o.pick));
  if (s.kind === 'push') return `hand on ${cardsText(pickCards(o.pick))}`;
  if (s.kind === 'discard') {
    const game = gameOf(o.pick);
    return `put ${cardsText(pickCards(o.pick))} away${game === null ? '' : ` and play ${GAME_NAME_DE[game]}`}`;
  }
  return spoken(s) ? sayLabel(o.pick, g).en : o.pick;
}

/** What the learner did, as a fact. */
export function plainAnswer(s: Scenario, a: Answer, g: GameState): string {
  if (a.kind === 'play') return cardText(a.card);
  if (a.kind === 'say') return spoken(s) ? sayLabel(a.pick, g).en : a.pick;
  if (s.kind === 'push') return `${cardsText(a.cards)} handed on`;
  return `${cardsText(a.cards)} away${a.game === null ? '' : `, ${GAME_NAME_DE[a.game]}`}`;
}
