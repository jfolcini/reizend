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
let ready: Promise<boolean> | null = null;
/** Buttons that have not found a voice yet. */
const listeners = new Set<() => void>();

const germanVoice = (): SpeechSynthesisVoice | undefined =>
  typeof speechSynthesis === 'undefined'
    ? undefined
    : speechSynthesis.getVoices().find((v) => v.lang.toLowerCase().startsWith('de'));

/** Asks the platform for its voice, and tells the buttons if they may use it. */
async function askHost(): Promise<void> {
  const { claude } = globalThis as { claude?: ClaudeHost };
  try {
    hostVoice = ((await claude?.use?.('tts')) as ClaudeTts | null | undefined) ?? null;
  } catch {
    // Not on this page, then: the voice of the browser it is.
    hostVoice = null;
  }
  if (hostVoice) for (const tell of listeners) tell();
}

function prepare(): Promise<boolean> {
  ready ??= (async () => {
    void askHost();
    if (typeof speechSynthesis === 'undefined') return false;
    if (germanVoice()) return true;
    return new Promise<boolean>((resolve) => {
      const done = (): void => resolve(!!germanVoice());
      speechSynthesis.addEventListener?.('voiceschanged', done, { once: true });
      setTimeout(done, 1500);
    });
  })();
  return ready;
}

/** "Weg" alone means "gone, I pass", with a short e. Voices take the capital for the noun, the way, with a long one. */
export const forVoice = (text: string): string => text.replace(/(^|[.!?,] )Weg(?=[.!?,]|$)/g, '$1weg');

export async function speakGerman(words: string, rate = 0.92): Promise<void> {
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
  if (!voice) return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.voice = voice;
  u.lang = voice.lang;
  u.rate = rate;
  speechSynthesis.speak(u);
}

export function useSpeech(): boolean {
  const [can, setCan] = useState(false);
  useEffect(() => {
    const on = (): void => setCan(true);
    listeners.add(on);
    void prepare().then((ok) => ok && setCan(true));
    if (hostVoice) setCan(true);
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
