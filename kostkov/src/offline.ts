/** Jak je na tom zařízení s během bez internetu. */
export type Offline = 'installed' | 'insecure' | 'apple' | 'browser';

export const isApple = () => /iPad|iPhone/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
export const isInstalled = () => matchMedia('(display-mode: standalone)').matches || !!(navigator as { standalone?: boolean }).standalone;

export function offlineState(): Offline {
  // bez https prohlížeč nedovolí uložit hru do zařízení, s tím nic nenadělá ani hra
  if (!isSecureContext) return 'insecure';
  return isInstalled() ? 'installed' : isApple() ? 'apple' : 'browser';
}
