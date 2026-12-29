/** Two windows of the trainer and one store: whoever writes last must not wipe out what the other one has written down. */
import { afterEach, describe, expect, it, vi } from 'vitest'

const KEY = 'reizend.table'
const row = { declarer: 1, contract: null, tops: 'with 1', won: true, score: 24, factor: 1 }
/** What the other window has stored: a sheet with one deal on it. */
const ELSEWHERE = JSON.stringify({
  v: 1,
  deal: null,
  sheet: [row],
  prefs: {},
  dealer: 1,
  recent: [],
  streaks: {},
})

type Listener = (e: { key?: string }) => void

/** This window, with a store that both of them see. */
async function open() {
  vi.resetModules()
  vi.useFakeTimers()
  const store = new Map<string, string>()
  const heard = new Map<string, Listener>()
  const listen = (name: string, f: Listener): void => void heard.set(name, f)
  // Vue makes an element as soon as it is loaded.
  const page = { hidden: false, addEventListener: listen, createElement: () => ({}) }
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
  })
  vi.stubGlobal('document', page)
  vi.stubGlobal('addEventListener', listen)
  const { theTable } = await import('../src/app/play/store.ts')
  return {
    table: theTable(),
    page,
    look: (visible: boolean): void => {
      page.hidden = !visible
      heard.get('visibilitychange')?.({})
    },
    /** The other window writes a finished deal down. */
    elsewhere: (): void => {
      store.set(KEY, ELSEWHERE)
      heard.get('storage')?.({ key: KEY })
    },
    stored: (): number =>
      (JSON.parse(store.get(KEY) ?? '{"sheet":[]}') as { sheet: unknown[] }).sheet.length,
  }
}

describe('a second window', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.useRealTimers()
  })

  it('in sight: its deal is on the sheet here at once, and stays in the store', async () => {
    const w = await open()
    // Something small happens here and waits to be written.
    w.table.setPrefs({ test: true })
    w.elsewhere()
    expect(w.table.state.sheet).toHaveLength(1)
    await vi.advanceTimersByTimeAsync(1000)
    expect(w.stored()).toBe(1)
    expect(w.table.state.prefs.test).toBe(true)
  })

  it('while this one is out of sight: whoever comes back finds the newer table, not the older one written over it', async () => {
    const w = await open()
    w.look(false)
    w.elsewhere()
    expect(w.table.state.sheet).toHaveLength(0)
    // A verdict of the coach arrives late, while nobody is looking.
    w.table.setPrefs({ test: true })
    w.look(true)
    expect(w.table.state.sheet).toHaveLength(1)
    await vi.advanceTimersByTimeAsync(1000)
    expect(w.stored()).toBe(1)
  })
})
