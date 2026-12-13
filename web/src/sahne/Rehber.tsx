import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import * as THREE from 'three';
import { profilAl, profilDinle } from '../arayuz/profil';
import { useDurum, type Oyun } from '../oyun/oyun';
import { konusmaDinle, konusuyorMu } from '../ses/ses';

/**
 * Rehber: beyaz önlüklü, papyonlu, cebinde kalemleri olan sevimli bir ayıcık öğretmen (peluş oyuncak görünümü).
 * Tamamı kodla çizilir (model dosyası, indirme ve lisans yok). Masanın yanında durur, hep gülümser ve çocuğa bakar.
 * Açılışta ve dokunulunca el sallar; yönergeyi söylerken ağzı ve eli oynar; ara doğruda başını sallar, etkinlik
 * bitince zıplayıp kollarını kaldırır. Olumsuz hareket ya da ifade bilerek yok.
 *
 * Ölçüler modelin kendi biriminde: boy 1 (ayak tabanı y=0, kulak ucu y≈1); `boy` ile sahne birimine büyütülür.
 */

function useKonusuyor() {
  return useSyncExternalStore(konusmaDinle, konusuyorMu);
}

export function useRehberAcik() {
  const [acik, setAcik] = useState(() => profilAl().rehber);
  useEffect(() => profilDinle((p) => setAcik(p.rehber)), []);
  return acik;
}

const yumusat = (simdi: number, hedef: number, hiz: number, dt: number) => simdi + (hedef - simdi) * Math.min(1, hiz * dt);

const RENK = {
  tuy: '#c98d5a',
  tuyAcik: '#f2d6b0',
  kulakIci: '#f3b9a5',
  burun: '#3b2a22',
  goz: '#1f1612',
  yanak: '#ff9e9e',
  onluk: '#fbfbf9',
  onlukGolge: '#e7ebef',
  papyon: '#e5484d',
  dugme: '#9aa7b4',
  agiz: '#5a2a24',
  dil: '#ff8a8a',
};

/** Malzemeler bir kez oluşturulur, bütün ayıcıklarda paylaşılır. */
function malzemeler() {
  const tuy = new THREE.MeshPhysicalMaterial({
    color: RENK.tuy,
    roughness: 0.85,
    sheen: 1,
    sheenRoughness: 0.45,
    sheenColor: new THREE.Color('#ffe3c4'),
  });
  const tuyAcik = tuy.clone();
  tuyAcik.color.set(RENK.tuyAcik);
  return {
    tuy,
    tuyAcik,
    kulakIci: new THREE.MeshStandardMaterial({ color: RENK.kulakIci, roughness: 0.9 }),
    burun: new THREE.MeshPhysicalMaterial({ color: RENK.burun, roughness: 0.25, clearcoat: 1 }),
    goz: new THREE.MeshPhysicalMaterial({ color: RENK.goz, roughness: 0.15, clearcoat: 1 }),
    parilti: new THREE.MeshBasicMaterial({ color: '#ffffff' }),
    yanak: new THREE.MeshBasicMaterial({ color: RENK.yanak, transparent: true, opacity: 0.55, depthWrite: false }),
    onluk: new THREE.MeshStandardMaterial({ color: RENK.onluk, roughness: 0.75, side: THREE.DoubleSide }),
    onlukGolge: new THREE.MeshStandardMaterial({ color: RENK.onlukGolge, roughness: 0.8 }),
    papyon: new THREE.MeshStandardMaterial({ color: RENK.papyon, roughness: 0.5 }),
    dugme: new THREE.MeshStandardMaterial({ color: RENK.dugme, roughness: 0.4, metalness: 0.2 }),
    agiz: new THREE.MeshStandardMaterial({ color: RENK.agiz, roughness: 0.6 }),
    dil: new THREE.MeshStandardMaterial({ color: RENK.dil, roughness: 0.6 }),
    cizgi: new THREE.MeshStandardMaterial({ color: RENK.burun, roughness: 0.5 }),
    kalemMavi: new THREE.MeshStandardMaterial({ color: '#3b82f6', roughness: 0.4 }),
    kalemSari: new THREE.MeshStandardMaterial({ color: '#f5b301', roughness: 0.4 }),
  };
}

/** Önlüğün gövdesi: önü açık, aşağı doğru hafif genişleyen, yakaya doğru daralan döner yüzey. */
function onlukGeometrisi() {
  const profil = [
    [0.255, 0.1],
    [0.255, 0.16],
    [0.25, 0.26],
    [0.24, 0.36],
    [0.225, 0.44],
    [0.2, 0.5],
    [0.16, 0.545],
    [0.11, 0.57],
  ].map(([r, y]) => new THREE.Vector2(r, y));
  const bosluk = 0.62; // önde açık kalan açı (radyan): altından açık renk göbek görünür
  return new THREE.LatheGeometry(profil, 48, bosluk / 2, Math.PI * 2 - bosluk);
}

/** Gülümseme çizgisi: ağzın iki yanından yukarı kıvrılan ince boru. */
function gulumsemeGeometrisi() {
  const egri = new THREE.QuadraticBezierCurve3(
    new THREE.Vector3(-0.045, 0.012, 0),
    new THREE.Vector3(0, -0.03, 0.012),
    new THREE.Vector3(0.045, 0.012, 0),
  );
  return new THREE.TubeGeometry(egri, 24, 0.0065, 8, false);
}

const KURE = new THREE.SphereGeometry(1, 40, 28);
const KAPSUL = new THREE.CapsuleGeometry(1, 1, 8, 20);
const SILINDIR = new THREE.CylinderGeometry(1, 1, 1, 16);

/**
 * @param yer ayak tabanının konumu (sahne birimi)
 * @param boy ayıcığın boyu (sahne birimi)
 */
export function Rehber({ oyun, yer, boy }: { oyun: Oyun; yer: [number, number, number]; boy: number }) {
  const m = useMemo(malzemeler, []);
  const onluk = useMemo(onlukGeometrisi, []);
  const gulumseme = useMemo(gulumsemeGeometrisi, []);
  const konusuyor = useKonusuyor();
  const bitti = useDurum(oyun, (d) => d.bitti);
  const mesaj = useDurum(oyun, (d) => d.mesaj);

  const kok = useRef<THREE.Group>(null);
  const govde = useRef<THREE.Group>(null);
  const bas = useRef<THREE.Group>(null);
  const sagKol = useRef<THREE.Group>(null);
  const solKol = useRef<THREE.Group>(null);
  const gozler = useRef<THREE.Group>(null);
  const kaslar = useRef<THREE.Group>(null);
  const agiz = useRef<THREE.Group>(null);
  const gulus = useRef<THREE.Mesh>(null);
  const sagKulak = useRef<THREE.Mesh>(null);
  const solKulak = useRef<THREE.Mesh>(null);

  // Anlık olaylar (saniye; useFrame saatine göre). Açılışta el sallar.
  const olay = useRef({ salla: -10, sevin: -10, elSalla: 0.6, simdi: 0 });
  useEffect(() => {
    if (bitti) olay.current.sevin = olay.current.simdi;
  }, [bitti]);
  useEffect(() => {
    if (mesaj?.tur === 'ara_dogru') olay.current.salla = olay.current.simdi;
  }, [mesaj]);
  if (import.meta.env.DEV) (window as unknown as { __rehber: unknown }).__rehber = { olay, konusuyor };

  const g = useMemo(
    () => ({
      kamera: new THREE.Vector3(),
      yerel: new THREE.Vector3(),
      bakYaw: 0,
      bakPitch: 0,
      kirp: 0,
      sonrakiKirpma: 1.5,
      kulak: -10,
      sonrakiKulak: 4,
      agiz: 0,
      mutlu: 0,
    }),
    [],
  );

  useFrame(({ camera, clock }, dt) => {
    const k = kok.current;
    if (!k || !govde.current || !bas.current || !sagKol.current || !solKol.current) return;
    const t = clock.elapsedTime;
    const o = olay.current;
    o.simdi = t;

    // Gövde çocuğa döner.
    camera.getWorldPosition(g.kamera);
    k.parent?.worldToLocal(g.yerel.copy(g.kamera));
    const yon = Math.atan2(g.yerel.x - k.position.x, g.yerel.z - k.position.z);
    let fark = yon - k.rotation.y;
    fark = Math.atan2(Math.sin(fark), Math.cos(fark));
    k.rotation.y += fark * Math.min(1, 3 * dt);

    // Sevinç (bitişte 1,6 sn): iki küçük zıplama ve kollar havada.
    const sv = t - o.sevin;
    const sevinc = sv >= 0 && sv < 1.6 ? 1 : 0;
    const zipla = sevinc ? Math.abs(Math.sin((sv / 1.6) * Math.PI * 2)) * 0.07 : 0;
    g.mutlu = yumusat(g.mutlu, sevinc || t - o.salla < 1.4 ? 1 : 0, 6, dt);

    // Nefes ve hafif sallanma; peluş gibi yumuşak.
    const nefes = Math.sin(t * 1.9) * 0.012;
    govde.current.position.y = zipla;
    govde.current.scale.set(1 - nefes * 0.5, 1 + nefes, 1 - nefes * 0.5);
    govde.current.rotation.z = Math.sin(t * 0.9) * 0.025;

    // Baş: kameraya bakar (gövdeye göre), konuşurken hafifçe yana eğilir; ara doğruda iki kez evet der.
    const yerelHedef = bas.current.parent!.worldToLocal(g.yerel.copy(g.kamera));
    const basYerel = bas.current.position;
    const dx = yerelHedef.x - basYerel.x;
    const dy = yerelHedef.y - basYerel.y;
    const dz = yerelHedef.z - basYerel.z;
    const yaw = THREE.MathUtils.clamp(Math.atan2(dx, dz), -0.6, 0.6);
    const pitch = THREE.MathUtils.clamp(Math.atan2(dy, Math.hypot(dx, dz)), -0.35, 0.35);
    g.bakYaw = yumusat(g.bakYaw, yaw, 5, dt);
    g.bakPitch = yumusat(g.bakPitch, pitch, 5, dt);
    const s = t - o.salla;
    const evet = s >= 0 && s < 1.1 ? Math.sin((s / 1.1) * Math.PI * 4) * 0.16 * (1 - s / 1.1) : 0;
    bas.current.rotation.set(-g.bakPitch + evet, g.bakYaw, (konusuyor ? Math.sin(t * 1.3) * 0.08 : Math.sin(t * 0.7) * 0.05));

    // Kollar: el sallama (sağ kol), konuşurken anlatma, sevinçte iki kol havada; yoksa yanlarda hafif salınım.
    const es = t - o.elSalla;
    const elSalliyor = es >= 0 && es < 2.2;
    // Sağ kol -x tarafında: dışa açılması z ekseninde eksi dönüş; sol kol için artı.
    let sagZ = -0.22 - Math.sin(t * 1.9) * 0.03;
    let sagX = 0;
    let solZ = 0.22 + Math.sin(t * 1.9) * 0.03;
    let solX = 0;
    if (sevinc) {
      sagZ = -2.5 - Math.sin(sv * 14) * 0.15;
      solZ = 2.5 + Math.sin(sv * 14) * 0.15;
    } else if (elSalliyor) {
      sagZ = -2.4 - Math.sin(es * 11) * 0.35;
    } else if (konusuyor) {
      sagZ = -0.6 - Math.sin(t * 3.1) * 0.25;
      sagX = -0.7 + Math.sin(t * 2.3) * 0.2;
      solZ = 0.3 + Math.max(0, Math.sin(t * 2.1 + 1)) * 0.2;
      solX = -0.2;
    }
    sagKol.current.rotation.z = yumusat(sagKol.current.rotation.z, sagZ, 10, dt);
    sagKol.current.rotation.x = yumusat(sagKol.current.rotation.x, sagX, 8, dt);
    solKol.current.rotation.z = yumusat(solKol.current.rotation.z, solZ, 10, dt);
    solKol.current.rotation.x = yumusat(solKol.current.rotation.x, solX, 8, dt);

    // Göz kırpma (2–5 sn'de bir); mutluyken gözler hafif kısılır (gülen göz).
    if (t > g.sonrakiKirpma) {
      g.kirp = t;
      g.sonrakiKirpma = t + 2 + Math.random() * 3;
    }
    const kp = (t - g.kirp) / 0.16;
    const kirpma = kp >= 0 && kp < 1 ? Math.sin(kp * Math.PI) : 0;
    if (gozler.current) gozler.current.scale.y = Math.max(0.08, 1 - kirpma - g.mutlu * 0.35);
    if (kaslar.current) kaslar.current.position.y = (konusuyor ? 0.008 + Math.max(0, Math.sin(t * 2.3)) * 0.01 : 0) + g.mutlu * 0.012;

    // Kulaklar ara sıra kıpırdar.
    if (t > g.sonrakiKulak) {
      g.kulak = t;
      g.sonrakiKulak = t + 5 + Math.random() * 6;
    }
    const ku = (t - g.kulak) / 0.5;
    const kulak = ku >= 0 && ku < 1 ? Math.sin(ku * Math.PI * 3) * 0.18 * (1 - ku) : 0;
    if (sagKulak.current) sagKulak.current.rotation.z = -kulak;
    if (solKulak.current) solKulak.current.rotation.z = kulak * 0.6;

    // Ağız: konuşurken hece ritminde açılır (~5 hece/sn); kapalıyken gülümseme çizgisi, mutluyken daha geniş.
    const hece = konusuyor ? Math.max(0, Math.sin(t * 15.5) * 0.5 + Math.sin(t * 9.3 + 1.7) * 0.3 + 0.2) : 0;
    g.agiz = yumusat(g.agiz, Math.max(hece, g.mutlu * 0.7), 18, dt);
    if (agiz.current) {
      agiz.current.scale.set(1 + g.mutlu * 0.25, Math.max(0.001, g.agiz), 1);
      agiz.current.visible = g.agiz > 0.03;
    }
    if (gulus.current) gulus.current.scale.setScalar(1 + g.mutlu * 0.3);
  });

  const elSalla = () => {
    olay.current.elSalla = olay.current.simdi;
  };

  return (
    <group
      ref={kok}
      position={yer}
      scale={boy}
      onClick={(e) => {
        e.stopPropagation();
        elSalla();
        oyun.yonergeyiOku();
      }}
    >
      {/* Ayaklar (gövde zıplasa da yerde kalmasın diye ayrı) */}
      {[-1, 1].map((x) => (
        <group key={x} position={[x * 0.1, 0.045, 0.035]}>
          <mesh geometry={KURE} material={m.tuy} scale={[0.085, 0.05, 0.115]} castShadow />
          <mesh geometry={KURE} material={m.tuyAcik} position={[0, -0.005, 0.07]} scale={[0.05, 0.035, 0.05]} />
        </group>
      ))}

      <group ref={govde}>
        {/* Bacaklar ve gövde (tüy); önlüğün açıklığından açık renk göbek görünür. */}
        {[-1, 1].map((x) => (
          <mesh key={x} geometry={KAPSUL} material={m.tuy} position={[x * 0.1, 0.1, 0]} scale={[0.07, 0.04, 0.07]} />
        ))}
        <mesh geometry={KURE} material={m.tuy} position={[0, 0.34, 0]} scale={[0.215, 0.25, 0.19]} castShadow />
        <mesh geometry={KURE} material={m.tuyAcik} position={[0, 0.3, 0.11]} scale={[0.13, 0.17, 0.09]} />

        {/* Önlük */}
        <group scale={[1, 1, 0.86]}>
          <mesh geometry={onluk} material={m.onluk} castShadow />
        </group>
        {/* Yaka: boynun çevresinde yuvarlak, önü açık */}
        <mesh material={m.onluk} position={[0, 0.555, 0]} rotation={[Math.PI / 2, 0, Math.PI / 2 + 0.45]} scale={[1, 0.86, 1]}>
          <torusGeometry args={[0.115, 0.024, 12, 40, Math.PI * 2 - 0.9]} />
        </mesh>
        {/* Düğmeler */}
        {[0.42, 0.32, 0.22].map((y) => (
          <mesh key={y} geometry={KURE} material={m.dugme} position={[-0.075, y, 0.2]} scale={0.013} />
        ))}
        {/* Göğüs cebi ve kalemler */}
        <mesh geometry={KURE} material={m.onlukGolge} position={[0.115, 0.4, 0.175]} rotation={[0, 0.45, 0]} scale={[0.055, 0.045, 0.012]} />
        <mesh geometry={SILINDIR} material={m.kalemMavi} position={[0.1, 0.45, 0.172]} rotation={[0, 0, 0.08]} scale={[0.008, 0.07, 0.008]} />
        <mesh geometry={SILINDIR} material={m.kalemSari} position={[0.125, 0.445, 0.168]} rotation={[0, 0, -0.1]} scale={[0.008, 0.06, 0.008]} />
        {/* Papyon */}
        <group position={[0, 0.555, 0.135]}>
          {[-1, 1].map((x) => (
            <mesh key={x} geometry={KURE} material={m.papyon} position={[x * 0.032, 0, 0]} rotation={[0, 0, x * 0.25]} scale={[0.034, 0.024, 0.016]} />
          ))}
          <mesh geometry={KURE} material={m.papyon} scale={[0.014, 0.016, 0.018]} />
        </group>

        {/* Kollar: omuzdan döner; kol önlük kolu, uçta tüylü pati. */}
        {[
          { ref: sagKol, x: -1 },
          { ref: solKol, x: 1 },
        ].map(({ ref, x }) => (
          <group key={x} ref={ref} position={[x * 0.205, 0.5, 0]}>
            <mesh geometry={KAPSUL} material={m.onluk} position={[0, -0.12, 0]} scale={[0.058, 0.13, 0.058]} castShadow />
            <mesh geometry={KURE} material={m.onluk} position={[0, -0.215, 0]} scale={[0.066, 0.03, 0.066]} />
            <mesh geometry={KURE} material={m.tuy} position={[0, -0.26, 0.005]} scale={0.058} />
          </group>
        ))}

        {/* Baş */}
        <group ref={bas} position={[0, 0.6, 0]}>
          <mesh geometry={KURE} material={m.tuy} position={[0, 0.19, 0]} scale={[0.24, 0.215, 0.215]} castShadow />
          {/* Kulaklar */}
          {[
            { ref: sagKulak, x: -1 },
            { ref: solKulak, x: 1 },
          ].map(({ ref, x }) => (
            <mesh key={x} ref={ref} geometry={KURE} material={m.tuy} position={[x * 0.165, 0.37, -0.02]} scale={[0.075, 0.07, 0.045]}>
              <mesh geometry={KURE} material={m.kulakIci} position={[0, -0.05, 0.6]} scale={[0.6, 0.6, 0.5]} />
            </mesh>
          ))}
          {/* Burun-ağız çıkıntısı */}
          <mesh geometry={KURE} material={m.tuyAcik} position={[0, 0.125, 0.165]} scale={[0.1, 0.075, 0.07]} />
          <mesh geometry={KURE} material={m.burun} position={[0, 0.16, 0.228]} scale={[0.036, 0.025, 0.022]} />
          <mesh geometry={KURE} material={m.parilti} position={[-0.01, 0.168, 0.247]} scale={[0.008, 0.005, 0.003]} />
          {/* Gülümseme ve açılan ağız */}
          <mesh ref={gulus} geometry={gulumseme} material={m.cizgi} position={[0, 0.112, 0.232]} />
          <group ref={agiz} position={[0, 0.098, 0.222]}>
            <mesh geometry={KURE} material={m.agiz} scale={[0.03, 0.03, 0.012]} />
            <mesh geometry={KURE} material={m.dil} position={[0, -0.014, 0.004]} scale={[0.018, 0.012, 0.01]} />
          </group>
          {/* Gözler (parıltılı) */}
          <group ref={gozler} position={[0, 0.215, 0]}>
            {[-1, 1].map((x) => (
              <group key={x} position={[x * 0.085, 0, 0.19]}>
                <mesh geometry={KURE} material={m.goz} scale={[0.03, 0.036, 0.02]} />
                <mesh geometry={KURE} material={m.parilti} position={[0.009, 0.013, 0.016]} scale={0.009} />
              </group>
            ))}
          </group>
          {/* Kaşlar */}
          <group ref={kaslar}>
            {[-1, 1].map((x) => (
              <mesh
                key={x}
                geometry={KAPSUL}
                material={m.cizgi}
                position={[x * 0.088, 0.27, 0.19]}
                rotation={[0, 0, Math.PI / 2 + x * 0.04]}
                scale={[0.006, 0.022, 0.006]}
              />
            ))}
          </group>
          {/* Pembe yanaklar */}
          {[-1, 1].map((x) => (
            <mesh key={x} geometry={KURE} material={m.yanak} position={[x * 0.145, 0.135, 0.165]} rotation={[0, x * 0.7, 0]} scale={[0.04, 0.026, 0.01]} />
          ))}
        </group>
      </group>
    </group>
  );
}
