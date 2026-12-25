/** The short section about Kontra and Re in level 5. Level 8 has the rest. */
import { SAID } from '../content/house.ts';
import { HEARTS, parseCards, sortHand } from '../engine/index.ts';
import { Hand } from '../ui/cards.tsx';
import { rich } from '../ui/rich.tsx';
import { BY_TRUMPS } from '../ui/widgets/KontraOdds.tsx';
import { LevelLink, type Question, Section } from './kit.tsx';

/** For the beer mat and the quiz of the page. */
export const WORD_LINE =
  '*Kontra* before your first card, if you hold **four trumps** or more. At a pub table, after asking';
export const WORD_QUESTION: Question = {
  q: 'A pub table. Hearts are trumps, you defend and hold ♣J, one small heart and two aces. Do you say *Kontra*?',
  options: ['Yes, that is three tricks', 'No', 'Only if my partner says it first'],
  answer: 1,
  why: 'With two trumps in your hand the declarer wins 84 of 100. That ♣J and two aces are missing was known before the bid. Say it when you hold four trumps or more, because nobody can see that.',
};

/** Hearts with five trumps, from the exercise of level 8. */
export const FIVE = SAID[1]!;

const won = (label: string): number => BY_TRUMPS.find((r) => r.label === label)!.won;
const ROWS: readonly (readonly [trumps: string, won: number])[] = [
  ['two or three', won('2')],
  ['four', won('4')],
  ['five or more', won('5 or more')],
];

export const KontraWord = () => (
  <Section id="word" title="The one word you may say">
    <p>
      Defenders do not talk. At pub tables there is one exception, and it has to come before your own first
      card: <i lang="de">Kontra</i>. It means that you do not believe the declarer. From then on the game
      counts double, won or lost, for both of you. A declarer who sees it differently says <i lang="de">Re</i>
      , and it counts double once more. Tournaments do not know either word, so ask before the first deal.
    </p>
    <p>
      A lost game costs twice its value. Whoever wins two out of three comes out even, and only below that
      does a Kontra pay. Which hands are those? Count your trumps:
    </p>
    <table class="facts num">
      <thead>
        <tr>
          <th scope="col">Trumps in your hand</th>
          <th scope="col" class="r">
            the declarer wins, of 100
          </th>
        </tr>
      </thead>
      <tbody>
        {ROWS.map(([trumps, of100]) => (
          <tr key={trumps}>
            <th scope="row">{trumps}</th>
            <td class="r">{of100}</td>
          </tr>
        ))}
      </tbody>
    </table>
    <p>
      Aces change little. The declarer knows which ones are missing and has bid all the same. What nobody can
      see is that so many trumps are in one hand.
    </p>
    <Hand cards={sortHand(parseCards(FIVE.cards), HEARTS)} size={62} align="left" label="your cards" />
    <p>
      {rich('Hearts are trumps. No ace, only red jacks and small hearts, but five of them.')} The declarer
      wins <b class="num">{FIVE.won}</b> of 100. This is a Kontra.
    </p>
    <p>
      When your partner says it, the trumps are over there. Put your points on those tricks. The bill, the
      answer <i lang="de">Re</i> and eight hands to try it on are in{' '}
      <LevelLink to="ramsch">level 8</LevelLink>.
    </p>
  </Section>
);
