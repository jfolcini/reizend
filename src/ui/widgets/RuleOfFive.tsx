/** Four hands: Grand or not? The reader decides first, then the rule of five is counted on the cards. */
import { useMemo, useState } from 'preact/hooks';
import { countGrand } from '../../ai/handcount.ts';
import { type Card, isJack, parseCards, RA, rankOf } from '../../engine/index.ts';
import { Both, Label, Nth } from '../both.tsx';
import { Hand } from '../cards.tsx';
import { useFocusOn } from '../focus.ts';
import { Scope } from '../gloss.tsx';
import { rich } from '../rich.tsx';

export interface FiveHand {
  cards: string;
  forehand: boolean;
  /** Would a good player announce it? */
  play: boolean;
  why: string;
  /** Games won out of 100 with the lead and on average over the two other seats; 1,000 deals per seat, lab/lesson-grand.sh. */
  win: { lead: number; other: number };
}

export const FIVE_HANDS: readonly FiveHand[] = [
  {
    cards: 'CJ HJ SA S10 SK S8 S7 HA H9 D10',
    forehand: true,
    play: true,
    why: 'Six, and better than six: the rule counts jacks and aces and does not notice that five spades from the top run by themselves.',
    win: { lead: 96, other: 93 },
  },
  {
    cards: 'CJ SJ DJ SK SQ H10 H9 DK D8 C7',
    forehand: true,
    play: false,
    why: 'Five, and still a coin toss. Three jacks take three tricks, and then there is nothing to run. Without an ace a Grand has no second act.',
    win: { lead: 52, other: 52 },
  },
  {
    cards: 'CJ SA S10 SK SQ S8 HA H10 DA C7',
    forehand: true,
    play: true,
    why: 'Six with a single jack. Three aces and five spades from the top carry it. The jack is not for pulling, it is there to bring you back in.',
    win: { lead: 85, other: 84 },
  },
  {
    cards: 'CJ HJ CK C9 SA S8 S7 HK H9 D9',
    forehand: false,
    play: false,
    why: 'Four. One ace, and behind it nothing but holes: the two kings win no trick before their aces and tens are gone. Two jacks and an ace make a good defender.',
    win: { lead: 37, other: 39 },
  },
];

const marked = (cards: readonly Card[]): Card[] => cards.filter((c) => isJack(c) || rankOf(c) === RA);

export function RuleOfFive() {
  const [k, setK] = useState(0);
  const [said, setSaid] = useState<boolean | null>(null);
  const [fore, setFore] = useState(FIVE_HANDS[0]!.forehand);
  const h = FIVE_HANDS[k]!;
  const cards = useMemo(() => parseCards(h.cards), [h]);
  const count = countGrand(cards, fore);
  const win = fore ? h.win.lead : h.win.other;
  const head = useFocusOn<HTMLParagraphElement>(k, true, true);
  const next = (): void => {
    const n = (k + 1) % FIVE_HANDS.length;
    setK(n);
    setSaid(null);
    setFore(FIVE_HANDS[n]!.forehand);
  };
  return (
    <Scope class="quiz rf" page={k}>
      <p class="count num">
        <Nth what="Hand" n={k + 1} of={FIVE_HANDS.length} side />
      </p>
      <p class="q" ref={head} tabIndex={-1}>
        {h.forehand ? 'You are in forehand and lead.' : 'You are in middlehand, somebody else leads.'} Is this
        a Grand?
      </p>
      <div class="cards">
        <Hand cards={cards} size={66} align="left" picked={said === null ? [] : marked(cards)} />
      </div>
      {said === null ? (
        <div class="rf-ask">
          <button type="button" class="btn" onClick={() => setSaid(true)}>
            Grand
          </button>
          <button type="button" class="btn" onClick={() => setSaid(false)}>
            <Both en="Not a Grand" de="Kein Grand" />
          </button>
        </div>
      ) : (
        <div aria-live="polite">
          <table class="facts rf-count num">
            <tbody>
              {count.lines.map((l) => (
                <tr key={l.label}>
                  <td>{l.label.replace('jack of clubs counts double', '♣J counts double')}</td>
                  <td class="r">{l.points}</td>
                </tr>
              ))}
              <tr class="sum">
                <td>
                  {count.total >= 6 ? 'Play it' : count.total === 5 ? 'Consider it' : 'Leave it'}, says the
                  rule
                </td>
                <td class="r">{count.total}</td>
              </tr>
            </tbody>
          </table>
          <p class="fb">
            <b class={said === h.play ? '' : 'no'}>
              <Label en={said === h.play ? 'Yes.' : 'Think again.'} side />
            </b>{' '}
            {rich(h.why)}
          </p>
          <p class="rf-win num">
            Wins about <b>{win}</b> of 100 {fore ? 'when you lead' : 'when somebody else leads'}.{' '}
            <span class="cap">Simulated, skat picked up, 1,000 deals per seat.</span>
          </p>
          <div class="rf-ask">
            <button type="button" class="btn" aria-pressed={!fore} onClick={() => setFore(!fore)}>
              {fore ? (
                <Both en="Take the lead away" de="Ohne Ausspiel" />
              ) : (
                <Both en="Give me the lead" de="Mit Ausspiel" />
              )}
            </button>
            <button type="button" class="btn primary" onClick={next}>
              <Label en={k + 1 < FIVE_HANDS.length ? 'Next hand' : 'From the start'} />
            </button>
          </div>
        </div>
      )}
    </Scope>
  );
}
