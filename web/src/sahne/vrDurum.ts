/**
 * VR oturumu durumu (ana pakette, küçük). VR kütüphanesi ve öykünücü ayrı parçada (sahne/vr.tsx) durur ve yalnız
 * "VR'a gir" denince yüklenir; bilgisayar/tablet açılışı ağırlaşmaz.
 */
import { useSyncExternalStore } from 'react';

let acik = false;
const dinleyiciler = new Set<() => void>();

export function vrAyarla(v: boolean) {
  if (acik === v) return;
  acik = v;
  for (const f of dinleyiciler) f();
}

export function useVrAcik(): boolean {
  return useSyncExternalStore(
    (f) => {
      dinleyiciler.add(f);
      return () => dinleyiciler.delete(f);
    },
    () => acik,
  );
}

/** Bu cihaz VR oturumu açabilir mi? Geliştirmede öykünücü (IWER) olduğu için her zaman evet. */
export async function vrDestekleniyor(): Promise<boolean> {
  if (import.meta.env.DEV) return true;
  const xr = (navigator as Navigator & { xr?: { isSessionSupported(m: string): Promise<boolean> } }).xr;
  try {
    return !!xr && (await xr.isSessionSupported('immersive-vr'));
  } catch {
    return false;
  }
}

let modul: Promise<typeof import('./vr')> | null = null;
/** VR parçasını önceden yükle (düğme görününce): tıklama anında beklemeden oturum istensin (kullanıcı hareketi şart). */
export function vrModulu() {
  return (modul ??= import('./vr'));
}
