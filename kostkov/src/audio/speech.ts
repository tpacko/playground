/** Český hlas zařízení. Když chybí, hra jen mlčí. */
const synth = typeof window !== 'undefined' && 'speechSynthesis' in window ? window.speechSynthesis : null;

const czech = () => synth?.getVoices().find((v) => v.lang.toLowerCase().startsWith('cs')) ?? null;

export const hasVoice = () => czech() !== null;

export function onVoices(fn: () => void): () => void {
  synth?.addEventListener?.('voiceschanged', fn);
  return () => synth?.removeEventListener?.('voiceschanged', fn);
}

export function speak(text: string) {
  const voice = czech();
  if (!synth || !voice) return;
  synth.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.voice = voice;
  u.lang = voice.lang;
  u.rate = 0.92;
  synth.speak(u);
}

/** Safari dovolí hlas až po prvním klepnutí, proto se při něm přehraje ticho. */
export function unlockVoice() {
  if (!synth) return;
  const u = new SpeechSynthesisUtterance(' ');
  u.volume = 0;
  synth.speak(u);
}

export const hush = () => synth?.cancel();
