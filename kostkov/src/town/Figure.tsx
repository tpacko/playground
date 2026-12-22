import type { JSX } from 'preact';

export const FIGURES = ['liska', 'sova', 'medved', 'zaba', 'kralik', 'kocka'] as const;
export type FigureId = typeof FIGURES[number];
export const FIGURE_NAMES: Record<FigureId, string> = {
  liska: 'Liška', sova: 'Sova', medved: 'Medvěd', zaba: 'Žába', kralik: 'Králík', kocka: 'Kočka',
};

const INK = 'var(--ink)';
const WHITE = 'var(--plate)';
const BLUSH = '#f39bb0';

/** Výška spodní hrany, díky které hlava působí jako dílek stavebnice. */
const EDGE = 4;

interface BlockProps { x: number; y: number; w: number; h: number; r: number; fill: string; side?: string }

/** Zaoblený dílek, volitelně s tmavší spodní hranou. */
const Block = ({ x, y, w, h, r, fill, side }: BlockProps): JSX.Element => (
  <>
    {side && <rect x={x} y={y + EDGE} width={w} height={h} rx={r} fill={side} />}
    <rect x={x} y={y} width={w} height={h} rx={r} fill={fill} />
  </>
);

/** Klínek se zaoblenými rohy: uši lišky a kočky, péra sovy, zobák. */
const Wedge = ({ d, fill, round = 7 }: { d: string; fill: string; round?: number }): JSX.Element => (
  <path d={d} fill={fill} stroke={fill} stroke-width={round} stroke-linejoin="round" />
);

const Eyes = ({ x, y, r = 5 }: { x: number; y: number; r?: number }): JSX.Element => (
  <>
    {[50 - x, 50 + x].map((cx) => (
      <g key={cx}>
        <circle cx={cx} cy={y} r={r} fill={INK} />
        <circle cx={cx + r * 0.32} cy={y - r * 0.36} r={r * 0.34} fill={WHITE} />
      </g>
    ))}
  </>
);

const Line = ({ d, color = INK, width = 2.6 }: { d: string; color?: string; width?: number }): JSX.Element => (
  <path d={d} fill="none" stroke={color} stroke-width={width} stroke-linecap="round" stroke-linejoin="round" />
);

/** Zrcadlový pár: potomek se nakreslí vlevo a překlopený vpravo. */
const Pair = ({ children }: { children: JSX.Element | JSX.Element[] }): JSX.Element => (
  <>
    <g>{children}</g>
    <g transform="matrix(-1 0 0 1 100 0)">{children}</g>
  </>
);

const FOX_HEAD = 'M12 46Q12 28 30 28H70Q88 28 88 46V54Q88 60 84 64L60 86Q50 93 40 86L16 64Q12 60 12 54Z';

const BODIES: Record<FigureId, () => JSX.Element> = {
  liska: () => (
    <>
      <Pair>
        <Wedge d="M17 40L18 11L42 32Z" fill="#ee7b2d" />
        <Wedge d="M22 31L22.5 18L33 28Z" fill={INK} round={4} />
      </Pair>
      <path d={FOX_HEAD} fill="#b9541a" transform={`translate(0 ${EDGE})`} />
      <path d={FOX_HEAD} fill="#ee7b2d" />
      <Pair>
        <path d="M12 51Q37 50 45 72L50 80V91Q44.5 90 40 86L16 64Q12 60 12 54Z" fill={WHITE} />
      </Pair>
      <Eyes x={17} y={51} />
      <Block x={42} y={73} w={16} h={11} r={5.5} fill={INK} />
    </>
  ),
  sova: () => (
    <>
      <Pair><Wedge d="M18 36L17 14L34 25Z" fill="#6b4428" /></Pair>
      <Block x={12} y={20} w={76} h={68} r={28} fill="#8f5f3a" side="#5d3a20" />
      <Pair>
        <circle cx={32} cy={46} r={19} fill="#f7e6c8" />
        <circle cx={33} cy={46} r={12.5} fill="var(--b)" />
        <circle cx={34} cy={46} r={7.5} fill={INK} />
        <Block x={30} y={71} w={11} h={6} r={3} fill="#c99a68" />
      </Pair>
      {[34, 66].map((x) => <circle key={x} cx={x + 2.4} cy={43.2} r={2.5} fill={WHITE} />)}
      <Block x={44.5} y={71} w={11} h={6} r={3} fill="#c99a68" />
      <Block x={37} y={79} w={11} h={6} r={3} fill="#c99a68" />
      <Block x={52} y={79} w={11} h={6} r={3} fill="#c99a68" />
      <Wedge d="M45 54H55L50 65Z" fill="#f07f2e" round={5} />
    </>
  ),
  medved: () => (
    <>
      <Pair>
        <Block x={11} y={13} w={28} h={28} r={12} fill="#a56a3c" side="#74451f" />
        <Block x={18} y={20} w={14} h={14} r={6} fill="#dca878" />
      </Pair>
      <Block x={12} y={23} w={76} h={65} r={26} fill="#a56a3c" side="#74451f" />
      <Block x={31} y={53} w={38} h={30} r={14} fill="#f0cfa5" />
      <Block x={41} y={56} w={18} h={11} r={5.5} fill={INK} />
      <Line d="M50 67V72M42 73Q46 78 50 73Q54 78 58 73" />
      <Eyes x={18} y={46} />
    </>
  ),
  zaba: () => (
    <>
      <Pair>
        <Block x={13} y={12} w={31} h={36} r={15} fill="#6cc04a" />
        <Block x={18.5} y={17} w={20} h={22} r={10} fill={WHITE} />
        <circle cx={29.5} cy={29} r={6} fill={INK} />
      </Pair>
      <Block x={7} y={36} w={86} h={51} r={23} fill="#6cc04a" side="#3d8a2a" />
      <path d="M16 62Q50 84 84 62Q82 82 64 82H36Q18 82 16 62Z" fill="#c4e89a" />
      <Line d="M16 61Q50 83 84 61" color="#23591a" width={3.2} />
      <Pair>
        <Block x={14} y={50} w={12} h={7} r={3.5} fill={BLUSH} />
        <circle cx={45} cy={51} r={1.8} fill="#23591a" />
      </Pair>
    </>
  ),
  kralik: () => (
    <>
      <Pair>
        <Block x={22} y={3} w={21} h={50} r={10.5} fill="#e6e0ee" />
        <Block x={28} y={10} w={9} h={34} r={4.5} fill={BLUSH} />
      </Pair>
      <Block x={14} y={35} w={72} h={54} r={25} fill="#f6f2fa" side="#b9aecb" />
      <Pair><Block x={19} y={64} w={13} h={8} r={4} fill={BLUSH} /></Pair>
      <Block x={44.5} y={73} w={11} h={10.5} r={2.5} fill={WHITE} />
      <Line d="M44.5 74V81Q44.5 83 46.5 83H53.5Q55.5 83 55.5 81V74M50 74V83" color="#b9aecb" width={1.6} />
      <Line d="M50 66V71M41 71Q45.5 76 50 71Q54.5 76 59 71" />
      <Block x={44} y={59} w={12} h={8} r={4} fill="var(--rose)" />
      <Eyes x={17} y={55} r={5.5} />
    </>
  ),
  kocka: () => (
    <>
      <Pair>
        <Wedge d="M16 40L17 15L40 30Z" fill="#7f8fab" />
        <Wedge d="M22 32L22.5 22L32 29Z" fill={BLUSH} round={4} />
      </Pair>
      <Block x={10} y={26} w={80} h={61} r={26} fill="#7f8fab" side="#55637e" />
      <Block x={46.5} y={26} w={7} h={17} r={3.5} fill="#55637e" />
      <Pair>
        <Block x={35.5} y={26} w={6} h={11} r={3} fill="#55637e" />
        <Block x={22} y={43} w={18} h={17} r={8.5} fill="#d7ef8a" />
        <Block x={28.5} y={44.5} w={5.5} h={14} r={2.75} fill={INK} />
        <Block x={33} y={62} w={18} h={18} r={9} fill={WHITE} />
        <Line d="M26 68L6 64M26 73L7 76" color="#55637e" width={2.2} />
      </Pair>
      <Line d="M50 68V71M43 72Q46.5 76 50 71.5Q53.5 76 57 72" />
      <Wedge d="M46.5 63H53.5L50 67Z" fill="var(--rose)" round={4} />
    </>
  ),
};

/** Hlava zvířátka v poli 100 × 100, k vložení do jiného SVG. */
export function FigureBody({ id }: { id: FigureId }): JSX.Element {
  return <g>{BODIES[id]()}</g>;
}

export function Figure({ id, size }: { id: FigureId; size?: number }): JSX.Element {
  return (
    <svg viewBox="0 0 100 100" width={size} height={size} role="img" aria-label={FIGURE_NAMES[id]}>
      <FigureBody id={id} />
    </svg>
  );
}
