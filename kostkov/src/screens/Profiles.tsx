import { useState } from 'preact/hooks';
import type { Accounts, Failed, Result } from '../account';
import { isPin } from '../model/account';
import { MAX_PROFILES, newProfile, type Profile, type Save } from '../model/profile';
import { Figure, FIGURES, FIGURE_NAMES, type FigureId } from '../town/Figure';
import { NameField, PinField, Trouble } from './Account';
import { Icon } from './icons';

interface Props { save: Save; accounts: Accounts; onPick: (id: string) => void; onCreate: (p: Profile) => void }

export function Profiles({ save, accounts, onPick, onCreate }: Props) {
  const [view, setView] = useState<'pick' | 'new' | 'login'>(save.profiles.length === 0 ? 'new' : 'pick');
  const [name, setName] = useState('');
  const [pin, setPin] = useState('');
  const [figure, setFigure] = useState<FigureId>('liska');
  const [failed, setFailed] = useState<Failed | null>(null);
  const [busy, setBusy] = useState(false);

  const show = (v: typeof view) => { setFailed(null); setView(v); };
  const run = async (job: () => Promise<Result>) => {
    if (busy) return;
    if (!name.trim() || !isPin(pin)) { setFailed({ ok: false, fault: 'bad' }); return; }
    setBusy(true);
    const r = await job();
    setBusy(false);
    if (r.ok) onPick(r.id); else setFailed(r);
  };
  const login = () => run(() => accounts.login(name, pin));
  const fresh = () => newProfile(Date.now().toString(36) + Math.random().toString(36).slice(2, 6), name.trim() || FIGURE_NAMES[figure], figure);
  const back = (to: typeof view) => <button type="button" class="big" onClick={() => show(to)}>Zpátky</button>;

  if (view === 'login') {
    return (
      <main class="page profiles">
        <form onSubmit={(e) => { e.preventDefault(); void login(); }}>
          <h1>Vítej zpátky</h1>
          <div class="fields"><NameField value={name} set={setName} /><PinField value={pin} set={setPin} /></div>
          {failed && <p class="warn" role="alert"><Trouble of={failed} /></p>}
          <div class="row">
            {back(save.profiles.length ? 'pick' : 'new')}
            <button type="submit" class="big go" disabled={busy}>Přihlásit se<Icon id="next" /></button>
          </div>
        </form>
      </main>
    );
  }
  if (view === 'new') {
    // bez PINu stavitel zůstane jen v tomhle zařízení a účet se dá přidat později
    const create = (e: Event) => { e.preventDefault(); if (pin) void run(() => accounts.create(fresh(), name, pin)); else onCreate(fresh()); };
    return (
      <main class="page profiles">
        <form onSubmit={create}>
          <h1>Kdo bude stavět?</h1>
          <div class="figures" role="radiogroup" aria-label="Figurka">
            {FIGURES.map((f) => (
              <button type="button" key={f} role="radio" aria-checked={figure === f} class={figure === f ? 'figure on' : 'figure'} onClick={() => setFigure(f)}>
                <Figure id={f} size={96} /><span>{FIGURE_NAMES[f]}</span>
              </button>
            ))}
          </div>
          <div class="fields"><NameField value={name} set={setName} hint={FIGURE_NAMES[figure]} /><PinField value={pin} set={setPin} /></div>
          <p class="hint">S PINem se dá hrát i na jiném zařízení. Nepoužívejte PIN od telefonu ani od karty. Bez PINu zůstane postup jen tady.</p>
          {failed && <p class="warn" role="alert"><Trouble of={failed} /></p>}
          <div class="row">
            {save.profiles.length > 0 && back('pick')}
            {failed?.fault === 'taken'
              ? <button type="button" class="big" disabled={busy} onClick={() => void login()}>Přihlásit se</button>
              : <button type="button" class="big" onClick={() => show('login')}>Už mám účet</button>}
            {(failed?.fault === 'full' || failed?.fault === 'off') && <button type="button" class="big" onClick={() => onCreate(fresh())}>Hrát jen tady</button>}
            <button type="submit" class="big go" disabled={busy}>Do města<Icon id="next" /></button>
          </div>
        </form>
      </main>
    );
  }
  return (
    <main class="page profiles">
      <h1>Kdo dnes staví?</h1>
      <div class="figures">
        {save.profiles.map((p) => (
          <button type="button" key={p.id} class="figure" onClick={() => onPick(p.id)}>
            <Figure id={p.figure as FigureId} size={120} /><span>{p.name}</span>
          </button>
        ))}
        {save.profiles.length < MAX_PROFILES && (
          <button type="button" class="figure new" onClick={() => show('new')}><b aria-hidden="true">+</b><span>Nový stavitel</span></button>
        )}
      </div>
      <button type="button" class="big" onClick={() => show('login')}>Už mám účet</button>
    </main>
  );
}
