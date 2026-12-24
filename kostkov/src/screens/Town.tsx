import { CHAPTERS, nextLesson } from '../content/chapters';
import { goalOf } from '../content/guides';
import type { Profile } from '../model/profile';
import { Figure, type FigureId } from '../town/Figure';
import { Island, type Plot, SingleBuilding } from '../town/Island';
import { isApple, isInstalled } from '../offline';
import { Icon } from './icons';

export function plots(p: Profile, chapter: number): Plot[] {
  return CHAPTERS[chapter - 1].lessons.map((l) => ({
    id: l.id,
    built: (p.lessons[l.id] ?? 0) > 0,
    green: (p.lessons[l.id] ?? 0) > 0 && (p.skills[l.skill]?.mastered ?? null) !== null,
  }));
}

/** Safari na iPadu a iPhonu nabídku instalace samo neukáže a data webu, který není na ploše, po čase maže. */
const needsHomeScreen = () => isApple() && !isInstalled();

/** doplní ho sestavení, viz vite.config.ts */
declare const __VERSION__: string;

interface TownProps { profile: Profile; go: (path: string) => void; install: (() => void) | null; stored: boolean }

/** Město: osm čtvrtí, všechny otevřené. Zvýrazněná je jen doporučená. */
export function Town({ profile, go, install, stored }: TownProps) {
  const next = nextLesson(profile.lessons, profile.recent);
  return (
    <main class="page town">
      <header class="top">
        <button type="button" class="who" onClick={() => go('stavitele')} aria-label={'Stavitel ' + profile.name + ', změnit'}>
          <Figure id={profile.figure as FigureId} size={56} /><span>{profile.name}</span>
        </button>
        <h1>Kostkov</h1>
        <small class="version">verze {__VERSION__}</small>
        <nav>
          {install && <button type="button" class="tool install" onClick={install}>Přidat na plochu</button>}
          <button type="button" class="tool to-shop" onClick={() => go('obchod')}><Icon id="bag" />Obchod</button>
          <button type="button" class="tool to-games" onClick={() => go('hry')}><Icon id="dice" />Hry</button>
          <button type="button" class="tool" onClick={() => go('album')}><Icon id="book" />Album</button>
          <button type="button" class="round" onClick={() => go('rodic')} aria-label="Pro rodiče"><Icon id="parent" /></button>
        </nav>
      </header>
      {!stored && <p class="warn">Pro rodiče: postup se tu neukládá. Zkontrolujte, jestli nemáte otevřené anonymní okno.</p>}
      {needsHomeScreen() && <p class="warn">Pro rodiče: než začnete hrát, přidejte hru na plochu (Sdílet, pak Přidat na plochu) a spouštějte ji odtamtud. Safari může postup po týdnu bez hraní smazat a na plochu ho přenese jen účet nebo záloha.</p>}
      <div class="districts">
        {CHAPTERS.map((c) => {
          const here = next?.id.split('.')[0] === String(c.id);
          return (
            <button type="button" key={c.id} class={here ? 'district here' : 'district'} onClick={() => go('kapitola/' + c.id)}>
              <Island plots={plots(profile, c.id)} highlight={here ? next?.id : undefined} title={c.title} />
              <span><b>{c.id}</b>{c.title}</span>
            </button>
          );
        })}
      </div>
    </main>
  );
}

/** Kapitola: každou lekci jde spustit hned. */
export function ChapterScreen({ id, profile, go }: { id: number; profile: Profile; go: (path: string) => void }) {
  const chapter = CHAPTERS[id - 1];
  const next = nextLesson(profile.lessons, profile.recent);
  const ps = plots(profile, id);
  return (
    <main class="page chapter">
      <header class="top">
        <button type="button" class="round" onClick={() => go('mesto')} aria-label="Zpátky do města"><Icon id="back" /></button>
        <h1>{chapter.title}</h1>
      </header>
      <p class="idea">{chapter.idea}</p>
      <div class="lessons">
        {chapter.lessons.map((l, i) => (
          <button type="button" key={l.id} data-lesson={l.id} class={'plot' + (ps[i].built ? ' built' : '') + (next?.id === l.id ? ' here' : '')} onClick={() => go('lekce/' + l.id)}>
            <SingleBuilding id={l.id} green={ps[i].green} />
            <span>{l.title}</span>
            <small>{goalOf(l.id)}</small>
            {next?.id === l.id && <em>Tady pokračuj</em>}
            <i class="play" aria-hidden="true"><Icon id="play" size={24} /></i>
          </button>
        ))}
      </div>
    </main>
  );
}
