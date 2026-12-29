/**
 * A free question about the position, answered by Claude. Only exists inside a claude.ai artifact; everywhere
 * else the component renders nothing. The rules, the position and the simulation go along as facts, so
 * that the answer rests on them instead of on memory.
 */
import './ask.css'
import { onBeforeUnmount, onMounted, shallowRef } from 'vue'

import { component } from '../ui/component.ts'
import { rich } from '../ui/rich.tsx'

type Sample = (
  input: { role: 'user' | 'assistant'; content: string }[],
  opts?: { onText?: (x: { text: string }) => void; signal?: AbortSignal; cache?: boolean },
) => Promise<{ text: string }>

const INSTRUCTIONS = `You are the coach in a Skat trainer. The learner is an adult beginner to intermediate player who plays with German friends and wants to know how he is supposed to play, given his cards.
Rules you must respect: 32 cards. Points: A 11, 10 10, K 4, Q 3, J 2, others 0; 120 in all; the declarer needs 61, the defenders 60. Order A 10 K Q 9 8 7. The four jacks are the highest trumps in the order clubs, spades, hearts, diamonds and belong to no printed suit. Follow suit if possible, otherwise any card; no duty to trump. In Grand only jacks are trumps. In Null there are no trumps, the order is A K Q J 10 9 8 7 and the declarer must take no trick. The skat counts for the declarer.
Club conventions: defenders lead a long suit when the declarer plays next and a short suit when their partner plays next; they put aces and tens on tricks their partner is sure to win; they do not lead trump without a reason; they leave a suit once ace and ten are gone; against a Grand they lead aces.
Use only the facts given below. Do not claim to know hidden cards; speak of what is likely. If the simulation and a rule of thumb disagree, say so. Answer in plain English in at most 120 words, short paragraphs, no headings, no lists longer than three items. Write cards like ♣J or ♥10. Put German words between single asterisks and translate them.`

let allowed: Promise<Sample | null> | null = null
/** Asks for the permission once for the whole page. Without it there is no field for questions. */
function sampler(): Promise<Sample | null> {
  const { claude } = globalThis as { claude?: { use?: (n: string) => Promise<unknown> } }
  allowed ??= Promise.resolve(claude?.use?.('sample') ?? null).then(
    (s) => s as Sample | null,
    () => null,
  )
  return allowed
}

export interface AskProps {
  /** Facts about the position, from app/describe.ts. */
  facts: () => string
  suggestions?: readonly string[]
}

export const Ask = component(
  (props: AskProps) => {
    const sample = shallowRef<Sample | null>(null)
    const text = shallowRef('')
    const answer = shallowRef('')
    const state = shallowRef<'idle' | 'busy' | 'error'>('idle')
    let talk: { role: 'user' | 'assistant'; content: string }[] = []
    let stop: AbortController | null = null

    onMounted(() => {
      void sampler().then((s) => {
        sample.value = s
      })
    })
    onBeforeUnmount(() => stop?.abort())
    return () => {
      const {
        facts,
        suggestions = [
          'Why is that the best card?',
          'What can I know about the other hands?',
          'What would a club player think here?',
        ],
      } = props

      const answerer = sample.value
      if (!answerer) return null

      const ask = async (question: string): Promise<void> => {
        const q = question.trim()
        if (!q || state.value === 'busy') return
        if (talk.length === 0)
          talk = [
            {
              role: 'user',
              content: `${INSTRUCTIONS}\n\nThe position:\n${facts()}\n\nQuestion: ${q}`,
            },
          ]
        else talk.push({ role: 'user', content: q })
        stop = new AbortController()
        state.value = 'busy'
        answer.value = ''
        text.value = ''
        try {
          const r = await answerer(talk, {
            cache: false,
            signal: stop.signal,
            onText: (x) => {
              answer.value = x.text
            },
          })
          answer.value = r.text
          talk.push({ role: 'assistant', content: r.text })
          state.value = 'idle'
        } catch (e) {
          talk.pop()
          const code = (e as { code?: string }).code
          if (code === 'not_granted') sample.value = null
          answer.value =
            code === 'rate_limited'
              ? 'Too many questions at once. Try again in a minute.'
              : 'No answer this time. The coach above still knows why.'
          state.value = 'error'
        }
      }

      return (
        <div class="ask">
          {/* no form: a sandbox without allow-forms would swallow the question */}
          <div>
            <label for="ask-input">Ask Claude about this position</label>
            <div class="ask-row">
              <input
                id="ask-input"
                value={text.value}
                maxlength={300}
                placeholder="Why not trump here?"
                onInput={(e) => {
                  text.value = (e.currentTarget as HTMLInputElement).value
                }}
                onKeydown={(e) =>
                  e.key === 'Enter' &&
                  text.value.trim() &&
                  state.value !== 'busy' &&
                  void ask(text.value)
                }
                autocomplete="off"
              />
              <button
                type="button"
                class="btn primary"
                disabled={state.value === 'busy' || !text.value.trim()}
                onClick={() => void ask(text.value)}
              >
                Ask
              </button>
            </div>
          </div>
          {talk.length === 0 && state.value === 'idle' && (
            <div class="ask-ideas">
              {suggestions.map((s) => (
                <button key={s} type="button" onClick={() => void ask(s)}>
                  {s}
                </button>
              ))}
            </div>
          )}
          <div aria-live="polite">
            {state.value === 'busy' && !answer.value && <p class="cap">Thinking …</p>}
            {answer.value.split(/\n{2,}/).map((p, i) => p && <p key={i}>{rich(p)}</p>)}
          </div>
        </div>
      )
    }
  },
  ['facts', 'suggestions'],
)
