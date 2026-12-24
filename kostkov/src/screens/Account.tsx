import { useState } from 'preact/hooks';
import type { Accounts, Failed } from '../account';
import { isPin, MAX_NAME } from '../model/account';
import type { Profile } from '../model/profile';

interface FieldProps { value: string; set: (v: string) => void }

export function NameField({ value, set, hint }: FieldProps & { hint?: string }) {
  return (
    <label class="name">Přezdívka
      <input value={value} maxLength={MAX_NAME} autoComplete="off" placeholder={hint} onInput={(e) => set(e.currentTarget.value)} />
    </label>
  );
}

/** PIN je vidět, aby se dítě nepřepsalo. Chrání před záměnou, ne před zlodějem. */
export function PinField({ value, set, label = 'PIN' }: FieldProps & { label?: string }) {
  return (
    <label class="name pin">{label}
      <input value={value} inputMode="numeric" maxLength={4} autoComplete="off" placeholder="4 číslice"
        onInput={(e) => { const v = e.currentTarget.value.replace(/\D/g, ''); e.currentTarget.value = v; set(v); }} />
    </label>
  );
}

/** Co nevyšlo a co s tím. */
export function Trouble({ of }: { of: Failed }) {
  switch (of.fault) {
    case 'taken': return <>Tuhle přezdívku už někdo má. Jsi to ty? Pak se přihlas. Jinak si vyber jinou.</>;
    case 'full': return (
      <>Účtů je teď plno. {of.contact
        ? <>Napište na <a href={'mailto:' + of.contact + '?subject=' + encodeURIComponent('Kostkov: prosím o účet')}>{of.contact}</a> a pomůžu vám.</>
        : <>Napište tomu, od koho hru máte.</>} Zatím se dá hrát jen na tomhle zařízení.</>
    );
    case 'unknown': return <>Takový účet tu není. Zkontroluj přezdívku.</>;
    case 'wrong': return <>PIN nesedí. Zkus to znovu.</>;
    case 'room': return <>V tomhle zařízení už je stavitelů plno. Nejdřív jednoho odeberte v koutku pro rodiče.</>;
    case 'bad': return <>Účet potřebuje přezdívku a PIN ze 4 číslic.</>;
    case 'token': return <>Tenhle účet už neexistuje. Postup v zařízení zůstal.</>;
    default: return <>K účtům se teď nejde připojit. Zkuste to později s internetem.</>;
  }
}

const NEEDS: Failed = { ok: false, fault: 'bad' };
const when = (t: number) => new Date(t).toLocaleString('cs', { day: 'numeric', month: 'numeric', hour: 'numeric', minute: '2-digit' });

/** Účet stavitele v koutku pro rodiče. */
export function AccountSection({ profile, accounts }: { profile: Profile; accounts: Accounts }) {
  const [name, setName] = useState(profile.name);
  const [pin, setPin] = useState('');
  const [failed, setFailed] = useState<Failed | null>(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const saved = accounts.saved(profile.id);

  const run = async (job: () => ReturnType<Accounts['create']>, done: string) => {
    if (busy) return;
    setNote('');
    if (!name.trim() || !isPin(pin)) { setFailed(NEEDS); return; }
    setBusy(true);
    const r = await job();
    setBusy(false);
    setFailed(r.ok ? null : r);
    if (r.ok) { setPin(''); setNote(done); }
  };

  return (
    <>
      <h2>Účet</h2>
      {saved === null ? (
        <>
          <p>S účtem se dá hrát na jakémkoli zařízení a postup jde s dítětem. Stačí přezdívka a PIN.</p>
          <form class="account" onSubmit={(e) => { e.preventDefault(); void run(() => accounts.create(profile, name, pin), 'Účet je hotový. Na jiném zařízení zvolte „Už mám účet“.'); }}>
            <NameField value={name} set={setName} />
            <PinField value={pin} set={setPin} />
            <p class="hint">Nepoužívejte PIN od telefonu ani od karty.</p>
            <button type="submit" class="big" disabled={busy}>Vytvořit účet</button>
          </form>
        </>
      ) : (
        <>
          <p>{accounts.fresh(profile) ? 'Postup je uložený v účtu ' + profile.name + '. Naposledy ' + when(saved) + '.' : 'Poslední změny se do účtu ' + profile.name + ' teprve uloží. Bez internetu počkají v zařízení.'}</p>
          <form class="account" onSubmit={(e) => { e.preventDefault(); void run(() => accounts.setPin(profile.id, pin), 'Nový PIN platí.'); }}>
            <PinField value={pin} set={setPin} label="Nový PIN" />
            <button type="submit" class="big" disabled={busy}>Změnit PIN</button>
          </form>
        </>
      )}
      {failed && <p class="warn" role="alert"><Trouble of={failed} /></p>}
      {failed?.fault === 'taken' && <button type="button" class="big" disabled={busy} onClick={() => void run(() => accounts.login(name, pin, profile.id), 'Přihlášeno. Postup z tohoto zařízení se spojil s účtem.')}>Přihlásit se</button>}
      {note && <p class="note" role="status">{note}</p>}
    </>
  );
}
