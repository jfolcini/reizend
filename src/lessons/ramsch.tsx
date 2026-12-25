/** Level 8: the rules of the pub. Short version while the lesson is being written. */
import { T } from '../ui/rich.tsx';
import { Lesson, Mat, Section, TrainerLink } from './kit.tsx';

export const page = {
  title: 'Skat level 8: the rules of the pub',
  description:
    'Level 8 of a Skat course in English: Kontra and Re, Ramsch and Schieberamsch, and the questions to ask before the first deal.',
};

const ASK: readonly [string, string][] = [
  ['Spielt ihr mit Kontra und Re?', 'Do you play with Kontra and Re?'],
  ['Wer darf Kontra sagen?', 'Who may say Kontra?'],
  ['Was macht ihr, wenn alle passen?', 'What do you do when everybody passes?'],
  ['Wer kriegt beim Ramsch den Skat?', 'Who gets the skat in a Ramsch?'],
  ['Wird geschoben?', 'Does the skat go round before a Ramsch?'],
];

export default function Ramsch() {
  return (
    <Lesson
      id="ramsch"
      lead="What your friends play when no tournament is near. This is the short version, the full lesson is still being written. You can play all of it at the table already."
      hero={null}
      toc={[
        ['ask', 'Ask first'],
        ['kontra', 'Kontra and Re'],
        ['ramsch', 'Ramsch'],
        ['push', 'The push'],
        ['mat', 'Beer mat'],
      ]}
    >
      <Section id="ask" title="Ask before the first deal">
        <p>
          None of this is in the official rules, so every table has its own version. Nobody minds the
          question.
        </p>
        <table class="facts words">
          <tbody>
            {ASK.map(([de, en]) => (
              <tr key={de}>
                <td lang="de">{de}</td>
                <td>{en}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Section>
      <Section id="kontra" title="Kontra: I do not believe you">
        <p>
          <T>
            The game has been named, and a defender thinks it will be lost. He says *Kontra*, and it counts
            double, won or lost. The declarer may answer *Re*: double again. Nobody needs more points for it,
            the declarer still plays for **61**.
          </T>
        </p>
        <p>
          <T>
            You may say it until your own first card. At many tables whoever has refused 18 with his first
            word has to keep quiet.
          </T>
        </p>
        <p>
          <T>
            A lost game counts twice anyway, so doubling breaks even when the declarer wins two times out of
            three. Below that a Kontra pays, above it a Re. Leave a margin: the word also tells the declarer
            where the trumps are.
          </T>
        </p>
      </Section>
      <Section id="ramsch" title="Ramsch: nobody wanted to play">
        <p>
          <T>
            Everybody has passed, and instead of throwing the cards in you play a *Ramsch*, junk. Everybody
            plays alone, only the jacks are trumps, forehand leads. Whoever has the most card points at the
            end writes them down as a minus. The other two write nothing.
          </T>
        </p>
        <p>
          <T>
            The skat goes to whoever takes the last trick. A player without a single trick is a *Jungfrau*, a
            maiden, and doubles the loss of the loser. Whoever takes all ten tricks has made a *Durchmarsch*,
            a march, and writes down plus 120.
          </T>
        </p>
        <p>
          <T>
            Aces and tens are ballast here, sevens and eights are gold: with them you give the lead away. And
            as soon as you are out of a suit, throw something dangerous.
          </T>
        </p>
      </Section>
      <Section id="push" title="Schieberamsch: the skat goes round first">
        <p>
          <T>
            Forehand picks up the skat and hands on two cards, then middlehand, and what the dealer puts down
            is the skat for the last trick. Jacks stay where they are. Whoever hands the skat on unseen,
            *schieben*, doubles the deal.
          </T>
        </p>
        <p>
          Try it: <TrainerLink to="play">at the table</TrainerLink> choose Ramsch under “Your cards”, or play
          by the rules of the pub.
        </p>
      </Section>
      <Mat
        title="Ramsch"
        en="The rules of the pub"
        lines={[
          'Ask first: Kontra, Ramsch, who gets the skat',
          'Kontra pays if the game is lost more than **one time in three**',
          'Ramsch: only jacks are trumps, the most points lose',
          'The last trick brings the skat',
        ]}
      />
    </Lesson>
  );
}
