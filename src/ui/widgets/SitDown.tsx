/** What to ask before the first deal: the question in German, the answers you may hear, and what each of them changes. */
import { TABLE_QUESTIONS } from '../../content/house.ts';
import { glossed, Plain } from '../gloss.tsx';
import { rich } from '../rich.tsx';
import { SpeakButton } from '../speak.tsx';

export const SitDown = () =>
  glossed(
    <ol class="sit">
      {TABLE_QUESTIONS.map((q) => (
        <li key={q.de}>
          <SpeakButton text={q.de} label={`Hear it in German: ${q.de}`} />
          <details>
            <summary>
              <b lang="de">{q.de}</b>
              <span>{q.en}</span>
            </summary>
            <dl>
              {q.answers.map((a) => (
                <div key={a.de}>
                  <dt>
                    <q lang="de">{a.de}</q> <Plain>{a.en}</Plain>
                  </dt>
                  <dd>{rich(a.means)}</dd>
                </div>
              ))}
            </dl>
          </details>
        </li>
      ))}
    </ol>,
  );
