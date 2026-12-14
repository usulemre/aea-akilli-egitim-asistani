import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { NesneTuru } from '../etkinlik/sema';

/**
 * VR'da iki elin (ya da kumandanın) sahnedeki konumu, her karede bir kez okunur. Elle itme (fizik), öğretmenin
 * çocuğun el sallamasını görmesi ve titreşim buradan beslenir. Sahne birimindedir (başlangıç noktasının ölçeği dahil).
 */
export interface ElNoktalari {
  var: boolean;
  kaynak: XRInputSource | null;
  /** Kumanda mı (el takibi değil)? Kumandada avuç = tutma noktası, parmak uçları yok. */
  kumanda: boolean;
  bilek: THREE.Vector3;
  avuc: THREE.Vector3;
  isaret: THREE.Vector3;
  basparmak: THREE.Vector3;
  /** Orta ve yüzük parmağı uçları (avuçla kavrama için). */
  orta: THREE.Vector3;
  yuzuk: THREE.Vector3;
}

const yeni = (): ElNoktalari => ({
  var: false,
  kaynak: null,
  kumanda: false,
  bilek: new THREE.Vector3(),
  avuc: new THREE.Vector3(),
  isaret: new THREE.Vector3(),
  basparmak: new THREE.Vector3(),
  orta: new THREE.Vector3(),
  yuzuk: new THREE.Vector3(),
});

export const vrEller: Record<'left' | 'right', ElNoktalari> = { left: yeni(), right: yeni() };

function okuEklem(kare: XRFrame, uzay: XRReferenceSpace, el: XRHand, ad: XRHandJoint, koken: THREE.Matrix4, v: THREE.Vector3) {
  const uzayi = el.get(ad);
  const poz = uzayi && kare.getJointPose?.(uzayi, uzay);
  if (!poz) return false;
  const p = poz.transform.position;
  v.set(p.x, p.y, p.z).applyMatrix4(koken);
  return true;
}

/**
 * Kumandayı tutan elin bileği, kumandanın ışın çerçevesinde (ışın ileri, -Z): tutma noktasının 7 cm gerisinde
 * (parmak yönünün tersine) ve 3 cm dış yanında; sap avucun içinde kalır. Avatarın eli (avatarEli.ts) ve beden
 * (kolun bileğe uzanması) aynı noktayı kullanır.
 */
export const KUMANDA_ELI = { arka: new THREE.Vector3(0, 0.29, 0.96).normalize(), geri: 0.07, dis: 0.03 };
export function kumandaBilekOfseti(taraf: 'left' | 'right', out: THREE.Vector3) {
  return out.set(taraf === 'right' ? KUMANDA_ELI.dis : -KUMANDA_ELI.dis, 0, 0).addScaledVector(KUMANDA_ELI.arka, KUMANDA_ELI.geri);
}
const _of = new THREE.Vector3();
const _q = new THREE.Quaternion();

/** Canvas içinde, XR bağlamında bir kez kullanılır. */
export function VrElIzleyici() {
  useFrame(({ gl, camera }, _dt, kare?: XRFrame) => {
    const uzay = gl.xr.getReferenceSpace();
    const oturum = gl.xr.getSession();
    vrEller.left.var = vrEller.right.var = false;
    if (!kare || !uzay || !oturum) return;
    const koken = camera.parent?.matrixWorld ?? new THREE.Matrix4();
    for (const kaynak of oturum.inputSources) {
      const taraf = kaynak.handedness;
      if (taraf !== 'left' && taraf !== 'right') continue;
      const e = vrEller[taraf];
      e.kaynak = kaynak;
      if (kaynak.hand) {
        e.kumanda = false;
        e.var =
          okuEklem(kare, uzay, kaynak.hand, 'wrist', koken, e.bilek) &&
          okuEklem(kare, uzay, kaynak.hand, 'middle-finger-metacarpal', koken, e.avuc) &&
          okuEklem(kare, uzay, kaynak.hand, 'index-finger-tip', koken, e.isaret) &&
          okuEklem(kare, uzay, kaynak.hand, 'thumb-tip', koken, e.basparmak) &&
          okuEklem(kare, uzay, kaynak.hand, 'middle-finger-tip', koken, e.orta) &&
          okuEklem(kare, uzay, kaynak.hand, 'ring-finger-tip', koken, e.yuzuk);
      } else if (kaynak.gripSpace) {
        const poz = kare.getPose(kaynak.gripSpace, uzay);
        if (!poz) continue;
        const p = poz.transform.position;
        e.kumanda = true;
        // Avuç = tutma noktası; bilek ışın yönüne göre geride (gerçek el modeliyle aynı yer).
        e.avuc.set(p.x, p.y, p.z);
        const isin = kare.getPose(kaynak.targetRaySpace, uzay);
        if (isin) {
          const o = isin.transform.orientation;
          kumandaBilekOfseti(taraf, _of).applyQuaternion(_q.set(o.x, o.y, o.z, o.w));
          e.bilek.copy(e.avuc).add(_of).applyMatrix4(koken);
        } else e.bilek.copy(e.avuc).applyMatrix4(koken);
        e.avuc.applyMatrix4(koken);
        e.isaret.copy(e.avuc);
        e.basparmak.copy(e.avuc);
        e.orta.copy(e.avuc);
        e.yuzuk.copy(e.avuc);
        e.var = true;
      }
    }
  });
  return null;
}

/** Son kullanılan kumanda (doğru cevapta o titrer). */
let sonKaynak: XRInputSource | null = null;

/** Kumandayı kısa titret (el takibinde titreşim yok; sessizce geçer). guc 0–1, sure ms. */
export function titret(kaynak: XRInputSource | null | undefined, guc: number, sure: number) {
  if (kaynak) sonKaynak = kaynak;
  const k = kaynak ?? sonKaynak;
  const aktuator = (k?.gamepad as (Gamepad & { hapticActuators?: { pulse?: (g: number, s: number) => Promise<boolean> }[] }) | undefined)
    ?.hapticActuators?.[0];
  try {
    void aktuator?.pulse?.(guc, sure)?.catch?.(() => {});
  } catch {
    /* desteklenmiyor */
  }
}

if (import.meta.env.DEV) (globalThis as unknown as { __vrEller: unknown }).__vrEller = vrEller;

/** Elde tutulan nesne (parmaklar ona sarılır): nesne kimliği ve sahne birimiyle yarıçapı. */
export const eldeki: Record<'left' | 'right', { id: string; tur: NesneTuru } | null> = { left: null, right: null };

/**
 * Avatar elinin avucu (Beden her karede yazar): tutulan nesne buraya oturur. zaman: son yazıldığı an (eskiyse yok
 * sayılır: beden yüklenmediyse eski yönteme dönülür).
 */
export const avuclar: Record<'left' | 'right', { zaman: number; nokta: THREE.Vector3; normal: THREE.Vector3; q: THREE.Quaternion }> = {
  left: { zaman: 0, nokta: new THREE.Vector3(), normal: new THREE.Vector3(), q: new THREE.Quaternion() },
  right: { zaman: 0, nokta: new THREE.Vector3(), normal: new THREE.Vector3(), q: new THREE.Quaternion() },
};
export const avucGuncel = (taraf: 'left' | 'right') => performance.now() - avuclar[taraf].zaman < 100;
