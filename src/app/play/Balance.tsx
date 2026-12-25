/** All deals of the learner in four lines, under the score sheet of the evening. */
import type { ComponentChildren } from 'preact';
import { Both } from '../../ui/both.tsx';
import { useProgress } from '../progress.ts';
import { balance, LATELY, type Share } from './balance.ts';

const Line = ({ en, de, children }: { en: string; de: string; children: ComponentChildren }) => (
  <tr>
    <th scope="row">
      <Both en={en} de={de} />
    </th>
    <td>{children}</td>
  </tr>
);
const share = (s: Share, word: string): string => `${word} ${s.well} of ${s.of}`;

export function BalanceTable() {
  const { games } = useProgress();
  const { alone, defending, ramsch, mistakes } = balance(games);
  if (alone.of + defending.of + ramsch.of === 0) return null;
  return (
    <section class="pl-balance">
      <h3>
        <Both side en="All your deals" de="alle deine Spiele" />
      </h3>
      <table class="num">
        <tbody>
          {alone.of > 0 && (
            <Line en="Alone" de="allein">
              {share(alone, 'won')}
            </Line>
          )}
          {defending.of > 0 && (
            <Line en="Defending" de="im Gegenspiel">
              {share(defending, 'won')}
            </Line>
          )}
          {ramsch.of > 0 && (
            <Line en="Ramsch" de="Ramsch">
              {share(ramsch, 'got away')}
            </Line>
          )}
          {mistakes && (
            <Line en="Mistakes per deal" de="Fehler pro Spiel">
              {mistakes.lately.toFixed(1)}
              {mistakes.before !== null && (
                <small>
                  {' '}
                  in the last {LATELY}, {mistakes.before.toFixed(1)} before
                </small>
              )}
            </Line>
          )}
        </tbody>
      </table>
    </section>
  );
}
