import { useEffect, useMemo, type ReactNode } from 'react';
import * as THREE from 'three';
import { CuboidCollider, CylinderCollider, RigidBody, type RapierRigidBody } from '@react-three/rapier';
import { RENK_KODU, type DelikSekli, type Kap } from '../etkinlik/sema';
import * as fizik from '../oyun/fizik';
import { KapGorunumu } from './KatalogModeli';
import type { Oyun } from '../oyun/oyun';

/**
 * Masaüstü 3D sınıfın yeni kapları (Aşama 7'nin cihazsız kısmı; aynı bileşenler VR sahnesinde de kullanılacak):
 * delikli şekil kutusunun bir deliği, üst üste koyma tabanı ve raf.
 */

export const nesneIdAl = (p: { other: { rigidBody?: RapierRigidBody } }) =>
  (p.other.rigidBody?.userData as { nesneId?: string } | undefined)?.nesneId;

export function useKapKaydi(kap: Kap) {
  const [x, z] = kap.konum;
  useEffect(() => {
    fizik.kapKaydet(kap.id, x, z);
    return () => fizik.kapSil(kap.id);
  }, [kap.id, x, z]);
}

function Sensor({ kap, oyun, args, y }: { kap: Kap; oyun: Oyun; args: [number, number, number]; y: number }) {
  return (
    <CuboidCollider
      sensor
      args={args}
      position={[0, y, 0]}
      onIntersectionEnter={(p) => {
        const id = nesneIdAl(p);
        if (id) oyun.kabaGirdi(id, kap.id);
      }}
      onIntersectionExit={(p) => {
        const id = nesneIdAl(p);
        if (id) oyun.kaptanCikti(id, kap.id);
      }}
    />
  );
}

// --- Delik --------------------------------------------------------------------------------------

const DELIK_W = 0.6; // kutunun yarı genişliği (komşu delikler 1,2 aralıkla yan yana durunca tek kutu gibi görünür)
const DELIK_H = 0.6;
const KAPAK = 0.06;
/** Kapaktaki çarpışma açıklığının yarı genişliği: her biçimden biraz büyük (levhalar düz düşer). */
const ACIKLIK = 0.47;

/** Delik biçimi (üstten bakış, x–z düzleminde). Nesnelerden ~%15 büyük: kolay geçsin ama biçim belli olsun. */
function delikYolu(sekil: DelikSekli): THREE.Path {
  const p = new THREE.Path();
  if (sekil === 'daire') {
    p.absarc(0, 0, 0.42, 0, Math.PI * 2, true);
  } else if (sekil === 'kare') {
    const a = 0.38;
    p.moveTo(-a, -a);
    p.lineTo(-a, a);
    p.lineTo(a, a);
    p.lineTo(a, -a);
    p.closePath();
  } else {
    const k = 1.18; // sahne/modeller.tsx UCGEN_NOKTALAR × 1,18 (ters sırada: delik yolu saat yönünde)
    p.moveTo(0, -0.42 * k);
    p.lineTo(-0.4 * k, 0.27 * k);
    p.lineTo(0.4 * k, 0.27 * k);
    p.closePath();
  }
  return p;
}

export function DelikModeli({ kap, oyun }: { kap: Kap; oyun: Oyun }) {
  useKapKaydi(kap);
  const [x, z] = kap.konum;
  const renk = kap.renk ? RENK_KODU[kap.renk] : '#e3a43c';
  const kapak = useMemo(() => {
    const s = new THREE.Shape();
    s.moveTo(-DELIK_W, -DELIK_W);
    s.lineTo(DELIK_W, -DELIK_W);
    s.lineTo(DELIK_W, DELIK_W);
    s.lineTo(-DELIK_W, DELIK_W);
    s.closePath();
    s.holes.push(delikYolu(kap.sekil ?? 'kare'));
    const g = new THREE.ExtrudeGeometry(s, { depth: KAPAK, bevelEnabled: false, curveSegments: 32 });
    g.rotateX(Math.PI / 2); // şeklin y'si dünya z'si olur; kalınlık aşağı doğru
    return g;
  }, [kap.sekil]);
  const ic = ACIKLIK;
  const serit = (DELIK_W - ic) / 2;

  return (
    <RigidBody type="fixed" colliders={false} position={[x, 0, z]}>
      {/* Duvarlar */}
      {[
        [0, DELIK_W, DELIK_W, 0.03],
        [0, -DELIK_W, DELIK_W, 0.03],
        [DELIK_W, 0, 0.03, DELIK_W],
        [-DELIK_W, 0, 0.03, DELIK_W],
      ].map(([dx, dz, gx, gz], i) => (
        <CuboidCollider key={i} args={[gx, DELIK_H / 2, gz]} position={[dx, DELIK_H / 2, dz]} />
      ))}
      {/* Kapak: ortada kare açıklık bırakan dört şerit (açıklık her biçimden büyük; biçim denetimini motor yapar) */}
      <CuboidCollider args={[DELIK_W, KAPAK / 2, serit]} position={[0, DELIK_H - KAPAK / 2, ic + serit]} />
      <CuboidCollider args={[DELIK_W, KAPAK / 2, serit]} position={[0, DELIK_H - KAPAK / 2, -ic - serit]} />
      <CuboidCollider args={[serit, KAPAK / 2, ic]} position={[ic + serit, DELIK_H - KAPAK / 2, 0]} />
      <CuboidCollider args={[serit, KAPAK / 2, ic]} position={[-ic - serit, DELIK_H - KAPAK / 2, 0]} />
      <Sensor kap={kap} oyun={oyun} args={[ic - 0.05, 0.18, ic - 0.05]} y={0.22} />

      {/* Dört yan duvar (üstü açık kutu: içi delikten görünsün, düşen levhalar içeride görünsün) */}
      {[
        [0, DELIK_W, 0],
        [0, -DELIK_W, 0],
        [DELIK_W, 0, Math.PI / 2],
        [-DELIK_W, 0, Math.PI / 2],
      ].map(([dx, dz, a], i) => (
        <mesh key={i} castShadow receiveShadow position={[dx, (DELIK_H - KAPAK) / 2, dz]} rotation={[0, a, 0]}>
          <boxGeometry args={[DELIK_W * 2 + 0.06, DELIK_H - KAPAK, 0.06]} />
          <meshStandardMaterial color={renk} roughness={0.7} />
        </mesh>
      ))}
      <mesh geometry={kapak} position={[0, DELIK_H, 0]} castShadow receiveShadow>
        <meshStandardMaterial color={renk} roughness={0.6} />
      </mesh>
      {/* Kutunun koyu tabanı: delik üstten net görünsün */}
      <mesh position={[0, 0.01, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[DELIK_W * 2 - 0.04, DELIK_W * 2 - 0.04]} />
        <meshStandardMaterial color="#4a3720" roughness={1} />
      </mesh>
    </RigidBody>
  );
}

// --- Taban (üst üste koy) -----------------------------------------------------------------------

export function TabanModeli({ kap }: { kap: Kap }) {
  useKapKaydi(kap);
  const [x, z] = kap.konum;
  const renk = kap.renk ? RENK_KODU[kap.renk] : '#9fb7c6';
  return (
    <RigidBody type="fixed" colliders={false} position={[x, 0, z]}>
      <CylinderCollider args={[fizik.TABAN_Y / 2, 0.5]} position={[0, fizik.TABAN_Y / 2, 0]} />
      <mesh receiveShadow position={[0, fizik.TABAN_Y / 2, 0]}>
        <cylinderGeometry args={[0.5, 0.55, fizik.TABAN_Y, 40]} />
        <meshStandardMaterial color={renk} roughness={0.8} />
      </mesh>
      {/* Küpün oturacağı kare iz */}
      <mesh position={[0, fizik.TABAN_Y + 0.002, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.3, 0.36, 4, 1, Math.PI / 4]} />
        <meshBasicMaterial color="#ffffff" transparent opacity={0.8} />
      </mesh>
    </RigidBody>
  );
}

// --- Eşleşme tabağı ----------------------------------------------------------------------------

export const TABAK_Y = 0.05;
const TABAK = 0.45; // yarı kenar
const KENAR_H = 0.1;
/** Örneğin durduğu kürsü: tabağın arkasında, yalnız görsel (tutulamaz). */
export const KURSU_Z = -0.75;
const KURSU_H = 0.22;

export function EslesmeModeli({ kap, oyun, ornek }: { kap: Kap; oyun: Oyun; ornek: ReactNode }) {
  useKapKaydi(kap);
  const [x, z] = kap.konum;
  return (
    <group position={[x, 0, z]}>
      <RigidBody type="fixed" colliders={false}>
        <CuboidCollider args={[TABAK, TABAK_Y / 2, TABAK]} position={[0, TABAK_Y / 2, 0]} />
        {[-1, 1].map((s) => (
          <group key={s}>
            <CuboidCollider args={[TABAK, KENAR_H / 2, 0.02]} position={[0, KENAR_H / 2, s * TABAK]} />
            <CuboidCollider args={[0.02, KENAR_H / 2, TABAK]} position={[s * TABAK, KENAR_H / 2, 0]} />
          </group>
        ))}
        <Sensor kap={kap} oyun={oyun} args={[TABAK - 0.05, 0.2, TABAK - 0.05]} y={TABAK_Y + 0.2} />
      </RigidBody>
      <mesh receiveShadow castShadow position={[0, TABAK_Y / 2, 0]}>
        <boxGeometry args={[TABAK * 2, TABAK_Y, TABAK * 2]} />
        <meshStandardMaterial color="#f4f1ea" roughness={0.6} />
      </mesh>
      {[-1, 1].map((s) => (
        <group key={s}>
          <mesh castShadow position={[0, KENAR_H / 2, s * TABAK]}>
            <boxGeometry args={[TABAK * 2 + 0.04, KENAR_H, 0.04]} />
            <meshStandardMaterial color="#c9c2b4" roughness={0.6} />
          </mesh>
          <mesh castShadow position={[s * TABAK, KENAR_H / 2, 0]}>
            <boxGeometry args={[0.04, KENAR_H, TABAK * 2]} />
            <meshStandardMaterial color="#c9c2b4" roughness={0.6} />
          </mesh>
        </group>
      ))}
      {/* Kürsü ve üstünde örnek: "bunun aynısını buraya koy" */}
      <mesh castShadow receiveShadow position={[0, KURSU_H / 2, KURSU_Z]}>
        <cylinderGeometry args={[0.34, 0.38, KURSU_H, 32]} />
        <meshStandardMaterial color="#9fb7c6" roughness={0.7} />
      </mesh>
      <group position={[0, KURSU_H + 0.3, KURSU_Z]}>{ornek}</group>
    </group>
  );
}

// --- Raf ----------------------------------------------------------------------------------------

export const RAF_Y = 0.8;
const RAF_GEN = 1.2; // yarı genişlik
const RAF_DER = 0.42; // yarı derinlik
const RAF_KALIP: [number, number, number] = [RAF_GEN * 2 + 0.08, RAF_Y, RAF_DER * 2];

export function RafModeli({ kap, oyun }: { kap: Kap; oyun: Oyun }) {
  useKapKaydi(kap);
  const [x, z] = kap.konum;
  const renk = kap.renk ? RENK_KODU[kap.renk] : '#b5835a';
  return (
    <RigidBody type="fixed" colliders={false} position={[x, 0, z]}>
      <CuboidCollider args={[RAF_GEN, 0.04, RAF_DER]} position={[0, RAF_Y - 0.04, 0]} />
      <CuboidCollider args={[0.04, RAF_Y / 2, RAF_DER]} position={[-RAF_GEN, RAF_Y / 2, 0]} />
      <CuboidCollider args={[0.04, RAF_Y / 2, RAF_DER]} position={[RAF_GEN, RAF_Y / 2, 0]} />
      {/* Arka ve ön dudak: nesne raftan yuvarlanıp düşmesin */}
      <CuboidCollider args={[RAF_GEN, 0.12, 0.03]} position={[0, RAF_Y + 0.12, -RAF_DER]} />
      <CuboidCollider args={[RAF_GEN, 0.05, 0.02]} position={[0, RAF_Y + 0.05, RAF_DER]} />
      <Sensor kap={kap} oyun={oyun} args={[RAF_GEN - 0.08, 0.22, RAF_DER - 0.05]} y={RAF_Y + 0.25} />

      {/* Renksiz rafta onaylı model (ör. Kenney kitaplık) çarpıştırıcıların kalıbına oturtulur; dudaklar kodla kalır. */}
      {kap.renk ? (
        <>
          <mesh castShadow receiveShadow position={[0, RAF_Y - 0.04, 0]}>
            <boxGeometry args={[RAF_GEN * 2 + 0.08, 0.08, RAF_DER * 2]} />
            <meshStandardMaterial color={renk} roughness={0.8} />
          </mesh>
          {[-RAF_GEN, RAF_GEN].map((dx) => (
            <mesh key={dx} castShadow position={[dx, RAF_Y / 2, 0]}>
              <boxGeometry args={[0.08, RAF_Y, RAF_DER * 2]} />
              <meshStandardMaterial color={renk} roughness={0.8} />
            </mesh>
          ))}
          <mesh castShadow position={[0, RAF_Y + 0.12, -RAF_DER]}>
            <boxGeometry args={[RAF_GEN * 2 + 0.08, 0.24, 0.06]} />
            <meshStandardMaterial color={renk} roughness={0.8} />
          </mesh>
          <mesh position={[0, RAF_Y + 0.05, RAF_DER]}>
            <boxGeometry args={[RAF_GEN * 2, 0.1, 0.04]} />
            <meshStandardMaterial color={renk} roughness={0.8} />
          </mesh>
        </>
      ) : (
        <>
          <KapGorunumu
            ad="raf"
            genislik={RAF_GEN * 2 + 0.08}
            kalip={RAF_KALIP}
            yedek={
              <>
                <mesh castShadow receiveShadow position={[0, RAF_Y - 0.04, 0]}>
                  <boxGeometry args={[RAF_GEN * 2 + 0.08, 0.08, RAF_DER * 2]} />
                  <meshStandardMaterial color={renk} roughness={0.8} />
                </mesh>
                {[-RAF_GEN, RAF_GEN].map((dx) => (
                  <mesh key={dx} castShadow position={[dx, RAF_Y / 2, 0]}>
                    <boxGeometry args={[0.08, RAF_Y, RAF_DER * 2]} />
                    <meshStandardMaterial color={renk} roughness={0.8} />
                  </mesh>
                ))}
                <mesh castShadow position={[0, RAF_Y + 0.12, -RAF_DER]}>
                  <boxGeometry args={[RAF_GEN * 2 + 0.08, 0.24, 0.06]} />
                  <meshStandardMaterial color={renk} roughness={0.8} />
                </mesh>
                <mesh position={[0, RAF_Y + 0.05, RAF_DER]}>
                  <boxGeometry args={[RAF_GEN * 2, 0.1, 0.04]} />
                  <meshStandardMaterial color={renk} roughness={0.8} />
                </mesh>
              </>
            }
          />
          <mesh castShadow position={[0, RAF_Y + 0.12, -RAF_DER]}>
            <boxGeometry args={[RAF_GEN * 2 + 0.08, 0.24, 0.06]} />
            <meshStandardMaterial color="#b5835a" roughness={0.8} />
          </mesh>
          <mesh position={[0, RAF_Y + 0.05, RAF_DER]}>
            <boxGeometry args={[RAF_GEN * 2, 0.1, 0.04]} />
            <meshStandardMaterial color="#b5835a" roughness={0.8} />
          </mesh>
        </>
      )}
    </RigidBody>
  );
}

// --- Sınıf ortamı ---------------------------------------------------------------------------------

/** Masanın çevresi: zemin, masa ayakları, arka duvar, yazı tahtası ve pencere. Yalnız görsel (çarpışma yok). */
export function SinifOrtami() {
  return (
    <group>
      <mesh receiveShadow position={[0, -1.6, -2]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[40, 30]} />
        <meshStandardMaterial color="#d9e2e7" roughness={0.95} />
      </mesh>
      {[
        [-4, -2.4],
        [4, -2.4],
        [-4, 2.4],
        [4, 2.4],
      ].map(([lx, lz]) => (
        <mesh key={`${lx}${lz}`} position={[lx, -0.9, lz]} castShadow>
          <boxGeometry args={[0.18, 1.4, 0.18]} />
          <meshStandardMaterial color="#c9ab80" roughness={0.9} />
        </mesh>
      ))}
      <mesh position={[0, 2.4, -8]}>
        <planeGeometry args={[40, 8]} />
        <meshStandardMaterial color="#f4efe3" roughness={1} />
      </mesh>
      <mesh position={[-2.2, 2.6, -7.95]}>
        <planeGeometry args={[5, 2.4]} />
        <meshStandardMaterial color="#2f5d46" roughness={0.9} />
      </mesh>
      <mesh position={[4.2, 2.8, -7.95]}>
        <planeGeometry args={[2.4, 2.2]} />
        <meshStandardMaterial color="#bfe3f5" emissive="#bfe3f5" emissiveIntensity={0.3} />
      </mesh>
    </group>
  );
}
