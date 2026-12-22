import type { ComponentChildren, JSX } from 'preact';
import { FigureBody, type FigureId } from '../town/Figure';

const INK = 'var(--ink)';

/** Zaoblený dílek s tmavší spodní hranou, stejný jazyk jako figurky. */
export const Block = ({ x, y, w, h, r, fill, side, edge = 5 }: { x: number; y: number; w: number; h: number; r: number; fill: string; side?: string; edge?: number }) => (
  <>
    {side && <rect x={x} y={y + edge} width={w} height={h} rx={r} fill={side} />}
    <rect x={x} y={y} width={w} height={h} rx={r} fill={fill} />
  </>
);

export const At = ({ x, y, s = 1, r = 0, children }: { x: number; y: number; s?: number; r?: number; children?: ComponentChildren }) => (
  <g transform={'translate(' + x + ' ' + y + ') rotate(' + r + ') scale(' + s + ')'}>{children}</g>
);

/** Hlava figurky, která stojí na zemi: počátek je dole uprostřed. */
export const Hero = ({ id, size = 80 }: { id: FigureId; size?: number }) => (
  <g transform={'translate(' + -size / 2 + ' ' + -size * 0.93 + ') scale(' + size / 100 + ')'}><FigureBody id={id} /></g>
);

/** Ohňostroj z kostek, když to vyjde přesně. */
export const Burst = ({ x, y }: { x: number; y: number }) => (
  <At x={x} y={y}>
    {Array.from({ length: 12 }, (_, i) => {
      const a = (i / 12) * Math.PI * 2;
      const far = i % 2 ? 130 : 95;
      return (
        <g key={i} class="burst" style={{ '--bx': Math.round(Math.cos(a) * far) + 'px', '--by': Math.round(Math.sin(a) * far) + 'px' }}>
          <Block x={-9} y={-9} w={18} h={18} r={4} fill={i % 2 ? 'var(--b)' : 'var(--a-light)'} side={i % 2 ? 'var(--b-dark)' : 'var(--a)'} edge={3} />
        </g>
      );
    })}
  </At>
);

export const Tag = ({ x, y, text, tone = '#fff', size = 30 }: { x: number; y: number; text: string; tone?: string; size?: number }) => {
  const w = Math.max(size * 1.7, text.length * size * 0.62 + size * 0.7);
  return (
    <g transform={'translate(' + x + ' ' + y + ')'}>
      <rect x={-w / 2} y={-size * 0.72} width={w} height={size * 1.44} rx={size * 0.36} fill={tone} stroke={INK} stroke-width={3} />
      <text class="num" y={size * 0.36} text-anchor="middle" font-size={size} fill={INK}>{text}</text>
    </g>
  );
};

/* ---------- Raketa ---------- */

export const HULL = 'M-40 0V-96Q-40 -164 0 -200Q40 -164 40 -96V0Z';

export function Rocket({ rider, flame }: { rider?: FigureId; flame?: boolean }): JSX.Element {
  return (
    <g>
      {flame && <g class="flame"><path d="M-20 6Q-26 44 0 78Q26 44 20 6Z" fill="#ff8a2b" /><path d="M-10 6Q-13 28 0 48Q13 28 10 6Z" fill="#ffe27a" /></g>}
      <path d="M-38 -66L-72 -18V14L-38 -4Z" fill="var(--rose)" /><path d="M38 -66L72 -18V14L38 -4Z" fill="#b83c5c" />
      <path d={HULL} fill="#fff" />
      <path d="M12 -188Q40 -158 40 -96V0H18V-96Q18 -150 -2 -198Z" fill="#d5deec" />
      <path d="M-30 -146Q-18 -182 0 -200Q18 -182 30 -146Z" fill="var(--rose)" />
      {[-40, -20, 0, 20].map((x, i) => <rect key={x} x={x} y={-34} width={20} height={20} fill={i % 2 ? 'var(--b)' : 'var(--a)'} />)}
      <rect x={-26} y={0} width={52} height={10} rx={4} fill="#6b7a96" />
      <circle cy={-92} r={31} fill="var(--ink)" /><circle cy={-92} r={25} fill="#a9e2f2" />
      {rider && <g class="rider"><g transform="translate(-22 -116) scale(.44)"><FigureBody id={rider} /></g></g>}
      <path d="M-18 -101A21 21 0 0 1 -5 -112" fill="none" stroke="#fff" stroke-width={4} stroke-linecap="round" />
    </g>
  );
}

export interface PlanetKind { name: string; on: string; body: () => JSX.Element }
const Ball = ({ fill, side }: { fill: string; side: string }) => <><circle r={62} fill={side} /><path d="M-62 0A62 62 0 1 1 30 54A74 74 0 0 0 -62 0Z" fill={fill} /><circle cx={-6} cy={-6} r={55} fill={fill} /></>;
export const PLANETS: PlanetKind[] = [
  { name: 'Sýrová planeta', on: 'na Sýrové planetě', body: () => <g><Ball fill="#ffd34f" side="#d99a12" />{[[-24, -20, 13], [16, -30, 8], [20, 14, 15], [-20, 24, 9], [-44, 4, 6]].map(([x, y, r]) => <circle key={x} cx={x} cy={y} r={r} fill="#e0a51c" />)}</g> },
  { name: 'Jahodová planeta', on: 'na Jahodové planetě', body: () => <g><Ball fill="#ef4e5e" side="#b32a3c" />{[[-28, -10], [-4, 4], [22, -14], [-18, 28], [12, 32], [34, 14], [-44, 14]].map(([x, y]) => <ellipse key={x} cx={x} cy={y} rx={3.500} ry={5.500} fill="#ffe08a" />)}<path d="M-40 -46Q-20 -34 -12 -52Q0 -30 14 -52Q24 -34 42 -44Q20 -72 0 -66Q-22 -72 -40 -46Z" fill="#4fa758" /></g> },
  { name: 'Planeta ponožek', on: 'na planetě ponožek', body: () => <g><Ball fill="#7fc8e8" side="#3f8fb8" />{[[-30, -26, -20, '#e0567a'], [12, -34, 14, '#ffb000'], [-14, 12, 30, '#fff'], [26, 10, -12, '#2b59c3']].map(([x, y, r, c]) => <path key={String(x)} d="M-8 -14H8V4L16 10Q18 20 8 20L-6 14Q-8 12 -8 8Z" fill={String(c)} transform={'translate(' + x + ' ' + y + ') rotate(' + r + ')'} />)}</g> },
  { name: 'Zmrzlinová planeta', on: 'na Zmrzlinové planetě', body: () => <g><Ball fill="#fbe3c4" side="#d9a26b" /><path d="M-60 -10Q-48 8 -38 -6Q-26 18 -12 -2Q0 22 14 -2Q26 16 38 -8Q48 6 60 -12Q50 -62 0 -62Q-50 -62 -60 -10Z" fill="#f59ab5" />{[[-30, -34, '#2b59c3'], [-4, -46, '#ffb000'], [24, -32, '#4fa758'], [4, -22, '#fff']].map(([x, y, c]) => <rect key={String(x)} x={Number(x)} y={Number(y)} width={13} height={5} rx={2.500} fill={String(c)} />)}<circle cy={-66} r={10} fill="#d8433b" /></g> },
  { name: 'Kostková planeta', on: 'na Kostkové planetě', body: () => <g><Ball fill="#6f95ea" side="#1f4299" />{[[-34, -30, 'a'], [-8, -30, 'b'], [18, -30, 'a'], [-46, -4, 'b'], [-20, -4, 'a'], [6, -4, 'b'], [-34, 22, 'a'], [-8, 22, 'b']].map(([x, y, c]) => <Block key={x + '-' + y} x={Number(x)} y={Number(y)} w={23} h={21} r={5} fill={'var(--' + c + ')'} side={'var(--' + c + '-dark)'} edge={3} />)}</g> },
  { name: 'Bublinová planeta', on: 'na Bublinové planetě', body: () => <g><Ball fill="#8be0c9" side="#2f9f86" />{[[-26, -22, 17], [14, -30, 11], [20, 12, 19], [-18, 24, 12], [-46, 6, 7]].map(([x, y, r]) => <g key={x}><circle cx={x} cy={y} r={r} fill="#d3f7ec" /><circle cx={x - r * 0.3} cy={y - r * 0.3} r={r * 0.25} fill="#fff" /></g>)}</g> },
];

/* ---------- Drak ---------- */

const SKIN = '#4fb062';
const SKIN_DARK = '#2f7f46';
const Spike = ({ x, y, r }: { x: number; y: number; r: number }) => <path d="M-15 0L0 -26L15 0Z" fill="var(--b)" stroke="var(--b)" stroke-width={6} stroke-linejoin="round" transform={'translate(' + x + ' ' + y + ') rotate(' + r + ')'} />;

/** Drak kouká doleva, počátek je mezi tlapami. Výraz a pohyb řídí třídy v games.css. */
export function Dragon({ mood = '' }: { mood?: string }): JSX.Element {
  return (
    <g class={'dragon ' + mood}>
      <g class="tail"><path d="M50 -46Q150 -34 176 -96Q160 -112 164 -132Q200 -140 214 -164Q236 -128 216 -104Q204 -18 96 2H40Z" fill={SKIN_DARK} /></g>
      <g class="wing"><path d="M44 -178Q74 -262 164 -276Q148 -246 164 -222Q134 -218 134 -190Q106 -192 92 -156Z" fill="#f0903c" stroke="#f0903c" stroke-width={8} stroke-linejoin="round" /><path d="M58 -180Q92 -232 150 -262M72 -172Q108 -206 150 -220" stroke="#b9601a" stroke-width={5} fill="none" stroke-linecap="round" /></g>
      <Spike x={66} y={-196} r={34} /><Spike x={88} y={-154} r={66} /><Spike x={94} y={-104} r={84} />
      <g class="body">
        <Block x={-88} y={-206} w={178} h={206} r={78} fill={SKIN} side={SKIN_DARK} />
        <rect x={-86} y={-138} width={122} height={130} rx={56} fill="#dcf3ae" />
        <path d="M-72 -96H20M-80 -66H28M-72 -36H20" stroke="#a9cf78" stroke-width={6} stroke-linecap="round" />
      </g>
      <Block x={-88} y={-22} w={70} h={28} r={14} fill={SKIN} side={SKIN_DARK} /><Block x={12} y={-22} w={70} h={28} r={14} fill={SKIN} side={SKIN_DARK} />
      <g class="arm"><Block x={-78} y={-128} w={26} h={52} r={13} fill={SKIN} side={SKIN_DARK} /></g>
      <g class="head">
        <path d="M-20 -286L4 -338L20 -274Z" fill="#e2a647" stroke="#e2a647" stroke-width={7} stroke-linejoin="round" />
        <Block x={-126} y={-300} w={148} h={104} r={46} fill={SKIN} side={SKIN_DARK} />
        <g class="jaw-open"><path d="M-160 -222Q-160 -168 -104 -168Q-46 -168 -40 -222Z" fill="#7a1f33" /><path d="M-140 -186Q-104 -206 -66 -186Q-80 -168 -104 -168Q-128 -168 -140 -186Z" fill="#f58aa0" /></g>
        <Block x={-168} y={-268} w={136} h={58} r={28} fill="#66c378" side={SKIN_DARK} />
        <circle cx={-146} cy={-250} r={5} fill={SKIN_DARK} /><circle cx={-126} cy={-252} r={5} fill={SKIN_DARK} />
        <path class="smile" d="M-150 -226Q-100 -208 -48 -230" stroke={SKIN_DARK} stroke-width={5} fill="none" stroke-linecap="round" />
        <path class="frown" d="M-140 -218Q-100 -236 -62 -218" stroke={SKIN_DARK} stroke-width={5} fill="none" stroke-linecap="round" />
        <g class="eyes-open">{[-88, -36].map((x) => <g key={x}><circle cx={x} cy={-296} r={23} fill={SKIN} /><circle cx={x} cy={-296} r={17} fill="#fff" /><circle cx={x - 5} cy={-293} r={9} fill={INK} /><circle cx={x - 8} cy={-297} r={3} fill="#fff" /></g>)}</g>
        <g class="eyes-happy">{[-88, -36].map((x) => <g key={x}><circle cx={x} cy={-296} r={23} fill={SKIN} /><path d={'M' + (x - 14) + ' -290Q' + x + ' -312 ' + (x + 14) + ' -290'} stroke={INK} stroke-width={6} fill="none" stroke-linecap="round" /></g>)}</g>
        <g class="eyes-dizzy">{[-88, -36].map((x) => <g key={x}><circle cx={x} cy={-296} r={23} fill="#fff" /><path d={'M' + (x - 9) + ' -305L' + (x + 9) + ' -287M' + (x + 9) + ' -305L' + (x - 9) + ' -287'} stroke={INK} stroke-width={6} stroke-linecap="round" /></g>)}</g>
      </g>
    </g>
  );
}

/** Jídlo na pikniku, kreslí se kolem středu 64 × 64. */
export const FOODS: (() => JSX.Element)[] = [
  () => <g><path d="M0 -14C-12 -22 -26 -14 -23 4C-21 18 -10 28 0 23C10 28 21 18 23 4C26 -14 12 -22 0 -14Z" fill="#d8433b" /><path d="M0 -14C-1 -20 1 -26 5 -29" stroke="#6b4226" stroke-width={4} fill="none" stroke-linecap="round" /><path d="M5 -20C11 -28 19 -26 20 -24C16 -17 9 -16 5 -20Z" fill="#55a052" /></g>,
  () => <g><path d="M-30 14L24 -20Q32 -8 30 14Z" fill="#ffd34f" /><rect x={-30} y={14} width={60} height={13} rx={3} fill="#e0a51c" /><circle cx={12} cy={-2} r={6} fill="#e0a51c" /><circle cx={-6} cy={8} r={4} fill="#e0a51c" /></g>,
  () => <g><path d="M-28 -18Q0 -32 28 -18L2 30Z" fill="#ffcf5c" /><path d="M-28 -18Q0 -32 28 -18L25 -11Q0 -24 -25 -11Z" fill="#c97a35" /><circle cx={-8} cy={-6} r={6} fill="#d8433b" /><circle cx={10} cy={-4} r={6} fill="#d8433b" /><circle cx={1} cy={12} r={5} fill="#d8433b" /></g>,
  () => <g><rect x={-27} y={-6} width={54} height={32} rx={6} fill="#8a5130" /><path d="M-27 -2Q-27 -18 -12 -18H12Q27 -18 27 -2Q18 10 10 0Q0 12 -9 0Q-18 10 -27 -2Z" fill="#f9b9cb" /><rect x={-2.500} y={-30} width={5} height={13} fill="var(--a)" /><path d="M0 -40Q6 -32 0 -29Q-6 -32 0 -40Z" fill="#ff8a2b" /></g>,
  () => <g><path d="M-14 -2L0 32L14 -2Z" fill="#d9a05b" /><path d="M-9 8L6 18M9 8L-6 18" stroke="#a8702f" stroke-width={2.500} /><circle cx={-9} cy={-8} r={12} fill="#f59ab5" /><circle cx={9} cy={-8} r={12} fill="#fff3d6" /><circle cy={-19} r={12} fill="#8a5130" /></g>,
  () => <g><path d="M-26 0Q-8 -24 16 -4L30 -16Q26 0 30 16L16 4Q-8 24 -26 0Z" fill="#4d9ec4" /><path d="M-26 0Q-8 24 16 4Q-4 8 -26 0Z" fill="#a9d6ee" /><circle cx={-14} cy={-4} r={3.500} fill={INK} /></g>,
  () => <g><path d="M-26 -4Q-26 -24 0 -24Q26 -24 26 -4Z" fill="#dba058" /><rect x={-28} y={-4} width={56} height={7} rx={3} fill="#6bb04f" /><rect x={-26} y={3} width={52} height={9} rx={3} fill="#7a4326" /><path d="M-26 12H26Q26 26 14 26H-14Q-26 26 -26 12Z" fill="#dba058" />{[-12, 0, 12].map((x) => <circle key={x} cx={x} cy={-14} r={2} fill="#fff3cf" />)}</g>,
  () => <g><path d="M-22 -16Q-28 18 0 26Q28 18 22 -16Q0 -26 -22 -16Z" fill="#ff8f33" /><path d="M-8 -20V22M8 -20V22" stroke="#d96c12" stroke-width={3} /><path d="M0 -20V-31" stroke="#4fa758" stroke-width={6} stroke-linecap="round" /></g>,
];

/* ---------- Princezna ---------- */

export function Princess(): JSX.Element {
  return (
    <g>
      <Block x={12} y={24} w={76} h={70} r={32} fill="#8a4b22" side="#5f3214" />
      <rect x={22} y={34} width={56} height={54} rx={26} fill="#f7d0ae" />
      <path d="M20 54Q22 26 50 26Q78 26 80 54Q66 50 58 38Q46 52 20 54Z" fill="#8a4b22" />
      <path d="M30 27L27 5L40 16L50 1L60 16L73 5L70 27Q50 20 30 27Z" fill="var(--b)" stroke="var(--b)" stroke-width={4} stroke-linejoin="round" />
      {[37, 63].map((x) => <g key={x}><circle cx={x} cy={62} r={4.500} fill={INK} /><circle cx={x + 1.500} cy={60.500} r={1.500} fill="#fff" /></g>)}
      {[30, 70].map((x) => <ellipse key={x} cx={x} cy={72} rx={6} ry={4} fill="#f39bb0" />)}
      <path d="M42 74Q50 82 58 74" stroke={INK} stroke-width={3} fill="none" stroke-linecap="round" />
    </g>
  );
}

/** Věž: počátek je v patě uprostřed. */
export function Tower({ h, open, tenant }: { h: number; open?: boolean; tenant?: boolean }): JSX.Element {
  return (
    <g>
      <rect x={-66} y={-h} width={132} height={h} fill="#aab8cc" /><rect x={34} y={-h} width={32} height={h} fill="#8d9db6" />
      {Array.from({ length: Math.floor(h / 34) }, (_, i) => <path key={i} d={'M-66 ' + -(i * 34 + 24) + 'H34M' + (i % 2 ? -34 : -8) + ' ' + -(i * 34 + 24) + 'v-34'} stroke="#8d9db6" stroke-width={3} />)}
      {[-78, -36, 6, 48].map((x) => <rect key={x} x={x} y={-h - 40} width={30} height={24} fill="#aab8cc" />)}
      <rect x={-78} y={-h - 20} width={156} height={24} fill="#97a6bd" />
      <path d="M-28 0V-52A28 28 0 0 1 28 -52V0Z" fill={open ? '#3a2616' : '#7a4a2b'} />
      {!open && <path d="M-10 0V-76M10 0V-76" stroke="#5d3618" stroke-width={3} />}
      {tenant && <g><path d={'M-32 ' + (-h + 92) + 'V' + (-h + 46) + 'A32 32 0 0 1 32 ' + (-h + 46) + 'V' + (-h + 92) + 'Z'} fill="#2d3a5c" /><g class="tenant"><g transform={'translate(-31 ' + (-h + 28) + ') scale(.62)'}><Princess /></g></g><rect x={-38} y={-h + 90} width={76} height={11} rx={4} fill="#8d9db6" /></g>}
    </g>
  );
}

export const Duck = () => (
  <g><ellipse cx={0} cy={-10} rx={20} ry={12} fill="#ffd34f" /><circle cx={-12} cy={-25} r={11} fill="#ffd34f" /><path d="M-22 -26L-34 -22L-21 -19Z" fill="#f07f2e" /><circle cx={-14} cy={-28} r={2.500} fill={INK} /></g>
);

/* ---------- Lektvar ---------- */

export const Cauldron = ({ children }: { children?: ComponentChildren }) => (
  <g>
    <g class="fire"><path d="M-104 58Q-136 20 -112 -22Q-104 0 -90 2Q-84 -20 -60 0Q0 30 60 0Q84 -20 90 2Q104 0 112 -22Q136 20 104 58Z" fill="#ff8a2b" /><path d="M-80 58Q-98 38 -84 18Q-70 40 -54 34Q-40 28 -28 40Q-14 30 0 42Q14 30 28 40Q40 28 54 34Q70 40 84 18Q98 38 80 58Z" fill="#ffe27a" /></g><rect x={-96} y={52} width={120} height={16} rx={8} fill="#8a5c38" /><rect x={-20} y={54} width={118} height={16} rx={8} fill="#6f4627" />
    <path d="M-92 20L-108 50M92 20L108 50" stroke="#1c2036" stroke-width={14} stroke-linecap="round" />
    <path d="M-122 -122Q-150 24 0 30Q150 24 122 -122Z" fill="#363c5c" /><path d="M58 -122H122Q150 24 0 30Q92 0 58 -122Z" fill="#272c47" />
    <path d="M-104 -84Q-108 -34 -78 -10" stroke="#5a6288" stroke-width={9} fill="none" stroke-linecap="round" />
    <ellipse cy={-122} rx={132} ry={26} fill="#4a5178" /><ellipse cy={-122} rx={114} ry={18} fill="#1c2036" />
    <ellipse class="brew" cy={-118} rx={110} ry={15} fill="#83dd6b" />
    {children}
  </g>
);

/** Suroviny do kotlíku, kreslí se kolem středu 48 × 48. */
export const HERBS: { name: string; pic: () => JSX.Element }[] = [
  { name: 'muchomůrka', pic: () => <g><rect x={-7} y={0} width={14} height={21} rx={5} fill="#fbeedb" /><path d="M-23 3Q-22 -22 0 -22Q22 -22 23 3Z" fill="#d8433b" />{[[-11, -5, 4], [3, -12, 5], [13, -3, 3.500]].map(([x, y, r]) => <circle key={x} cx={x} cy={y} r={r} fill="#fff" />)}</g> },
  { name: 'hvězda', pic: () => <path d="M0 -23L7 -8L23 -6L11 5L14 21L0 13L-14 21L-11 5L-23 -6L-7 -8Z" fill="var(--b)" stroke="var(--b)" stroke-width={3} stroke-linejoin="round" /> },
  { name: 'pírko', pic: () => <g><path d="M-14 20Q-24 -8 14 -23Q24 8 -8 14Z" fill="#6f95ea" /><path d="M-18 23Q-6 0 10 -16" stroke="var(--a-dark)" stroke-width={3} fill="none" stroke-linecap="round" /></g> },
  { name: 'sliz', pic: () => <g><path d="M0 -23Q20 2 17 12Q12 23 0 23Q-12 23 -17 12Q-20 2 0 -23Z" fill="#6cc04a" /><path d="M-8 8Q-8 16 0 17" stroke="#d6f5b8" stroke-width={4} fill="none" stroke-linecap="round" /></g> },
];
