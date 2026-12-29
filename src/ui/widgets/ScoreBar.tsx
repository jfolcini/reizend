/** Slide the declarer's points from 0 to 120 and see what the count means. */
import { shallowRef } from 'vue'

import { Both, Count } from '../both.tsx'
import { component } from '../component.ts'
import { glossed } from '../gloss.tsx'

function verdict(p: number): { head: string; de: string; text: string } {
  if (p === 0)
    return {
      head: 'Lost, Schneider.',
      de: 'Verloren, Schneider.',
      text: 'Not a single point. If there was no trick either, it is even Schwarz.',
    }
  if (p <= 30)
    return {
      head: 'Lost, Schneider.',
      de: 'Verloren, Schneider.',
      text: 'Thirty or fewer: the declarer is Schneider and the loss gets more expensive.',
    }
  if (p < 60)
    return { head: 'Lost.', de: 'Verloren.', text: `The defenders have ${120 - p} and needed 60.` }
  if (p === 60)
    return {
      head: 'Lost by one point.',
      de: 'Um ein Auge verloren.',
      text: 'Sixty each. A tie goes to the defenders.',
    }
  if (p === 61)
    return {
      head: 'Won.',
      de: 'Gewonnen.',
      text: 'Sixty-one. Exactly enough, and enough is all it takes.',
    }
  if (p < 90)
    return {
      head: 'Won.',
      de: 'Gewonnen.',
      text: `The defenders have ${120 - p}${p >= 87 ? ' and are only just out of Schneider' : ''}.`,
    }
  if (p < 120)
    return {
      head: 'Won, Schneider.',
      de: 'Gewonnen, Schneider.',
      text: `The defenders stay at ${120 - p}. Schneider makes the game more expensive.`,
    }
  return {
    head: 'Won, all of it.',
    de: 'Gewonnen, mit allen Augen.',
    text: 'If the defenders took no trick at all, that is Schwarz, and more expensive still.',
  }
}

export const ScoreBar = component(() => {
  const p = shallowRef(61)
  return () => {
    const v = verdict(p.value)
    return glossed(
      <div class="scorebar">
        <p class="sb-head num">
          <Count of="Declarer" n={p.value} />
          <Count of="Defenders" n={120 - p.value} />
        </p>
        <div class="sb-bar" aria-hidden="true">
          <span class="sb-fill" style={{ width: `${(p.value / 120) * 100}%` }} />
          {[31, 61, 90].map((m) => (
            <span key={m} class="sb-mark num" style={{ left: `${(m / 120) * 100}%` }}>
              {m}
            </span>
          ))}
        </div>
        <label class="vh" for="declarer-points">
          Declarer's card points
        </label>
        <input
          id="declarer-points"
          type="range"
          min="0"
          max="120"
          value={p.value}
          onInput={(e) => {
            p.value = Number((e.currentTarget as HTMLInputElement).value)
          }}
        />
        <p aria-live="polite">
          <strong>
            <Both en={v.head} de={v.de} side />
          </strong>{' '}
          {v.text}
        </p>
      </div>,
    )
  }
})
