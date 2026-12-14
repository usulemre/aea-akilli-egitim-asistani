import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useDurum, type Oyun } from '../oyun/oyun';

/**
 * Etkinlik bitince masanın iki ön köşesinden renkli konfeti patlar, süzülerek düşer (~4 sn). Ekranda ve VR'da aynı;
 * masa birimiyle çalışır (masa üstü y=0). Hareketi azaltma tercihi açıksa hiç gösterilmez. Tek InstancedMesh: ucuz.
 */
const ADET = 180;
const SURE = 4.2;
const RENKLER = ['#f43f5e', '#f59e0b', '#22c55e', '#3b82f6', '#a855f7', '#ec4899', '#facc15', '#14b8a6'];

const azHareket = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

export function Konfeti({ oyun }: { oyun: Oyun }) {
  const bitti = useDurum(oyun, (d) => d.bitti);
  const ref = useRef<THREE.InstancedMesh>(null);
  const zaman = useRef(-1);
  const parcalar = useMemo(
    () =>
      Array.from({ length: ADET }, () => ({
        p: new THREE.Vector3(),
        v: new THREE.Vector3(),
        don: new THREE.Euler(),
        hiz: new THREE.Vector3(),
        evre: Math.random() * Math.PI * 2,
      })),
    [],
  );
  const g = useMemo(() => ({ m: new THREE.Matrix4(), q: new THREE.Quaternion(), s: new THREE.Vector3(1, 1, 1), gizli: new THREE.Matrix4().makeScale(0, 0, 0) }), []);

  // Renkler bir kez.
  useEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const c = new THREE.Color();
    for (let i = 0; i < ADET; i++) mesh.setColorAt(i, c.set(RENKLER[i % RENKLER.length]));
    for (let i = 0; i < ADET; i++) mesh.setMatrixAt(i, g.gizli);
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, [g]);

  useEffect(() => {
    if (!bitti || azHareket()) return;
    parcalar.forEach((k, i) => {
      const yan = i % 2 === 0 ? -1 : 1; // iki top: sol ve sağ ön köşe
      k.p.set(yan * 3.6, 0.2, 1.8);
      k.v.set(-yan * (0.6 + Math.random() * 2.4), 6 + Math.random() * 4, -(0.5 + Math.random() * 2.5));
      k.don.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
      k.hiz.set((Math.random() - 0.5) * 14, (Math.random() - 0.5) * 14, (Math.random() - 0.5) * 14);
    });
    zaman.current = 0;
  }, [bitti, parcalar]);

  useFrame((_, dtHam) => {
    const mesh = ref.current;
    if (!mesh || zaman.current < 0) return;
    const dt = Math.min(dtHam, 0.05);
    zaman.current += dt;
    const t = zaman.current;
    const bitis = t > SURE;
    for (let i = 0; i < ADET; i++) {
      const k = parcalar[i];
      if (bitis) {
        mesh.setMatrixAt(i, g.gizli);
        continue;
      }
      // Yer çekimi + hava direnci; düşerken kâğıt gibi yavaş ve salınarak.
      k.v.y -= 9 * dt;
      k.v.multiplyScalar(1 - 1.6 * dt);
      if (k.v.y < -1.4) k.v.y = -1.4;
      k.p.addScaledVector(k.v, dt);
      k.p.x += Math.sin(t * 3 + k.evre) * 0.6 * dt;
      k.don.x += k.hiz.x * dt;
      k.don.y += k.hiz.y * dt;
      k.don.z += k.hiz.z * dt;
      const sol = Math.min(1, (SURE - t) / 0.6); // sonda küçülerek kaybolur
      g.s.setScalar(sol);
      g.m.compose(k.p, g.q.setFromEuler(k.don), g.s);
      mesh.setMatrixAt(i, g.m);
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (bitis) zaman.current = -1;
  });

  return (
    <instancedMesh ref={ref} args={[undefined, undefined, ADET]} frustumCulled={false}>
      <planeGeometry args={[0.16, 0.09]} />
      <meshStandardMaterial side={THREE.DoubleSide} roughness={0.6} />
    </instancedMesh>
  );
}
