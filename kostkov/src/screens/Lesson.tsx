import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import * as sound from '../audio/sound';
import { hasVoice, hush, onVoices, speak } from '../audio/speech';
import { discovered } from '../content/album';
import { lessonById, type Lesson } from '../content/chapters';
import { goalOf } from '../content/guides';
import { almost, because, consequence, PRAISE, prompt, startText, story, strategyText, tie } from '../content/texts';
import { TOYS } from '../content/toys';
import { aside, equation, strategy } from '../model/eq';
import type { Outcome } from '../model/levels';
import { practise, setLevel, type Profile } from '../model/profile';
import { advance, progress, startSession, suggestion, type Session } from '../model/session';
import { act, check, initView, release, solvedView, stageValue } from '../model/tasks';
import type { Task, View } from '../model/types';
import { intro, isBare } from '../stage/layout';
import { Stage } from '../stage/Stage';
import { Eq } from './Eq';
import { GuideScreen } from './Guide';
import { Icon, StoryIcon } from './icons';
import { digitOf, Pad, typeInto } from './Pad';

interface Props {
  lesson: Lesson;
  /** dobrovolná výzva bez kostek */
  hidden: boolean;
  profile: Profile;
  today: number;
  update: (fn: (p: Profile) => Profile) => void;
  onDone: (found: string[]) => void;
  onLeave: () => void;
  onHelper: (id: string) => void;
}

type Phase = 'ask' | 'right' | 'solved';

interface Play { view: View; typed: string[]; slot: number; tries: number; helped: boolean; phase: Phase; message: string; /** podoby, které se při hraní povedly */ hits: number[] }

/** Když je co ukazovat, čeká se, až si to dítě pustí. */
const startPlay = (t: Task): Play => ({
  view: { ...initView(t), step: intro(t).length ? -1 : 0 }, typed: t.answer.map(() => ''), slot: 0, tries: 0, helped: false, phase: 'ask', message: '', hits: [],
});

const COMPARE = [
  { sign: '>', name: 'Víc je vlevo' }, { sign: '=', name: 'Je jich stejně' }, { sign: '<', name: 'Víc je vpravo' },
];

export function LessonScreen({ lesson, hidden, profile, today, update, onDone, onLeave, onHelper }: Props) {
  const rng = Math.random;
  const [session, setSession] = useState<Session>(() => startSession(lesson, profile, today, rng, hidden));
  const task = session.task;
  const [play, setPlay] = useState<Play>(() => startPlay(task!));
  const [touched, setTouched] = useState(false);
  const [idle, setIdle] = useState(false);
  const [voice, setVoice] = useState(hasVoice);
  const [helperOff, setHelperOff] = useState(false);
  // ukázka se napoprvé otevře sama, až když si dítě s kostkami pohraje, potom kdykoli tlačítkem
  const [guide, setGuide] = useState<string | null>(null);
  const found = useRef<string[]>([]);
  const praise = useMemo(() => PRAISE[session.done % PRAISE.length], [session.done]);
  const nextBtn = useRef<HTMLButtonElement>(null);
  const startBtn = useRef<HTMLButtonElement>(null);

  useEffect(() => onVoices(() => setVoice(hasVoice())), []);
  useEffect(() => () => hush(), []);

  const { view, phase } = play;
  const steps = task ? intro(task) : [];
  const ready = view.step >= steps.length;
  const waiting = phase === 'ask' && view.step < 0;
  const tale = task?.story ? story(task) : null;
  const toy = task?.free ? TOYS[task.lesson] : null;
  const need = toy?.need ?? 1;
  const seen = play.hits.length >= need;
  const text = !task ? '' : toy ? toy.ask(task.n) : tale?.text ?? prompt(task);
  const cut = text.lastIndexOf('\n');
  const [see, todo] = [text.slice(0, Math.max(0, cut)), text.slice(cut + 1)];

  // dvojklik nesmí odeslat i to, co se pod prstem právě objevilo
  const [calm, setCalm] = useState(true);
  useLayoutEffect(() => {
    setCalm(true);
    const id = setTimeout(() => setCalm(false), 450);
    return () => clearTimeout(id);
  }, [task, phase, play.tries, guide]);

  const say = (s: string) => { if (profile.voice) speak(s.replace('\n', ' ')); };
  useEffect(() => { if (task && !guide) say(text); }, [task, guide]);

  // úvodní animace: ukázat, zakrýt, změnit
  useEffect(() => {
    if (!task || guide || phase !== 'ask' || view.step < 0 || view.step >= steps.length || view.plan > 0) return;
    const id = setTimeout(() => setPlay((p) => ({ ...p, view: { ...p.view, step: p.view.step + 1 } })), steps[view.step]);
    return () => clearTimeout(id);
  }, [task, guide, phase, view.step, view.plan]);

  // strategie krok za krokem
  useEffect(() => {
    if (!task || phase !== 'ask' || view.plan === 0 || view.plan >= strategy(task).length) return;
    const id = setTimeout(() => setPlay((p) => ({ ...p, view: { ...p.view, plan: p.view.plan + 1 } })), 1900);
    return () => clearTimeout(id);
  }, [task, phase, view.plan]);

  // když se chvíli nic neděje, ruka znovu předvede tah
  useEffect(() => {
    setIdle(false);
    const id = setTimeout(() => setIdle(true), 12000);
    return () => clearTimeout(id);
  }, [play]);

  useEffect(() => { if (phase !== 'ask') nextBtn.current?.focus(); else if (waiting && !guide) startBtn.current?.focus(); }, [phase, waiting, guide, task]);

  const finish = (outcome: Outcome, attempts: number) => {
    if (!task) return;
    update((p) => {
      let q = practise(p, task.skill, task.lesson, task.level, outcome, today, task.review);
      if (outcome === 'clean' && !q.modes.includes(task.mode)) q = { ...q, modes: [...q.modes, task.mode] };
      const fresh = discovered(q, { task, outcome, attempts });
      if (fresh.length) {
        found.current = [...new Set([...found.current, ...fresh])];
        q = { ...q, album: { ...q.album, ...Object.fromEntries(fresh.map((id) => [id, today])) } };
      }
      return q;
    });
  };

  const outcomeOf = (p: Play): Outcome => (p.tries >= 2 ? 'miss' : p.tries === 1 || p.helped ? 'helped' : 'clean');

  const submit = (given: number[]) => {
    if (!task || phase !== 'ask' || !ready || calm) return;
    if (check(task, given)) {
      sound.right();
      finish(outcomeOf(play), play.tries + 1);
      const open = task.input === 'stage' ? { ...play.view, given: null, plan: 0, open: true } : solvedView(task, { ...play.view, plan: 0 });
      const near = task.mode === 'place' && given[0] !== task.answer[0];
      setPlay({ ...play, view: open, phase: 'right', message: near ? almost(task.answer[0]) : praise + ' ' + because(task) });
      return;
    }
    sound.notYet();
    const tries = play.tries + 1;
    const typed = play.typed.map(() => '');
    if (tries === 1) {
      const message = consequence(task, given);
      const replay = (task.level === 2 || task.mode === 'flash') && steps.length > 0;
      setPlay({ ...play, tries, typed, slot: 0, message, view: { ...play.view, given, step: replay ? -1 : play.view.step } });
      say(message);
    } else if (tries === 2) {
      const message = strategyText(task);
      setPlay({ ...play, tries, typed, slot: 0, message, view: { ...play.view, given: null, plan: 1, step: steps.length } });
      say(message);
    } else {
      finish('miss', tries);
      setPlay({ ...play, tries, phase: 'solved', message: 'Takhle to vyjde. ' + because(task), view: solvedView(task, { ...play.view, plan: 0, step: steps.length }) });
    }
  };

  const begin = () => {
    if (!waiting || calm) return;
    sound.tap(0);
    setPlay((p) => ({ ...p, view: { ...p.view, step: 0 } }));
  };

  const go = () => {
    if (!task || calm) return;
    const next = advance(session, task.free ? 'helped' : outcomeOf(play), profile, rng);
    setSession(next);
    if (next.task) {
      setPlay(startPlay(next.task));
      setTouched(false);
      if (task.free && !profile.guided.includes(lesson.id)) setGuide(lesson.id);
      return;
    }
    update((p) => {
      const q = { ...p, recent: lesson.id, lessons: { ...p.lessons, [lesson.id]: (p.lessons[lesson.id] ?? 0) + 1 } };
      return hidden ? setLevel(q, lesson.skill, next.level.level) : q;
    });
    sound.built();
    onDone(found.current);
  };

  /** Při hraní hra sama pozná, že se to povedlo, a pojmenuje, co je vidět. Hrát dál jde i potom. */
  const notice = (p: Play): Play => {
    const key = task && toy ? toy.hit(task.n, p.view) : null;
    if (!task || !toy || key === null || p.hits.includes(key) || p.hits.length >= need) return p;
    const hits = [...p.hits, key];
    const left = need - hits.length;
    return { ...p, hits, message: left ? 'Máš ' + hits.length + ', zbývá najít ' + left + '.' : 'Máš to! ' + toy.aha(task.n, p.view) };
  };
  useEffect(() => {
    if (!play.hits.length) return;
    sound.right();
    say(play.message);
  }, [play.hits.length]);

  const tap = (id: string) => {
    if (!task || phase !== 'ask' || !ready) return;
    const next = act(task, view, id);
    setTouched(true);
    sound.tap(id.startsWith('add') || id[0] === '+' ? next.v % 11 : 0);
    setPlay(notice({ ...play, message: play.view.given ? '' : play.message, view: next }));
  };
  const move = (v: number, w: number) => {
    if (!task || phase !== 'ask' || !ready) return;
    setTouched(true);
    setPlay((p) => {
      if (p.view.v === v && p.view.w === w) return p;
      sound.tap(Math.min(10, task.mode === 'place' && task.n[1] === 100 ? Math.floor(v / 10) : v % 11));
      return { ...p, message: p.view.given ? '' : p.message, view: { ...p.view, v, w, given: null } };
    });
  };
  const drop = () => {
    if (!task || phase !== 'ask') return;
    setPlay((p) => {
      const next = release(task, p.view);
      return notice(next === p.view ? p : { ...p, view: next });
    });
  };
  // všechny cesty nalezené
  useEffect(() => {
    if (task?.mode === 'ways' && !task.free && phase === 'ask' && view.found.length === task.n[0] - 1) submit([view.found.length]);
  }, [view.found.length, calm]);

  const key = (k: string) => {
    if (!task || phase !== 'ask' || !ready || task.input !== 'pad') return;
    setTouched(true);
    if (k === 'ok') {
      if (play.typed.some((x) => x === '')) { const i = play.typed.findIndex((x) => x === ''); setPlay({ ...play, slot: i }); return; }
      submit(play.typed.map(Number));
      return;
    }
    if (k !== 'del') sound.tap(Number(k));
    setPlay((p) => ({ ...p, typed: p.typed.map((x, i) => (i === p.slot ? typeInto(x, k) : x)) }));
  };

  // hned po vykreslení, jinak by se při rychlém psaní ztratila číslice
  useLayoutEffect(() => {
    const on = (e: KeyboardEvent) => {
      if (guide) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const digit = digitOf(e);
      if (e.repeat && e.key === 'Enter') { e.preventDefault(); return; }
      if (digit) key(digit);
      else if (e.key === 'Backspace') { e.preventDefault(); key('del'); }
      else if (e.key === 'Enter' && phase === 'ask' && task?.input === 'pad' && !(e.target instanceof Element && e.target.closest('.top, .tools, .tap, .offer, section.ask'))) { e.preventDefault(); key('ok'); }
    };
    addEventListener('keydown', on);
    return () => removeEventListener('keydown', on);
  });

  if (!task) return null;
  if (guide) {
    return (
      <GuideScreen key={guide} id={guide} voice={profile.voice} onLeave={onLeave}
        onDone={() => { update((p) => (p.guided.includes(guide) ? p : { ...p, guided: [...p.guided, guide] })); setGuide(null); }} />
    );
  }
  const { done, total } = progress(session);
  const bare = isBare(task, view);
  const helper = suggestion(session);
  const answer = phase === 'ask' ? null : task.answer;
  const lines = view.plan > 0 && phase === 'ask' ? strategy(task).slice(0, view.plan) : [];
  const side = phase === 'ask' ? aside(task, view) : [];
  const canPeek = !task.free && phase === 'ask' && ready && !view.help && view.plan === 0 && task.input !== 'stage' && (task.level === 3 ? bare && task.mode !== 'flash' : task.level === 2);
  const canReplay = phase === 'ask' && ready && steps.length > 0 && view.plan === 0 && !view.help;
  // rada ke strategii patří k zadání nahoru, dole by zmenšila plochu
  const hint = view.plan > 0 && phase === 'ask' ? play.message : '';
  const formula = <Eq toks={equation(task, view)} typed={play.typed} active={phase === 'ask' && !waiting && task.input === 'pad' ? play.slot : -1} answer={answer} onSlot={(slot) => setPlay({ ...play, slot })} />;

  return (
    <main class={'lesson ' + phase} data-mode={task.mode} data-level={task.level} data-input={task.input} data-n={task.n.join(',')} data-answer={task.answer.join(',')} data-free={task.free} data-seen={seen} data-ready={ready && !calm} data-wait={waiting && !calm}>
      <header class="top">
        <button type="button" class="round" onClick={onLeave} aria-label="Zpátky do města"><Icon id="back" /></button>
        <div class="track" role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={done} aria-label="Postup v lekci">
          {Array.from({ length: total }, (_, i) => <i key={i} class={i < done ? 'on' : i === done ? 'now' : ''} />)}
        </div>
        <span class="lesson-name">{task.review && <b>Vzpomeň si: </b>}{toy ? 'Nejdřív si hraj' : goalOf(task.lesson)}</span>
        {!toy && <button type="button" class="tool" onClick={() => { hush(); setGuide(task.lesson); }}><Icon id="help" size={26} />Ukázka</button>}
      </header>

      <section class="ask" aria-live="polite">
        {tale && <StoryIcon id={tale.icon} />}
        <div class="task">{see && <p class="see">{tie(see)}</p>}<p class="do">{tie(todo)}</p>{hint && <p class="message">{hint}</p>}</div>
        {voice && <button type="button" class="round" onClick={() => speak((hint ? text + ' ' + hint : text).replace('\n', ' '))} aria-label="Přečíst nahlas"><Icon id="sound" /></button>}
      </section>

      <section class={bare ? 'work bare' : 'work'}>
        {bare ? formula : <Stage fit task={task} view={view} live={phase === 'ask' && ready} demo={(!touched && done <= 1) || (idle && !(toy && seen))} onTap={tap} onMove={move} onRelease={drop} />}
        <div class="tools">
          {canReplay && <button type="button" class="tool" onClick={() => setPlay({ ...play, message: '', view: { ...view, step: 0 } })}><Icon id="again" />Ještě jednou</button>}
          {canPeek && <button type="button" class="tool" onClick={() => setPlay({ ...play, helped: true, view: { ...view, help: true, step: steps.length } })}><Icon id="peek" />{task.level === 3 ? 'Ukázat kostky' : 'Nahlédnout'}</button>}
        </div>
      </section>

      <section class="write" aria-live="polite">
        {(!bare || side.length > 0) && <div class="sum">{!bare && formula}{side.length > 0 && <Eq toks={side} small />}</div>}
        {lines.some((l) => l.length) && <div class="steps">{lines.map((l, i) => <Eq key={i} toks={l} small />)}</div>}
        {play.message && !hint && <p class={'message ' + (toy && seen ? 'right' : phase)}>{play.message}</p>}
        {waiting && !play.message && <p class="message">Nejdřív se podívej, {task.input === 'pad' ? 'číslo napíšeš potom' : task.input === 'choice' ? 'odpovíš potom' : 'stavět budeš potom'}.</p>}
      </section>

      <footer class="dock">
        {phase !== 'ask' || task.free ? (
          <button type="button" key="go" class={toy && !seen ? 'big pass' : 'big go'} ref={nextBtn} aria-disabled={calm} onClick={go}>{toy && !seen ? 'Přeskočit hraní' : 'Dál'}<Icon id="next" /></button>
        ) : waiting ? (
          <button type="button" key="start" class="big go start" ref={startBtn} aria-disabled={calm} onClick={begin}>{startText(task, play.tries > 0)}<Icon id="play" /></button>
        ) : task.input === 'choice' ? (
          <div class="choices">{COMPARE.map((c, i) => <button type="button" key={c.sign} class="big" disabled={!ready} aria-disabled={calm} onClick={() => submit([i])}><b>{c.sign}</b>{c.name}</button>)}</div>
        ) : task.input === 'stage' ? (
          task.mode === 'ways'
            ? <p class="count">Způsobů máš {view.found.length}, všech je {task.n[0] - 1}</p>
            : <button type="button" key="ok" class="big go" aria-disabled={calm} onClick={() => submit(stageValue(task, view))}>Hotovo<Icon id="check" /></button>
        ) : (
          <Pad off={!ready} empty={play.typed[play.slot] === ''} calm={calm} onKey={key} />
        )}
      </footer>

      {helper && !helperOff && phase === 'ask' && (
        <div class="offer" role="dialog" aria-label="Nabídka pomoci">
          <p>Možná ti pomůže lekce <b>{lessonById(helper)?.title}</b>. Chceš ji zkusit?</p>
          <button type="button" class="big go" onClick={() => onHelper(helper)}>Zkusit</button>
          <button type="button" class="big" onClick={() => setHelperOff(true)}>Zůstanu tady</button>
        </div>
      )}
    </main>
  );
}
