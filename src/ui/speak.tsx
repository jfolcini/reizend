/**
 * Says German phrases aloud. Inside a claude.ai artifact it uses the platform's voice if the page may;
 * elsewhere the browser's own German voice. If there is neither, the button does not appear.
 */
import { useEffect, useState } from 'preact/hooks';

interface ClaudeTts {
  speak: (text: string, opts?: { language?: string; rate?: number }) => Promise<void>;
}
interface ClaudeHost {
  use?: (name: string) => Promise<unknown>;
}

let hostVoice: ClaudeTts | null = null;
/** Buttons that have not found a voice yet. */
const listeners = new Set<() => void>();

const germanVoice = (): SpeechSynthesisVoice | undefined =>
  typeof speechSynthesis === 'undefined'
    ? undefined
    : speechSynthesis.getVoices().find((v) => v.lang.toLowerCase().startsWith('de'));
const canSpeak = (): boolean => hostVoice !== null || germanVoice() !== undefined;
const tellAll = (): void => {
  if (canSpeak()) for (const tell of listeners) tell();
};

let asked = false;
/** Once per page: asks the platform for its voice, and listens for those of the browser. Some of them load late. */
export function prepare(): void {
  if (asked) return;
  asked = true;
  if (typeof speechSynthesis !== 'undefined') speechSynthesis.addEventListener?.('voiceschanged', tellAll);
  const { claude } = globalThis as { claude?: ClaudeHost };
  void Promise.resolve(claude?.use?.('tts')).then(
    (voice) => {
      hostVoice = (voice as ClaudeTts | null | undefined) ?? null;
      tellAll();
    },
    // Not on this page, then: the voice of the browser it is.
    () => undefined,
  );
}

/** "Weg" alone means "gone, I pass", with a short e. Voices take the capital for the noun, the way, with a long one. */
const forVoice = (text: string): string => text.replace(/(^|[.!?,] )Weg(?=[.!?,]|$)/g, '$1weg');

/** Longer than anybody needs to say it. Some browsers never report the end of a sentence. */
const patience = (text: string): number => 1500 + text.length * 130;

/** With the voice of the browser, until it has finished. */
const speakHere = (text: string, voice: SpeechSynthesisVoice, rate: number): Promise<void> =>
  new Promise((resolve) => {
    const u = new SpeechSynthesisUtterance(text);
    u.voice = voice;
    u.lang = voice.lang;
    u.rate = rate;
    const timer = setTimeout(resolve, patience(text));
    const end = (): void => {
      clearTimeout(timer);
      resolve();
    };
    u.onend = end;
    u.onerror = end;
    speechSynthesis.speak(u);
  });

async function say(words: string, rate: number): Promise<void> {
  const text = forVoice(words);
  if (hostVoice) {
    try {
      await hostVoice.speak(text, { language: 'de', rate });
      return;
    } catch {
      // On to the voice of the browser.
    }
  }
  const voice = germanVoice();
  if (voice) await speakHere(text, voice, rate);
}

/** Says it now. Whatever is being said by the browser is cut off. */
export function speakGerman(words: string, rate = 0.92): Promise<void> {
  if (!hostVoice && germanVoice()) speechSynthesis.cancel();
  return say(words, rate);
}

let speaking = false;
let waiting: string | null = null;
async function sayNext(): Promise<void> {
  speaking = true;
  while (waiting !== null) {
    const words = waiting;
    waiting = null;
    await say(words, 0.92).catch(() => undefined);
  }
  speaking = false;
}
/**
 * Says it when the one before has finished, as at a table. If the voice falls behind the game, only the newest call waits, for
 * the last one is the name of the game. A saying waits for nobody: it would push a call aside.
 */
export function speakInTurn(words: string, isCall: boolean): void {
  if (waiting !== null && !isCall) return;
  waiting = words;
  if (!speaking) void sayNext();
}

export function useSpeech(): boolean {
  const [can, setCan] = useState(false);
  useEffect(() => {
    const on = (): void => setCan(true);
    listeners.add(on);
    prepare();
    if (canSpeak()) on();
    return () => {
      listeners.delete(on);
    };
  }, []);
  return can;
}

/** Round loudspeaker button; renders nothing where no German voice is available. */
export function SpeakButton({ text, label }: { text: string; label?: string }) {
  const can = useSpeech();
  if (!can) return null;
  return (
    <button
      type="button"
      class="iconbtn"
      onClick={() => void speakGerman(text)}
      aria-label={label ?? `Say "${text}"`}
    >
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M3 9v6h4l5.500 4.500v-15L7 9zM15.500 8.200a5 5 0 0 1 0 7.600l1.300 1.500a7 7 0 0 0 0-10.600zM18.400 5a9.200 9.200 0 0 1 0 14l1.300 1.500a11.200 11.200 0 0 0 0-17z" />
      </svg>
    </button>
  );
}
