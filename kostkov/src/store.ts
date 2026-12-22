import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { emptySave, parseSave, type Profile, type Save } from './model/profile';

const KEY = 'kostkov.v1';

function read(): Save {
  try {
    const text = localStorage.getItem(KEY);
    const save = parseSave(text);
    // nečitelný postup neztratíme, jen ho odložíme stranou
    if (text && !save) localStorage.setItem(KEY + '.poskozeno', text);
    return save ?? emptySave();
  } catch { return emptySave(); }
}

/** Hra může být otevřená dvakrát, třeba v záložce i na ploše. Postup je společný, stavitele má každé okno svého. */
function latest(own: Save): Save {
  try {
    const other = parseSave(localStorage.getItem(KEY));
    if (!other) return own;
    return { ...other, current: other.profiles.some((p) => p.id === own.current) ? own.current : null };
  } catch { return own; }
}

/** Uložený postup. Vrací i to, jestli se zápis do zařízení daří. */
export function useSave() {
  const [save, set] = useState<Save>(read);
  const [stored, setStored] = useState(true);
  // zapisuje se jen vlastní změna, jinak by si dvě okna zápis vracela donekonečna
  const dirty = useRef(true);
  const works = useRef(true);
  // hned, ne až po vykreslení: dítě může hru zavřít vteřinu po lekci
  useLayoutEffect(() => {
    if (!dirty.current) return;
    dirty.current = false;
    try { localStorage.setItem(KEY, JSON.stringify(save)); works.current = true; } catch { works.current = false; }
    setStored(works.current);
  }, [save]);
  useEffect(() => { void navigator.storage?.persist?.().catch(() => false); }, []);
  useEffect(() => {
    const sync = () => { if (works.current && !document.hidden) set(latest); };
    const other = (e: StorageEvent) => { if (e.key === KEY) set(latest); };
    addEventListener('storage', other);
    document.addEventListener('visibilitychange', sync);
    return () => { removeEventListener('storage', other); document.removeEventListener('visibilitychange', sync); };
  }, []);
  const change = useCallback((fn: (s: Save) => Save) => {
    set((s) => {
      const base = works.current && !dirty.current ? latest(s) : s;
      dirty.current = true;
      return fn(base);
    });
  }, []);
  const update = useCallback((fn: (p: Profile) => Profile) => {
    change((s) => ({ ...s, profiles: s.profiles.map((p) => (p.id === s.current ? fn(p) : p)) }));
  }, []);
  return { save, change, update, stored };
}

const parseRoute = () => location.hash.replace(/^#\/?/, '').split('/').filter(Boolean);
const address = (path: string) => '#/' + path;

/** Obrazovka podle adresy za křížkem, aby fungovalo tlačítko zpět. */
export function useRoute(): [string[], (path: string, replace?: boolean) => void] {
  const [route, setRoute] = useState(parseRoute);
  useEffect(() => {
    const on = () => setRoute(parseRoute());
    addEventListener('hashchange', on);
    addEventListener('popstate', on);
    return () => { removeEventListener('hashchange', on); removeEventListener('popstate', on); };
  }, []);
  const go = useCallback((path: string, replace = false) => {
    const from = (history.state as { from?: string } | null)?.from;
    // návrat tam, odkud dítě přišlo, je krok zpět, ne další záznam v historii
    if (from === address(path)) { history.back(); return; }
    if (replace) history.replaceState(history.state, '', address(path));
    else history.pushState({ from: address(parseRoute().join('/') || 'mesto') }, '', address(path));
    setRoute(parseRoute());
  }, []);
  return [route, go];
}
