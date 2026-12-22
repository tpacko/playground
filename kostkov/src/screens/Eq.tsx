import type { Tok } from '../model/eq';

interface Props {
  toks: Tok[];
  typed?: string[];
  active?: number;
  /** odhalené odpovědi */
  answer?: number[] | null;
  small?: boolean;
  onSlot?: (i: number) => void;
}

const SIGN = ['>', '=', '<'];

/** Zápis příkladu s okénky pro odpověď. */
export function Eq({ toks, typed = [], active = -1, answer = null, small, onSlot }: Props) {
  if (!toks.length) return null;
  return (
    <div class={'eq' + (small ? ' small' : '') + (toks.length > 6 ? ' long' : '')} data-eq>
      {toks.map((t, i) => {
        if (typeof t === 'number') return <span key={i}>{t}</span>;
        if (typeof t === 'string') return <span key={i} class={/[a-zá-ž)]/i.test(t) ? 'word' : 'op'}>{t}</span>;
        if ('ask' in t) return <span key={i} class={answer ? 'cell done' : 'cell'}>{answer ? (t.ask < 0 ? SIGN[answer[0]] : t.ask) : '?'}</span>;
        const text = answer ? String(answer[t.slot]) : typed[t.slot] ?? '';
        return (
          <button key={i} type="button" class={'cell' + (answer ? ' done' : active === t.slot ? ' active' : '')} onClick={() => onSlot?.(t.slot)} aria-label={'Odpověď ' + (text || 'prázdná')} disabled={answer !== null}>
            {text}
          </button>
        );
      })}
    </div>
  );
}
