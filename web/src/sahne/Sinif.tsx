import { useGLTF } from '@react-three/drei';
import { useThree } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import * as THREE from 'three';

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

/**
 * Pencerelerin dışı: gerçek bir bahçenin 360° fotoğrafı (Poly Haven "Suburban Garden", Dimitrios Savva ve
 * Jarod Guest, CC0; ton eşlenmiş JPG 4096×2048'e küçültüldü, 1,5 MB). Sahnenin arka planı olur; camlar yarı saydam.
 */
const MANZARA = `${import.meta.env.BASE_URL}oda/manzara/bahce_4k.jpg`;
/** Bahçenin çiçekli, ağaçlı yanı pencerelere gelsin diye arka planın döndürülmesi (radyan). */
const MANZARA_DONUS = 0;

function PencereManzarasi() {
  const scene = useThree((s) => s.scene);
  useEffect(() => {
    let iptal = false;
    const onceki = scene.background;
    const oncekiDonus = scene.backgroundRotation.y;
    let doku: THREE.Texture | null = null;
    new THREE.TextureLoader().load(MANZARA, (t) => {
      if (iptal) return t.dispose();
      t.mapping = THREE.EquirectangularReflectionMapping;
      t.colorSpace = THREE.SRGBColorSpace;
      doku = t;
      scene.background = t;
      scene.backgroundRotation.y = MANZARA_DONUS;
    });
    return () => {
      iptal = true;
      if (doku && scene.background === doku) {
        scene.background = onceki;
        scene.backgroundRotation.y = oncekiDonus;
      }
      doku?.dispose();
    };
  }, [scene]);
  return null;
}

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
    <>
    <PencereManzarasi />
    <group position={[MASA_YERI.x * olcek, zemin, MASA_YERI.z * olcek]} rotation-y={Math.PI} scale={BIRIM * olcek}>
      <primitive object={kopya} />
    </group>
    </>
  );
}
