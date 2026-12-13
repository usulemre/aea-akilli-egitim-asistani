import { useAnimations, useGLTF } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import * as THREE from 'three';
import { profilAl, profilDinle } from '../arayuz/profil';
import { useDurum, type Oyun } from '../oyun/oyun';
import { konusmaDinle, konusuyorMu } from '../ses/ses';

/**
 * Rehber öğretmen: masanın yanında dik durur, gülümser, çocuğa bakar; yönergeyi ve geri bildirimi söylerken elleriyle
 * konuşur ve ağzı oynar; ara doğruda ve etkinlik bitince başını sallayıp kocaman gülümser. Dokunulunca yönergeyi yeniden
 * okur. Olumsuz hareket ya da ifade bilerek yok.
 *
 * Model: public/karakter/ogretmen.glb (MakeHuman + Quaternius hareketleri, CC0; bkz. LICENSE.txt).
 * Hareketler: bekle, konus (yalnız kollar ve eller; gövde ve bacaklar dinlenme duruşunda, yani dik). Yüz şekilleri:
 * göz kırpma, çene, ağız, gülümseme, yanak, kaş. Nefes, bakış, göz kırpma, ağız ve baş sallama her karede koddan.
 */

const MODEL = `${import.meta.env.BASE_URL}karakter/ogretmen.glb`;

type Hareket = 'bekle' | 'konus';

function useKonusuyor() {
  return useSyncExternalStore(konusmaDinle, konusuyorMu);
}

export function useRehberAcik() {
  const [acik, setAcik] = useState(() => profilAl().rehber);
  useEffect(() => profilDinle((p) => setAcik(p.rehber)), []);
  return acik;
}

/** Aynı adlı yüz şeklini (gövde, diş, kaş, kirpik…) bütün parçalarda birlikte ayarlar. */
function yuzSekilleri(sahne: THREE.Object3D) {
  const parcalar: THREE.Mesh[] = [];
  sahne.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.isMesh && m.morphTargetDictionary && m.morphTargetInfluences) parcalar.push(m);
  });
  return (ad: string, deger: number) => {
    for (const m of parcalar) {
      const i = m.morphTargetDictionary![ad];
      if (i !== undefined) m.morphTargetInfluences![i] = deger;
    }
  };
}

const yumusat = (simdi: number, hedef: number, hiz: number, dt: number) => simdi + (hedef - simdi) * Math.min(1, hiz * dt);

/**
 * @param yer ayaklarının konumu (sahne birimi)
 * @param boy karakterin boyu (sahne birimi)
 */
export function Rehber({ oyun, yer, boy }: { oyun: Oyun; yer: [number, number, number]; boy: number }) {
  const { scene, animations } = useGLTF(MODEL);
  const kok = useRef<THREE.Group>(null);
  const { actions } = useAnimations(animations, kok);
  const konusuyor = useKonusuyor();
  const bitti = useDurum(oyun, (d) => d.bitti);
  const mesaj = useDurum(oyun, (d) => d.mesaj);

  const olcek = useMemo(() => {
    // Model önceki bir yerleşimde ölçeklenmiş bir grubun içinde olabilir: dünya ölçeği karışmasın diye ayırıp ölç.
    const ust = scene.parent;
    ust?.remove(scene);
    scene.updateMatrixWorld(true);
    const kutu = new THREE.Box3().setFromObject(scene);
    ust?.add(scene);
    return boy / Math.max(kutu.getSize(new THREE.Vector3()).y, 1e-6);
  }, [scene, boy]);

  const sekil = useMemo(() => yuzSekilleri(scene), [scene]);
  const bas = useMemo(() => scene.getObjectByName('head') ?? null, [scene]);
  const boyun = useMemo(() => scene.getObjectByName('neck_01') ?? null, [scene]);
  const gogus = useMemo(() => scene.getObjectByName('spine_03') ?? null, [scene]);
  // Bu kemikler animasyonla güncellenmiyor (dinlenme duruşu); koddan eklenen dönüşler birikmesin diye her karede
  // dinlenme dönüşünden başlanır.
  const dinlenme = useMemo(
    () => new Map([bas, boyun, gogus].filter((k): k is THREE.Object3D => !!k).map((k) => [k, k.quaternion.clone()])),
    [bas, boyun, gogus],
  );

  useEffect(() => {
    scene.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) {
        m.castShadow = true;
        // Deri kemiklerle hareket eder; sınır kutusu bağlama duruşundan kalır, kenarda kesilmesin.
        m.frustumCulled = false;
      }
    });
  }, [scene]);

  // Anlık ifade olayları: baş sallama ve gülümseme zamanları (saniye, saat: useFrame'in clock'u).
  const olay = useRef({ salla: -10, gulumse: -10, gulumseSure: 0, simdi: 0 });
  useEffect(() => {
    if (bitti) {
      const o = olay.current;
      o.salla = o.simdi;
      o.gulumse = o.simdi;
      o.gulumseSure = 5;
    }
  }, [bitti]);
  useEffect(() => {
    if (mesaj?.tur === 'ara_dogru') {
      const o = olay.current;
      o.salla = o.simdi;
      o.gulumse = o.simdi;
      o.gulumseSure = 2;
    }
  }, [mesaj]);
  const hareket: Hareket = konusuyor ? 'konus' : 'bekle';
  if (import.meta.env.DEV) (window as unknown as { __rehber: unknown }).__rehber = { actions, hareket, scene, olay };

  useEffect(() => {
    const a = actions[hareket];
    if (!a) return;
    a.reset().fadeIn(0.5);
    a.setLoop(THREE.LoopRepeat, Infinity);
    // Aynı döngü hep aynı yerden başlamasın.
    a.time = Math.random() * a.getClip().duration;
    a.play();
    return () => {
      a.fadeOut(0.5);
    };
  }, [actions, hareket]);

  // Her kare: gövdeyi çocuğa çevir, başla bak, göz kırp, konuşurken ağzı oynat, ifadeyi yumuşakça değiştir.
  const g = useMemo(
    () => ({
      kamera: new THREE.Vector3(),
      hedef: new THREE.Vector3(),
      basKonum: new THREE.Vector3(),
      kokQ: new THREE.Quaternion(),
      ustQ: new THREE.Quaternion(),
      basQ: new THREE.Quaternion(),
      fark: new THREE.Quaternion(),
      euler: new THREE.Euler(0, 0, 0, 'YXZ'),
      masa: new THREE.Vector3(0, 0, 0),
      bakYaw: 0,
      bakPitch: 0,
      kirp: 0,
      sonrakiKirpma: 2,
      sonrakiGoz: 8,
      gozBitis: 0,
      cene: 0,
      gulumseme: 0.5,
    }),
    [],
  );
  useFrame(({ camera, clock }, dt) => {
    const k = kok.current;
    if (!k) return;
    const t = clock.elapsedTime;
    olay.current.simdi = t;

    camera.getWorldPosition(g.kamera);
    const yon = Math.atan2(g.kamera.x - k.position.x, g.kamera.z - k.position.z);
    let fark = yon - k.rotation.y;
    fark = Math.atan2(Math.sin(fark), Math.cos(fark));
    k.rotation.y += fark * Math.min(1, 3 * dt);

    // Bakış: çoğu zaman çocuğa; konuşmuyorken ara sıra masadaki nesnelere göz atar.
    if (!konusuyor && t > g.sonrakiGoz) {
      g.gozBitis = t + 1.4;
      g.sonrakiGoz = t + 7 + Math.random() * 7;
    }
    const masayaBak = t < g.gozBitis;
    for (const [kemik, q] of dinlenme) kemik.quaternion.copy(q);
    // Nefes: göğüs çok hafif öne-arkaya (≈4 sn'de bir).
    if (gogus) {
      g.euler.set(Math.sin(t * 1.6) * 0.012, 0, 0);
      gogus.quaternion.multiply(g.fark.setFromEuler(g.euler));
    }
    if (bas) {
      bas.getWorldPosition(g.basKonum);
      g.hedef.copy(masayaBak ? g.masa : g.kamera).sub(g.basKonum).normalize();
      k.getWorldQuaternion(g.kokQ);
      g.hedef.applyQuaternion(g.fark.copy(g.kokQ).invert());
      const yaw = THREE.MathUtils.clamp(Math.atan2(g.hedef.x, g.hedef.z), -0.7, 0.7);
      const pitch = THREE.MathUtils.clamp(Math.asin(THREE.MathUtils.clamp(g.hedef.y, -1, 1)), -0.45, 0.35);
      g.bakYaw = yumusat(g.bakYaw, yaw, 5, dt);
      g.bakPitch = yumusat(g.bakPitch, pitch, 5, dt);
      // Baş sallama: iki kez, kısa ve yumuşak.
      const s = t - olay.current.salla;
      const salla = s >= 0 && s < 1.1 ? Math.sin((s / 1.1) * Math.PI * 4) * 0.12 * (1 - s / 1.1) : 0;
      // Dönüş boyun (%35) ve başa (%65) paylaştırılır; kayıtlı hareketin üstüne eklenir.
      for (const [kemik, pay] of [
        [boyun, 0.35],
        [bas, 0.65],
      ] as const) {
        if (!kemik?.parent) continue;
        g.euler.set(-(g.bakPitch + salla) * pay, g.bakYaw * pay, 0);
        g.fark.setFromEuler(g.euler);
        // Kökün yerel uzayındaki dönüşü dünya uzayına taşı: kök · fark · kök⁻¹
        g.fark.premultiply(g.kokQ).multiply(g.ustQ.copy(g.kokQ).invert());
        kemik.parent.updateWorldMatrix(true, false);
        kemik.getWorldQuaternion(g.basQ);
        g.basQ.premultiply(g.fark);
        kemik.parent.getWorldQuaternion(g.ustQ);
        kemik.quaternion.copy(g.ustQ.invert().multiply(g.basQ));
        kemik.updateWorldMatrix(false, false);
      }
    }

    // Göz kırpma: 2–5 saniyede bir, 0,15 sn.
    if (t > g.sonrakiKirpma) {
      g.kirp = t;
      g.sonrakiKirpma = t + 2 + Math.random() * 3;
    }
    const kp = (t - g.kirp) / 0.15;
    const goz = kp >= 0 && kp < 1 ? Math.sin(kp * Math.PI) : 0;
    sekil('eyeBlinkLeft', goz);
    sekil('eyeBlinkRight', goz);

    // Ağız: konuşurken hece ritminde (~5 hece/sn), açıklığı değişken. Kayıtlı sesten ölçülmüyor, yaklaşık.
    const hece = konusuyor
      ? Math.max(0, Math.sin(t * 15.5) * 0.5 + Math.sin(t * 9.3 + 1.7) * 0.3 + 0.15) * 0.55
      : 0;
    g.cene = yumusat(g.cene, hece, 18, dt);
    sekil('jawOpen', g.cene);
    sekil('mouthFunnel', konusuyor ? Math.max(0, Math.sin(t * 6.1)) * 0.25 : 0);

    // İfade: hep gülümser (0,5); ara doğruda ve başarıda kocaman (yanaklar da kalkar).
    const o = olay.current;
    const gulumseHedef = t - o.gulumse < o.gulumseSure ? 0.85 : 0.5;
    g.gulumseme = yumusat(g.gulumseme, gulumseHedef, 4, dt);
    sekil('mouthSmileLeft', g.gulumseme);
    sekil('mouthSmileRight', g.gulumseme);
    sekil('cheekSquintLeft', g.gulumseme * 0.6);
    sekil('cheekSquintRight', g.gulumseme * 0.6);
    sekil('mouthDimpleLeft', g.gulumseme * 0.3);
    sekil('mouthDimpleRight', g.gulumseme * 0.3);
    sekil('browInnerUp', konusuyor ? 0.15 + Math.max(0, Math.sin(t * 2.3)) * 0.2 : 0);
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

useGLTF.preload(MODEL);
