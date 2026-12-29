/** The short section about Kontra and Re in level 5. Level 8 has the rest. */
import { T } from '../ui/rich.tsx'
import { BY_TRUMPS } from '../ui/widgets/KontraOdds.tsx'
import { LevelLink, type Question, Section } from './kit.tsx'

/** For the beer mat and the quiz of the page. */
export const WORD_LINE =
  '*Kontra* before your first card, with **five trumps**, or with four and an empty suit. At a pub table, after asking'
export const WORD_QUESTION: Question = {
  q: 'A pub table. Hearts are trumps, you defend and hold ♣J, one small heart and two aces. Do you say *Kontra*?',
  options: ['No', 'Yes, that is three tricks', 'Only if my partner says it first'],
  answer: 0,
  why: 'With two trumps in your hand the declarer wins 84 of 100. That ♣J and two aces are missing was known before the bid. Say it with five trumps, or with four and an empty suit, because nobody can see that.',
}

/** Suit games the declarer wins out of 100, by the trumps one defender holds. */
export const won = (trumps: string): number => BY_TRUMPS.find((r) => r.label === trumps)!.won

export const KontraWord = () => (
  <Section id="kontra-re" title="The word you may say">
    <p>
      <T>
        At many tables a defender who does not believe in the game may say *Kontra*. It then counts
        double. The declarer can answer *Re*, and it counts double once more. He still needs 61, no
        more and no less.
      </T>
    </p>
    <p>
      Say it before you play your first card. At many tables you also need to have bid yourself. It
      counts for both of you, and it tells him where the trumps are, so keep quiet when it is close.
    </p>
    <p>
      Count your trumps, not your aces. If you hold two or three, the declarer wins{' '}
      <b>{won('2')}</b> of 100 games. With four it is <b>{won('4')}</b>, with five or more{' '}
      <b>{won('5 or more')}</b>. He comes out even at 67: four trumps are close to the line, five
      are a Kontra, and so are four if you have none of another suit. That aces are missing he knew
      when he bid. What he cannot see is that so many trumps are in one hand.
    </p>
    <p>
      Official tournaments know neither word. Ask before the first deal:{' '}
      <i lang="de">Spielt ihr mit Kontra und Re?</i> Eight hands to try it on, and what it costs if
      you are wrong, are in <LevelLink to="ramsch">level 8</LevelLink>.
    </p>
  </Section>
)
