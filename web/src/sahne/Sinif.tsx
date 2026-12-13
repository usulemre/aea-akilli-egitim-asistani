import { useGLTF } from '@react-three/drei';
import { useMemo } from 'react';
import type * as THREE from 'three';

/**
 * Sınıf: Mumladze28'in "LowPoly Stylized Classroom" modeli (Sketchfab, CC-BY 4.0). Ön sıralar ve öğretmen masası
 * çıkarıldı (etkinlik masası ve öğretmen orada durur), dokular küçültüldü (gltf-transform).
 * Model birimi ≈ 0,132 m; tahta modelin +z duvarında. Sahnede tahta karşıda (-z) olsun diye 180° döndürülür.
 */
const MODEL = `${import.meta.env.BASE_URL}oda/sinif/sinif.glb`;
const BIRIM = 0.132;
/** Etkinlik masasının ortasına gelen sınıf noktası (metre, modelin eksenlerinde). */
const MASA_YERI = { x: 0, z: -0.6 };
useGLTF.preload(MODEL);

export function Sinif({ olcek, zemin }: { olcek: number; zemin: number }) {
  const { scene } = useGLTF(MODEL);
  const kopya = useMemo(() => {
    const k = scene.clone();
    k.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) o.receiveShadow = true;
    });
    return k;
  }, [scene]);
  return (
    <group position={[MASA_YERI.x * olcek, zemin, MASA_YERI.z * olcek]} rotation-y={Math.PI} scale={BIRIM * olcek}>
      <primitive object={kopya} />
    </group>
  );
}
