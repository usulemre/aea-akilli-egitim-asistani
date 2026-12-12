import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { Canvas, useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { CuboidCollider, Physics, RigidBody, type RapierRigidBody } from '@react-three/rapier';
import { RENK_KODU, renkOnemli, type Kap, type Nesne } from '../etkinlik/sema';
import * as fizik from '../oyun/fizik';
import { useDurum, type Oyun } from '../oyun/oyun';
import { NesneCarpistirici, nesneYuksekligi } from './modeller';
import { GorunurModel, KapGorunumu } from './KatalogModeli';
import { ElSurucu } from './ElSurucu';
import { DelikModeli, RAF_Y, RafModeli, SinifOrtami, TabanModeli, EslesmeModeli } from './Kaplar';

const MIKNATIS_YARICAP = 1.5;
const NORMAL_YARICAP = 0.75;

export function Sahne({ oyun, hazir, el = false }: { oyun: Oyun; hazir: () => void; el?: boolean }) {
  return (
    <Canvas
      shadows
      dpr={[1, 2]}
      camera={{ fov: 40, near: 0.1, far: 60, position: [0, 6.4, 6.2] }}
      style={{ touchAction: 'none' }}
      role="img"
      aria-label={`Oyun masası: ${oyun.etkinlik.yonerge}`}
      onPointerMissed={() => oyun.isaret(null)}
    >
      <color attach="background" args={['#eef4f7']} />
      <hemisphereLight args={['#ffffff', '#b9c7cf', 0.9]} />
      <directionalLight
        castShadow
        position={[3, 8, 4]}
        intensity={1.6}
        shadow-mapSize={[1024, 1024]}
        shadow-camera-left={-6}
        shadow-camera-right={6}
        shadow-camera-top={5}
        shadow-camera-bottom={-5}
      />
      <KameraAyari />
      <Physics gravity={[0, -9.81, 0]}>
        <FizikAdimi />
        {el && <ElSurucu oyun={oyun} />}
        <HazirBildir hazir={hazir} />
        <SinifOrtami />
        <Masa />
        {oyun.etkinlik.kaplar.map((k) => (
          <KapModeli key={k.id} kap={k} oyun={oyun} />
        ))}
        {oyun.etkinlik.nesneler.map((n) => (
          <TutulabilirNesne key={n.id} nesne={n} oyun={oyun} />
        ))}
      </Physics>
    </Canvas>
  );
}

/** Kamerayı masaya bakacak şekilde ayarlar; dikey ekranlarda (telefon) geri çekilir. */
function KameraAyari() {
  const { camera, size } = useThree();
  useEffect(() => {
    const oran = size.width / size.height;
    const uzaklik = oran < 1 ? 0.9 + (1 - oran) * 1.6 : oran < 1.4 ? 1.02 : 0.88;
    camera.position.set(0, 6.4 * uzaklik, 6.2 * uzaklik);
    camera.lookAt(0, 0, 0.3);
    camera.updateProjectionMatrix();
  }, [camera, size.width, size.height]);
  return null;
}

/** Physics (Rapier WASM) yüklenince bir kez haber verir. */
function HazirBildir({ hazir }: { hazir: () => void }) {
  useEffect(() => hazir(), [hazir]);
  return null;
}

function FizikAdimi() {
  useFrame((_, dt) => fizik.adim(Math.min(dt, 0.05)));
  return null;
}

function Masa() {
  return (
    <RigidBody type="fixed" colliders={false}>
      <CuboidCollider args={[4.2, 0.1, 2.6]} position={[0, -0.1, 0]} />
      {/* Kenar duvarları: nesneler masadan kolay düşmesin. */}
      <CuboidCollider args={[4.2, 0.4, 0.05]} position={[0, 0.3, -2.65]} />
      <CuboidCollider args={[4.2, 0.4, 0.05]} position={[0, 0.3, 2.65]} />
      <CuboidCollider args={[0.05, 0.4, 2.6]} position={[-4.25, 0.3, 0]} />
      <CuboidCollider args={[0.05, 0.4, 2.6]} position={[4.25, 0.3, 0]} />
      <mesh receiveShadow position={[0, -0.1, 0]}>
        <boxGeometry args={[8.4, 0.2, 5.2]} />
        <meshStandardMaterial color="#e9d3b0" roughness={0.85} />
      </mesh>
      <mesh receiveShadow position={[0, -0.21, 0]}>
        <boxGeometry args={[8.7, 0.04, 5.5]} />
        <meshStandardMaterial color="#c9ab80" roughness={0.9} />
      </mesh>
    </RigidBody>
  );
}

// ---------------------------------------------------------------------------

/** Odak/ipucu halkası: nesnenin altında masada görünür. */
function Halka({
  hedef,
  renk,
  nabiz,
  yaricap = 0.56,
  y = 0.015,
}: {
  hedef: () => { x: number; z: number } | null;
  renk: string;
  nabiz: boolean;
  yaricap?: number;
  /** Halkanın yüksekliği (kutu kapağı, raf ya da taban üstünde). */
  y?: number;
}) {
  const ref = useRef<THREE.Mesh>(null);
  useFrame(({ clock }) => {
    const m = ref.current;
    const p = hedef();
    if (!m || !p) return;
    m.position.set(p.x, y, p.z);
    const s = nabiz && !fizik.azHareket() ? 1 + Math.sin(clock.elapsedTime * 6) * 0.12 : 1;
    m.scale.setScalar(s);
  });
  return (
    <mesh ref={ref} rotation={[-Math.PI / 2, 0, 0]}>
      <ringGeometry args={[yaricap - 0.06, yaricap + 0.06, 48]} />
      <meshBasicMaterial color={renk} transparent opacity={0.9} depthWrite={false} />
    </mesh>
  );
}

function TutulabilirNesne({ nesne, oyun }: { nesne: Nesne; oyun: Oyun }) {
  const rb = useRef<RapierRigidBody>(null);
  const surukleniyor = useRef(false);
  const duzlem = useMemo(() => new THREE.Plane(new THREE.Vector3(0, 1, 0), -fizik.TUTMA_Y), []);
  const nokta = useMemo(() => new THREE.Vector3(), []);
  const baslangic = useMemo(
    () => ({ x: nesne.konum[0], y: nesneYuksekligi(nesne.tur) + 0.25, z: nesne.konum[1] }),
    [nesne],
  );

  const odakta = useDurum(oyun, (d) => d.odak === nesne.id);
  const tutuluyor = useDurum(oyun, (d) => d.tutulan === nesne.id);
  const ipucu = useDurum(oyun, (d) => d.ipucuNesne === nesne.id);
  const yerlesti = useDurum(oyun, (d) => nesne.id in d.yerlesen);
  const sablon = oyun.etkinlik.sablon;

  useEffect(() => {
    if (!rb.current) return;
    fizik.govdeKaydet(nesne.id, rb.current, baslangic);
    return () => fizik.govdeSil(nesne.id);
  }, [nesne.id, baslangic]);

  const asagi = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    oyun.girdiBildir(e.pointerType === 'touch' || e.pointerType === 'pen' ? 'dokunma' : 'fare');
    if (yerlesti) return;
    if (sablon === 'bul') {
      oyun.sec(nesne.id);
      return;
    }
    (e.target as unknown as Element).setPointerCapture(e.pointerId);
    surukleniyor.current = true;
    oyun.tut(nesne.id);
  };

  const hareket = (e: ThreeEvent<PointerEvent>) => {
    if (!surukleniyor.current) return;
    e.stopPropagation();
    if (e.ray.intersectPlane(duzlem, nokta)) fizik.tasi(nesne.id, nokta.x, nokta.z);
  };

  const yukari = (e: ThreeEvent<PointerEvent>) => {
    if (!surukleniyor.current) return;
    e.stopPropagation();
    surukleniyor.current = false;
    (e.target as unknown as Element).releasePointerCapture?.(e.pointerId);
    const yaricap = oyun.etkinlik.zorluk.miknatis ? MIKNATIS_YARICAP : NORMAL_YARICAP;
    oyun.birak(fizik.enYakinKap(nesne.id, yaricap));
  };

  const halkaKonumu = () => {
    const p = fizik.konumAl(nesne.id);
    return p ? { x: p.x, z: p.z } : null;
  };

  return (
    <>
      <RigidBody
        ref={rb}
        colliders={false}
        position={[baslangic.x, baslangic.y, baslangic.z]}
        userData={{ nesneId: nesne.id }}
        linearDamping={0.6}
        angularDamping={2.5}
        friction={0.9}
        restitution={0.15}
      >
        <NesneCarpistirici tur={nesne.tur} />
        <GorunurModel nesne={nesne} renkOnemli={renkOnemli(oyun.etkinlik)} />
        {/* Görünmez, geniş dokunma alanı: küçük/ince nesneler de kolay tutulsun. */}
        <mesh
          onPointerDown={asagi}
          onPointerMove={hareket}
          onPointerUp={yukari}
          onPointerCancel={yukari}
          onPointerOver={(e) => {
            e.stopPropagation();
            if (!yerlesti) document.body.style.cursor = 'grab';
          }}
          onPointerOut={() => (document.body.style.cursor = '')}
        >
          <sphereGeometry args={[0.6, 12, 8]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>
      </RigidBody>
      {(odakta || ipucu || tutuluyor) && !yerlesti && (
        <Halka hedef={halkaKonumu} renk={ipucu ? '#f5a623' : '#1a73e8'} nabiz={ipucu} />
      )}
    </>
  );
}

// ---------------------------------------------------------------------------

function KapModeli({ kap, oyun }: { kap: Kap; oyun: Oyun }) {
  const odakta = useDurum(oyun, (d) => d.kapOdak === kap.id);
  const [x, z] = kap.konum;
  if (kap.tur === 'sepet' || kap.tur === 'kutu') return <SepetKutu kap={kap} oyun={oyun} />;
  if (kap.tur === 'eslesme' && kap.ornek) {
    const ornek = { id: `${kap.id}-ornek`, tur: kap.ornek.tur, renk: kap.ornek.renk, konum: kap.konum };
    return (
      <>
        <EslesmeModeli kap={kap} oyun={oyun} ornek={<GorunurModel nesne={ornek} renkOnemli={renkOnemli(oyun.etkinlik)} />} />
        {odakta && <Halka hedef={() => ({ x, z })} renk="#1a73e8" nabiz yaricap={0.62} y={0.07} />}
      </>
    );
  }
  const [model, y, r] =
    kap.tur === 'delik'
      ? [<DelikModeli kap={kap} oyun={oyun} />, 0.61, 0.62]
      : kap.tur === 'taban'
        ? [<TabanModeli kap={kap} />, 0.07, 0.62]
        : [<RafModeli kap={kap} oyun={oyun} />, RAF_Y + 0.01, 1.05];
  return (
    <>
      {model}
      {odakta && <Halka hedef={() => ({ x, z })} renk="#1a73e8" nabiz yaricap={r} y={y} />}
    </>
  );
}

/** Sepet ve kutu: içine düşülen kaplar. */
function SepetKutu({ kap, oyun }: { kap: Kap; oyun: Oyun }) {
  const [x, z] = kap.konum;
  const odakta = useDurum(oyun, (d) => d.kapOdak === kap.id);

  useEffect(() => {
    fizik.kapKaydet(kap.id, x, z);
    return () => fizik.kapSil(kap.id);
  }, [kap.id, x, z]);

  const nesneId = (p: { other: { rigidBody?: RapierRigidBody } }) =>
    (p.other.rigidBody?.userData as { nesneId?: string } | undefined)?.nesneId;

  const sepet = kap.tur === 'sepet';
  const renk = kap.renk ? RENK_KODU[kap.renk] : sepet ? '#b07a3f' : '#c8a26b';
  const H = sepet ? 0.55 : 0.6; // duvar yüksekliği
  const R = sepet ? 0.8 : 0.85; // iç yarıçap / yarı genişlik

  // Sepet: sekizgen duvar; kutu: dört duvar.
  const duvarlar = useMemo(() => {
    const n = sepet ? 8 : 4;
    const kenar = sepet ? 2 * R * Math.tan(Math.PI / n) + 0.08 : 2 * R + 0.16;
    return Array.from({ length: n }, (_, i) => {
      const a = (i / n) * Math.PI * 2;
      return { x: Math.sin(a) * R, z: Math.cos(a) * R, aci: a, kenar };
    });
  }, [sepet, R]);

  const cizim = (
    <>
          {duvarlar.map((d, i) => (
            <mesh key={i} castShadow receiveShadow position={[d.x, H / 2, d.z]} rotation={[0, d.aci, 0]}>
              <boxGeometry args={[d.kenar, H, 0.08]} />
              <meshStandardMaterial color={renk} roughness={0.8} />
            </mesh>
          ))}
          <mesh receiveShadow position={[0, 0.01, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            {sepet ? <circleGeometry args={[R + 0.05, 8]} /> : <planeGeometry args={[2 * R + 0.1, 2 * R + 0.1]} />}
            <meshStandardMaterial color={renk} roughness={0.9} />
          </mesh>
          {/* Üst kenar: kabın ağzını belirgin yapar. */}
          <mesh position={[0, H, 0]} rotation={[-Math.PI / 2, 0, sepet ? Math.PI / 8 : Math.PI / 4]}>
            <torusGeometry args={[sepet ? R / Math.cos(Math.PI / 8) : R * Math.SQRT2, 0.05, 6, sepet ? 8 : 4]} />
            <meshStandardMaterial color={renk} roughness={0.7} />
          </mesh>
    </>
  );

  return (
    <group>
      <RigidBody type="fixed" colliders={false} position={[x, 0, z]}>
        {duvarlar.map((d, i) => (
          <CuboidCollider key={i} args={[d.kenar / 2, H / 2, 0.04]} position={[d.x, H / 2, d.z]} rotation={[0, d.aci, 0]} />
        ))}
        <CuboidCollider
          sensor
          args={[R * 0.8, 0.25, R * 0.8]}
          position={[0, 0.27, 0]}
          onIntersectionEnter={(p) => {
            const id = nesneId(p);
            if (id) oyun.kabaGirdi(id, kap.id);
          }}
          onIntersectionExit={(p) => {
            const id = nesneId(p);
            if (id) oyun.kaptanCikti(id, kap.id);
          }}
        />
        {/* Renkli kap (sınıflandırma ipucu) kodla çizilir; renksiz kapta onaylı gerçekçi model varsa o görünür. */}
        {kap.renk ? (
          cizim
        ) : (
          <KapGorunumu ad={kap.tur} genislik={2 * R + 0.2} yedek={cizim} />
        )}
      </RigidBody>
      {odakta && <Halka hedef={() => ({ x, z })} renk="#1a73e8" nabiz yaricap={R * 1.35} />}
    </group>
  );
}
