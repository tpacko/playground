import { Icon } from './icons';

/** Číslice z klávesnice. Česká má v horní řadě místo číslic písmena s háčky, rozhoduje proto poloha klávesy. */
export const digitOf = (e: KeyboardEvent): string | undefined => (/^[0-9]$/.test(e.key) ? e.key : /^Digit([0-9])$/.exec(e.code)?.[1]);

/** Co po stisku zbude v okénku. */
export const typeInto = (now: string, k: string) => (k === 'del' ? now.slice(0, -1) : now === '0' ? k : (now + k).slice(0, 3));

/** Velká číselnice. Klávesy: číslice, „del“ a „ok“. */
export function Pad({ off, empty, calm, onKey }: { off: boolean; empty: boolean; calm: boolean; onKey: (k: string) => void }) {
  return (
    <div class="pad" role="group" aria-label="Číselnice">
      {['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'].map((d) => <button type="button" key={d} disabled={off} onClick={() => onKey(d)}>{d}</button>)}
      <button type="button" class="del" disabled={off} onClick={() => onKey('del')} aria-label="Smazat"><Icon id="del" /></button>
      <button type="button" class="ok" disabled={off || empty} aria-disabled={calm} onClick={() => onKey('ok')} aria-label="Potvrdit"><Icon id="check" size={38} /></button>
    </div>
  );
}
