import { useEffect, useRef, useState } from 'preact/hooks';
import * as sound from '../audio/sound';
import { hasVoice, hush, onVoices, speak } from '../audio/speech';
import { lessonById } from '../content/chapters';
import { GUIDES, type Frame, type Guide } from '../content/guides';
import { tie } from '../content/texts';
import { initView, makeTask } from '../model/tasks';
import type { View } from '../model/types';
import { Stage } from '../stage/Stage';
import { Eq } from './Eq';
import { Icon } from './icons';

const guideTask = (g: Guide, id: string) => makeTask(g.spec, g.level ?? 1, lessonById(id)!.skill, id);

/** Posun k cíli. Dlouhá cesta nejvýš šesti kroky, ať dítě vidí pohyb, ale nečeká. */
function toward(now: number, from: number, goal: number) {
  const step = Math.max(1, Math.ceil(Math.abs(goal - from) / 6));
  return Math.abs(goal - now) <= step ? goal : now + Math.sign(goal - from) * step;
}

interface Props { id: string; voice: boolean; onDone: () => void; onLeave: () => void }

/** Ukázka: co se dítě naučí a jeden vyřešený příklad, krok po kroku podle jeho tempa. */
export function GuideScreen({ id, voice, onDone, onLeave }: Props) {
  const guide = GUIDES[id];
  const task = guideTask(guide, id);
  const lookOf = (f: Frame): View => ({ ...initView(task), ...f.look });
  const [i, setI] = useState(0);
  const [view, setView] = useState<View>(() => lookOf(guide.frames[0]));
  const [speaks, setSpeaks] = useState(hasVoice);
  const main = useRef<HTMLButtonElement>(null);
  const frame = guide.frames[i];
  const goal = lookOf(frame);
  const from = lookOf(guide.frames[Math.max(0, i - 1)]);
  const settled = view.v === goal.v && view.w === goal.w;
  const last = i === guide.frames.length - 1;
  const text = (i === 0 ? 'Naučíš se ' + guide.goal + '. ' : '') + frame.text;

  useEffect(() => onVoices(() => setSpeaks(hasVoice())), []);
  useEffect(() => { if (voice) speak(text); main.current?.focus(); }, [i]);
  useEffect(() => () => hush(), []);

  // kostky, nůž i figurka dojdou na místo postupně, stejně jako když to dělá dítě
  useEffect(() => {
    if (settled) return;
    // před prvním posunem je čas přečíst větu
    const wait = view.v === from.v && view.w === from.w ? 1200 : 480;
    const id = setTimeout(() => {
      const next = view.v !== goal.v ? { ...view, v: toward(view.v, from.v, goal.v) } : { ...view, w: toward(view.w, from.w, goal.w) };
      sound.tap(next.v % 11);
      setView(next.v === goal.v && next.w === goal.w ? goal : next);
    }, wait);
    return () => clearTimeout(id);
  }, [i, view]);

  const show = (to: number) => {
    const next = lookOf(guide.frames[to]);
    setI(to);
    // co se neposouvá, změní se hned; posun vždy začíná tam, kde skončil předchozí krok
    setView(to < i || (goal.v === next.v && goal.w === next.w) ? next : { ...next, v: goal.v, w: goal.w, found: goal.found, open: goal.open });
  };

  return (
    <main class="lesson guide" data-guide={id}>
      <header class="top">
        <button type="button" class="round" onClick={onLeave} aria-label="Zpátky do města"><Icon id="back" /></button>
        <h1>{lessonById(id)!.title}</h1>
        {!last && <button type="button" class="tool skip" onClick={onDone}>Přeskočit<Icon id="next" size={24} /></button>}
      </header>

      <section class="ask" aria-live="polite">
        <div class="task">
          <p class="goal"><b>Naučíš se</b> {guide.goal}.</p>
          <p class="do">{tie(frame.text)}</p>
        </div>
        {speaks && <button type="button" class="round" onClick={() => speak(text)} aria-label="Přečíst nahlas"><Icon id="sound" /></button>}
      </section>

      <section class="work" {...{ inert: true }}>
        <Stage fit task={task} view={view} live demo={!!frame.hand && !settled} label={frame.text} />
      </section>

      <section class="write">{frame.eq && settled && <div class="sum"><Eq toks={frame.eq} /></div>}</section>

      <footer class="dock">
        <div class="row">
          {i > 0 && <button type="button" class="big" onClick={() => show(i - 1)}><Icon id="back" />Zpět</button>}
          <span class="count" aria-label={'Krok ' + (i + 1) + ' ze ' + guide.frames.length}>{guide.frames.map((_, k) => <i key={k} class={k === i ? 'on' : ''} />)}</span>
          {last
            ? <button type="button" key="go" class="big go" ref={main} onClick={onDone}>Teď ty<Icon id="play" /></button>
            : <button type="button" key="next" class="big go" ref={main} onClick={() => show(i + 1)}>Dál<Icon id="next" /></button>}
        </div>
      </footer>
    </main>
  );
}
