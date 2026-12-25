import { useRef, useState } from 'preact/hooks';
import type { Accounts, Failed } from '../account';
import { hasVoice } from '../audio/speech';
import { CHAPTERS, LESSONS, SKILL_NAMES } from '../content/chapters';
import { parseSave, type Profile, type Save } from '../model/profile';
import type { SkillId } from '../model/types';
import { sampleTask, DISCOVERIES } from '../content/album';
import { initView } from '../model/tasks';
import { offlineState } from '../offline';
import type { Size } from '../stage/fit';
import { cubeSize, setCubeSize, SIZES } from '../stage/size';
import { Stage } from '../stage/Stage';
import { AccountSection, Trouble } from './Account';
import { Icon } from './icons';

const HELP: Record<1 | 2 | 3, string> = { 1: 'kostky jsou vidět', 2: 'kostky zakryje krabice', 3: 'jen zápis' };

const SIZE_NAMES: Record<Size, string> = { small: 'Menší', medium: 'Střední', large: 'Největší' };

/** Velikost kostek pro tohle zařízení, s ukázkou. */
function CubeSize() {
  const [size, setSize] = useState(cubeSize);
  const [task] = useState(() => DISCOVERIES.map(sampleTask).find((t) => t.mode === 'bridge')!);
  return (
    <>
      <h2>Velikost kostek</h2>
      <div class="sizes" role="radiogroup" aria-label="Velikost kostek">
        {SIZES.map((s) => <button type="button" key={s} role="radio" aria-checked={s === size} class="big" onClick={() => { setCubeSize(s); setSize(s); }}>{SIZE_NAMES[s]}</button>)}
      </div>
      <div class="size-demo"><Stage fit size={size} task={task} view={initView(task)} live={false} demo={false} label="Ukázka velikosti kostek" /></div>
      <p class="hint">Platí jen pro tohle zařízení. Největší kostky vyplní celou plochu. V lekcích, kde se kopou díry, se velikost řídí displejem.</p>
    </>
  );
}

/** Co udělat, aby hra běžela i bez internetu. */
function Offline({ install }: { install: (() => void) | null }) {
  const state = offlineState();
  return (
    <>
      <h2>Hraní bez internetu</h2>
      {state === 'installed' && <p>Hra je na ploše a běží i bez internetu.</p>}
      {state === 'insecure' && <p>Z téhle adresy hru nainstalovat nejde. Začíná na http:// a prohlížeče dovolí uložit hru do zařízení jen z adresy https://. Tady hra běží, jen dokud je zapnutý počítač, ze kterého se načítá.</p>}
      {state === 'apple' && <p>V Safari klepněte na Sdílet a pak na Přidat na plochu. Hru potom spouštějte z plochy. Dosavadní postup tam přenese jen účet nebo záloha.</p>}
      {state === 'browser' && (install
        ? <><p>Přidejte hru na plochu a poběží i bez internetu.</p><button type="button" class="big" onClick={install}>Přidat na plochu</button></>
        : <p>V nabídce prohlížeče vyberte Nainstalovat aplikaci nebo Přidat na plochu. Hra pak poběží i bez internetu.</p>)}
    </>
  );
}

/** Podržením tři sekundy se koutek otevře, aby do něj děti nevpadly omylem. */
function Gate({ onOpen, onBack }: { onOpen: () => void; onBack: () => void }) {
  const [held, setHeld] = useState(false);
  const timer = useRef(0);
  const start = () => { if (held) return; setHeld(true); timer.current = window.setTimeout(onOpen, 3000); };
  const stop = () => { setHeld(false); clearTimeout(timer.current); };
  return (
    <main class="page gate">
      <header class="top"><button type="button" class="round" onClick={onBack} aria-label="Zpátky do města"><Icon id="back" /></button><h1>Pro rodiče</h1></header>
      <button type="button" class={held ? 'big hold held' : 'big hold'} onPointerDown={start} onPointerUp={stop} onPointerLeave={stop} onPointerCancel={stop}
        onKeyDown={(e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); if (!e.repeat) start(); } }} onKeyUp={stop} onContextMenu={(e) => e.preventDefault()}>
        Podržte tři sekundy
      </button>
    </main>
  );
}

interface Props { save: Save; profile: Profile; accounts: Accounts; change: (fn: (s: Save) => Save) => void; update: (fn: (p: Profile) => Profile) => void; go: (path: string) => void; install: (() => void) | null }

export function Parent({ save, profile, accounts, change, update, go, install }: Props) {
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState('');
  const [pending, setPending] = useState<Save | null>(null);
  const [removing, setRemoving] = useState(false);
  const [failed, setFailed] = useState<Failed | null>(null);
  if (!open) return <Gate onOpen={() => setOpen(true)} onBack={() => go('mesto')} />;

  const download = () => {
    const url = URL.createObjectURL(new Blob([JSON.stringify(save, null, 2)], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'kostkov-zaloha-' + new Date().toLocaleDateString('sv') + '.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
    setNote('Záloha se stahuje. Najdete ji mezi staženými soubory.');
  };
  const upload = async (file: File | undefined) => {
    if (!file) return;
    const s = parseSave(await file.text());
    if (!s || s.profiles.length === 0) { setPending(null); setNote('Tenhle soubor není záloha Kostkova. Vyberte soubor, který začíná „kostkov-zaloha“.'); return; }
    setNote('');
    setPending(s);
  };
  const away = async (job: Accounts['leave']) => {
    const r = await job(profile.id);
    if (r.ok) go('stavitele'); else setFailed(r);
  };
  const skills = [...new Set(LESSONS.map((l) => l.skill))].filter((id) => profile.skills[id]);
  const chapterOfSkill = (id: SkillId) => CHAPTERS.find((c) => c.lessons.some((l) => l.skill === id))!;

  return (
    <main class="page parent">
      <header class="top">
        <button type="button" class="round" onClick={() => go('mesto')} aria-label="Zpátky do města"><Icon id="back" /></button>
        <h1>Pro rodiče: {profile.name}</h1>
      </header>
      <div class="columns">
        <section>
          <h2>Co se procvičuje</h2>
          {skills.length === 0 && <p>Zatím nic. Po první lekci tu uvidíte, co se procvičuje a jakou podobu budou mít příští úlohy.</p>}
          {skills.length > 0 && (
            <table>
              <thead><tr><th>Dovednost</th><th>Příští úlohy</th><th>Stav</th></tr></thead>
              <tbody>
                {skills.map((id) => {
                  const s = profile.skills[id]!;
                  return <tr key={id}><td>{SKILL_NAMES[id]}<small>{chapterOfSkill(id).title}</small></td><td>{HELP[s.level]}</td><td class={s.mastered ? 'ok' : ''}>{s.mastered ? 'zvládnuto' : 'učí se'}</td></tr>;
                })}
              </tbody>
            </table>
          )}
          {profile.tough.length > 0 && <><h2>Co zatím nevyšlo v hrách</h2><p class="tough">{profile.tough.slice(0, 12).map((k) => <span key={k}>{k}</span>)}</p><p class="hint">Vrátí se, až si dítě ve hře vybere stejné počítání. Zmizí, jakmile vyjdou napoprvé.</p></>}
          <p class="hint">Zvládnuto znamená, že dítě v jiný den než poprvé vyřešilo aspoň jednu těžší úlohu napoprvé a bez nápovědy. Je to dobré znamení, ne záruka.</p>
        </section>
        <section>
          <h2>Jak pomoct</h2>
          <p>Ptejte se: „Jak na to jdeš?“ nebo „Ukážeš mi to na kostkách?“ Odpověď je zajímavější než výsledek. Prsty jsou v pořádku. Rychlost hra neměří a nemusíte ji hlídat ani vy.</p>
          <AccountSection profile={profile} accounts={accounts} />
          <h2>Nastavení</h2>
          <label class="switch"><input type="checkbox" checked={profile.sound} onChange={(e) => { const sound = e.currentTarget.checked; update((p) => ({ ...p, sound })); }} />Zvuky</label>
          <label class="switch"><input type="checkbox" checked={profile.voice} onChange={(e) => { const voice = e.currentTarget.checked; update((p) => ({ ...p, voice })); }} />Číst pokyny nahlas</label>
          {!hasVoice() && <p class="hint">Tohle zařízení nemá český hlas. Přidáte ho v nastavení systému u převodu textu na řeč.</p>}
          <CubeSize />
          <Offline install={install} />
          <h2>Záloha</h2>
          <p>Postup všech stavitelů z tohoto zařízení v jednom souboru. U stavitele s účtem se záloha s účtem spojí, postup zpátky nevrátí.</p>
          <div class="row">
            <button type="button" class="big" onClick={download}>Uložit zálohu</button>
            <label class="big file">Obnovit ze zálohy<input type="file" accept="application/json,.json" onChange={(e) => { void upload(e.currentTarget.files?.[0]); e.currentTarget.value = ''; }} /></label>
          </div>
          {pending && (
            <div class="confirm">
              <p>Záloha obsahuje: {pending.profiles.map((p) => p.name).join(', ')}. Nahradí všechny stavitele v tomhle zařízení.</p>
              <div class="row">
                <button type="button" class="big danger" onClick={() => { change(() => pending); setPending(null); go('stavitele'); }}>Nahradit</button>
                <button type="button" class="big" onClick={() => setPending(null)}>Nechat, jak je</button>
              </div>
            </div>
          )}
          {note && <p class="note" role="status">{note}</p>}
          <h2>Smazat stavitele</h2>
          {removing && accounts.saved(profile.id) !== null ? (
            <div class="confirm">
              <p>Stavitele {profile.name} můžete odebrat jen odsud, nebo smazat celý účet i s městem a albem na všech zařízeních.</p>
              {failed && <p role="alert"><Trouble of={failed} /></p>}
              <div class="row">
                <button type="button" class="big" onClick={() => void away(accounts.leave)}>Odebrat odsud</button>
                <button type="button" class="big danger" onClick={() => void away(accounts.remove)}>Smazat celý účet</button>
                <button type="button" class="big" onClick={() => { setRemoving(false); setFailed(null); }}>Nechat</button>
              </div>
            </div>
          ) : removing ? (
            <div class="confirm">
              <p>Smaže se město i album, které patří staviteli {profile.name}. Vrátit to jde jen ze zálohy.</p>
              <div class="row">
                <button type="button" class="big danger" onClick={() => { change((s) => ({ ...s, profiles: s.profiles.filter((p) => p.id !== profile.id), current: null })); go('stavitele'); }}>Smazat</button>
                <button type="button" class="big" onClick={() => setRemoving(false)}>Nechat</button>
              </div>
            </div>
          ) : <button type="button" class="big" onClick={() => setRemoving(true)}>Smazat: {profile.name}</button>}
        </section>
      </div>
    </main>
  );
}
