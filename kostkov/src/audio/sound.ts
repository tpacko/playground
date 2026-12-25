let ctx: AudioContext | null = null;
let on = true;

export const setSound = (value: boolean) => { on = value; };

/** Po zamčení tabletu hlásí Safari stav „interrupted“, jinde je to „suspended“. */
export const wake = () => { if (ctx && ctx.state !== 'running') void ctx.resume().catch(() => undefined); };

function tone(freq: number, at: number, length: number, gain: number, type: OscillatorType = 'triangle') {
  if (!on) return;
  try {
    ctx ??= new AudioContext();
    wake();
    const t = ctx.currentTime + at;
    const osc = ctx.createOscillator();
    const vol = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    vol.gain.setValueAtTime(0, t);
    vol.gain.linearRampToValueAtTime(gain, t + 0.008);
    vol.gain.exponentialRampToValueAtTime(0.0001, t + length);
    osc.connect(vol).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + length + 0.02);
  } catch { /* bez zvuku se hraje také */ }
}

/** Klouzavý tón: hvízdnutí nahoru nebo dolů. */
function slide(from: number, to: number, at: number, length: number, gain: number) {
  if (!on) return;
  try {
    ctx ??= new AudioContext();
    wake();
    const t = ctx.currentTime + at;
    const osc = ctx.createOscillator();
    const vol = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(from, t);
    osc.frequency.exponentialRampToValueAtTime(to, t + length);
    vol.gain.setValueAtTime(0, t);
    vol.gain.linearRampToValueAtTime(gain, t + 0.02);
    vol.gain.linearRampToValueAtTime(0.0001, t + length);
    osc.connect(vol).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + length + 0.02);
  } catch { /* bez zvuku se hraje také */ }
}

const SCALE = [262, 294, 330, 392, 440, 523, 587, 659, 784, 880, 1047];

/** Ťuknutí kostky. Výška roste s počtem, takže přidávání je i slyšet. */
export const tap = (n = 0) => tone(SCALE[Math.max(0, Math.min(SCALE.length - 1, n))], 0, 0.14, 0.16);
/** Kopání: s každou vrstvou o tón výš, o skálu to cinkne. */
export const clink = () => { tone(1568, 0, 0.12, 0.09, 'sine'); tone(2093, 0.05, 0.18, 0.06, 'sine'); };
/** Kostky dopadají jedna po druhé. */
export const pour = (n: number) => { for (let i = 0; i < n; i++) tone(SCALE[Math.min(i, SCALE.length - 1)], 0.38 + i * 0.05, 0.1, 0.09); };
export const right = () => [523, 659, 784].forEach((f, i) => tone(f, i * 0.09, 0.32, 0.14));
/** Nevyšlo to: dva klidné tóny, žádný bzučák. */
export const notYet = () => [330, 294].forEach((f, i) => tone(f, i * 0.14, 0.25, 0.1, 'sine'));
/** Zvuky miniher: málo klesne, moc přelétne a žuchne, přesně zazpívá. */
export const tooLittle = () => { slide(520, 160, 0.5, 0.7, 0.1); tone(110, 1.2, 0.2, 0.14, 'sine'); };
export const tooMuch = () => { slide(260, 1100, 0.3, 0.7, 0.08); slide(900, 170, 1.1, 0.6, 0.08); tone(98, 1.7, 0.22, 0.14, 'sine'); };
export const exactly = () => { slide(300, 620, 0.1, 0.5, 0.06); [523, 659, 784, 1047].forEach((f, i) => tone(f, 1 + i * 0.1, 0.4, 0.13)); };
export const built = () => [392, 523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.11, 0.45, 0.13));
