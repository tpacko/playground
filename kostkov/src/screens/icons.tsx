import type { IconId } from '../content/texts';

const S = { fill: 'none', stroke: 'currentColor', 'stroke-width': 3, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' } as const;

const PATHS = {
  back: 'M19 6 L9 16 L19 26',
  sound: 'M5 12 h5 l7 -6 v20 l-7 -6 H5 Z M22 11 c3 3 3 7 0 10',
  again: 'M25 16 a9 9 0 1 1 -3 -6.7 M22 4 v6 h-6',
  peek: 'M3 16 c5 -9 21 -9 26 0 c-5 9 -21 9 -26 0 Z M16 12 a4 4 0 1 0 0.01 0',
  check: 'M6 17 L13 24 L26 9',
  del: 'M11 7 H27 V25 H11 L3 16 Z M15 12 l8 8 M23 12 l-8 8',
  next: 'M12 6 L22 16 L12 26',
  book: 'M6 6 H14 C15.500 6 16 7 16 8 V27 C16 25.500 15 25 13.500 25 H6 Z M26 6 H18 C16.500 6 16 7 16 8 V27 C16 25.500 17 25 18.500 25 H26 Z',
  parent: 'M12 6 a4.500 4.500 0 1 0 0.01 0 M4 27 v-3 a8 8 0 0 1 14 -5 M23 14 a3 3 0 1 0 0.01 0 M18 27 a5 5 0 0 1 10 0',
  play: 'M11 7 L25 16 L11 25 Z',
  help: 'M11 12 a5 5 0 1 1 7.500 4.300 c-2 1.200 -2.500 2 -2.500 4.200 M16 26 v0.010',
  dice: 'M7 5 H25 Q27 5 27 7 V25 Q27 27 25 27 H7 Q5 27 5 25 V7 Q5 5 7 5 Z M11 11 v0.010 M21 11 v0.010 M16 16 v0.010 M11 21 v0.010 M21 21 v0.010',
  bag: 'M7 11 H25 L27 27 H5 Z M11 14 V9 a5 5 0 0 1 10 0 V14',
  home: 'M5 16 L16 6 L27 16 M8 14 V26 H24 V14',
} as const;

export const Icon = ({ id, size = 32 }: { id: keyof typeof PATHS; size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true"><path d={PATHS[id]} {...S} /></svg>
);

/** Malé obrázky k příběhům. Stojí mimo pracovní plochu, aby nerušily. */
export function StoryIcon({ id }: { id: IconId }) {
  return (
    <svg class="story-icon" viewBox="0 0 64 64" aria-hidden="true">
      {id === 'bus' && <g><rect x={6} y={16} width={52} height={30} rx={7} fill="#e0567a" /><rect x={12} y={22} width={11} height={11} rx={2} fill="#fff" /><rect x={27} y={22} width={11} height={11} rx={2} fill="#fff" /><rect x={42} y={22} width={11} height={11} rx={2} fill="#fff" /><circle cx={19} cy={47} r={6} fill="#17264d" /><circle cx={45} cy={47} r={6} fill="#17264d" /></g>}
      {id === 'apple' && <g><path d="M32 20 C20 12 8 20 11 36 C13 48 22 58 32 53 C42 58 51 48 53 36 C56 20 44 12 32 20 Z" fill="#d8433b" /><path d="M32 20 C31 14 33 9 37 6" stroke="#6b4226" stroke-width={4} fill="none" stroke-linecap="round" /><path d="M36 14 C42 7 50 9 51 11 C47 18 40 18 36 14 Z" fill="#55a052" /></g>}
      {id === 'egg' && <g><path d="M8 34 H56 L52 52 H12 Z" fill="#8b9bb4" /><ellipse cx={19} cy={30} rx={8} ry={11} fill="#fbe6cf" /><ellipse cx={45} cy={30} rx={8} ry={11} fill="#fbe6cf" /><ellipse cx={32} cy={30} rx={8} ry={11} fill="#f3d2ad" /><path d="M8 34 H56 L54.500 41 H9.500 Z" fill="#7485a0" /></g>}
      {id === 'bird' && <g><path d="M8 36 C10 20 30 14 42 24 L56 28 L44 34 C42 48 20 52 8 36 Z" fill="#2b59c3" /><path d="M18 34 C22 28 32 28 36 34 C32 42 22 42 18 34 Z" fill="#6f95ea" /><circle cx={42} cy={27} r={2.5} fill="#fff" /><path d="M24 47 v9 M30 47 v9" stroke="#cc8500" stroke-width={3} stroke-linecap="round" /></g>}
      {id === 'stairs' && <path d="M6 56 V46 H19 V36 H32 V26 H45 V16 H58 V56 Z" fill="#0f8b9a" />}
      {id === 'coin' && <g><circle cx={32} cy={32} r={24} fill="#cc8500" /><circle cx={32} cy={30} r={22} fill="#ffb000" /><text x={32} y={38} text-anchor="middle" font-size={20} font-weight={700} font-family="var(--font-num)" fill="#7a4f00">Kč</text></g>}
      {id === 'sock' && <path d="M22 6 H42 V32 L52 42 C58 49 50 58 42 56 L26 46 C22 43 22 40 22 36 Z M22 14 H42" fill="#e0567a" stroke="#fff" stroke-width={3} />}
      {id === 'choco' && <g><rect x={10} y={8} width={44} height={48} rx={5} fill="#6b3f22" />{[0, 1, 2].flatMap((i) => [0, 1, 2].map((j) => <rect key={i + '-' + j} x={14 + j * 12.6} y={12 + i * 14} width={10.500} height={11.500} rx={2} fill="#8a5833" />))}</g>}
      {id === 'cookie' && <g><circle cx={32} cy={32} r={24} fill="#d99a52" /><circle cx={24} cy={24} r={4} fill="#5a3418" /><circle cx={40} cy={27} r={4} fill="#5a3418" /><circle cx={28} cy={41} r={4} fill="#5a3418" /><circle cx={43} cy={42} r={3} fill="#5a3418" /></g>}
      {id === 'snail' && <g><path d="M6 50 H48 C58 50 58 40 56 28 L50 30 C50 40 46 42 40 42 H16 Z" fill="#7cc576" /><circle cx={27} cy={32} r={17} fill="#cc8500" /><path d="M27 32 a5 5 0 0 1 10 0 a10 10 0 0 1 -20 0 a14 14 0 0 1 14 -13" stroke="#ffd373" stroke-width={3.500} fill="none" stroke-linecap="round" /><circle cx={55} cy={24} r={3} fill="#17264d" /></g>}
      {id === 'book' && <g><rect x={8} y={12} width={12} height={42} rx={2} fill="#2b59c3" /><rect x={22} y={18} width={12} height={36} rx={2} fill="#ffb000" /><rect x={36} y={10} width={12} height={44} rx={2} fill="#0f8b9a" /><path d="M4 56 H60" stroke="#17264d" stroke-width={4} stroke-linecap="round" /></g>}
      {id === 'pencil' && <g>{['#2b59c3', '#ffb000', '#e0567a', '#55a052'].map((c, i) => <g key={c}><rect x={9 + i * 12} y={24} width={10} height={34} fill={c} /><path d={'M' + (9 + i * 12) + ' 24 l5 -14 l5 14 Z'} fill="#f3d2ad" /><path d={'M' + (12.200 + i * 12) + ' 15 l1.800 -5 l1.800 5 Z'} fill={c} /></g>)}</g>}
    </svg>
  );
}
