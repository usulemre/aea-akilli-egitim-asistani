import { useAnimations, useGLTF } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import * as THREE from 'three';
import { profilAl, profilDinle } from '../arayuz/profil';
import { useDurum, type Oyun } from '../oyun/oyun';
import { konusmaDinle, konusuyorMu } from '../ses/ses';

/**
 * Rehber karakter: masanın arkasında, çocuğun karşısında durur; yönergeyi ve geri bildirimi söylerken eliyle gösterir,
 * başarıda sevinir. Dokunulunca yönergeyi yeniden okur. Olumsuz hareket (ör. "hayır") bilerek yok.
 * Model: Kenney Mini Characters 2.0 (CC0; public/karakter). Öğretmen öğrenci ayarlarından kapatabilir.
 */

const KOK = `${import.meta.env.BASE_URL}karakter/`;
export const REHBER_MODELI = 'character-female-a';

type Hareket = 'idle' | 'interact-right' | 'jump' | 'emote-yes';

function useKonusuyor() {
  return useSyncExternalStore(konusmaDinle, konusuyorMu);
}

export function useRehberAcik() {
  const [acik, setAcik] = useState(() => profilAl().rehber);
  useEffect(() => profilDinle((p) => setAcik(p.rehber)), []);
  return acik;
}

/**
 * @param yer ayaklarının konumu (sahne birimi)
 * @param boy karakterin boyu (sahne birimi)
 */
export function Rehber({ oyun, yer, boy }: { oyun: Oyun; yer: [number, number, number]; boy: number }) {
  const { scene, animations } = useGLTF(`${KOK}${REHBER_MODELI}.glb`);
  const kok = useRef<THREE.Group>(null);
  const { actions, mixer } = useAnimations(animations, kok);
  const konusuyor = useKonusuyor();
  const bitti = useDurum(oyun, (d) => d.bitti);
  const mesaj = useDurum(oyun, (d) => d.mesaj);
  // Tek seferlik hareket (sevinme, onay) bitene kadar konuşma hareketinin önüne geçer.
  const [ozel, setOzel] = useState<{ ad: Hareket; tekrar: number; no: number } | null>(null);

  const olcek = useMemo(() => {
    // Model önceki bir yerleşimde ölçeklenmiş bir grubun içinde olabilir: dünya ölçeği karışmasın diye ayırıp ölç.
    const ust = scene.parent;
    ust?.remove(scene);
    scene.updateMatrixWorld(true);
    const kutu = new THREE.Box3().setFromObject(scene);
    ust?.add(scene);
    return boy / Math.max(kutu.getSize(new THREE.Vector3()).y, 1e-6);
  }, [scene, boy]);

  useEffect(() => {
    scene.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) o.castShadow = true;
    });
  }, [scene]);

  // Oyunun olaylarına göre tek seferlik hareketler.
  useEffect(() => {
    if (bitti) setOzel({ ad: 'jump', tekrar: 2, no: Date.now() });
  }, [bitti]);
  useEffect(() => {
    if (mesaj?.tur === 'ara_dogru') setOzel({ ad: 'emote-yes', tekrar: 1, no: mesaj.no });
  }, [mesaj]);
  // Yeni oyun (tekrar/başka etkinlik): sevinme yarıda kalmasın diye sıfırla.
  useEffect(() => setOzel(null), [oyun]);

  const hareket: Hareket = ozel?.ad ?? (konusuyor ? 'interact-right' : 'idle');
  // Geliştirmede incelemek için (yayında yok).
  if (import.meta.env.DEV) (window as unknown as { __rehber: unknown }).__rehber = { actions, hareket, scene };

  useEffect(() => {
    const a = actions[hareket];
    if (!a) return;
    a.reset().fadeIn(0.25);
    if (ozel) {
      a.setLoop(THREE.LoopRepeat, ozel.tekrar);
      a.clampWhenFinished = false;
    } else {
      a.setLoop(THREE.LoopRepeat, Infinity);
    }
    a.play();
    return () => {
      a.fadeOut(0.25);
    };
  }, [actions, hareket, ozel]);

  useEffect(() => {
    if (!ozel) return;
    const bitince = (e: { action: THREE.AnimationAction }) => {
      if (e.action === actions[ozel.ad]) {
        // Sevindikten sonra bir de başını sallar.
        setOzel(ozel.ad === 'jump' ? { ad: 'emote-yes', tekrar: 1, no: ozel.no + 1 } : null);
      }
    };
    mixer.addEventListener('finished', bitince);
    return () => mixer.removeEventListener('finished', bitince);
  }, [mixer, actions, ozel]);

  // Hep çocuğa dönük (yalnız yatayda).
  const bakis = useMemo(() => new THREE.Vector3(), []);
  useFrame(({ camera }) => {
    const g = kok.current;
    if (!g) return;
    camera.getWorldPosition(bakis);
    const hedef = Math.atan2(bakis.x - g.position.x, bakis.z - g.position.z);
    g.rotation.y += (hedef - g.rotation.y) * 0.15;
  });

  return (
    <group
      ref={kok}
      position={yer}
      scale={olcek}
      onClick={(e) => {
        e.stopPropagation();
        oyun.yonergeyiOku();
      }}
    >
      <primitive object={scene} />
    </group>
  );
}

useGLTF.preload(`${KOK}${REHBER_MODELI}.glb`);
