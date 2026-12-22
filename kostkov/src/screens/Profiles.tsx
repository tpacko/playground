import { useState } from 'preact/hooks';
import { MAX_PROFILES, newProfile, type Profile, type Save } from '../model/profile';
import { Figure, FIGURES, FIGURE_NAMES, type FigureId } from '../town/Figure';
import { Icon } from './icons';

interface Props { save: Save; onPick: (id: string) => void; onCreate: (p: Profile) => void }

export function Profiles({ save, onPick, onCreate }: Props) {
  const [adding, setAdding] = useState(save.profiles.length === 0);
  const [name, setName] = useState('');
  const [figure, setFigure] = useState<FigureId>('liska');

  if (adding) {
    const create = (e: Event) => {
      e.preventDefault();
      onCreate(newProfile(Date.now().toString(36) + Math.random().toString(36).slice(2, 6), name.trim() || FIGURE_NAMES[figure], figure));
    };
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
          <label class="name">Přezdívka
            <input value={name} maxLength={20} autoComplete="off" placeholder={FIGURE_NAMES[figure]} onInput={(e) => setName(e.currentTarget.value)} />
          </label>
          <div class="row">
            {save.profiles.length > 0 && <button type="button" class="big" onClick={() => setAdding(false)}>Zpátky</button>}
            <button type="submit" class="big go">Do města<Icon id="next" /></button>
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
          <button type="button" class="figure new" onClick={() => setAdding(true)}><b aria-hidden="true">+</b><span>Nový stavitel</span></button>
        )}
      </div>
    </main>
  );
}
