import { useGLTF } from '@react-three/drei';
import { useMemo } from 'react';
import * as THREE from 'three';

/**
 * VR oyun ve öğrenme odası. Mobilya: KayKit Furniture Bits (Kay Lousberg, CC0; public/oda/kaykit).
 * Ölçüler metre cinsinden; odanın kökü masanın ortasının altında, zeminde. Çağıran `olcek` ile sahne birimine çevirir.
 * Quest için: tek ortak doku (15 KB), gerçek zamanlı gölge yok; mobilya altındaki yumuşak gölgeler sabit dokudur.
 */

const KOK = `${import.meta.env.BASE_URL}oda/kaykit/`;
/** KayKit modelleri ~1,5 kat büyük çizilmiş (tek kişilik yatak 3 birim): gerçek boya çevirir. */
const KAYKIT = 0.65;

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
  /** Ek boy çarpanı (KAYKIT üstüne). */
  boy?: number;
  /** Altına yumuşak gölge [genişlik, derinlik] (m). Duvardaki eşyalarda yok. */
  golge?: [number, number];
  /** Çerçevenin içine kodla çizilmiş resim ve iç boyutu (m). */
  resim?: { tur: ResimTuru; boyut: [number, number] };
}

const ESYALAR: Esya[] = [
  // Arka duvar: kitaplık + dolap, üstte resimler.
  { ad: 'cabinet_medium_decorated', yer: [-1.25, 0, ARKA + 0.35], golge: [1.4, 0.7] },
  { ad: 'cabinet_small_decorated', yer: [0.15, 0, ARKA + 0.38], golge: [0.75, 0.75] },
  { ad: 'cactus_medium_A', yer: [1.05, 0, ARKA + 0.4], golge: [0.6, 0.6] },
  { ad: 'pictureframe_large_B', yer: [1.35, 1.6, ARKA + 0.01], resim: { tur: 'ev', boyut: [1.12, 0.62] } },
  { ad: 'shelf_B_small_decorated', yer: [0.15, 1.55, ARKA + 0.17] },
  // Sol: pencere önünde okuma köşesi.
  { ad: 'rug_oval_A', yer: [-1.75, 0, -1.35], don: 35, golge: undefined },
  { ad: 'armchair_pillows', yer: [-1.85, 0, -1.6], don: 40, golge: [1.2, 1.1] },
  { ad: 'lamp_standing', yer: [-2.3, 0, -2.25], golge: [0.6, 0.6] },
  { ad: 'table_small', yer: [-1.05, 0, -1.95], don: 10, golge: [0.65, 0.65] },
  { ad: 'book_set', yer: [-1.05, 0.65 + 0.08, -1.95], don: 25 },
  { ad: 'cactus_small_B', yer: [-2.3, 0, 0.9], golge: [0.35, 0.35] },
  // Sağ: kanepe, üstünde raf ve resimler.
  { ad: 'rug_rectangle_stripes_B', yer: [1.75, 0, -0.2], don: 90 },
  { ad: 'couch_pillows', yer: [SAG - 0.55, 0, -0.2], don: -90, golge: [1.1, 2.0] },
  { ad: 'shelf_B_large_decorated', yer: [SAG - 0.17, 1.45, -0.2], don: -90 },
  { ad: 'pictureframe_medium', yer: [SAG - 0.01, 1.25, -1.55], don: -90, resim: { tur: 'cicek', boyut: [0.36, 0.48] } },
  { ad: 'pictureframe_small_A', yer: [SAG - 0.01, 1.3, 1.1], don: -90, resim: { tur: 'gunes', boyut: [0.24, 0.3] } },
  { ad: 'table_small', yer: [SAG - 0.4, 0, 1.2], golge: [0.65, 0.65] },
  { ad: 'lamp_table', yer: [SAG - 0.4, 0.65, 1.2] },
  // Çocuğun arkası: alçak masa, sandalye.
  { ad: 'table_low', yer: [-1.4, 0, ON - 0.6], golge: [1.6, 1.0] },
  { ad: 'chair_A_wood', yer: [0.2, 0, ON - 0.45], don: 200, golge: [0.55, 0.55] },
  { ad: 'pictureframe_small_C', yer: [-1.4, 1.3, ON - 0.01], don: 180, resim: { tur: 'gunes', boyut: [0.24, 0.24] } },
];

/**
 * @param sade ekranda: yalnız duvar, zemin, pencere ve arka duvardaki resim (masanın çevresinde dikkat dağıtan eşya yok)
 */
export function OyunOdasi({ olcek, zemin, sade = false }: { olcek: number; zemin: number; sade?: boolean }) {
  const zeminDokusu = useMemo(parkeDokusu, []);
  const golgeDokusu = useMemo(yumusakGolge, []);
  const gen = SAG - SOL;
  const der = ON - ARKA;
  const ortaX = (SAG + SOL) / 2;
  const ortaZ = (ON + ARKA) / 2;
  return (
    <group position={[0, zemin, 0]} scale={olcek}>
      {/* Zemin: kodla çizilmiş açık meşe parke. */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[ortaX, 0, ortaZ]} receiveShadow>
        <planeGeometry args={[gen, der]} />
        <meshStandardMaterial map={zeminDokusu} roughness={0.8} />
      </mesh>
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

      {(sade ? ESYALAR.filter((e) => e.ad === 'pictureframe_large_B') : ESYALAR).map((e, i) => (
        <group key={i}>
          {e.golge && (
            <mesh rotation={[-Math.PI / 2, 0, ((e.don ?? 0) * Math.PI) / 180]} position={[e.yer[0], 0.004, e.yer[2]]}>
              <planeGeometry args={[e.golge[0] * 1.35, e.golge[1] * 1.35]} />
              <meshBasicMaterial map={golgeDokusu} transparent depthWrite={false} opacity={0.55} />
            </mesh>
          )}
          <Mobilya ad={e.ad} yer={e.yer} don={e.don} boy={e.boy} />
          {e.resim && <Resim tur={e.resim.tur} boyut={e.resim.boyut} yer={e.yer} don={e.don} />}
        </group>
      ))}
    </group>
  );
}

type ResimTuru = 'ev' | 'cicek' | 'gunes';

/** Çerçevenin önüne, çocuk resmi tarzında basit bir resim. */
function Resim({ tur, boyut, yer, don = 0 }: { tur: ResimTuru; boyut: [number, number]; yer: Yer; don?: number }) {
  const doku = useMemo(() => resimDokusu(tur, boyut[0] / boyut[1]), [tur, boyut]);
  const a = (don * Math.PI) / 180;
  // Çerçevenin kökü arka yüzde, ön yüzü 0,2 birim × 0,65 = 0,13 m önde; resim kenarlığın hemen arkasında.
  const ileri = 0.122;
  return (
    <mesh position={[yer[0] + Math.sin(a) * ileri, yer[1], yer[2] + Math.cos(a) * ileri]} rotation={[0, a, 0]}>
      <planeGeometry args={boyut} />
      <meshBasicMaterial map={doku} toneMapped={false} />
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

function Mobilya({ ad, yer, don = 0, boy = 1 }: { ad: string; yer: Yer; don?: number; boy?: number }) {
  const { scene } = useGLTF(`${KOK}${ad}.gltf`);
  const kopya = useMemo(() => scene.clone(true), [scene]);
  return <primitive object={kopya} position={yer} rotation={[0, (don * Math.PI) / 180, 0]} scale={KAYKIT * boy} />;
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

/** Açık meşe parke dokusu (kodla; lisans gerekmez). */
function parkeDokusu() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const g = c.getContext('2d')!;
  const tahta = 64;
  let tohum = 7;
  const rast = () => ((tohum = (tohum * 16807) % 2147483647) / 2147483647);
  for (let y = 0; y < 512; y += tahta) {
    let x = -Math.floor(rast() * 256);
    while (x < 512) {
      const uzun = 180 + rast() * 160;
      const ton = 200 + rast() * 22;
      g.fillStyle = `rgb(${ton + 22}, ${ton - 8}, ${ton - 52})`;
      g.fillRect(x, y, uzun, tahta);
      // Damar
      g.strokeStyle = 'rgba(150, 105, 60, 0.12)';
      for (let d = 0; d < 4; d++) {
        g.beginPath();
        const dy = y + 8 + rast() * (tahta - 16);
        g.moveTo(x, dy);
        g.bezierCurveTo(x + uzun / 3, dy + 4, x + (2 * uzun) / 3, dy - 4, x + uzun, dy);
        g.stroke();
      }
      g.fillStyle = 'rgba(120, 80, 45, 0.35)';
      g.fillRect(x, y, 2, tahta);
      x += uzun;
    }
    g.fillStyle = 'rgba(120, 80, 45, 0.3)';
    g.fillRect(0, y, 512, 2);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(2.6, 2.3);
  t.anisotropy = 4;
  return t;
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
