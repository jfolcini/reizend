import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { newWords } from '../src/app/play/moment.ts';
import type { Bubble, TableState } from '../src/app/play/state.ts';
import { saying } from '../src/content/sayings.ts';

type Bubbles = TableState['bubbles'];
const says = (n: number, seat: 0 | 1 | 2, de: string | null, say: string | null = null): Bubble => ({
  n,
  seat,
  call: de === null ? null : { de, en: de },
  say,
});
const NOTHING: Bubbles = [null, null, null];

describe('what is new at the table', () => {
  it('comes in the order in which it was said, not in that of the seats', () => {
    const now: Bubbles = [null, says(7, 1, 'Weg'), says(6, 2, 'Achtzehn')];
    expect(newWords(NOTHING, now)).toBe('Achtzehn. Weg');
  });
  it('is said once, also if a saying joins the call afterwards', () => {
    const call = says(3, 2, 'Pik Hand');
    const joined: Bubble = { ...call, n: 4, say: 'wer-schreibt' };
    const before: Bubbles = [null, null, call];
    expect(newWords(before, [null, null, joined])).toBe(saying('wer-schreibt').de);
    expect(newWords([null, null, joined], [null, null, joined])).toBe('');
    // What has been read is taken away; the rest is nothing new.
    expect(newWords([null, null, joined], [null, null, { ...joined, say: null }])).toBe('');
  });
  it('is never what the learner has said', () => {
    expect(newWords(NOTHING, [says(5, 0, 'Zwanzig'), null, null])).toBe('');
  });
});

/** A browser with a voice that takes its time. */
class Browser {
  voices: { lang: string }[] = [];
  said: string[] = [];
  current: { text: string; onend?: () => void } | null = null;
  private readonly waiting: (() => void)[] = [];
  getVoices = (): { lang: string }[] => this.voices;
  addEventListener = (_: string, f: () => void): void => void this.waiting.push(f);
  cancel = (): void => {
    this.current = null;
  };
  speak = (u: { text: string }): void => {
    this.said.push(u.text);
    this.current = u;
  };
  finish(): void {
    const { current } = this;
    this.current = null;
    current?.onend?.();
  }
  load(...langs: string[]): void {
    this.voices = langs.map((lang) => ({ lang }));
    for (const f of this.waiting) f();
  }
}

describe('the voice', () => {
  let browser: Browser;
  beforeEach(() => {
    vi.resetModules();
    browser = new Browser();
    vi.stubGlobal('speechSynthesis', browser);
    vi.stubGlobal(
      'SpeechSynthesisUtterance',
      class {
        text: string;
        constructor(text: string) {
          this.text = text;
        }
      },
    );
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });
  const settle = (): Promise<void> => new Promise((r) => setTimeout(r));

  it('says one thing after the other, and leaves out what comes too late', async () => {
    browser.load('en-US', 'de-DE');
    const { speakInTurn } = await import('../src/ui/speak.tsx');
    for (const word of ['Achtzehn', 'Ja', 'Zwanzig', 'Weg']) speakInTurn(word);
    await settle();
    expect(browser.said).toEqual(['Achtzehn']);
    browser.finish();
    await settle();
    expect(browser.said).toEqual(['Achtzehn', 'Ja']);
    browser.finish();
    await settle();
    await settle();
    speakInTurn('Weg');
    await settle();
    // "Zwanzig" was the third in the line. The voice says "weg" with a short e.
    expect(browser.said).toEqual(['Achtzehn', 'Ja', 'weg']);
  });

  it('goes on although the browser never reports the end of a sentence', async () => {
    browser.load('de-DE');
    const { speakInTurn } = await import('../src/ui/speak.tsx');
    vi.useFakeTimers();
    speakInTurn('Ja');
    speakInTurn('Weg');
    await vi.advanceTimersByTimeAsync(5000);
    expect(browser.said).toEqual(['Ja', 'weg']);
  });

  it('is cut off by whoever taps a loudspeaker', async () => {
    browser.load('de-DE');
    const { speakGerman, speakInTurn } = await import('../src/ui/speak.tsx');
    speakInTurn('Achtzehn');
    await settle();
    const cancel = vi.spyOn(browser, 'cancel');
    void speakGerman('Null ouvert');
    await settle();
    expect(cancel).toHaveBeenCalled();
    expect(browser.said).toEqual(['Achtzehn', 'Null ouvert']);
  });

  it('is silent without a German voice', async () => {
    browser.load('en-US', 'fr-FR');
    const { speakGerman } = await import('../src/ui/speak.tsx');
    await speakGerman('Achtzehn');
    expect(browser.said).toEqual([]);
  });

  it('comes from the platform where there is one, and from the browser if that fails', async () => {
    browser.load('de-DE');
    const speak = vi.fn(async (text: string) => {
      if (text === 'kaputt') throw new Error('no sound today');
    });
    vi.stubGlobal('claude', { use: async () => ({ speak }) });
    const { speakGerman, prepare } = await import('../src/ui/speak.tsx');
    prepare();
    await settle();
    await speakGerman('Achtzehn');
    expect(speak).toHaveBeenCalledWith('Achtzehn', { language: 'de', rate: 0.92 });
    expect(browser.said).toEqual([]);
    void speakGerman('kaputt');
    await settle();
    expect(browser.said).toEqual(['kaputt']);
  });
});
