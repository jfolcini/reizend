/**
 * A free question about the position, answered by Claude. Only exists inside a claude.ai artifact; everywhere
 * else the component renders nothing. The rules, the position and the simulation go along as facts, so
 * that the answer rests on them instead of on memory.
 */
import './ask.css';
import { useEffect, useRef, useState } from 'preact/hooks';
import { rich } from '../ui/rich.tsx';

type Sample = (
  input: { role: 'user' | 'assistant'; content: string }[],
  opts?: { onText?: (x: { text: string }) => void; signal?: AbortSignal; cache?: boolean },
) => Promise<{ text: string }>;

const INSTRUCTIONS = `You are the coach in a Skat trainer. The learner is an adult beginner to intermediate player who plays with German friends and wants to know how he is supposed to play, given his cards.
Rules you must respect: 32 cards. Points: A 11, 10 10, K 4, Q 3, J 2, others 0; 120 in all; the declarer needs 61, the defenders 60. Order A 10 K Q 9 8 7. The four jacks are the highest trumps in the order clubs, spades, hearts, diamonds and belong to no printed suit. Follow suit if possible, otherwise any card; no duty to trump. In Grand only jacks are trumps. In Null there are no trumps, the order is A K Q J 10 9 8 7 and the declarer must take no trick. The skat counts for the declarer.
Club conventions: defenders lead a long suit when the declarer plays next and a short suit when their partner plays next; they put aces and tens on tricks their partner is sure to win; they do not lead trump without a reason; they leave a suit once ace and ten are gone; against a Grand they lead aces.
Use only the facts given below. Do not claim to know hidden cards; speak of what is likely. If the simulation and a rule of thumb disagree, say so. Answer in plain English in at most 120 words, short paragraphs, no headings, no lists longer than three items. Write cards like ♣J or ♥10. Put German words between single asterisks and translate them.`;

let allowed: Promise<Sample | null> | null = null;
/** Asks for the permission once for the whole page. Without it there is no field for questions. */
function sampler(): Promise<Sample | null> {
  const { claude } = globalThis as { claude?: { use?: (n: string) => Promise<unknown> } };
  allowed ??= Promise.resolve(claude?.use?.('sample') ?? null).then(
    (s) => s as Sample | null,
    () => null,
  );
  return allowed;
}

export interface AskProps {
  /** Facts about the position, from app/describe.ts. */
  facts: () => string;
  suggestions?: readonly string[];
}

export function Ask({
  facts,
  suggestions = [
    'Why is that the best card?',
    'What can I know about the other hands?',
    'What would a club player think here?',
  ],
}: AskProps) {
  const [sample, setSample] = useState<Sample | null>(null);
  const [text, setText] = useState('');
  const [answer, setAnswer] = useState('');
  const [state, setState] = useState<'idle' | 'busy' | 'error'>('idle');
  const talk = useRef<{ role: 'user' | 'assistant'; content: string }[]>([]);
  const stop = useRef<AbortController | null>(null);

  useEffect(() => {
    let live = true;
    void sampler().then((s) => live && s && setSample(() => s));
    return () => {
      live = false;
      stop.current?.abort();
    };
  }, []);

  if (!sample) return null;

  const ask = async (question: string): Promise<void> => {
    const q = question.trim();
    if (!q || state === 'busy') return;
    if (talk.current.length === 0)
      talk.current = [
        { role: 'user', content: `${INSTRUCTIONS}\n\nThe position:\n${facts()}\n\nQuestion: ${q}` },
      ];
    else talk.current.push({ role: 'user', content: q });
    stop.current = new AbortController();
    setState('busy');
    setAnswer('');
    setText('');
    try {
      const r = await sample(talk.current, {
        cache: false,
        signal: stop.current.signal,
        onText: (x) => setAnswer(x.text),
      });
      setAnswer(r.text);
      talk.current.push({ role: 'assistant', content: r.text });
      setState('idle');
    } catch (e) {
      talk.current.pop();
      const code = (e as { code?: string }).code;
      if (code === 'not_granted') setSample(null);
      setAnswer(
        code === 'rate_limited'
          ? 'Too many questions at once. Try again in a minute.'
          : 'No answer this time. The coach above still knows why.',
      );
      setState('error');
    }
  };

  return (
    <div class="ask">
      {/* no form: a sandbox without allow-forms would swallow the question */}
      <div>
        <label for="ask-input">Ask Claude about this position</label>
        <div class="ask-row">
          <input
            id="ask-input"
            value={text}
            maxLength={300}
            placeholder="Why not trump here?"
            onInput={(e) => setText(e.currentTarget.value)}
            onKeyDown={(e) => e.key === 'Enter' && text.trim() && state !== 'busy' && void ask(text)}
            autocomplete="off"
          />
          <button
            type="button"
            class="btn primary"
            disabled={state === 'busy' || !text.trim()}
            onClick={() => void ask(text)}
          >
            Ask
          </button>
        </div>
      </div>
      {talk.current.length === 0 && state === 'idle' && (
        <div class="ask-ideas">
          {suggestions.map((s) => (
            <button key={s} type="button" onClick={() => void ask(s)}>
              {s}
            </button>
          ))}
        </div>
      )}
      <div aria-live="polite">
        {state === 'busy' && !answer && <p class="cap">Thinking …</p>}
        {answer.split(/\n{2,}/).map((p, i) => p && <p key={i}>{rich(p)}</p>)}
      </div>
    </div>
  );
}
