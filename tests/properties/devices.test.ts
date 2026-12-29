/** Two devices, one store in the cloud, and a network that answers in any order (src/app/progress.ts). */
import * as fc from 'fast-check'
import { afterEach, describe, expect, vi } from 'vitest'

import type * as Store from '../../src/app/progress.ts'
import { forAll, shown } from './property.ts'

const START = 1_000_000
/** Longer than the pause after which a change is sent. */
const A_WHILE = 5000

interface Step {
  who: 0 | 1
  what: 'solve' | 'miss' | 'drill' | 'choose' | 'wipe' | 'visit' | 'offline' | 'online' | 'wait'
  id: string
}
const steps: fc.Arbitrary<Step[]> = fc.array(
  fc
    .record(
      {
        who: fc.constantFrom<0 | 1>(0, 1),
        what: fc.oneof(
          fc.constantFrom('solve', 'miss', 'drill', 'choose', 'visit', 'wait'),
          fc.constantFrom('solve', 'wait', 'wipe', 'offline', 'online'),
        ),
        id: fc.constantFrom('karo-1', 'karo-2', 'herz-1'),
      },
      { noNullPrototype: true },
    )
    .map((s) =>
      shown(s as Step, ({ who, what, id }) => `${who ? 'laptop' : 'phone'} ${what} ${id}`),
    ),
  { maxLength: 24, size: 'max' },
)

/** A page that has just been opened: the module keeps its history to itself, so every device needs its own copy. */
async function device(): Promise<typeof Store> {
  vi.resetModules()
  return import('../../src/app/progress.ts')
}

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('two devices that share a store', () => {
  forAll(
    'know the same in the end, whatever overtook what on the way, and have lost nothing',
    [fc.scheduler(), steps],
    async (network, script) => {
      vi.useFakeTimers({ now: START, toFake: ['setTimeout', 'clearTimeout', 'Date'] })
      vi.stubGlobal('localStorage', undefined)
      const cloud = { doc: undefined as unknown }
      const online = [true, true]
      const devices = [await device(), await device()] as const

      /** What the page finds in `claude`, as seen from one device. A request takes effect at once, the answer takes its time. */
      const claude = (who: 0 | 1) => {
        const read = network.scheduleFunction(async function fetched() {
          return online[who] ? { doc: structuredClone(cloud.doc) } : null
        })
        const write = network.scheduleFunction(async function stored(x: unknown) {
          if (online[who]) cloud.doc = structuredClone(x)
          return online[who]
        })
        const doc = {
          get: async () => {
            const found = await read()
            if (!found) throw new Error('offline')
            return {
              exists: found.doc !== undefined,
              data: () => found.doc,
              metadata: { fromCache: false },
            }
          },
          set: async (x: unknown) => {
            if (!(await write(x))) throw new Error('offline')
          },
        }
        return {
          use: async (name: string) =>
            name === 'db' ? { doc: () => doc } : { id: async () => 'me' },
        }
      }
      const visit = async (who: 0 | 1): Promise<void> => {
        vi.stubGlobal('claude', claude(who))
        await devices[who].connectStore()
      }
      const solved = new Map<string, number>()
      let chosen: string | null = null
      const running: Promise<void>[] = []

      for (const { who, what, id } of script) {
        const d = devices[who]
        // Two things never happen in the same millisecond: then nobody could say what came first.
        vi.advanceTimersByTime(1)
        if (what === 'solve') {
          d.markDone(id)
          solved.set(id, Date.now())
        } else if (what === 'miss') d.markMissed(id)
        else if (what === 'drill') d.recordDrill(id, true, 1)
        else if (what === 'choose') {
          chosen = (['slow', 'normal', 'fast'] as const)[Date.now() % 3]!
          d.setSettings({ speed: chosen as 'slow' })
        } else if (what === 'wipe') {
          d.cleanSlate()
          solved.clear()
        } else if (what === 'visit') running.push(visit(who))
        else if (what === 'wait') {
          vi.advanceTimersByTime(A_WHILE)
          if (network.count() > 0) await network.waitNext(1)
        } else online[who] = what === 'online'
        await vi.advanceTimersByTimeAsync(0)
      }

      // Everything that is still on its way arrives, and then both look in once more, one after the other.
      online.fill(true)
      const calm = async (): Promise<void> => {
        for (let i = 0; i < 4; i++) {
          await network.waitIdle()
          await vi.advanceTimersByTimeAsync(A_WHILE)
        }
      }
      await calm()
      await Promise.all(running)
      for (const who of [0, 1, 0] as const) {
        running.push(visit(who))
        await calm()
      }
      await Promise.all(running)

      const [phone, laptop] = devices.map((d) => d.progress())
      expect(laptop).toEqual(phone)
      expect(devices[0].clean(cloud.doc)).toEqual(phone)
      for (const [id, t] of solved) expect(phone!.done[id]).toBeGreaterThanOrEqual(t)
      if (chosen) expect(phone!.settings.speed).toBe(chosen)
    },
    { runs: 40 },
  )
})
