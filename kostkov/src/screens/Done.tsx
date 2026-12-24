import { DISCOVERIES } from '../content/album';
import { chapterOf, lessonById, nextLesson } from '../content/chapters';
import { GUIDES } from '../content/guides';
import { HOME_CARDS } from '../content/texts';
import type { Profile } from '../model/profile';
import { SingleBuilding } from '../town/Island';
import { Icon } from './icons';

interface Props { id: string; found: string[]; profile: Profile; today: number; rest: boolean; go: (path: string, replace?: boolean) => void }

/** Po lekci: nová stavba, případné objevy a po dvou lekcích nabídka odpočinku. */
export function Done({ id, found, profile, today, rest, go }: Props) {
  const lesson = lessonById(id)!;
  const chapter = chapterOf(id);
  const next = nextLesson(profile.lessons, profile.recent);
  const again = (profile.lessons[id] ?? 0) > 1;
  const green = (profile.skills[lesson.skill]?.mastered ?? null) !== null;
  // schovat kostky je jen nabídka, a to nejdřív další den, když je dovednost už známá
  const known = (profile.skills[lesson.skill]?.first ?? today) < today;
  const cards = HOME_CARDS[chapter.id];
  const card = cards[profile.homeCard % cards.length];
  return (
    <main class="page done">
      <div class="new-building"><SingleBuilding id={id} green={green} drop /></div>
      <div class="done-text">
        <h1>{again ? (green ? 'Stavba se zelená!' : 'Hotovo!') : 'Nová stavba stojí!'}</h1>
        <p class="learned"><b>Teď víš:</b> {GUIDES[id].learned}</p>
        {found.map((f) => {
          const d = DISCOVERIES.find((x) => x.id === f);
          return d && <p key={f} class="found"><Icon id="book" /><span><b>{d.title}</b>{d.text}</span></p>;
        })}
        {rest && <div class="home-card"><h2>Zkus doma: {card.title}</h2><p>{card.text}</p></div>}
        {known && <button type="button" class="big dare" onClick={() => go('lekce/' + id + '/bez-kostek', true)}><Icon id="peek" />Zkusit to bez kostek</button>}
        <div class="row">
          <button type="button" class={rest ? 'big go' : 'big'} onClick={() => go('mesto', true)}><Icon id="home" />{rest ? 'Pro dnešek stačí' : 'Do města'}</button>
          {next && <button type="button" class={rest ? 'big' : 'big go'} onClick={() => go('lekce/' + next.id, true)}>{next.title}<Icon id="next" /></button>}
        </div>
      </div>
    </main>
  );
}
