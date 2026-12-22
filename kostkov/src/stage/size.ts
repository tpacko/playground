import type { Size } from './fit';

const KEY = 'kostkov.kostky';
export const SIZES: Size[] = ['small', 'medium', 'large'];

/** Telefon: kratší strana okna je užší než u nejmenších tabletů. */
export const isPhone = () => Math.min(innerWidth, innerHeight) < 600;

/** Velikost patří displeji, ne dítěti, proto není v profilu ani v záloze. */
export function cubeSize(): Size {
  try {
    const saved = localStorage.getItem(KEY) as Size | null;
    if (saved && SIZES.includes(saved)) return saved;
  } catch { /* bez úložiště platí výchozí velikost */ }
  return isPhone() ? 'large' : 'medium';
}

export function setCubeSize(size: Size) {
  try { localStorage.setItem(KEY, size); } catch { /* platí jen do zavření */ }
}
