import type { JSX } from 'preact';
import type { GoodId } from './trade';

const INK = 'var(--ink)';

/** Zboží, 100 × 100 dílků. Věci na zem stojí na spodní hraně. */
export const PICS: Record<GoodId, () => JSX.Element> = {
  lampa: () => <g><rect x={46} y={44} width={8} height={48} rx={3} fill="#8a6a48" /><rect x={28} y={88} width={44} height={11} rx={5} fill="#6f5338" /><path d="M34 6H66L84 50H16Z" fill="#ffd373" /><path d="M58 6H66L84 50H64Z" fill="#ffb000" /><path d="M72 52v16" stroke={INK} stroke-width={3} stroke-linecap="round" /><circle cx={72} cy={71} r={4} fill="var(--rose)" /></g>,
  kytka: () => <g><path d="M50 66V38" stroke="#3d8040" stroke-width={6} stroke-linecap="round" /><path d="M50 58Q28 58 24 40Q46 38 50 58Z" fill="#55a052" /><path d="M50 50Q72 52 78 34Q56 32 50 50Z" fill="#7cc576" />{[0, 72, 144, 216, 288].map((a) => <circle key={a} cx={50 + Math.round(Math.sin((a * Math.PI) / 180) * 13)} cy={25 - Math.round(Math.cos((a * Math.PI) / 180) * 13)} r={9} fill="var(--rose)" />)}<circle cx={50} cy={25} r={8} fill="#ffd34f" /><path d="M28 64H72L65 99H35Z" fill="#c8703f" /><rect x={24} y={60} width={52} height={12} rx={5} fill="#de8a57" /></g>,
  hodiny: () => <g><circle cx={50} cy={53} r={44} fill="#0a6672" /><circle cx={50} cy={49} r={44} fill="#0f8b9a" /><circle cx={50} cy={49} r={34} fill="#fff" />{[0, 90, 180, 270].map((a) => <rect key={a} x={48} y={19} width={4} height={8} rx={2} fill={INK} transform={'rotate(' + a + ' 50 49)'} />)}<path d="M50 49V29M50 49L64 57" stroke={INK} stroke-width={5} stroke-linecap="round" /><circle cx={50} cy={49} r={4} fill="var(--rose)" /></g>,
  obraz: () => <g><rect x={4} y={14} width={92} height={76} rx={7} fill="#8a6a48" /><rect x={4} y={10} width={92} height={74} rx={7} fill="#b98a5a" /><rect x={14} y={20} width={72} height={54} rx={3} fill="#cfe9f7" /><circle cx={68} cy={35} r={8} fill="#ffc94d" /><path d="M14 74V58L34 38L52 58L62 48L86 70V74Z" fill="#55a052" /></g>,
  medved: () => <g><circle cx={27} cy={17} r={11} fill="#8a5a34" /><circle cx={73} cy={17} r={11} fill="#8a5a34" /><ellipse cx={50} cy={74} rx={28} ry={25} fill="#8a5a34" /><ellipse cx={50} cy={77} rx={16} ry={16} fill="#e8c39a" /><circle cx={22} cy={64} r={10} fill="#a26c42" /><circle cx={78} cy={64} r={10} fill="#a26c42" /><circle cx={30} cy={89} r={10} fill="#a26c42" /><circle cx={70} cy={89} r={10} fill="#a26c42" /><circle cx={50} cy={33} r={27} fill="#a26c42" /><ellipse cx={50} cy={42} rx={13} ry={10} fill="#e8c39a" /><circle cx={40} cy={28} r={3.6} fill={INK} /><circle cx={60} cy={28} r={3.6} fill={INK} /><ellipse cx={50} cy={38} rx={5} ry={3.6} fill={INK} /><path d="M44 45q6 5 12 0" stroke={INK} stroke-width={2.4} fill="none" stroke-linecap="round" /></g>,
  mic: () => <g><circle cx={50} cy={58} r={41} fill="#b83c5c" /><path d="M50 17A41 41 0 0 1 50 99Q74 58 50 17Z" fill="#fff" /><path d="M50 17A41 41 0 0 0 50 99Q26 58 50 17Z" fill="#ffd373" /><path d="M50 17Q26 58 50 99Q74 58 50 17Z" fill="var(--a)" /><circle cx={50} cy={20} r={6} fill="#fff" /></g>,
  kytara: () => <g transform="rotate(14 50 60)"><rect x={45} y={2} width={10} height={50} rx={3} fill="#6f5338" /><rect x={40} y={0} width={20} height={12} rx={4} fill="#8a6a48" /><path d="M50 40Q72 38 70 54Q68 62 76 72Q82 98 50 98Q18 98 24 72Q32 62 30 54Q28 38 50 40Z" fill="#e0873a" /><circle cx={50} cy={66} r={9} fill="#5a3a20" /><rect x={40} y={82} width={20} height={5} rx={2} fill="#5a3a20" /><path d="M47 8V84M53 8V84" stroke="#fff" stroke-width={1.6} opacity={0.8} /></g>,
  buben: () => <g><path d="M12 38V82Q12 98 50 98T88 82V38Z" fill="#d8433b" /><path d="M12 44L31 92L50 48L69 92L88 44" stroke="#ffd373" stroke-width={4} fill="none" stroke-linejoin="round" /><ellipse cx={50} cy={38} rx={38} ry={13} fill="#ffd373" /><ellipse cx={50} cy={36} rx={33} ry={10} fill="#fff" /><path d="M20 6L46 32M82 4L56 32" stroke="#8a6a48" stroke-width={5} stroke-linecap="round" /><circle cx={46} cy={32} r={5} fill="#6f5338" /><circle cx={56} cy={32} r={5} fill="#6f5338" /></g>,
  akvarium: () => <g><rect x={6} y={24} width={88} height={74} rx={12} fill="#a9d6ee" /><path d="M6 40H94V86Q94 98 82 98H18Q6 98 6 86Z" fill="#4fa9cf" /><path d="M6 84H94V86Q94 98 82 98H18Q6 98 6 86Z" fill="#e6cf9a" /><path d="M24 86Q16 72 24 60Q30 72 26 86Z" fill="#3d8040" /><path d="M78 62L88 54V72Z" fill="#ff8a2b" /><ellipse cx={64} cy={62} rx={16} ry={10} fill="#ff9d4a" /><circle cx={56} cy={60} r={2.6} fill={INK} /><circle cx={44} cy={54} r={3.4} fill="#fff" opacity={0.8} /><circle cx={40} cy={44} r={2.4} fill="#fff" opacity={0.8} /><rect x={6} y={20} width={88} height={8} rx={4} fill="#5a6c92" /></g>,
  drak: () => <g><path d="M50 2L82 36L50 78L18 36Z" fill="#8a5fc0" /><path d="M50 2L82 36H18Z" fill="#b48be0" /><path d="M50 2V78M18 36H82" stroke="#fff" stroke-width={2.6} /><circle cx={41} cy={29} r={3.4} fill={INK} /><circle cx={59} cy={29} r={3.4} fill={INK} /><path d="M40 44q10 10 20 0" stroke={INK} stroke-width={3} fill="none" stroke-linecap="round" /><path d="M50 78Q40 86 50 91T54 100" stroke={INK} stroke-width={2.6} fill="none" /><path d="M36 84L48 89L38 95ZM60 84L50 89L60 96Z" fill="#ffb000" /></g>,
  auto: () => <g><path d="M20 58Q26 34 42 34H62Q74 34 80 58Z" fill="#1f4299" /><path d="M28 56Q32 41 43 41H48V56ZM53 41H61Q69 41 73 56H53Z" fill="#cfe9f7" /><rect x={4} y={54} width={92} height={30} rx={12} fill="var(--a)" /><rect x={4} y={72} width={92} height={12} rx={6} fill="#1f4299" /><circle cx={90} cy={64} r={4} fill="#ffd373" /><circle cx={26} cy={85} r={13} fill={INK} /><circle cx={26} cy={85} r={5} fill="#cfd8e6" /><circle cx={74} cy={85} r={13} fill={INK} /><circle cx={74} cy={85} r={5} fill="#cfd8e6" /></g>,
  robot: () => <g><path d="M50 12V4" stroke={INK} stroke-width={4} /><circle cx={50} cy={5} r={5} fill="var(--rose)" /><rect x={26} y={12} width={48} height={34} rx={9} fill="#9fb1c9" /><rect x={33} y={20} width={34} height={17} rx={7} fill={INK} /><circle cx={42} cy={28} r={4} fill="#8df0c2" /><circle cx={58} cy={28} r={4} fill="#8df0c2" /><rect x={20} y={49} width={60} height={34} rx={8} fill="#7f93ae" /><rect x={34} y={57} width={32} height={16} rx={4} fill="#fff" /><circle cx={42} cy={65} r={4} fill="var(--b)" /><circle cx={58} cy={65} r={4} fill="var(--go)" /><rect x={8} y={51} width={10} height={26} rx={5} fill="#9fb1c9" /><rect x={82} y={51} width={10} height={26} rx={5} fill="#9fb1c9" /><rect x={28} y={84} width={17} height={15} rx={4} fill="#5a6c92" /><rect x={55} y={84} width={17} height={15} rx={4} fill="#5a6c92" /></g>,
};

export const Pic = ({ id }: { id: GoodId }) => <svg class="pic" viewBox="0 0 100 100" aria-hidden="true">{PICS[id]()}</svg>;

/** Kde která věc v pokoji stojí nebo visí: levý horní roh a zvětšení. */
const SPOTS: Record<GoodId, [number, number, number]> = {
  hodiny: [452, 34, 1], obraz: [180, 44, 1.45], drak: [812, 30, 1.35],
  lampa: [22, 232, 2.1], kytka: [604, 206, 0.95], akvarium: [700, 176, 1.25],
  robot: [846, 330, 1.5], kytara: [240, 268, 1.5], medved: [390, 306, 1.4],
  buben: [552, 392, 1.2], mic: [306, 442, 0.8], auto: [700, 430, 1.05],
};

/** Pokoj: na začátku prázdný, každá koupená věc v něm má své místo. */
export function Room({ have, fresh = [] }: { have: string[]; fresh?: string[] }) {
  const order = Object.keys(SPOTS) as GoodId[];
  return (
    <svg class="room-pic" viewBox="0 0 1000 560" role="img" aria-label={'V pokoji je věcí: ' + have.length}>
      <rect width={1000} height={400} fill="#ffe9c9" />
      {Array.from({ length: 10 }, (_, i) => <rect key={i} x={i * 100 + 44} width={12} height={400} fill="#ffdfb0" />)}
      <rect y={392} width={1000} height={168} fill="#d9a56e" /><rect y={386} width={1000} height={14} fill="#fff" />
      {[446, 502].map((y) => <path key={y} d={'M0 ' + y + 'H1000'} stroke="#c8925a" stroke-width={3} />)}
      <ellipse cx={500} cy={490} rx={330} ry={52} fill="#e98fa9" /><ellipse cx={500} cy={490} rx={270} ry={38} fill="#f3b3c5" />
      <rect x={576} y={34} width={190} height={130} rx={10} fill="#fff" /><rect x={588} y={46} width={78} height={106} fill="#a9d6ee" /><rect x={676} y={46} width={78} height={106} fill="#a9d6ee" /><path d="M588 152V128Q628 108 666 126V152ZM676 152V124Q716 104 754 130V152Z" fill="#7cc576" />
      <rect x={582} y={298} width={270} height={16} rx={6} fill="#8a6a48" /><path d="M606 314V400M828 314V400" stroke="#6f5338" stroke-width={12} />
      {order.filter((id) => have.includes(id)).map((id) => {
        const [x, y, s] = SPOTS[id];
        return <g key={id} transform={'translate(' + x + ' ' + y + ') scale(' + s + ')'}><g class={fresh.includes(id) ? 'put' : ''}>{PICS[id]()}</g></g>;
      })}
    </svg>
  );
}
