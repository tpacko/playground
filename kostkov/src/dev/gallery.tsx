/** Vývojářský přehled všech podob úloh. Do sestavené hry se nedostane. Otevři /gallery.html?mode=bridge */
import { render } from 'preact';
import '@fontsource-variable/rubik/wght.css';
import '@fontsource/andika/latin-ext-400.css';
import '@fontsource/andika/latin-400.css';
import '../style/tokens.css';
import { equation, strategy } from '../model/eq';
import { act, initView, makeTask, maxV, solvedView, type TaskSpec } from '../model/tasks';
import type { Level, Task, View } from '../model/types';
import { prompt } from '../content/texts';
import { intro } from '../stage/layout';
import { Stage } from '../stage/Stage';
import { Eq } from '../screens/Eq';
import '../style/app.css';

const SPECS: TaskSpec[] = [
  { mode: 'flash', n: [8, 0] }, { mode: 'flash', n: [7, 1] }, { mode: 'flash', n: [8, 2] }, { mode: 'flash', n: [5, 3] }, { mode: 'compare', n: [7, 5] }, { mode: 'build', n: [7, 1] },
  { mode: 'ways', n: [7] }, { mode: 'cut', n: [8, 3] }, { mode: 'join', n: [4, 3] }, { mode: 'missing', n: [9, 5] }, { mode: 'take', n: [8, 3] },
  { mode: 'where', n: [7, 10] }, { mode: 'teen', n: [4] }, { mode: 'fwd', n: [8, 5] }, { mode: 'back', n: [13, 5] }, { mode: 'dist', n: [8, 12] }, { mode: 'place', n: [14, 20] }, { mode: 'place', n: [68, 100] },
  { mode: 'pair10', n: [7] }, { mode: 'bridge', n: [8, 5] }, { mode: 'doubles', n: [6, 1] }, { mode: 'minus10', n: [13, 5] },
  { mode: 'bundle', n: [34] }, { mode: 'read', n: [47] }, { mode: 'tens', n: [34, 20] }, { mode: 'tens', n: [54, -30] }, { mode: 'ones', n: [43, 5] }, { mode: 'cross', n: [38, 5] }, { mode: 'cross', n: [42, -5] },
  { mode: 'equalize', n: [4, 4, 2, 2] }, { mode: 'times', n: [4, 5] }, { mode: 'skip', n: [4, 5] },
  { mode: 'grid', n: [3, 5] }, { mode: 'turn', n: [3, 5] }, { mode: 'gridcut', n: [7, 6, 5] }, { mode: 'gridcut', n: [9, 6, -1] }, { mode: 'gridShow', n: [7, 6, 5] }, { mode: 'cutShow', n: [5, 2, 8] },
  { mode: 'deal', n: [12, 3] }, { mode: 'chunk', n: [20, 4] }, { mode: 'side', n: [24, 4] }, { mode: 'family', n: [4, 6, 2] }, { mode: 'rest', n: [14, 4] },
];

function states(t: Task): [string, View][] {
  const v = initView(t);
  const steps = intro(t).length;
  const ready = { ...v, step: steps };
  const wrong = t.answer.map((a, i) => (i ? a : a + (a > 3 ? -2 : 2)));
  const out: [string, View][] = [['začátek', v]];
  for (let i = 1; i <= steps; i++) out.push(['krok ' + i, { ...v, step: i }]);
  if (t.level === 1) { let m = ready; for (let i = 0; i < 3; i++) m = act(t, m, 'add'); out.push(['tah', t.input === 'stage' && m.v === ready.v ? { ...m, v: Math.min(maxV(t), 3), w: 3 } : m]); }
  const given: View = { ...ready, given: t.mode === 'grid' && t.input === 'stage' ? [2, 4] : wrong, ...(t.input === 'stage' ? { v: t.mode === 'grid' ? 2 : wrong[0], w: 4 } : {}) };
  out.push(['chyba', given]);
  strategy(t).forEach((_, i) => out.push(['strategie ' + (i + 1), { ...ready, plan: i + 1 }]));
  out.push(['hotovo', solvedView(t, ready)]);
  return out;
}

const only = new URLSearchParams(location.search).get('mode')?.split(',');

render(
  <div style={{ padding: '12px' }}>
    {SPECS.filter((s) => !only || only.includes(s.mode)).flatMap((s) => ([1, 2, 3] as Level[]).filter((l) => l === 1 || !['gridShow', 'cutShow', 'equalize', 'ways'].includes(s.mode)).map((l) => {
      const t = makeTask(s, l, 'pres10', '4.2');
      return (
        <section key={s.mode + s.n + l} id={s.mode + '-' + s.n.join('_') + '-' + l}>
          <h2 style={{ fontSize: '18px', margin: '10px 0 4px' }}>{s.mode} {s.n.join(', ')}, úroveň {l}: {prompt(t)}</h2>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px' }}>
            {states(t).map(([name, v]) => (
              <figure key={name} style={{ margin: 0, width: '440px', background: '#fff', borderRadius: '10px', padding: '6px' }}>
                <Stage task={t} view={v} live={name !== 'hotovo'} demo={false} />
                <figcaption style={{ fontSize: '14px', display: 'flex', gap: '12px', alignItems: 'center' }}>{name}<span style={{ transform: 'scale(0.6)', transformOrigin: 'left' }}><Eq toks={equation(t, v)} answer={name === 'hotovo' ? t.answer : null} small /></span></figcaption>
              </figure>
            ))}
          </div>
        </section>
      );
    }))}
  </div>,
  document.getElementById('app')!,
);
