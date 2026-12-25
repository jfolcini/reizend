/** Level 8: the rules of the pub. */
import { Lesson, Mat, Section } from './kit.tsx';

export const page = {
  title: 'Skat level 8: the rules of the pub',
  description:
    'Level 8 of a Skat course in English: Kontra and Re, Ramsch and Schieberamsch, Bock rounds, and the questions to ask before the first deal.',
};

export default function Ramsch() {
  return (
    <Lesson
      id="ramsch"
      lead="What your friends play when the tournament rules are far away: doubling, junk, and the questions to ask before the first deal."
      hero={null}
      toc={[
        ['ask', 'Ask first'],
        ['mat', 'Beer mat'],
      ]}
    >
      <Section id="ask" title="Ask before the first deal">
        <p>Every table has its own rules. Nobody minds the question.</p>
      </Section>
      <Mat title="Ramsch" en="Junk" lines={['Ask which rules the table plays']} />
    </Lesson>
  );
}
