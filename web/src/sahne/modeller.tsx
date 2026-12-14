import { useMemo } from 'react';
import * as THREE from 'three';
import { BallCollider, ConvexHullCollider, CuboidCollider, CylinderCollider } from '@react-three/rapier';
import { RENK_KODU, type NesneTuru, type Renk } from '../etkinlik/sema';
import type { Bicim } from './tutus';

/**
 * Aşama 1 için kodla üretilen, lisans gerektirmeyen basit modeller.
 * Aşama 2'de Kenney/Quaternius (CC0) GLB modelleriyle değiştirilebilir; çarpıştırıcılar aynı kalır.
 * Ölçek: 1 birim ≈ 10 cm; nesneler ~0.6 birim çapında (çocuk için büyük hedef).
 */

const mat = (renk: string, roughness = 0.55) => <meshStandardMaterial color={renk} roughness={roughness} />;

function Elma({ renk }: { renk: string }) {
  return (
    <group>
      <mesh castShadow scale={[1, 0.9, 1]}>
        <sphereGeometry args={[0.32, 32, 24]} />
        {mat(renk, 0.35)}
      </mesh>
      <mesh castShadow position={[0, 0.33, 0]} rotation={[0, 0, 0.2]}>
        <cylinderGeometry args={[0.025, 0.03, 0.16, 8]} />
        {mat('#6b4423', 0.9)}
      </mesh>
      <mesh castShadow position={[0.09, 0.36, 0]} rotation={[0, 0, -0.9]} scale={[1, 0.45, 0.2]}>
        <sphereGeometry args={[0.09, 12, 8]} />
        {mat('#3f9b3a', 0.6)}
      </mesh>
    </group>
  );
}

function Muz({ renk }: { renk: string }) {
  const geo = useMemo(() => {
    const egri = new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(-0.42, 0.12, 0),
      new THREE.Vector3(0, -0.12, 0.08),
      new THREE.Vector3(0.42, 0.12, 0),
    );
    return new THREE.TubeGeometry(egri, 24, 0.1, 10, false);
  }, []);
  return (
    <group>
      <mesh castShadow geometry={geo}>{mat(renk, 0.5)}</mesh>
      <mesh castShadow position={[0.43, 0.13, 0]}>
        <sphereGeometry args={[0.05, 8, 6]} />
        {mat('#5b4a1f', 0.9)}
      </mesh>
      <mesh castShadow position={[-0.43, 0.13, 0]}>
        <sphereGeometry args={[0.1, 10, 8]} />
        {mat(renk, 0.5)}
      </mesh>
    </group>
  );
}

function Top({ renk }: { renk: string }) {
  return (
    <group>
      <mesh castShadow>
        <sphereGeometry args={[0.3, 32, 24]} />
        {mat(renk, 0.4)}
      </mesh>
      <mesh rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.3, 0.025, 8, 48]} />
        {mat('#ffffff', 0.4)}
      </mesh>
    </group>
  );
}

function Kalem({ renk }: { renk: string }) {
  // Masada yatar (x ekseni boyunca).
  return (
    <group rotation={[0, 0, Math.PI / 2]}>
      <mesh castShadow>
        <cylinderGeometry args={[0.08, 0.08, 0.8, 6]} />
        {mat(renk, 0.5)}
      </mesh>
      <mesh castShadow position={[0, -0.5, 0]}>
        <cylinderGeometry args={[0.08, 0.012, 0.2, 6]} />
        {mat('#e8c99a', 0.8)}
      </mesh>
      <mesh position={[0, -0.585, 0]}>
        <coneGeometry args={[0.025, 0.035, 6]} />
        {mat(renk, 0.4)}
      </mesh>
      <mesh castShadow position={[0, 0.43, 0]}>
        <cylinderGeometry args={[0.08, 0.08, 0.06, 12]} />
        {mat('#c9c9c9', 0.3)}
      </mesh>
    </group>
  );
}

function Kup({ renk }: { renk: string }) {
  return (
    <mesh castShadow>
      <boxGeometry args={[0.5, 0.5, 0.5]} />
      {mat(renk)}
    </mesh>
  );
}

const SEKIL_KALINLIK = 0.16;

/** Masada yatan eşkenar üçgen levha (üstten bakınca üçgen görünür). */
const UCGEN_NOKTALAR: [number, number][] = [
  [0, -0.42],
  [0.4, 0.27],
  [-0.4, 0.27],
];

function Ucgen({ renk }: { renk: string }) {
  const geo = useMemo(() => {
    const s = new THREE.Shape();
    s.moveTo(UCGEN_NOKTALAR[0][0], UCGEN_NOKTALAR[0][1]);
    for (const [x, y] of UCGEN_NOKTALAR.slice(1)) s.lineTo(x, y);
    s.closePath();
    const g = new THREE.ExtrudeGeometry(s, { depth: SEKIL_KALINLIK, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 2 });
    g.rotateX(Math.PI / 2);
    g.translate(0, SEKIL_KALINLIK / 2, 0);
    return g;
  }, []);
  return <mesh castShadow geometry={geo}>{mat(renk, 0.45)}</mesh>;
}

function Kare({ renk }: { renk: string }) {
  return (
    <mesh castShadow>
      <boxGeometry args={[0.66, SEKIL_KALINLIK, 0.66]} />
      {mat(renk, 0.45)}
    </mesh>
  );
}

function Daire({ renk }: { renk: string }) {
  return (
    <mesh castShadow>
      <cylinderGeometry args={[0.36, 0.36, SEKIL_KALINLIK, 40]} />
      {mat(renk, 0.45)}
    </mesh>
  );
}

export function NesneModeli({ tur, renk }: { tur: NesneTuru; renk: Renk }) {
  const r = RENK_KODU[renk];
  switch (tur) {
    case 'elma': return <Elma renk={r} />;
    case 'muz': return <Muz renk={r} />;
    case 'top': return <Top renk={r} />;
    case 'kalem': return <Kalem renk={r} />;
    case 'kup': return <Kup renk={r} />;
    case 'ucgen': return <Ucgen renk={r} />;
    case 'kare': return <Kare renk={r} />;
    case 'daire': return <Daire renk={r} />;
  }
}

const ucgenHull = new Float32Array(
  // rotateX(π/2) şeklin y'sini dünya z'sine taşır.
  UCGEN_NOKTALAR.flatMap(([x, z]) => [x, -SEKIL_KALINLIK / 2, z, x, SEKIL_KALINLIK / 2, z]),
);

/** Her nesne türü için fizik çarpıştırıcısı (görsel modelle yaklaşık aynı). */
export function NesneCarpistirici({ tur }: { tur: NesneTuru }) {
  switch (tur) {
    case 'elma': return <BallCollider args={[0.3]} />;
    case 'top': return <BallCollider args={[0.3]} />;
    case 'muz': return <CuboidCollider args={[0.48, 0.12, 0.12]} position={[0, 0.03, 0.02]} />;
    case 'kalem': return <CuboidCollider args={[0.6, 0.08, 0.08]} />;
    case 'kup': return <CuboidCollider args={[0.25, 0.25, 0.25]} />;
    case 'ucgen': return <ConvexHullCollider args={[ucgenHull]} />;
    case 'kare': return <CuboidCollider args={[0.33, SEKIL_KALINLIK / 2, 0.33]} />;
    case 'daire': return <CylinderCollider args={[SEKIL_KALINLIK / 2, 0.36]} />;
  }
}

/** Fizik gövdesiyle aynı biçim (VR'da parmakların sarılması için). Üçgen levha, daire levha gibi sayılır. */
export function nesneBicimi(tur: NesneTuru): Bicim {
  const kutu = (x: number, y: number, z: number, o = [0, 0, 0]): Bicim => ({
    tur: 'kutu',
    yari: new THREE.Vector3(x, y, z),
    ofset: new THREE.Vector3(o[0], o[1], o[2]),
  });
  switch (tur) {
    case 'elma': case 'top': return { tur: 'kure', r: 0.3 };
    case 'muz': return kutu(0.48, 0.12, 0.12, [0, 0.03, 0.02]);
    case 'kalem': return kutu(0.6, 0.08, 0.08);
    case 'kup': return kutu(0.25, 0.25, 0.25);
    case 'kare': return kutu(0.33, SEKIL_KALINLIK / 2, 0.33);
    case 'ucgen': case 'daire': return { tur: 'silindir', r: 0.36, h: SEKIL_KALINLIK / 2 };
  }
}

/** Nesnenin masaya oturduğunda merkezinin yüksekliği. */
export function nesneYuksekligi(tur: NesneTuru): number {
  switch (tur) {
    case 'elma': case 'top': return 0.3;
    case 'muz': return 0.12;
    case 'kalem': return 0.08;
    case 'kup': return 0.25;
    case 'ucgen': case 'kare': case 'daire': return SEKIL_KALINLIK / 2 + 0.02;
  }
}
