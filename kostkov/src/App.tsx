import { useEffect, useRef, useState } from 'preact/hooks';
import { useAccounts } from './account';
import { setSound } from './audio/sound';
import { CHAPTERS, lessonById } from './content/chapters';
import { dayOf } from './model/profile';
import { Album } from './screens/Album';
import { gameById } from './games/games';
import { Done } from './screens/Done';
import { GameScreen, GamesMenu } from './screens/Games';
import { LessonScreen } from './screens/Lesson';
import { Parent } from './screens/Parent';
import { Profiles } from './screens/Profiles';
import { ChapterScreen, Town } from './screens/Town';
import { useRoute, useSave } from './store';
import { ShopScreen } from './world/Shop';

interface InstallEvent extends Event { prompt: () => Promise<void> }

const REST_EVERY = 2;

export function App() {
  const { save, change, update, stored } = useSave();
  const accounts = useAccounts(save, change);
  const [route, go] = useRoute();
  const [found, setFound] = useState<string[]>([]);
  const [install, setInstall] = useState<InstallEvent | null>(null);
  const played = useRef(0);
  const profile = save.profiles.find((p) => p.id === save.current) ?? null;

  useEffect(() => {
    const on = (e: Event) => { e.preventDefault(); setInstall(e as InstallEvent); };
    addEventListener('beforeinstallprompt', on);
    return () => removeEventListener('beforeinstallprompt', on);
  }, []);
  useEffect(() => { setSound(profile?.sound ?? true); }, [profile?.sound]);
  useEffect(() => { scrollTo(0, 0); }, [route.join('/')]);

  const add = install ? () => { void install.prompt(); setInstall(null); } : null;
  const [name, id, how] = route;
  if (!profile || name === 'stavitele') {
    return (
      <Profiles save={save} accounts={accounts}
        onPick={(pid) => { played.current = 0; change((s) => ({ ...s, current: pid })); go('mesto'); }}
        onCreate={(p) => { played.current = 0; change((s) => ({ ...s, profiles: [...s.profiles, p], current: p.id })); go('mesto'); }} />
    );
  }
  const lesson = id ? lessonById(id) : undefined;
  if (name === 'lekce' && lesson) {
    const hidden = how === 'bez-kostek';
    return (
      <LessonScreen key={profile.id + lesson.id + hidden} lesson={lesson} hidden={hidden} profile={profile} today={dayOf(new Date())} update={update}
        onLeave={() => go('kapitola/' + lesson.id.split('.')[0], true)}
        onHelper={(h) => go('lekce/' + h, true)}
        onDone={(f) => {
          played.current++;
          setFound(f);
          if (played.current % REST_EVERY === 0) update((p) => ({ ...p, homeCard: p.homeCard + 1 }));
          go('hotovo/' + lesson.id, true);
        }} />
    );
  }
  if (name === 'hotovo' && lesson) return <Done id={lesson.id} found={found} profile={profile} today={dayOf(new Date())} rest={played.current > 0 && played.current % REST_EVERY === 0} go={go} />;
  if (name === 'kapitola' && CHAPTERS[Number(id) - 1]) return <ChapterScreen id={Number(id)} profile={profile} go={go} />;
  if (name === 'obchod') return <ShopScreen key={profile.id} profile={profile} update={update} go={go} />;
  if (name === 'hry') return <GamesMenu profile={profile} go={go} />;
  const game = name === 'hra' ? gameById(id) : undefined;
  if (game) return <GameScreen key={profile.id + game.id} game={game} profile={profile} update={update} go={go} />;
  if (name === 'album') return <Album profile={profile} open={id} go={go} />;
  if (name === 'rodic') return <Parent key={profile.id} save={save} profile={profile} accounts={accounts} change={change} update={update} go={go} install={add} />;
  return <Town profile={profile} go={go} stored={stored} install={add} />;
}
