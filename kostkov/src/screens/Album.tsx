import { useEffect, useState } from 'preact/hooks';
import { DISCOVERIES, sampleTask, type Discovery } from '../content/album';
import { strategy } from '../model/eq';
import type { Profile } from '../model/profile';
import { initView, solvedView } from '../model/tasks';
import type { View } from '../model/types';
import { Stage } from '../stage/Stage';
import { Icon } from './icons';

/** Přehraje objev: začátek, strategie krok za krokem, výsledek. */
function Replay({ d }: { d: Discovery }) {
  const task = sampleTask(d);
  const plans = strategy(task).length;
  const [i, setI] = useState(0);
  useEffect(() => {
    if (i > plans) return;
    const id = setTimeout(() => setI(i + 1), i === 0 ? 900 : 1700);
    return () => clearTimeout(id);
  }, [i]);
  const start = initView(task);
  const view: View = i === 0 ? start : i <= plans ? { ...start, plan: i } : solvedView(task, start);
  return (
    <div class="replay">
      <Stage fit task={task} view={view} live={false} demo={false} label={d.title} />
      <button type="button" class="tool" onClick={() => setI(0)}><Icon id="again" />Přehrát znovu</button>
    </div>
  );
}

/** Objev má vlastní adresu, aby tlačítko zpět vedlo do alba. */
export function Album({ profile, open: id, go }: { profile: Profile; open?: string; go: (path: string) => void }) {
  const open = DISCOVERIES.find((d) => d.id === id && profile.album[d.id] !== undefined);
  const have = DISCOVERIES.filter((d) => profile.album[d.id] !== undefined).length;
  return (
    <main class="page album">
      <header class="top">
        <button type="button" class="round" onClick={() => go(open ? 'album' : 'mesto')} aria-label={open ? 'Zpátky do alba' : 'Zpátky do města'}><Icon id="back" /></button>
        <h1>{open ? open.title : 'Album objevů'}</h1>
        {!open && <span class="lesson-name">{have} z {DISCOVERIES.length}</span>}
      </header>
      {open ? (
        <section class="discovery"><p>{open.text}</p><Replay key={open.id} d={open} /></section>
      ) : (
        <div class="stickers">
          {DISCOVERIES.map((d) => {
            const got = profile.album[d.id] !== undefined;
            const task = sampleTask(d);
            return (
              <button type="button" key={d.id} class={got ? 'sticker' : 'sticker empty'} disabled={!got} aria-label={got ? d.title : 'Zatím neobjeveno'} onClick={() => go('album/' + d.id)}>
                {got ? <Stage task={task} view={solvedView(task, initView(task))} live={false} demo={false} label={d.title} /> : <span class="blank" aria-hidden="true">?</span>}
                {got && <span>{d.title}</span>}
              </button>
            );
          })}
        </div>
      )}
    </main>
  );
}
