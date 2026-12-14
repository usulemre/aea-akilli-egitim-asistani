import { useGLTF } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useXRInputSourceStateContext, useXRSpace } from '@react-three/xr';
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { clone as iskeletKopyala } from 'three/examples/jsm/utils/SkeletonUtils.js';
import * as fizik from '../oyun/fizik';
import { buk, temasBukumu, type Parmak } from './kavrama';
import { eldeki, KUMANDA_ELI, kumandaBilekOfseti } from './vrEller';

/**
 * Gerçek el (Immersive Web "generic-hand", MIT; ten rengine boyandı, `public/xr-kumanda/generic-hand`).
 * - El takibinde kemikler gözlüğün eklem pozlarından okunur (çocuğun gerçek parmakları).
 * - Kumandada aynı el kumandanın tutma noktasına oturur; kavrama tuşu basıldıkça el kapanır, tetikle işaret parmağı
 *   bükülür, başparmak tuşa değince iner.
 * - Bir nesne tutulurken her parmak nesnenin yüzeyine değene kadar bükülür (içine girecekse açılır); yüzeye biraz
 *   gömülür: nesneyi sıkıyormuş gibi. Nesne küre sayılır (görünür modelin sınır küresi).
 */
const JOINTS = [
  'wrist',
  'thumb-metacarpal',
  'thumb-phalanx-proximal',
  'thumb-phalanx-distal',
  'thumb-tip',
  'index-finger-metacarpal',
  'index-finger-phalanx-proximal',
  'index-finger-phalanx-intermediate',
  'index-finger-phalanx-distal',
  'index-finger-tip',
  'middle-finger-metacarpal',
  'middle-finger-phalanx-proximal',
  'middle-finger-phalanx-intermediate',
  'middle-finger-phalanx-distal',
  'middle-finger-tip',
  'ring-finger-metacarpal',
  'ring-finger-phalanx-proximal',
  'ring-finger-phalanx-intermediate',
  'ring-finger-phalanx-distal',
  'ring-finger-tip',
  'pinky-finger-metacarpal',
  'pinky-finger-phalanx-proximal',
  'pinky-finger-phalanx-intermediate',
  'pinky-finger-phalanx-distal',
  'pinky-finger-tip',
] as const;
const IDX = Object.fromEntries(JOINTS.map((j, i) => [j, i])) as Record<(typeof JOINTS)[number], number>;

const zincir = (ad: string) => [`${ad}-phalanx-proximal`, `${ad}-phalanx-intermediate`, `${ad}-phalanx-distal`, `${ad}-tip`].map((j) => IDX[j as (typeof JOINTS)[number]]);
const PARMAKLAR: Parmak[] = [
  { zincir: zincir('index-finger'), pay: [1, 1.1, 0.8], tus: 'tetik' },
  { zincir: zincir('middle-finger'), pay: [1, 1.1, 0.8], tus: 'kavrama' },
  { zincir: zincir('ring-finger'), pay: [1, 1.1, 0.8], tus: 'kavrama' },
  { zincir: zincir('pinky-finger'), pay: [1, 1.1, 0.8], tus: 'kavrama' },
  { zincir: [IDX['thumb-phalanx-proximal'], IDX['thumb-phalanx-distal'], IDX['thumb-tip']], pay: [0.7, 0.9], tus: 'basparmak' },
];
/** Tutarken parmak yüzeye bu oranda gömülür (sıkma). */
const SIKMA = 0.93;
function useElModeli(taraf: 'left' | 'right') {
  const { scene } = useGLTF(`${import.meta.env.BASE_URL}xr-kumanda/generic-hand/${taraf}.glb`);
  return useMemo(() => {
    const kok = iskeletKopyala(scene);
    kok.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) {
        o.frustumCulled = false;
        o.castShadow = true;
      }
    });
    const kemik = JOINTS.map((j) => {
      const o = kok.getObjectByName(j);
      if (!o) throw new Error(`el modelinde ${j} yok`);
      o.updateMatrix();
      o.matrixAutoUpdate = false;
      return o;
    });
    // Bağlama duruşu (açık el), bileğe göre.
    const bilekTers = kemik[0].matrix.clone().invert();
    const bagla = kemik.map((k) => k.matrix.clone().premultiply(bilekTers));
    return { kok, kemik, bagla };
  }, [scene]);
}

const _merkez = new THREE.Vector3();
const _tp = new THREE.Vector3();
const _kokTers = new THREE.Matrix4();

/** Kemik matrisleri hazırken (başlangıç uzayında): tutulan nesneye sar ya da verilen bükülmeleri uygula. */
function parmaklariAyarla(ms: THREE.Matrix4[], taraf: 'left' | 'right', kok: THREE.Object3D | null, tuslar?: Record<Parmak['tus'], number>) {
  const tut = eldeki[taraf];
  let merkez: THREE.Vector3 | null = null;
  let r = 0;
  if (tut && kok) {
    const p = fizik.konumAl(tut.id);
    if (p) {
      kok.updateWorldMatrix(true, false);
      _kokTers.copy(kok.matrixWorld).invert();
      merkez = _merkez.set(p.x, p.y, p.z).applyMatrix4(_kokTers);
      r = (tut.yaricap / kok.matrixWorld.getMaxScaleOnAxis()) * SIKMA;
    }
  }
  for (const p of PARMAKLAR) {
    let c = tuslar ? tuslar[p.tus] * (p.tus === 'basparmak' ? 0.6 : 1.3) : 0;
    if (merkez) {
      const tc = temasBukumu(ms, p, merkez, r);
      if (tc !== null) c = tuslar ? Math.min(Math.max(c, tc), tc) : tc;
    }
    if (c !== 0) buk(ms, p.zincir, p.pay, c);
  }
}

/** El takibi: gerçek eklemlerden. */
export function TakipEli() {
  const durum = useXRInputSourceStateContext('hand');
  const taraf = durum.inputSource.handedness === 'left' ? 'left' : 'right';
  const m = useElModeli(taraf);
  const grup = useRef<THREE.Group>(null);
  const tampon = useMemo(() => new Float32Array(JOINTS.length * 16), []);
  const ms = useMemo(() => JOINTS.map(() => new THREE.Matrix4()), []);
  // Giriş kaynakları kütüphanece ışın uzayının içine yerleştirilir: pozlar o uzaya göre okunur.
  const uzay = useXRSpace();
  useFrame((_s, _dt, kare?: XRFrame) => {
    const el = durum.inputSource.hand;
    if (!kare || !uzay || !kare.fillPoses) return;
    const uzaylar = JOINTS.map((j) => el.get(j)!);
    if (!kare.fillPoses(uzaylar, uzay, tampon)) return;
    for (let i = 0; i < ms.length; i++) ms[i].fromArray(tampon, i * 16);
    parmaklariAyarla(ms, taraf, grup.current);
    for (let i = 0; i < ms.length; i++) {
      m.kemik[i].matrix.copy(ms[i]);
      m.kemik[i].matrixWorldNeedsUpdate = true;
    }
  });
  return (
    <group ref={grup}>
      <primitive object={m.kok} />
    </group>
  );
}

/**
 * Kumanda: el, kumandanın sapını tutar. Bileşen ışın uzayındadır (ışın ileri, -Z). Elin yönü ışına göre kurulur
 * (tutma uzayının eğimi cihazdan cihaza değişir): parmaklar ileri ve biraz aşağı, avuç içe (sağ elde sola), elin sırtı
 * dışa. Bilek yeri: vrEller.kumandaBilekOfseti.
 */
function kumandaBilegi(taraf: 'left' | 'right', tutmaKonumu: THREE.Vector3, out: THREE.Matrix4) {
  const z = KUMANDA_ELI.arka; // -z: parmak yönü
  const y = _y.set(taraf === 'right' ? 1 : -1, 0, 0); // elin sırtı
  const x = _xx.crossVectors(y, z);
  out.makeBasis(x, y, z);
  out.setPosition(kumandaBilekOfseti(taraf, _of).add(tutmaKonumu));
  return out;
}
const _y = new THREE.Vector3();
const _xx = new THREE.Vector3();
const _of = new THREE.Vector3();

export function KumandaEli() {
  const durum = useXRInputSourceStateContext('controller');
  const kaynak = durum.inputSource;
  const taraf = kaynak.handedness === 'left' ? 'left' : 'right';
  const m = useElModeli(taraf);
  const grup = useRef<THREE.Group>(null);
  const ms = useMemo(() => JOINTS.map(() => new THREE.Matrix4()), []);
  const tutma = useMemo(() => new THREE.Matrix4(), []);
  const yumusak = useRef({ kavrama: 0, tetik: 0, basparmak: 0 });
  const uzay = useXRSpace();
  useFrame((_s, dt, kare?: XRFrame) => {
    if (!kare || !uzay || !kaynak.gripSpace) return;
    const poz = kare.getPose(kaynak.gripSpace, uzay);
    if (!poz) return;
    const tp = poz.transform.position;
    kumandaBilegi(taraf, _tp.set(tp.x, tp.y, tp.z), tutma);
    const b = kaynak.gamepad?.buttons ?? [];
    const hedef = {
      tetik: b[0]?.value ?? 0,
      kavrama: b[1]?.value ?? 0,
      basparmak: b[3]?.touched || b[4]?.touched || b[5]?.touched ? 1 : 0,
    };
    const y = yumusak.current;
    const k = Math.min(1, dt * 18);
    y.tetik += (hedef.tetik - y.tetik) * k;
    y.kavrama += (hedef.kavrama - y.kavrama) * k;
    y.basparmak += (hedef.basparmak - y.basparmak) * k;
    for (let i = 0; i < ms.length; i++) ms[i].copy(tutma).multiply(m.bagla[i]);
    parmaklariAyarla(ms, taraf, grup.current, y);
    for (let i = 0; i < ms.length; i++) {
      m.kemik[i].matrix.copy(ms[i]);
      m.kemik[i].matrixWorldNeedsUpdate = true;
    }
  });
  return (
    <group ref={grup}>
      <primitive object={m.kok} />
    </group>
  );
}
