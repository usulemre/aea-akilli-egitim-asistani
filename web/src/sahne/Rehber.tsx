import { useGLTF } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import * as THREE from 'three';
import { clone as iskeletliKopya } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { profilAl, profilDinle } from '../arayuz/profil';
import { useDurum, type Oyun } from '../oyun/oyun';
import { konusmaDinle, konusuyorMu } from '../ses/ses';

/**
 * Rehber: beyaz önlüklü, güler yüzlü öğretmen. Model: "Doctor", Stan (Sketchfab, CC-BY 4.0); stetoskop çıkarıldı,
 * dokular küçültüldü (gltf-transform). Modelin hazır hareketi yok; bütün hareketler burada kemiklere verilir:
 * düz duruş, nefes, gözleri ve başıyla çocuğa bakma, açılışta ve dokununca el sallama, yönerge söylerken anlatma,
 * ara doğruda baş sallama, etkinlik bitince kolları havada sevinme. Olumsuz hareket ya da ifade bilerek yok.
 *
 * Ölçüler: model metre cinsinden, ayak tabanı y=0, saç tepesi y≈1,82; `boy` ile sahne birimine büyütülür.
 */

const MODEL = `${import.meta.env.BASE_URL}karakter/ogretmen.glb`;
const MODEL_BOY = 1.82;
useGLTF.preload(MODEL);

function useKonusuyor() {
  return useSyncExternalStore(konusmaDinle, konusuyorMu);
}

export function useRehberAcik() {
  const [acik, setAcik] = useState(() => profilAl().rehber);
  useEffect(() => profilDinle((p) => setAcik(p.rehber)), []);
  return acik;
}

const yumusat = (simdi: number, hedef: number, hiz: number, dt: number) => simdi + (hedef - simdi) * Math.min(1, hiz * dt);
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/** three.js düğüm adlarındaki noktaları atar; glTF sıra ekini ("_046") de at: "DEF-upper_arm.L_046" → "DEF-upper_armL". */
const sadeAd = (ad: string) => ad.replace(/_\d+$/, '');

// Geçici nesneler (her karede yeniden oluşturulmasın).
const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _qp = new THREE.Quaternion();
const _qw = new THREE.Quaternion();
const _hedef = new THREE.Vector3();

/** Kemiği, kendisinden ilk alt kemiğine giden yön dünya uzayında `hedef` olacak şekilde döndürür (alt zincir de döner). */
function yonelt(kemik: THREE.Bone, hedef: THREE.Vector3) {
  const cocuk = kemik.children.find((c) => (c as THREE.Bone).isBone);
  if (!cocuk || !kemik.parent) return;
  kemik.updateWorldMatrix(true, true);
  kemik.getWorldPosition(_a);
  cocuk.getWorldPosition(_b);
  _q.setFromUnitVectors(_b.sub(_a).normalize(), _hedef.copy(hedef).normalize());
  kemik.getWorldQuaternion(_qw);
  kemik.parent.getWorldQuaternion(_qp);
  kemik.quaternion.copy(_qp.invert().multiply(_q.multiply(_qw)));
  kemik.updateWorldMatrix(false, true);
}

/** Kemiğe dünya uzayında ek bir dönüş uygular. */
function dunyadaDondur(kemik: THREE.Object3D, ek: THREE.Quaternion) {
  if (!kemik.parent) return;
  kemik.updateWorldMatrix(true, false);
  kemik.getWorldQuaternion(_qw);
  kemik.parent.getWorldQuaternion(_qp);
  kemik.quaternion.copy(_qp.invert().multiply(_q.copy(ek).multiply(_qw)));
  kemik.updateWorldMatrix(false, true);
}

/** Kol zinciri (omuzdan bileğe); her biri iki parçalı (burulma kemiği). */
const KOL = ['DEF-upper_arm', 'DEF-upper_arm001', 'DEF-forearm', 'DEF-forearm001'];
const yanli = (ad: string, yan: 'L' | 'R') => ad.replace(/(DEF-[a-z_]+)/, `$1${yan}`);

/** Modeli kopyalar, hazır pozu uygular, ondan düz ve rahat bir ayakta duruş türetir; temel pozu saklar. */
function hazirla(sahne: THREE.Object3D, klipler: THREE.AnimationClip[]) {
  const kok = iskeletliKopya(sahne);
  const kemik: Record<string, THREE.Bone> = {};
  kok.traverse((o) => {
    if ((o as THREE.Bone).isBone) kemik[sadeAd(o.name)] = o as THREE.Bone;
    if ((o as THREE.Mesh).isMesh) {
      o.castShadow = true;
      o.frustumCulled = false; // iskelet hareket edince sınır kutusu eskir; tek karakter, maliyeti yok
    }
  });

  // Hazır poz (tek kare): uygula, kemik değerlerini al, karıştırıcıyı bırak (bırakınca kemikler eski haline döner).
  const karistirici = new THREE.AnimationMixer(kok);
  if (klipler[0]) karistirici.clipAction(klipler[0]).play();
  karistirici.update(0);
  const anlik = Object.values(kemik).map((k) => [k, k.position.clone(), k.quaternion.clone()] as const);
  karistirici.stopAllAction();
  karistirici.uncacheRoot(kok);
  for (const [k, p, q] of anlik) {
    k.position.copy(p);
    k.quaternion.copy(q);
  }
  kok.updateMatrixWorld(true);

  // Göz kemikleri modelde başın kontrol kemiğine (head) bağlı; yüz ise DEF-spine.006'ya. Baş dönünce gözler de dönsün diye
  // gözleri dünya konumlarını koruyarak yüzün kemiğine taşı.
  for (const ad of ['DEF-eyeL', 'DEF-eyeR']) if (kemik[ad] && kemik['DEF-spine006']) kemik['DEF-spine006'].attach(kemik[ad]);

  // Düz duruş: bacaklar dik, ayaklar hafif dışa (hazır pozda bacak bacak üstündeydi).
  for (const [yan, x] of [['L', 1], ['R', -1]] as const) {
    for (const ad of ['DEF-thigh', 'DEF-thigh001']) if (kemik[yanli(ad, yan)]) yonelt(kemik[yanli(ad, yan)], V(0.04 * x, -1, 0.02));
    for (const ad of ['DEF-shin', 'DEF-shin001']) if (kemik[yanli(ad, yan)]) yonelt(kemik[yanli(ad, yan)], V(0, -1, -0.06));
    if (kemik[`DEF-foot${yan}`]) yonelt(kemik[`DEF-foot${yan}`], V(0.15 * x, -0.45, 1));
  }
  const temel = Object.values(kemik).map((k) => [k, k.quaternion.clone()] as const);

  // Göz bebeğinin baktığı yön, göz kemiğinin yerel ekseninde: göz küresinin merkezinden irise (dokunun ortası) giden yön.
  const gozEkseni = (k?: THREE.Bone) => {
    let kure: THREE.Mesh | undefined;
    k?.traverse((o) => {
      const mm = o as THREE.Mesh;
      if (mm.isMesh && (mm.material as THREE.Material).name === 'eye_cornea') kure = mm;
    });
    if (!k || !kure) return V(0, 0, 1);
    const geo = kure.geometry;
    const uv = geo.getAttribute('uv');
    let enYakin = 0;
    let enAz = Infinity;
    for (let i = 0; i < uv.count; i++) {
      const d = (uv.getX(i) - 0.5) ** 2 + (uv.getY(i) - 0.5) ** 2;
      if (d < enAz) [enAz, enYakin] = [d, i];
    }
    geo.computeBoundingSphere();
    const iris = kure.getVertexPosition(enYakin, new THREE.Vector3());
    const yon = iris.sub(geo.boundingSphere!.center).transformDirection(kure.matrixWorld);
    return yon.applyQuaternion(k.getWorldQuaternion(new THREE.Quaternion()).invert()).normalize();
  };
  return { kok, kemik, temel, gozler: [[kemik['DEF-eyeL'], gozEkseni(kemik['DEF-eyeL'])], [kemik['DEF-eyeR'], gozEkseni(kemik['DEF-eyeR'])]] as const };
}

/** Kol yönleri (karakterin kendi uzayında; +x karakterin solu, +z önü): [üst kol, ön kol]. */
const KOL_YON = {
  dinlen: (x: number, t: number) => [V(0.28 * x, -1, -0.06), V(0.12 * x, -1, 0.3 + Math.sin(t * 1.7 + x) * 0.03)],
  salla: (x: number, t: number) => [V(x, 0.25, 0.15), V(0.15 * x + Math.sin(t * 9) * 0.35, 1, 0.15)],
  anlat: (x: number, t: number) => [V(0.35 * x, -1, 0.35), V(0.3 * x + Math.sin(t * 2.3 + x) * 0.2, 0.15 + Math.sin(t * 3.1) * 0.15, 1)],
  sevin: (x: number, t: number) => [V(0.55 * x, 1, 0.1), V(0.3 * x + Math.sin(t * 14) * 0.15, 1, 0)],
};

export function Rehber({ oyun, yer, boy }: { oyun: Oyun; yer: [number, number, number]; boy: number }) {
  const { scene, animations } = useGLTF(MODEL);
  const m = useMemo(() => hazirla(scene, animations), [scene, animations]);
  const konusuyor = useKonusuyor();
  const bitti = useDurum(oyun, (d) => d.bitti);
  const mesaj = useDurum(oyun, (d) => d.mesaj);
  const kok = useRef<THREE.Group>(null);
  const govde = useRef<THREE.Group>(null);

  // Anlık olaylar (saniye; useFrame saatine göre). Açılışta el sallar.
  const olay = useRef({ salla: -10, sevin: -10, elSalla: 0.6, simdi: 0 });
  useEffect(() => {
    if (bitti) olay.current.sevin = olay.current.simdi;
  }, [bitti]);
  useEffect(() => {
    if (mesaj?.tur === 'ara_dogru') olay.current.salla = olay.current.simdi;
  }, [mesaj]);
  if (import.meta.env.DEV) (window as unknown as { __rehber: unknown }).__rehber = { olay, konusuyor, m };

  const g = useMemo(
    () => ({
      kamera: new THREE.Vector3(),
      yerel: new THREE.Vector3(),
      kokQ: new THREE.Quaternion(),
      kokTers: new THREE.Quaternion(),
      ek: new THREE.Quaternion(),
      yari: new THREE.Quaternion(),
      euler: new THREE.Euler(0, 0, 0, 'YXZ'),
      eksen: new THREE.Vector3(),
      hedef: new THREE.Vector3(),
      bakYaw: 0,
      bakPitch: 0,
      salla: 1,
      anlat: 0,
      sevin: 0,
    }),
    [],
  );

  useFrame(({ camera, clock }, dt) => {
    const k = kok.current;
    if (!k || !govde.current) return;
    const t = clock.elapsedTime;
    const o = olay.current;
    o.simdi = t;
    const b = m.kemik;

    // Temel poza dön; hareketler bunun üstüne eklenir.
    for (const [kemik, q] of m.temel) kemik.quaternion.copy(q);

    // Gövde çocuğa döner.
    camera.getWorldPosition(g.kamera);
    k.parent?.worldToLocal(g.yerel.copy(g.kamera));
    let fark = Math.atan2(g.yerel.x - k.position.x, g.yerel.z - k.position.z) - k.rotation.y;
    fark = Math.atan2(Math.sin(fark), Math.cos(fark));
    k.rotation.y += fark * Math.min(1, 3 * dt);

    // Durum ağırlıkları: yumuşak geçiş.
    const sv = t - o.sevin;
    const sevinc = sv >= 0 && sv < 1.8;
    const es = t - o.elSalla;
    const elSalliyor = es >= 0 && es < 2.2;
    g.sevin = yumusat(g.sevin, sevinc ? 1 : 0, 8, dt);
    g.salla = yumusat(g.salla, elSalliyor && !sevinc ? 1 : 0, 7, dt);
    g.anlat = yumusat(g.anlat, konusuyor && !elSalliyor && !sevinc ? 1 : 0, 4, dt);

    // Sevinçte iki küçük zıplama; nefes ve hafif sallanma.
    govde.current.position.y = sevinc ? Math.abs(Math.sin((sv / 1.8) * Math.PI * 2)) * 0.06 : 0;
    m.kok.updateMatrixWorld(true);
    m.kok.getWorldQuaternion(g.kokQ);
    g.kokTers.copy(g.kokQ).invert();
    const kendi = (x: number, y: number, z: number) => g.eksen.set(x, y, z).applyQuaternion(g.kokQ);
    if (b['DEF-spine003']) dunyadaDondur(b['DEF-spine003'], g.ek.setFromAxisAngle(kendi(1, 0, 0), Math.sin(t * 1.9) * 0.015));
    if (b['DEF-spine002']) dunyadaDondur(b['DEF-spine002'], g.ek.setFromAxisAngle(kendi(0, 0, 1), Math.sin(t * 0.9) * 0.02));

    // Kollar: dinlenme; sağ kol el sallar, sol kol anlatır (sağ kol da hafifçe eşlik eder); sevinçte ikisi havada.
    for (const [yan, x] of [['L', 1], ['R', -1]] as const) {
      const yonler = KOL_YON.dinlen(x, t);
      const karis = (diger: THREE.Vector3[], w: number) => yonler.forEach((v, i) => v.lerp(diger[i], w));
      if (yan === 'R') karis(KOL_YON.salla(x, t), g.salla);
      karis(KOL_YON.anlat(x, t + (yan === 'R' ? 1.3 : 0)), yan === 'L' ? g.anlat : g.anlat * 0.3);
      karis(KOL_YON.sevin(x, t), g.sevin);
      KOL.forEach((ad, i) => {
        const kemik = b[yanli(ad, yan)];
        if (kemik) yonelt(kemik, g.hedef.copy(yonler[i < 2 ? 0 : 1]).applyQuaternion(g.kokQ));
      });
    }

    // Baş: çocuğa bakar, konuşurken hafifçe yana eğilir; ara doğruda iki kez "evet" der. Dönüş boyun ve başa paylaşılır.
    const bas = b['DEF-spine006'];
    if (bas) {
      bas.getWorldPosition(_a);
      _b.copy(g.kamera).sub(_a).applyQuaternion(g.kokTers);
      g.bakYaw = yumusat(g.bakYaw, THREE.MathUtils.clamp(Math.atan2(_b.x, _b.z), -0.5, 0.5), 4, dt);
      g.bakPitch = yumusat(g.bakPitch, THREE.MathUtils.clamp(Math.atan2(_b.y, Math.hypot(_b.x, _b.z)), -0.3, 0.3), 4, dt);
      const s = t - o.salla;
      const evet = s >= 0 && s < 1.1 ? Math.sin((s / 1.1) * Math.PI * 4) * 0.14 * (1 - s / 1.1) : 0;
      const egim = konusuyor ? Math.sin(t * 1.3) * 0.07 : Math.sin(t * 0.7) * 0.03;
      g.ek.setFromEuler(g.euler.set(-g.bakPitch + evet, g.bakYaw, egim));
      g.yari.identity().slerp(g.ek, 0.5);
      // Karakter uzayındaki dönüşü dünya uzayına taşı: kok · q · kok⁻¹
      g.yari.premultiply(g.kokQ).multiply(g.kokTers);
      if (b['DEF-spine005']) dunyadaDondur(b['DEF-spine005'], g.yari);
      dunyadaDondur(bas, g.yari);
    }

    // Gözler kameraya döner (en çok 0,18 rad; daha fazlasında göz kapağının altı görünür).
    for (const [goz, eksen] of m.gozler) {
      if (!goz) continue;
      goz.updateWorldMatrix(true, false);
      goz.getWorldPosition(_a);
      const simdiki = g.hedef.copy(eksen).applyQuaternion(goz.getWorldQuaternion(_qw));
      const istenen = _b.copy(g.kamera).sub(_a).normalize();
      const aci = simdiki.angleTo(istenen);
      g.ek.setFromUnitVectors(simdiki, istenen);
      if (aci > 0.18) g.ek.slerp(g.yari.identity(), 1 - 0.18 / aci);
      dunyadaDondur(goz, g.ek);
    }
  });

  return (
    <group
      ref={kok}
      position={yer}
      scale={boy / MODEL_BOY}
      onClick={(e) => {
        e.stopPropagation();
        olay.current.elSalla = olay.current.simdi;
        oyun.yonergeyiOku();
      }}
    >
      <group ref={govde}>
        <primitive object={m.kok} />
      </group>
    </group>
  );
}
