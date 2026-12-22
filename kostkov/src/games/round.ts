/** Průběh jednoho kola: otázka, co se po odpovědi stalo, další otázka. Bez DOM a bez času. */
export type Verdict = 'ok' | 'low' | 'high';

export interface Round {
  at: number;
  total: number;
  /** ask = čeká se na odpověď, act = na ploše se děje, co odpověď způsobila */
  phase: 'ask' | 'act' | 'end';
  /** poslední odpověď zůstává i po návratu k otázce, aby bylo vidět, kam vedla */
  given: number | null;
  verdict: Verdict | null;
  tries: number;
  /** po třetí chybě hra příklad dokončí s dítětem */
  together: boolean;
}

export const MAX_TRIES = 3;

export const startRound = (total: number): Round => ({ at: 0, total, phase: 'ask', given: null, verdict: null, tries: 0, together: false });

export function judge(given: number, value: number): Verdict {
  return given === value ? 'ok' : given < value ? 'low' : 'high';
}

export function answer(r: Round, given: number, value: number): Round {
  if (r.phase !== 'ask') return r;
  const verdict = judge(given, value);
  return { ...r, phase: 'act', given, verdict, tries: r.tries + (verdict === 'ok' ? 0 : 1) };
}

/** Děj na ploše skončil. */
export function settle(r: Round, value: number): Round {
  if (r.phase !== 'act') return r;
  if (r.verdict !== 'ok') return r.tries >= MAX_TRIES ? { ...r, given: value, verdict: 'ok', together: true } : { ...r, phase: 'ask' };
  const next = startRound(r.total);
  return r.at + 1 >= r.total ? { ...next, at: r.total, phase: 'end' } : { ...next, at: r.at + 1 };
}

/** Poměr odpovědi ke správnému výsledku, v mezích, které jdou nakreslit. Vedle je vždycky vidět, že je to vedle. */
export function ratio(given: number, value: number, min: number, max: number, gap = 0.12): number {
  if (given === value) return 1;
  const q = given / value;
  return given < value ? Math.max(min, Math.min(1 - gap, q)) : Math.min(max, Math.max(1 + gap, q));
}
