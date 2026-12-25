/** "Would you say it?": a real hand, what was said before, and the measured chance of the declarer. */
import { useState } from 'preact/hooks';
import type { SpokenHand } from '../../content/house.ts';
import { parseCards, sortHand } from '../../engine/index.ts';
import { Both, Label, Nth } from '../both.tsx';
import { Hand } from '../cards.tsx';
import { useFocusOn } from '../focus.ts';
import { Scope } from '../gloss.tsx';
import { rich } from '../rich.tsx';
import { EVEN } from './KontraOdds.tsx';

/** So near to two in three nothing is earned by doubling, and the word has told the other side something. */
const MARGIN = 7;
export type Answer = 'say' | 'close' | 'quiet';
export function rightAnswer(h: Pick<SpokenHand, 'word' | 'won'>): Answer {
  // How far the hand lies on the good side for whoever is asked.
  const good = h.word === 'Kontra' ? EVEN - h.won : h.won - EVEN;
  return good > MARGIN ? 'say' : good < -MARGIN ? 'quiet' : 'close';
}
const isRight = (h: SpokenHand, said: boolean): boolean => {
  const answer = rightAnswer(h);
  return answer === 'close' || said === (answer === 'say');
};

const WORDS = {
  Kontra: { double: 'Double', nothing: 'Say nothing', nichts: 'Nichts sagen' },
  Re: { double: 'Double again', nothing: 'Play on', nichts: 'Weiterspielen' },
} as const;

/** Where the declarer stands, with the even point marked. */
const Bar = ({ won }: { won: number }) => (
  <div class="say-it-bar" role="img" aria-label={`The declarer wins ${won} of 100. Even is at 67.`}>
    <i style={{ width: `${won}%` }} />
    <span style={{ left: `${EVEN}%` }} />
  </div>
);

function Verdict({ h, said }: { h: SpokenHand; said: boolean }) {
  const close = rightAnswer(h) === 'close';
  const good = isRight(h, said);
  return (
    <>
      <Bar won={h.won} />
      <p class="fb" aria-live="polite">
        <b class={good ? '' : 'no'}>
          {close ? (
            <Both en="It is close." de="Es ist knapp." side />
          ) : good ? (
            <Label en="Yes." side />
          ) : said ? (
            <Both en="Better not." de="Lieber nicht." side />
          ) : (
            <Both en="Speak up." de="Trau dich." side />
          )}
        </b>{' '}
        The declarer wins <span class="num">{h.won}</span> of 100. {rich(h.why)}
      </p>
    </>
  );
}

export function SayIt({ hands, source }: { hands: readonly SpokenHand[]; source: string }) {
  const [k, setK] = useState(0);
  const [said, setSaid] = useState<boolean | null>(null);
  const [right, setRight] = useState(0);
  const h = hands[k];
  const head = useFocusOn<HTMLParagraphElement>(k, true, true);
  const onward = useFocusOn<HTMLButtonElement>(`${k}/${said !== null}`, said !== null);
  const answer = (x: boolean): void => {
    setSaid(x);
    if (h && isRight(h, x)) setRight(right + 1);
  };
  const go = (to: number): void => {
    setK(to);
    setSaid(null);
    if (to === 0) setRight(0);
  };
  if (!h)
    return (
      <Scope class="quiz" page={k}>
        <p class="q" ref={head} tabIndex={-1}>
          {right} of {hands.length} right.
        </p>
        <p class="fb">
          {right === hands.length
            ? 'You can say it out loud now.'
            : 'The line is at two in three. When a hand is near it, silence costs nothing.'}
        </p>
        <button type="button" class="btn next" onClick={() => go(0)}>
          <Label en="From the start" />
        </button>
      </Scope>
    );
  const words = WORDS[h.word];
  return (
    <Scope class="quiz say-it" page={k}>
      <p class="count num">
        <Nth what="Hand" n={k + 1} of={hands.length} side />
      </p>
      <p class="q" ref={head} tabIndex={-1}>
        {rich(h.story)}
      </p>
      <div class="cards">
        <Hand cards={sortHand(parseCards(h.cards), h.game)} size={62} align="left" label="your cards" />
      </div>
      {said === null ? (
        <div class="say-it-nav">
          <button type="button" class="btn primary" onClick={() => answer(true)}>
            <Both en={words.double} de={h.word} />
          </button>
          <button type="button" class="btn" onClick={() => answer(false)}>
            <Both en={words.nothing} de={words.nichts} />
          </button>
        </div>
      ) : (
        <>
          <Verdict h={h} said={said} />
          <button type="button" class="btn primary next" ref={onward} onClick={() => go(k + 1)}>
            <Label en={k + 1 < hands.length ? 'Next hand' : 'See the result'} />
          </button>
        </>
      )}
      <p class="cap say-it-source">{source}</p>
    </Scope>
  );
}
