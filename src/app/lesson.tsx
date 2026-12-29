/** The lessons inside the trainer: the same pages, with a way back, a list of sections, and a bookmark. */
import { h, type ShallowRef, shallowRef } from 'vue'

import { type LevelId, level } from '../content/levels.ts'
import { SetGermanWords, SetLetters, WordsSwitch } from '../lessons/kit.tsx'
import { type Contents, type Place, Where } from '../lessons/place.ts'
import { Both } from '../ui/both.tsx'
import { component, type Screen, whenDrawn } from '../ui/component.ts'
import { shared } from '../ui/shared.ts'
import { lessonHref, lessonKey } from './learn-next.ts'
import { markDone, markReading, progress, setSettings } from './progress.ts'
import { Icon } from './shell-icons.tsx'
import { hashOf } from './shell-route.ts'

import './lesson.css'
import { InnerHead, settle } from './shell.tsx'

/** Imported when first opened: every lesson replays its games as soon as it is loaded, and nobody needs all of them. */
export const PAGES: Record<LevelId, () => Promise<{ default: Screen }>> = {
  karo: () => import('../lessons/karo.tsx'),
  herz: () => import('../lessons/herz.tsx'),
  pik: () => import('../lessons/pik.tsx'),
  kreuz: () => import('../lessons/kreuz.tsx'),
  kontra: () => import('../lessons/kontra.tsx'),
  grand: () => import('../lessons/grand.tsx'),
  ouvert: () => import('../lessons/ouvert.tsx'),
  ramsch: () => import('../lessons/ramsch.tsx'),
}

const sectionHref = (id: LevelId, part: string): string => hashOf({ at: 'lesson', level: id, part })

interface Reading {
  id: LevelId
  /** Anchor of the section that is being read; empty above the first one. */
  part: string
  jump: (anchor: string) => void
}
const Now = shared<Reading>({ id: 'karo', part: '', jump: () => undefined })

/** Every address of the lesson, as long as it is read inside the trainer. */
export const inTrainer = (id: LevelId, jump: (anchor: string) => void): Place => ({
  lesson: lessonHref,
  trainer: (screen) => `#${screen}`,
  section: (anchor) => sectionHref(id, anchor),
  jump,
  Head,
})

const setLetters = (germanLetters: boolean): void => setSettings({ germanLetters })
const setGermanWords = (germanWords: boolean): void => setSettings({ germanWords })

export const LessonScreen = component(
  (props: { id: LevelId; part?: string | undefined }) => {
    const page = shallowRef<Screen | null>(null)
    const box = shallowRef<HTMLDivElement | null>(null)
    whenDrawn([() => props.id], (clean) => {
      let here = true
      void PAGES[props.id]().then((m) => {
        if (here) page.value = m.default
      })
      clean(() => {
        here = false
      })
    })

    // Without a new address: the way back leads out of the lesson, not through its sections.
    const jump = (anchor: string): void => scrollTo(box.value, anchor)
    const now = useReader(box, props, () => page.value !== null)
    Now.share(() => ({ id: props.id, part: now.value, jump }))
    Where.share(() => inTrainer(props.id, jump))
    SetLetters.share(() => setLetters)
    SetGermanWords.share(() => setGermanWords)
    return () => (
      <div class={`ipage reading lv-${props.id}`} ref={box}>
        {page.value ? h(page.value) : <Head contents={[]} />}
      </div>
    )
  },
  ['id', 'part'],
)

const scrollTo = (root: HTMLElement | null, anchor: string): void =>
  root?.querySelector(`[id="${CSS.escape(anchor)}"]`)?.scrollIntoView()

/**
 * Follows the reader. Starts at the section that the address asks for, otherwise where the last visit ended, and notes the
 * lesson as read when its foot comes into view. Returns the anchor of the section under the head of the screen.
 */
function useReader(
  box: Readonly<ShallowRef<HTMLElement | null>>,
  props: Readonly<{ id: LevelId; part?: string | undefined }>,
  loaded: () => boolean,
): Readonly<ShallowRef<string>> {
  const now = shallowRef('')
  let asked = props.part !== undefined
  whenDrawn([() => props.id, () => props.part, loaded], () => {
    if (!loaded() || !props.part) return
    scrollTo(box.value, props.part)
    // From here on the bookmark counts, after a reload as well.
    settle({ at: 'lesson', level: props.id })
  })
  whenDrawn([() => props.id, loaded], (clean) => {
    const { id } = props
    const root = box.value
    const scroller = root?.closest<HTMLElement>('.app-main')
    if (!loaded() || !root || !scroller) return
    if (!asked) {
      scroller.scrollTop = 0
      const mark = progress().reading[id]?.part
      if (mark) scrollTo(root, mark)
    }
    asked = false

    const sections = [...root.querySelectorAll<HTMLElement>('.sec[id], .matband[id]')]
    const foot = root.querySelector('#onward')
    let frame = 0
    const look = (): void => {
      frame = 0
      // The page may be gone by now; everything in it would seem to lie at the very top.
      if (!root.isConnected) return
      const { top, bottom } = scroller.getBoundingClientRect()
      const here =
        sections.findLast((s) => s.getBoundingClientRect().top < top + HEAD_ROOM)?.id ?? ''
      now.value = here
      if (foot && foot.getBoundingClientRect().top < bottom) {
        if (!progress().done[lessonKey(id)]) markDone(lessonKey(id))
        if (progress().reading[id]?.part) markReading(id, '')
      } else if (here !== (progress().reading[id]?.part ?? '')) markReading(id, here)
    }
    const onScroll = (): void => {
      frame ||= requestAnimationFrame(look)
    }
    scroller.addEventListener('scroll', onScroll, { passive: true })
    look()
    clean(() => {
      scroller.removeEventListener('scroll', onScroll)
      cancelAnimationFrame(frame)
    })
  })
  return now
}
/** A section counts as reached when its title has come this close to the top: the head of the screen and a hand's breadth. */
const HEAD_ROOM = 160

/** Head of the screen. The button opens the list of sections, because in a long text nobody scrolls back to the top. */
const Head = component(
  (props: { contents: Contents }) => {
    const open = shallowRef(false)
    whenDrawn([open], (clean) => {
      if (!open.value) return
      const onKey = (e: KeyboardEvent): void => {
        if (e.key === 'Escape') open.value = false
      }
      document.addEventListener('keydown', onKey)
      clean(() => document.removeEventListener('keydown', onKey))
    })
    return () => {
      const { contents } = props
      const { id, part, jump } = Now.use()
      const l = level(id)
      const at = contents.findIndex(([anchor]) => anchor === part)
      return (
        <div class="rd-head">
          <InnerHead
            back={`#train-${id}`}
            backLabel={`Back to level ${l.n}`}
            title={`${l.n}. ${l.title}`}
            titleDe={l.titleDe}
          >
            <button
              type="button"
              class="rd-toggle"
              aria-expanded={open.value}
              aria-controls="rd-contents"
              disabled={contents.length === 0}
              onClick={() => {
                open.value = !open.value
              }}
            >
              <span class="vh">Contents, section </span>
              {contents.length > 0 && `${Math.max(1, at + 1)} of ${contents.length}`}
              <Icon name={open.value ? 'close' : 'contents'} />
            </button>
          </InnerHead>
          <nav id="rd-contents" class="rd-contents" aria-label="Contents" hidden={!open.value}>
            <WordsSwitch onTop />
            <ol>
              {contents.map(([anchor, label, de = label]) => (
                <li key={anchor}>
                  <button
                    type="button"
                    aria-current={anchor === part ? 'true' : undefined}
                    onClick={() => {
                      open.value = false
                      jump(anchor)
                    }}
                  >
                    <Both en={label} de={de} side />
                  </button>
                </li>
              ))}
            </ol>
          </nav>
        </div>
      )
    }
  },
  ['contents'],
)
