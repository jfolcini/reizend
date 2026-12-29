/** An annotated game: what it is about, the game itself, and what to take away. */
import { shallowRef } from 'vue'

import { GAMES } from '../content/games/index.ts'
import { level } from '../content/levels.ts'
import { Both } from '../ui/both.tsx'
import { CardLegend } from '../ui/CardLegend.tsx'
import { component, whenDrawn } from '../ui/component.ts'
import { GameStepper } from '../ui/GameStepper.tsx'
import { Scope } from '../ui/gloss.tsx'
import { levelSteps, lower, type Step } from './learn-next.ts'
import { markDone, progress } from './progress.ts'
import { text } from './shell-text.tsx'
import { CONTENT, InnerHead, Missing, reveal } from './shell.tsx'

const HREF: Record<Step['kind'], string> = {
  lesson: '#train-',
  game: '#game-',
  drill: '#drill-',
  puzzle: '#puzzle-',
}

export const GameScreen = component(
  (props: { id: string }) => {
    // Somebody who has seen the game before may read the summary at once.
    const seen = shallowRef(!!progress().done[props.id])
    const game = shallowRef<HTMLDivElement | null>(null)
    // Every step starts with a look at the table, however long the text is.
    whenDrawn([], (clean) => {
      const el = game.value
      const on = (e: Event): void => {
        if ((e.target as Element).closest('.gs-nav .btn')) reveal(el)
      }
      el?.addEventListener('click', on)
      clean(() => el?.removeEventListener('click', on))
    })
    return () => {
      const { id } = props
      const p = progress()
      const w = GAMES.find((x) => x.id === id)
      if (!w) return <Missing what="game" />
      const l = level(w.level)
      const next = levelSteps(w.level, p, CONTENT).find(
        (s) => s.state === 'new' && s.kind !== 'lesson' && s.id !== id,
      )
      return (
        <div class={`ipage lv-${w.level}`}>
          <InnerHead
            back={`#train-${w.level}`}
            backLabel={`Back to level ${l.n}`}
            title={w.title}
            titleDe={w.titleDe}
          />
          <Scope class="walk">
            <p class="walk-intro">{text(w.intro)}</p>
            <p class="cap">It is the game from lesson {l.n}, card for card.</p>
            <div class="walk-game" ref={game}>
              <GameStepper
                key={id}
                game={w}
                onDone={() => {
                  markDone(id)
                  seen.value = true
                }}
              />
            </div>
            <div aria-live="polite">
              {seen.value && (
                <div class="keep walk-keep">
                  <h2>
                    <Both en="What this game teaches" de="Was dieses Spiel lehrt" side />
                  </h2>
                  <ul>
                    {w.takeaways.map((t) => (
                      <li key={t}>{text(t)}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
            {seen.value && (
              <p class="lvl-end">
                {next ? (
                  <a class="btn primary" href={`${HREF[next.kind]}${next.id}`}>
                    <Both en={`Next: ${lower(next.title)}`} de={`Weiter: ${next.titleDe}`} />
                  </a>
                ) : (
                  <a class="btn primary" href={`#train-${w.level}`}>
                    <Both en={`Back to level ${l.n}`} de={`Zurück zu Stufe ${l.n}`} />
                  </a>
                )}
              </p>
            )}
          </Scope>
          <CardLegend />
        </div>
      )
    }
  },
  ['id'],
)
