import type { ComponentChildren, JSX, RefObject } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import * as sound from '../audio/sound';
import { hasVoice, hush, onVoices, speak } from '../audio/speech';
import { strategyText, tie } from '../content/texts';
import { strategy } from '../model/eq';
import { Eq } from '../screens/Eq';
import { Icon } from '../screens/icons';
import { digitOf, typeInto } from '../screens/Pad';
import { Stage } from '../stage/Stage';
import type { FigureId } from '../town/Figure';
import { cubesView, factTask, type Fact, type Topic } from './facts';
import { answer, settle, startRound, type Round } from './round';

/** Jak dlouho se na ploše děje, co odpověď způsobila. Stejná délka jako animace v games.css. */
export const ACT_MS = 3000;

export interface GameProps {
  topic: Topic;
  figure: FigureId;
  voice: boolean;
  /** kolikáté kolo téhle hry to je, mění se podle něj planety a kouzla */
  nth: number;
  tough: string[];
  /** vyřešený příklad; clean = napoprvé a bez kostek */
  onSolved: (fact: Fact, clean: boolean) => void;
  onEnd: () => void;
  onAgain: () => void;
  onLeave: () => void;
}

/** Průběh kola i s časem. Druhá chyba sama ukáže kostky. */
export function useRound(values: number[], onSolved: (at: number, clean: boolean) => void, onEnd: () => void) {
  const [round, setRound] = useState<Round>(() => startRound(values.length));
  const [help, setHelp] = useState(false);
  const helped = useRef(false);
  const value = values[Math.min(round.at, values.length - 1)];

  // dvojklik nesmí odeslat i to, co se pod prstem právě objevilo
  const [calm, setCalm] = useState(true);
  useLayoutEffect(() => {
    setCalm(true);
    const id = setTimeout(() => setCalm(false), 450);
    return () => clearTimeout(id);
  }, [round.at, round.phase]);

  useEffect(() => {
    if (round.phase !== 'act') return;
    const id = setTimeout(() => {
      const next = settle(round, value);
      if (round.verdict === 'ok') {
        onSolved(round.at, round.tries === 0 && !helped.current);
        helped.current = false;
        if (next.phase === 'end') { sound.built(); onEnd(); }
      } else if (next.phase === 'act') sound.exactly();
      else if (next.tries >= 2) setHelp(true);
      setRound(next);
    }, ACT_MS);
    return () => clearTimeout(id);
  }, [round]);

  return {
    round, value, calm, help,
    toggleHelp: (on: boolean) => { if (on) helped.current = true; setHelp(on); },
    submit: (given: number) => {
      if (round.phase !== 'ask' || calm) return false;
      const next = answer(round, given, value);
      (next.verdict === 'ok' ? sound.exactly : next.verdict === 'low' ? sound.tooLittle : sound.tooMuch)();
      setHelp(false);
      setRound(next);
      return true;
    },
  };
}

/** Psaní výsledku na číselnici i na klávesnici. */
export function useTyping(live: boolean, onOk: (n: number) => void) {
  const [typed, setTyped] = useState('');
  useEffect(() => { if (!live) setTyped(''); }, [live]);
  const key = (k: string) => {
    if (!live) return;
    if (k === 'ok') { if (typed !== '') onOk(Number(typed)); return; }
    if (k !== 'del') sound.tap(Number(k));
    setTyped((t) => typeInto(t, k));
  };
  useLayoutEffect(() => {
    const on = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const digit = digitOf(e);
      if (digit) key(digit);
      else if (e.key === 'Backspace') { e.preventDefault(); key('del'); }
      // napsané číslo Enter vždycky odešle, i když je vybrané tlačítko s kostkami
      else if (e.key === 'Enter' && !e.repeat && typed !== '' && !(e.target instanceof Element && e.target.closest('.round'))) { e.preventDefault(); key('ok'); }
    };
    addEventListener('keydown', on);
    return () => removeEventListener('keydown', on);
  });
  return { typed, key };
}

/** Příklad na kostkách, stejně jako v lekcích. */
function Cubes({ fact }: { fact: Fact }) {
  const task = factTask(fact);
  const lines = strategy(task);
  const [plan, setPlan] = useState(1);
  useEffect(() => {
    if (plan >= lines.length) return;
    const id = setTimeout(() => setPlan(plan + 1), 1900);
    return () => clearTimeout(id);
  }, [plan]);
  return (
    <div class="cubes" role="group" aria-label="Příklad na kostkách">
      <p>{task.mode === 'gridcut' && task.n[2] > 0 ? 'Obdélník jde rozdělit na dva lehčí.' : strategyText(task)}</p>
      <Stage fit task={task} view={cubesView(task, plan)} live={false} demo={false} />
      <div class="steps">{lines.slice(0, plan).map((l, i) => <Eq key={i} toks={l} small />)}</div>
    </div>
  );
}

interface FrameProps {
  id: string;
  round: Round;
  value: number;
  calm: boolean;
  see: string;
  todo: string;
  /** co se právě stalo */
  message: string;
  voice: boolean;
  fact?: Fact;
  help?: boolean;
  onHelp?: (on: boolean) => void;
  onLeave: () => void;
  scene: JSX.Element;
  write?: ComponentChildren;
  dock: ComponentChildren;
  /** závěr kola */
  end: { title: string; text: string };
  onAgain: () => void;
}

/** Společný rám všech her: postup, zadání, děj, zápis, ovládání. */
export function GameFrame(p: FrameProps) {
  const { round, voice, fact } = p;
  // po chybě zůstane vidět, proč to nevyšlo a že je dítě znovu na řadě
  const retry = round.phase === 'ask' && round.verdict !== null && fact !== undefined;
  const message = retry ? round.given + (round.verdict === 'low' ? ' je málo. ' : ' je moc. ') + 'Zkus to znovu.' : p.message;
  const over = round.phase === 'end';
  const text = p.see + ' ' + p.todo;
  const [speaks, setSpeaks] = useState(hasVoice);
  const again = useRef<HTMLButtonElement>(null);
  useEffect(() => onVoices(() => setSpeaks(hasVoice())), []);
  useEffect(() => () => hush(), []);
  // stejné zadání se nečte pořád dokola, jen když se změní
  useEffect(() => { if (voice && !over) speak(text); }, [text]);
  useEffect(() => {
    if (!voice || round.phase !== 'act' || !message) return;
    const id = setTimeout(() => speak(message), 1100);
    return () => clearTimeout(id);
  }, [round.at, round.phase, round.together]);
  useEffect(() => { if (over) { again.current?.focus(); if (voice) speak(p.end.title + ' ' + p.end.text); } }, [over]);

  return (
    <main class={'lesson game ' + p.id} data-game={p.id} data-phase={round.phase} data-verdict={round.verdict ?? ''} data-at={round.at} data-value={p.value} data-tries={round.tries} data-ready={round.phase === 'ask' && !p.calm}>
      <header class="top">
        <button type="button" class="round" onClick={p.onLeave} aria-label="Zpátky ke hrám"><Icon id="back" /></button>
        <div class="track" role="progressbar" aria-valuemin={0} aria-valuemax={round.total} aria-valuenow={round.at} aria-label="Postup ve hře">
          {Array.from({ length: round.total }, (_, i) => <i key={i} class={i < round.at ? 'on' : i === round.at ? 'now' : ''} />)}
        </div>
        {fact && p.onHelp && !over && <button type="button" class="tool aid" disabled={round.phase !== 'ask'} onClick={() => p.onHelp!(!p.help)}><Icon id="help" size={26} />{p.help ? 'Schovat kostky' : 'Ukázat kostky'}</button>}
      </header>
      <section class="ask" aria-live="polite">
        {over ? <div class="task"><h1>{p.end.title}</h1><p class="see">{tie(p.end.text)}</p></div>
          : <div class="task"><p class="see">{tie(p.see)}</p><p class="do">{tie(p.todo)}</p></div>}
        {speaks && !over && <button type="button" class="round" onClick={() => speak(text)} aria-label="Přečíst nahlas"><Icon id="sound" /></button>}
      </section>
      <section class="work scene-box">
        {p.scene}
        {fact && p.help && round.phase === 'ask' && <Cubes key={round.at} fact={fact} />}
      </section>
      <section class="write" aria-live="polite">
        {!over && p.write && <div class="sum">{p.write}</div>}
        {!over && message && <p key={round.at + '-' + round.tries + round.together} class={'message ' + (round.phase === 'act' ? 'late ' : '') + (round.verdict === 'ok' ? 'right' : '')}>{message}</p>}
      </section>
      <footer class="dock">
        {over ? (
          <div class="row">
            <button type="button" class="big" onClick={p.onLeave}>Jiná hra</button>
            <button type="button" class="big go" ref={again} onClick={p.onAgain}>Hrát znovu<Icon id="again" /></button>
          </div>
        ) : p.dock}
      </footer>
    </main>
  );
}

/** Displej nastojato: hry si děj přerovnají, aby byl i na telefonu dost velký. */
export function useTall(): boolean {
  const query = useRef(matchMedia('(orientation: portrait)'));
  const [tall, setTall] = useState(query.current.matches);
  useEffect(() => {
    const q = query.current;
    const on = () => setTall(q.matches);
    on();
    q.addEventListener('change', on);
    return () => q.removeEventListener('change', on);
  }, []);
  return tall;
}

/** Plocha hry. Kreslí se na 1000 × 400, na displeji nastojato jen výřez s dějem. Pozadí přesahuje do všech stran. */
export const Scene = ({ children, svg, crop }: { children: ComponentChildren; svg?: RefObject<SVGSVGElement | null>; crop?: string }) => (
  <svg class="scene" viewBox={useTall() && crop ? crop : '0 0 1000 400'} ref={svg}>{children}</svg>
);
