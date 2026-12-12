/**
 * VR oturumu durumu (ana pakette, küçük). VR kütüphanesi ve öykünücü ayrı parçada (sahne/vr.tsx) durur ve yalnız
 * "VR'a gir" denince yüklenir; bilgisayar/tablet açılışı ağırlaşmaz.
 */
import { useSyncExternalStore } from 'react';
import type { Vector3 } from 'three';

/** VR'da sahne birimi / metre (masa 1,2 m ≈ 8,4 birim). Dünya değil XROrigin ölçeklenir. */
export const VR_OLCEK = 7;
/** VR'da masa yüksekliği (m): masa üstü y=0, zemin -MASA_YUKSEKLIGI × VR_OLCEK. */
export const MASA_YUKSEKLIGI = 0.62;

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

/** Elde başparmak ile işaret parmağı uçlarının ortası (çimdik noktası), kumandada tutma noktası; referans uzayında. */
export function xrElNoktasi(k: XRInputSource, kare: XRFrame, uzay: XRReferenceSpace, out: Vector3): boolean {
  if (k.hand && kare.getJointPose) {
    const a = kare.getJointPose(k.hand.get('thumb-tip')!, uzay);
    const b = kare.getJointPose(k.hand.get('index-finger-tip')!, uzay);
    if (!a || !b) return false;
    const p = a.transform.position, q = b.transform.position;
    out.set((p.x + q.x) / 2, (p.y + q.y) / 2, (p.z + q.z) / 2);
    return true;
  }
  const poz = k.gripSpace && kare.getPose(k.gripSpace, uzay);
  if (!poz) return false;
  const p = poz.transform.position;
  out.set(p.x, p.y, p.z);
  return true;
}

