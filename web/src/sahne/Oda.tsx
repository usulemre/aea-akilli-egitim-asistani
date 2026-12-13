import { useGLTF, useTexture } from '@react-three/drei';
import { useMemo } from 'react';
import * as THREE from 'three';

/**
 * VR oyun ve öğrenme odası. Mobilya ve parke: Poly Haven (CC0; public/oda/polyhaven, yazarlar LICENSE.txt'de).
 * Modeller gerçek ölçüde (metre), dokular 512 px WebP. Çerçeveler, resimler ve halılar kodla çizilir.
 * Ölçüler metre cinsinden; odanın kökü masanın ortasının altında, zeminde. Çağıran `olcek` ile sahne birimine çevirir.
 * Quest için: gerçek zamanlı gölge yok; mobilya altındaki yumuşak gölgeler sabit dokudur.
 */

const KOK = `${import.meta.env.BASE_URL}oda/polyhaven/`;

// Oda sınırları (m): çocuk masanın önünde (z ≈ +0,7) oturur, arka duvara bakar.
const SOL = -2.6;
const SAG = 2.6;
const ARKA = -2.6;
const ON = 2.6;
const TAVAN = 2.7;

const RENK = {
  duvar: '#f6ecdc',
  vurguDuvar: '#d9e9df',
  supurgelik: '#fffaf2',
  tavan: '#efe7da',
  pencereCerceve: '#ffffff',
  gokyuzu: '#cfe9f7',
  kapi: '#c98f62',
};

type Yer = [number, number, number];

interface Esya {
  ad: string;
  yer: Yer;
  /** Y ekseninde dönüş (derece). */
  don?: number;
  /** Altına yumuşak gölge [genişlik, derinlik] (m). */
  golge?: [number, number];
}

/** Duvarda kodla çizilmiş çerçeveli resim (iç boyut, m). */
interface Tablo {
  tur: ResimTuru;
  yer: Yer;
  don?: number;
  boyut: [number, number];
}

/** Zemine serili yuvarlak/dikdörtgen halı. */
interface Hali {
  yer: Yer;
  boyut: [number, number];
  don?: number;
  yuvarlak?: boolean;
  renk: [string, string];
}

const ESYALAR: Esya[] = [
  // Arka duvar: alçak ahşap konsol; üstünde bitki ve oyuncak ördek.
  { ad: 'modern_wooden_cabinet', yer: [0, 0, ARKA + 0.3], golge: [2.5, 0.6] },
  { ad: 'potted_plant_04', yer: [-0.85, 0.68, ARKA + 0.3], don: 20 },
  { ad: 'rubber_duck_toy', yer: [0.9, 0.68, ARKA + 0.3], don: 25 },
  // Sol arka köşe: pencere yanında okuma köşesi.
  { ad: 'mid_century_lounge_chair', yer: [-1.85, 0, -1.75], don: 40, golge: [1.0, 1.1] },
  { ad: 'side_table_01', yer: [-1.0, 0, -2.15], don: 10, golge: [0.6, 0.5] },
  { ad: 'potted_plant_02', yer: [-2.2, 0, -2.25], golge: [0.7, 0.7] },
  // Sağ duvar: çekmeceli dolap.
  { ad: 'vintage_wooden_drawer_01', yer: [SAG - 0.5, 0, -1.65], don: -90, golge: [1.8, 1.0] },
  { ad: 'potted_plant_04', yer: [SAG - 0.5, 1.09, -2.2], don: -40 },
  // Çocuğun arkası: alçak sehpa.
  { ad: 'modern_coffee_table_01', yer: [-1.3, 0, ON - 0.75], don: 90, golge: [1.2, 0.6] },
];

const TABLOLAR: Tablo[] = [
  { tur: 'ev', yer: [0, 1.55, ARKA], boyut: [1.1, 0.62] },
  { tur: 'cicek', yer: [SAG, 1.6, -1.5], don: -90, boyut: [0.4, 0.52] },
  { tur: 'gunes', yer: [SAG, 1.5, 0.3], don: -90, boyut: [0.32, 0.32] },
  { tur: 'gunes', yer: [-1.3, 1.4, ON], don: 180, boyut: [0.3, 0.3] },
];

const HALILAR: Hali[] = [
  { yer: [-1.65, 0, -1.6], boyut: [1.7, 1.4], don: 35, yuvarlak: true, renk: ['#e9b872', '#f6dcae'] },
  { yer: [1.55, 0, 0.5], boyut: [1.1, 1.7], renk: ['#8fb8a8', '#e8f0ea'] },
];

/**
 * @param sade ekranda: yalnız duvar, zemin, pencere ve arka duvardaki resim (masanın çevresinde dikkat dağıtan eşya yok)
 */
export function OyunOdasi({ olcek, zemin, sade = false }: { olcek: number; zemin: number; sade?: boolean }) {
  const [parkeRenk, parkeNormal] = useTexture([`${KOK}parke_renk.jpg`, `${KOK}parke_normal.jpg`]);
  const zeminDokulari = useMemo(() => {
    for (const d of [parkeRenk, parkeNormal]) {
      d.wrapS = d.wrapT = THREE.RepeatWrapping;
      // Doku ~2 m'lik zemini kaplar.
      d.repeat.set((SAG - SOL) / 2, (ON - ARKA) / 2);
      d.anisotropy = 8;
    }
    parkeRenk.colorSpace = THREE.SRGBColorSpace;
    return { renk: parkeRenk, normal: parkeNormal };
  }, [parkeRenk, parkeNormal]);
  const golgeDokusu = useMemo(yumusakGolge, []);
  const gen = SAG - SOL;
  const der = ON - ARKA;
  const ortaX = (SAG + SOL) / 2;
  const ortaZ = (ON + ARKA) / 2;
  return (
    <group position={[0, zemin, 0]} scale={olcek}>
      {/* Zemin: Poly Haven laminat parke. */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[ortaX, 0, ortaZ]} receiveShadow>
        <planeGeometry args={[gen, der]} />
        <meshStandardMaterial map={zeminDokulari.renk} normalMap={zeminDokulari.normal} normalScale={[0.6, 0.6]} roughness={0.55} />
      </mesh>
      {!sade && HALILAR.map((h, i) => <HaliModeli key={i} {...h} />)}
      {/* Tavan ve tavan lambası. */}
      <mesh rotation={[Math.PI / 2, 0, 0]} position={[ortaX, TAVAN, ortaZ]}>
        <planeGeometry args={[gen, der]} />
        <meshBasicMaterial color={RENK.tavan} />
      </mesh>
      <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, TAVAN - 0.01, -0.3]}>
        <circleGeometry args={[0.35, 32]} />
        <meshBasicMaterial color="#fff7e6" />
      </mesh>

      <Duvar yer={[ortaX, TAVAN / 2, ARKA]} gen={gen} renk={RENK.vurguDuvar} />
      <Duvar yer={[ortaX, TAVAN / 2, ON]} gen={gen} don={180} renk={RENK.duvar} />
      <Duvar yer={[SOL, TAVAN / 2, ortaZ]} gen={der} don={90} renk={RENK.duvar} />
      <Duvar yer={[SAG, TAVAN / 2, ortaZ]} gen={der} don={-90} renk={RENK.duvar} />

      <Pencere yer={[SOL + 0.01, 1.35, -0.45]} />
      <Kapi yer={[1.4, 0, ON - 0.01]} />

      {/* Odanın genel sıcak ışığı: ışığa dönük olmayan duvarlar da griye kaçmasın. */}
      <ambientLight intensity={sade ? 0.25 : 0.55} color="#fff3e2" />
      {/* Pencereden giren gün ışığı ve lambaların sıcak ışığı (gölgesiz: Quest'te ucuz). */}
      <directionalLight position={[-6, 4, -1]} target-position={[0, 0, 0]} intensity={0.9} color="#fff1d6" />
      <pointLight position={[-2.3, 1.55, -2.25]} intensity={0.8} distance={3.5} decay={2} color="#ffd59a" />

      {(sade ? TABLOLAR.slice(0, 1) : TABLOLAR).map((r, i) => (
        <Cerceve key={i} {...r} />
      ))}
      {!sade &&
        ESYALAR.map((e, i) => (
          <group key={i}>
            {e.golge && (
              <mesh rotation={[-Math.PI / 2, 0, ((e.don ?? 0) * Math.PI) / 180]} position={[e.yer[0], 0.006, e.yer[2]]}>
                <planeGeometry args={[e.golge[0] * 1.35, e.golge[1] * 1.35]} />
                <meshBasicMaterial map={golgeDokusu} transparent depthWrite={false} opacity={0.55} />
              </mesh>
            )}
            <Mobilya ad={e.ad} yer={e.yer} don={e.don} />
          </group>
        ))}
    </group>
  );
}

type ResimTuru = 'ev' | 'cicek' | 'gunes';

/** Duvarda ahşap çerçeveli, çocuk resmi tarzında bir tablo (kodla). */
function Cerceve({ tur, boyut, yer, don = 0 }: Tablo) {
  const doku = useMemo(() => resimDokusu(tur, boyut[0] / boyut[1]), [tur, boyut]);
  const [g, y] = boyut;
  const k = 0.05; // kenar kalınlığı
  const d = 0.035; // derinlik
  return (
    <group position={yer} rotation={[0, (don * Math.PI) / 180, 0]}>
      <mesh position={[0, 0, d / 2]}>
        <planeGeometry args={boyut} />
        <meshBasicMaterial map={doku} toneMapped={false} />
      </mesh>
      {[
        [0, y / 2 + k / 2, g + 2 * k, k],
        [0, -y / 2 - k / 2, g + 2 * k, k],
        [-g / 2 - k / 2, 0, k, y],
        [g / 2 + k / 2, 0, k, y],
      ].map(([x, yy, w, h], i) => (
        <mesh key={i} position={[x, yy, d / 2]}>
          <boxGeometry args={[w, h, d]} />
          <meshStandardMaterial color="#b98a5e" roughness={0.55} />
        </mesh>
      ))}
    </group>
  );
}

/** Zemine serili halı: kenarı koyu, içi açık, ince desenli (kodla). */
function HaliModeli({ yer, boyut, don = 0, yuvarlak = false, renk }: Hali) {
  const doku = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    const x = c.getContext('2d')!;
    x.fillStyle = renk[0];
    x.fillRect(0, 0, 256, 256);
    x.fillStyle = renk[1];
    if (yuvarlak) {
      x.beginPath();
      x.arc(128, 128, 104, 0, Math.PI * 2);
      x.fill();
      x.strokeStyle = renk[0];
      x.lineWidth = 6;
      for (const r of [70, 40]) {
        x.beginPath();
        x.arc(128, 128, r, 0, Math.PI * 2);
        x.stroke();
      }
    } else {
      x.fillRect(22, 22, 212, 212);
      x.fillStyle = renk[0];
      for (let i = 0; i < 6; i++) x.fillRect(40, 48 + i * 32, 176, 8);
    }
    const d = new THREE.CanvasTexture(c);
    d.colorSpace = THREE.SRGBColorSpace;
    return d;
  }, [renk, yuvarlak]);
  return (
    <mesh rotation={[-Math.PI / 2, 0, (don * Math.PI) / 180]} position={[yer[0], 0.003, yer[2]]} scale={[boyut[0], boyut[1], 1]}>
      {yuvarlak ? <circleGeometry args={[0.5, 48]} /> : <planeGeometry args={[1, 1]} />}
      <meshStandardMaterial map={doku} roughness={1} />
    </mesh>
  );
}

function resimDokusu(tur: ResimTuru, oran: number) {
  const c = document.createElement('canvas');
  c.height = 256;
  c.width = Math.round(256 * oran);
  const g = c.getContext('2d')!;
  const W = c.width;
  const H = c.height;
  g.fillStyle = '#fdf8ee';
  g.fillRect(0, 0, W, H);
  g.lineWidth = 6;
  g.lineCap = 'round';
  g.lineJoin = 'round';
  const gunes = (x: number, y: number, r: number) => {
    g.fillStyle = '#ffcf4a';
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = '#ffb703';
    for (let i = 0; i < 8; i++) {
      const aci = (i * Math.PI) / 4;
      g.beginPath();
      g.moveTo(x + Math.cos(aci) * r * 1.3, y + Math.sin(aci) * r * 1.3);
      g.lineTo(x + Math.cos(aci) * r * 1.7, y + Math.sin(aci) * r * 1.7);
      g.stroke();
    }
  };
  if (tur === 'gunes') {
    g.fillStyle = '#d8eef8';
    g.fillRect(0, 0, W, H);
    gunes(W / 2, H / 2, Math.min(W, H) * 0.22);
  } else if (tur === 'ev') {
    g.fillStyle = '#d8eef8';
    g.fillRect(0, 0, W, H * 0.72);
    g.fillStyle = '#9fd38a';
    g.fillRect(0, H * 0.72, W, H);
    gunes(W * 0.82, H * 0.22, H * 0.09);
    // Ev
    const x = W * 0.3;
    const y = H * 0.42;
    g.fillStyle = '#f4a6a6';
    g.fillRect(x, y, W * 0.22, H * 0.32);
    g.fillStyle = '#e76f51';
    g.beginPath();
    g.moveTo(x - W * 0.03, y);
    g.lineTo(x + W * 0.11, y - H * 0.18);
    g.lineTo(x + W * 0.25, y);
    g.fill();
    g.fillStyle = '#8d5a3b';
    g.fillRect(x + W * 0.085, y + H * 0.15, W * 0.05, H * 0.17);
    g.fillStyle = '#bfe3f5';
    g.fillRect(x + W * 0.025, y + H * 0.06, W * 0.045, H * 0.07);
    // Ağaç
    g.fillStyle = '#8d5a3b';
    g.fillRect(W * 0.66, H * 0.5, W * 0.025, H * 0.24);
    g.fillStyle = '#5fb760';
    g.beginPath();
    g.arc(W * 0.672, H * 0.46, H * 0.12, 0, Math.PI * 2);
    g.fill();
  } else {
    g.fillStyle = '#fbe3ec';
    g.fillRect(0, 0, W, H);
    g.strokeStyle = '#5fb760';
    g.beginPath();
    g.moveTo(W / 2, H * 0.9);
    g.lineTo(W / 2, H * 0.45);
    g.stroke();
    g.fillStyle = '#5fb760';
    g.beginPath();
    g.ellipse(W * 0.4, H * 0.7, W * 0.1, H * 0.04, -0.5, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#f28cb1';
    for (let i = 0; i < 6; i++) {
      const aci = (i * Math.PI) / 3;
      g.beginPath();
      g.arc(W / 2 + Math.cos(aci) * W * 0.12, H * 0.38 + Math.sin(aci) * W * 0.12, W * 0.09, 0, Math.PI * 2);
      g.fill();
    }
    g.fillStyle = '#ffcf4a';
    g.beginPath();
    g.arc(W / 2, H * 0.38, W * 0.08, 0, Math.PI * 2);
    g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function Mobilya({ ad, yer, don = 0 }: { ad: string; yer: Yer; don?: number }) {
  const { scene } = useGLTF(`${KOK}${ad}.glb`);
  const kopya = useMemo(() => scene.clone(true), [scene]);
  return <primitive object={kopya} position={yer} rotation={[0, (don * Math.PI) / 180, 0]} />;
}

function Duvar({ yer, gen, don = 0, renk }: { yer: Yer; gen: number; don?: number; renk: string }) {
  return (
    <group position={yer} rotation={[0, (don * Math.PI) / 180, 0]}>
      <mesh>
        <planeGeometry args={[gen, TAVAN]} />
        <meshStandardMaterial color={renk} roughness={1} />
      </mesh>
      {/* Süpürgelik */}
      <mesh position={[0, -TAVAN / 2 + 0.05, 0.01]}>
        <boxGeometry args={[gen, 0.1, 0.02]} />
        <meshStandardMaterial color={RENK.supurgelik} roughness={0.7} />
      </mesh>
    </group>
  );
}

/** Sol duvarda büyük pencere: dışarısı açık gökyüzü ve yeşillik (parlak, ışık kaynağı gibi). */
function Pencere({ yer }: { yer: Yer }) {
  const G = 1.7;
  const Y = 1.25;
  const k = 0.06;
  return (
    <group position={yer} rotation={[0, Math.PI / 2, 0]}>
      <mesh>
        <planeGeometry args={[G, Y]} />
        <meshBasicMaterial color={RENK.gokyuzu} />
      </mesh>
      <mesh position={[0, -Y / 2 + 0.18, 0.001]}>
        <planeGeometry args={[G, 0.36]} />
        <meshBasicMaterial color="#a9d18e" />
      </mesh>
      {/* Çerçeve ve orta kayıt */}
      {[
        [0, Y / 2, G + k, k],
        [0, -Y / 2, G + k, k],
        [-G / 2, 0, k, Y],
        [G / 2, 0, k, Y],
        [0, 0, k * 0.6, Y],
      ].map(([x, y, w, h], i) => (
        <mesh key={i} position={[x, y, 0.02]}>
          <boxGeometry args={[w, h, 0.05]} />
          <meshStandardMaterial color={RENK.pencereCerceve} roughness={0.6} />
        </mesh>
      ))}
      {/* Pencere önü */}
      <mesh position={[0, -Y / 2 - 0.03, 0.09]}>
        <boxGeometry args={[G + 0.2, 0.05, 0.2]} />
        <meshStandardMaterial color={RENK.pencereCerceve} roughness={0.6} />
      </mesh>
    </group>
  );
}

function Kapi({ yer }: { yer: Yer }) {
  return (
    <group position={yer} rotation={[0, Math.PI, 0]}>
      <mesh position={[0, 1.0, 0.02]}>
        <boxGeometry args={[0.9, 2.0, 0.04]} />
        <meshStandardMaterial color={RENK.kapi} roughness={0.7} />
      </mesh>
      <mesh position={[0.33, 1.0, 0.06]}>
        <sphereGeometry args={[0.035, 16, 12]} />
        <meshStandardMaterial color="#e8c26a" metalness={0.6} roughness={0.35} />
      </mesh>
    </group>
  );
}

/** Masa üstü için geniş tahtalı ahşap dokusu (kodla; lisans gerekmez). Tahtalar x ekseni boyunca. */
export function ahsapDokusu() {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 640;
  const g = c.getContext('2d')!;
  let tohum = 11;
  const rast = () => ((tohum = (tohum * 16807) % 2147483647) / 2147483647);
  const tahta = 128;
  for (let y = 0; y < c.height; y += tahta) {
    const ton = 0.9 + rast() * 0.12;
    const r = Math.round(214 * ton), gg = Math.round(178 * ton), b = Math.round(132 * ton);
    const grad = g.createLinearGradient(0, y, 0, y + tahta);
    grad.addColorStop(0, `rgb(${r - 8}, ${gg - 8}, ${b - 8})`);
    grad.addColorStop(0.5, `rgb(${r}, ${gg}, ${b})`);
    grad.addColorStop(1, `rgb(${r - 10}, ${gg - 10}, ${b - 10})`);
    g.fillStyle = grad;
    g.fillRect(0, y, c.width, tahta);
    // Damarlar: uzun, hafif dalgalı çizgiler.
    for (let d = 0; d < 26; d++) {
      const dy = y + 4 + rast() * (tahta - 8);
      g.strokeStyle = `rgba(${120 + rast() * 30}, ${80 + rast() * 20}, 45, ${0.06 + rast() * 0.1})`;
      g.lineWidth = 0.6 + rast() * 1.6;
      g.beginPath();
      g.moveTo(0, dy);
      const dalga = 2 + rast() * 5;
      for (let x = 0; x <= c.width; x += 64) g.lineTo(x, dy + Math.sin(x / (90 + rast() * 40) + d) * dalga);
      g.stroke();
    }
    // Budak
    if (rast() < 0.5) {
      const bx = rast() * c.width, by = y + tahta * (0.3 + rast() * 0.4);
      const rg = g.createRadialGradient(bx, by, 1, bx, by, 14);
      rg.addColorStop(0, 'rgba(110, 70, 40, 0.45)');
      rg.addColorStop(1, 'rgba(110, 70, 40, 0)');
      g.fillStyle = rg;
      g.beginPath();
      g.ellipse(bx, by, 22, 9, 0, 0, Math.PI * 2);
      g.fill();
    }
    g.fillStyle = 'rgba(95, 62, 35, 0.45)';
    g.fillRect(0, y, c.width, 2);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** Mobilya altına yumuşak gölge (radyal geçiş). */
function yumusakGolge() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  const r = g.createRadialGradient(64, 64, 8, 64, 64, 64);
  r.addColorStop(0, 'rgba(60, 40, 25, 0.55)');
  r.addColorStop(0.6, 'rgba(60, 40, 25, 0.25)');
  r.addColorStop(1, 'rgba(60, 40, 25, 0)');
  g.fillStyle = r;
  g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
