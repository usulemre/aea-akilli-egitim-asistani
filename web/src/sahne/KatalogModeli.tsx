import { Component, Suspense, useMemo, type ReactNode } from 'react';
import * as THREE from 'three';
import { useGLTF } from '@react-three/drei';
import type { Nesne } from '../etkinlik/sema';
import { katalogKabi, katalogModeli } from '../api/icerik';
import { NesneModeli } from './modeller';
import type { NesneTuru } from '../etkinlik/sema';

/**
 * Onaylı katalog modeli varsa onu, yoksa kodla çizilen modeli gösterir.
 * Model yüklenirken ve yüklenemezse (çevrimdışı, bozuk dosya) yordamsal model görünür;
 * çarpıştırıcı her durumda aynı kalır, yani oyun davranışı değişmez.
 */
export function GorunurModel({ nesne, renkOnemli }: { nesne: Nesne; renkOnemli: boolean }) {
  const yedek = <NesneModeli tur={nesne.tur} renk={nesne.renk} />;
  const k = katalogModeli(nesne, renkOnemli);
  if (!k) return yedek;
  return (
    <HataSiniri yedek={yedek}>
      <Suspense fallback={yedek}>
        <GlbModel url={k.url} boy={EN_UZUN_KENAR[nesne.tur]} />
      </Suspense>
    </HataSiniri>
  );
}

/**
 * Kap (sepet, kutu) için onaylı model: yalnız görünüş. Çarpıştırıcılar kodla çizilen kaptaki gibi kalır,
 * model yatayda kabın ağzına sığacak şekilde ölçeklenir ve masaya oturur.
 */
export function KapGorunumu({
  ad,
  genislik,
  kalip,
  yedek,
}: {
  ad: string;
  genislik: number;
  /** Verilirse model bu kutuya (genişlik, yükseklik, derinlik) tam oturtulur (ör. raf: üst yüzü çarpıştırıcıyla aynı yükseklikte). */
  kalip?: [number, number, number];
  yedek: ReactNode;
}) {
  const k = katalogKabi(ad);
  if (!k) return <>{yedek}</>;
  return (
    <HataSiniri yedek={yedek}>
      <Suspense fallback={yedek}>
        <GlbModel url={k.url} boy={genislik} yatay kalip={kalip} />
      </Suspense>
    </HataSiniri>
  );
}

/** Yordamsal modellerle aynı boyut: çarpıştırıcıyla uyumlu kalsın. */
const EN_UZUN_KENAR: Record<NesneTuru, number> = {
  elma: 0.6, top: 0.6, muz: 1.0, kalem: 1.2, kup: 0.5, ucgen: 0.7, kare: 0.66, daire: 0.72,
};

/** GLB'yi ortalar ve en büyük boyutu `boy` olacak şekilde ölçekler (kaynak modeller gerçek metre ölçeğinde). */
function GlbModel({ url, boy, yatay = false, kalip }: { url: string; boy: number; yatay?: boolean; kalip?: [number, number, number] }) {
  const { scene } = useGLTF(url, false, true);
  const kopya = useMemo(() => {
    const k = scene.clone(true);
    const kutu = new THREE.Box3().setFromObject(k);
    const boyut = kutu.getSize(new THREE.Vector3());
    const merkez = kutu.getCenter(new THREE.Vector3());
    const olcek = boy / Math.max(boyut.x, yatay ? 0 : boyut.y, boyut.z, 1e-6);
    const sarici = new THREE.Group();
    k.position.sub(merkez);
    // Kap: ortalanır ama tabanı y=0'da (masaya oturur).
    if (yatay) k.position.y += boyut.y / 2;
    sarici.add(k);
    if (kalip) {
      sarici.scale.set(kalip[0] / Math.max(boyut.x, 1e-6), kalip[1] / Math.max(boyut.y, 1e-6), kalip[2] / Math.max(boyut.z, 1e-6));
    }
    if (!kalip) sarici.scale.setScalar(olcek);
    sarici.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) {
        o.castShadow = true;
        o.receiveShadow = true;
      }
    });
    return sarici;
  }, [scene, boy, yatay, kalip]);
  return <primitive object={kopya} />;
}

class HataSiniri extends Component<{ yedek: ReactNode; children: ReactNode }, { hata: boolean }> {
  state = { hata: false };
  static getDerivedStateFromError() {
    return { hata: true };
  }
  componentDidCatch(e: unknown) {
    console.warn('Katalog modeli yüklenemedi, yordamsal model kullanılıyor', e);
  }
  render() {
    return this.state.hata ? this.props.yedek : this.props.children;
  }
}
