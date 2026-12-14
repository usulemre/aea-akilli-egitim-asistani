import { Fragment, Suspense, useEffect, useMemo, useRef, type ComponentType, type ReactNode } from 'react';
import * as THREE from 'three';
import { Canvas, useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { CuboidCollider, Physics, RigidBody, type RapierRigidBody } from '@react-three/rapier';
import { RENK_KODU, renkOnemli, type Kap, type Nesne } from '../etkinlik/sema';
import * as fizik from '../oyun/fizik';
import { useDurum, type Oyun } from '../oyun/oyun';
import type { Girdi } from '../ilerleme/kayit';
import { NesneCarpistirici, nesneBicimi, nesneYuksekligi } from './modeller';
import { GorunurModel, KapGorunumu } from './KatalogModeli';
import { ElSurucu } from './ElSurucu';
import { DelikModeli, RAF_Y, RafModeli, TabanModeli, EslesmeModeli } from './Kaplar';
import { HDRLoader } from 'three/examples/jsm/loaders/HDRLoader.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { ahsapDokusu } from './ahsap';
import { Efektler } from './Efektler';
import { Konfeti } from './Konfeti';
import { avuclar, avucGuncel, eldeki, titret, vrEller } from './vrEller';
import { avucaOturt, dunyaUzakligi, eleHizala } from './tutus';
import { VrDuyular, ElCarpistiricilari } from './VrDuyular';
import { Sinif } from './Sinif';
import { MASA_YUKSEKLIGI, useVrAcik, VR_OLCEK, xrElNoktasi } from './vrDurum';
import { Rehber, useRehberAcik } from './Rehber';

const MIKNATIS_YARICAP = 1.5;
/** VR: el nesneye bu kadar (metre) yakınken tutarsa nesne doğrudan elin peşinden gider; uzaksa ışını izler. */
const YAKIN_TUTMA_M = 0.3;
/** Avuçla kavrama: parmak ucu yüzeye bu kadar yakınsa (m) değiyor sayılır; avuç merkezi bu kadar. */
const KAVRA_PAY = 0.025;
const AVUC_PAY = 0.06;
/** Parmak uçları avuçtan tutuş anına göre bu kadar (m) uzaklaşınca el açılmış sayılır ve bırakılır. */
const ACIK_PAY = 0.035;
/** Nesnenin avuca oturma zaman sabiti (sn): ~3 katında yerine varır. */
const OTURMA = 0.04;

/** Elin kapanması: işaret, orta, yüzük uçlarının avuca ortalama uzaklığı (küçük = kapalı). */
function kapanma(e: { avuc: THREE.Vector3; isaret: THREE.Vector3; orta: THREE.Vector3; yuzuk: THREE.Vector3 }) {
  return (e.isaret.distanceTo(e.avuc) + e.orta.distanceTo(e.avuc) + e.yuzuk.distanceTo(e.avuc)) / 3;
}

/** Başparmak, işaret, orta, yüzük uçlarından kaçı nesnenin yüzeyine sinir'den yakın (uzaklık: gerçek biçimden). */
function yakinUclar(e: { basparmak: THREE.Vector3; isaret: THREE.Vector3; orta: THREE.Vector3; yuzuk: THREE.Vector3 }, yuzey: (v: THREE.Vector3) => number, sinir: number) {
  let n = 0;
  for (const u of [e.basparmak, e.isaret, e.orta, e.yuzuk]) if (yuzey(u) < sinir) n++;
  return n;
}

/** Elin (bilek eklemi) ya da kumandanın (tutma uzayı) sahnedeki dönüşü. */
function elDonusu(k: XRInputSource, kare: XRFrame, uzay: XRReferenceSpace, koken: THREE.Object3D | null) {
  const poz = k.hand && kare.getJointPose ? kare.getJointPose(k.hand.get('wrist')!, uzay) : k.gripSpace ? kare.getPose(k.gripSpace, uzay) : null;
  if (!poz) return null;
  const o = poz.transform.orientation;
  const q = new THREE.Quaternion(o.x, o.y, o.z, o.w);
  if (koken) q.premultiply(koken.getWorldQuaternion(new THREE.Quaternion()));
  return q;
}

/** Son ~0,1 sn'deki ortalama el hızı (birim/sn). Yavaş bırakmada sıfır: nesne olduğu yere düşer. */
function birakmaHizi(iz: { t: number; p: THREE.Vector3 }[]) {
  if (iz.length < 2) return undefined;
  const a = iz[0];
  const b = iz[iz.length - 1];
  const dt = (b.t - a.t) / 1000;
  if (dt < 0.02) return undefined;
  const v = b.p.clone().sub(a.p).divideScalar(dt);
  return v.length() < 0.35 * VR_OLCEK ? undefined : { x: v.x, y: v.y, z: v.z };
}
const NORMAL_YARICAP = 0.75;

export function Sahne({
  oyun,
  hazir,
  el = false,
  vrSarici,
  vrPanel,
}: {
  oyun: Oyun;
  hazir: () => void;
  el?: boolean;
  /** VR parçası yüklendiyse XR bağlamı (sahne/vr.tsx); yoksa sahne yalnız ekranda çizilir. */
  vrSarici?: ComponentType<{ children: ReactNode }>;
  /** VR içi panel (yönerge, başarı kartı, etkinlik listesi); yalnız VR oturumunda görünür. */
  vrPanel?: ReactNode;
}) {
  const Sarici = vrSarici ?? Fragment;
  const vr = useVrAcik();
  const rehberAcik = useRehberAcik();
  return (
    <Canvas
      shadows
      dpr={[1, 2]}
      camera={{ fov: 44, near: 0.1, far: 60, position: [0, 4.6, 7.4] }}
      style={{ touchAction: 'none' }}
      role="img"
      aria-label={`Oyun masası: ${oyun.etkinlik.yonerge}`}
      onPointerMissed={() => oyun.isaret(null)}
    >
      <color attach="background" args={['#efe7da']} />
      <OrtamIsigi />
      <hemisphereLight args={['#fff8ee', '#c8b8a2', 0.3]} />
      <directionalLight
        castShadow
        position={[-5, 9, 3]}
        intensity={1.5}
        color="#fff4e2"
        shadow-bias={-0.0004}
        shadow-normalBias={0.02}
        shadow-mapSize={[1024, 1024]}
        shadow-camera-left={-6}
        shadow-camera-right={6}
        shadow-camera-top={5}
        shadow-camera-bottom={-5}
      />
      <KameraAyari />
      <Sarici>
      {vr && vrPanel}
      {vr && <VrDuyular oyun={oyun} />}
      <Konfeti oyun={oyun} />
      {!vr && <Efektler />}
      {rehberAcik && (
        <Suspense fallback={null}>
          <Rehber oyun={oyun} {...(vr ? REHBER_VR : REHBER_EKRAN)} />
        </Suspense>
      )}
      {/* Oyun değişince (tekrar, VR'da başka etkinlik) fizik dünyası ve nesneler baştan kurulur. */}
      <Physics key={oyunKimligi(oyun)} gravity={[0, -9.81, 0]}>
        <FizikAdimi />
        {el && <ElSurucu oyun={oyun} />}
        {vr && <ElCarpistiricilari oyun={oyun} />}
        <HazirBildir hazir={hazir} />
        {!vr && (
          <Suspense fallback={null}>
            <Sinif olcek={EKRAN_OLCEK} zemin={EKRAN_ZEMIN} />
          </Suspense>
        )}
        {!vr && <MasaAyaklari />}
        <Masa />
        {oyun.etkinlik.kaplar.map((k) => (
          <KapModeli key={k.id} kap={k} oyun={oyun} />
        ))}
        {oyun.etkinlik.nesneler.map((n) => (
          <TutulabilirNesne key={n.id} nesne={n} oyun={oyun} />
        ))}
      </Physics>
      </Sarici>
    </Canvas>
  );
}

const oyunNo = new WeakMap<Oyun, number>();
let sonOyunNo = 0;
function oyunKimligi(o: Oyun) {
  if (!oyunNo.has(o)) oyunNo.set(o, ++sonOyunNo);
  return oyunNo.get(o)!;
}

/** Ekranda masa üstü y=0, zemin y=-1,6. Oda ve öğretmen bu masaya göre gerçek oranda: masa 0,62 m → 2,58 birim/m. */
const EKRAN_ZEMIN = -1.6;
const EKRAN_OLCEK = -EKRAN_ZEMIN / MASA_YUKSEKLIGI;
// Ekranda masanın karşısında, hafif solda: bire bir derste olduğu gibi çocuğun karşısında durur; gövdesi ve kolları
// masanın üstünden görünür, masa üstündeki nesneleri kapatmaz (nesneler z ≥ -2,1'de, öğretmen arkada). Gerçek boy 1,65 m.
const REHBER_EKRAN = { yer: [-2.6, EKRAN_ZEMIN, -3.9] as [number, number, number], boy: 1.65 * EKRAN_OLCEK };
const REHBER_VR = {
  // Masanın karşısında, VR panelinin solunda (~1,3 m uzakta): gerçek boyda (1,65 m), yüz yüze; nesneleri ve paneli kapatmaz.
  yer: [-0.85 * VR_OLCEK, -MASA_YUKSEKLIGI * VR_OLCEK, -0.95 * VR_OLCEK] as [number, number, number],
  boy: 1.65 * VR_OLCEK,
};

/** Kamerayı masaya bakacak şekilde ayarlar; dikey ekranlarda (telefon) geri çekilir. */
function KameraAyari() {
  const { camera, size } = useThree();
  useEffect(() => {
    const oran = size.width / size.height;
    const uzaklik = oran < 1 ? 0.9 + (1 - oran) * 1.6 : oran < 1.4 ? 0.98 : 0.86;
    // Masaya oturmuş bir çocuğun bakışı: önden ve hafif yukarıdan; karşıda duran öğretmen tam boy görünür.
    camera.position.set(0, 4.6 * uzaklik, 7.4 * uzaklik);
    camera.lookAt(0, 0.9, -0.6);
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

/**
 * Gerçekçi malzemeler (öğretmen, top, sepet, ahşap) için ortam ışığı ve yansıma: gerçek bir okul salonunun HDRI'ı
 * (Poly Haven "School Hall", Dimitrios Savva ve Jarod Guest, CC0; 1,7 MB, bir kez iner ve önbellekte kalır).
 * İnene kadar three.js'in RoomEnvironment'ı kullanılır.
 */
function OrtamIsigi() {
  const { gl, scene } = useThree();
  useEffect(() => {
    // Hemen: kodla üretilen oda ortamı; HDRI inince onunla değişir (Poly Haven "School Hall", CC0, 1k).
    const uretici = new THREE.PMREMGenerator(gl);
    let ortam = uretici.fromScene(new RoomEnvironment(), 0.04).texture;
    let iptal = false;
    scene.environment = ortam;
    scene.environmentIntensity = 0.35;
    new HDRLoader().load(`${import.meta.env.BASE_URL}oda/isik/school_hall_1k.hdr`, (hdr) => {
      if (iptal) return hdr.dispose();
      const yeni = uretici.fromEquirectangular(hdr).texture;
      hdr.dispose();
      ortam.dispose();
      ortam = yeni;
      scene.environment = yeni;
      scene.environmentIntensity = 0.55;
    });
    return () => {
      iptal = true;
      scene.environment = null;
      ortam.dispose();
      uretici.dispose();
    };
  }, [gl, scene]);
  return null;
}

function MasaAyaklari() {
  const doku = useMemo(ahsapDokusu, []);
  return (
    <group>
      {[
        [-3.95, -2.35],
        [3.95, -2.35],
        [-3.95, 2.35],
        [3.95, 2.35],
      ].map(([lx, lz]) => (
        <mesh key={`${lx}${lz}`} position={[lx, -0.92, lz]} castShadow receiveShadow>
          <boxGeometry args={[0.22, 1.36, 0.22]} />
          <meshStandardMaterial map={doku} color="#d9c2a0" roughness={0.7} />
        </mesh>
      ))}
    </group>
  );
}

function Masa() {
  const doku = useMemo(ahsapDokusu, []);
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
        <meshStandardMaterial map={doku} roughness={0.55} />
      </mesh>
      <mesh receiveShadow castShadow position={[0, -0.24, 0]}>
        <boxGeometry args={[8.6, 0.1, 5.4]} />
        <meshStandardMaterial map={doku} color="#b89a74" roughness={0.65} />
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

/** VR eli ya da kumandası mı (fare/dokunma değil)? */
const xrIsaretcisi = (e: ThreeEvent<PointerEvent>) =>
  !!(e as unknown as { pointerState?: { inputSource?: XRInputSource } }).pointerState?.inputSource;

/** İşaretçi türünden girdi yöntemi. XR işaretçileri: grab/touch (el ya da kol yakınında), ray (uzaktan ışın). */
function girdiTuru(e: ThreeEvent<PointerEvent>): Girdi {
  if (xrIsaretcisi(e)) return (e as unknown as { pointerState: { inputSource: XRInputSource } }).pointerState.inputSource.hand ? 'vr_el' : 'vr_kol';
  return e.pointerType === 'touch' || e.pointerType === 'pen' ? 'dokunma' : 'fare';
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
    oyun.girdiBildir(girdiTuru(e));
    if (yerlesti) return;
    if (sablon === 'bul') {
      oyun.sec(nesne.id);
      return;
    }
    if (xrIsaretcisi(e)) {
      oyun.tut(nesne.id, true);
      xrTutBasla((e as unknown as { pointerState: { inputSource: XRInputSource } }).pointerState.inputSource);
      return;
    }
    oyun.tut(nesne.id);
    (e.target as unknown as Element).setPointerCapture(e.pointerId);
    surukleniyor.current = true;
  };

  // VR: tutulan nesne yükselince elin değme alanından çıkar ve işaretçi olayları kesilir. Bu yüzden tutulduğu
  // sürece el (çimdik noktası / kumanda) ya da ışın her karede WebXR'dan okunur; çimdik/tetik bırakılınca bırakılır.
  // Avuçla kavrama (dogal): el takibinde parmaklar nesneyi sarınca tutulur, el açılınca bırakılır (aşağıdaki kare
  // döngüsü). Nesne öbür elle tutulursa o ele geçer.
  const xrTut = useRef<{
    kaynak: XRInputSource;
    isin: boolean | null;
    dogal: boolean;
    /** Avuçla kavramada tutuş anındaki el kapanması (parmak uçlarının avuca ortalama uzaklığı). */
    kapanma0: number | null;
    birak: () => void;
    /** Elde: nesnenin el çerçevesindeki yeri ve dönüşü (tutma anında sabitlenir). */
    ofset: THREE.Vector3 | null;
    ofsetQ: THREE.Quaternion | null;
    /** Avuca oturma: nesnenin varacağı yer ve dönüş (el çerçevesinde); ofset bunlara yumuşakça yaklaşır. */
    oturHedef: THREE.Vector3 | null;
    oturHedefQ: THREE.Quaternion | null;
    /** Son karelerin el konumları (bırakma hızı için). */
    iz: { t: number; p: THREE.Vector3 }[];
  } | null>(null);
  /** Elden bırak: kap yakınsa kaba, değilse elin hızıyla. */
  const elden = (kaynak: XRInputSource) => {
    const t = xrTut.current;
    if (!t || t.kaynak !== kaynak) return;
    const hiz = t.isin === false ? birakmaHizi(t.iz) : undefined;
    xrBitir();
    titret(kaynak, 0.2, 25);
    const yaricap = oyun.etkinlik.zorluk.miknatis ? MIKNATIS_YARICAP : NORMAL_YARICAP;
    oyun.birak(fizik.enYakinKap(nesne.id, yaricap), hiz);
  };
  const xrTutBasla = (kaynak: XRInputSource, dogal = false) => {
    if (xrTut.current?.kaynak === kaynak) return;
    // Öbür el tutuyorsa nesne bu ele geçer (eski elin bırakması artık nesneyi düşürmez).
    xrBitir();
    const oturum = xrOturumu.current;
    const bitti = (o: XRInputSourceEvent) => elden(o.inputSource);
    titret(kaynak, 0.35, 35);
    if (!dogal) {
      oturum?.addEventListener('selectend', bitti);
      oturum?.addEventListener('squeezeend', bitti);
    }
    xrTut.current = {
      kaynak,
      dogal,
      kapanma0: null,
      // İlk karede karar verilir: el/kumanda nesneye yakınsa doğrudan onu izler, uzaksa ışını. Avuçla kavrama elde.
      isin: dogal ? false : null,
      ofset: null,
      ofsetQ: null,
      oturHedef: null,
      oturHedefQ: null,
      iz: [],
      birak: () => {
        oturum?.removeEventListener('selectend', bitti);
        oturum?.removeEventListener('squeezeend', bitti);
      },
    };
  };
  const xrBitir = () => {
    const t = xrTut.current;
    if (t) {
      const taraf = t.kaynak.handedness === 'left' ? 'left' : 'right';
      if (eldeki[taraf]?.id === nesne.id) eldeki[taraf] = null;
    }
    xrTut.current?.birak();
    xrTut.current = null;
  };
  useEffect(() => () => xrBitir(), []);
  const xrOturumu = useRef<XRSession | null>(null);
  const isin = useMemo(() => new THREE.Ray(), []);
  useFrame(({ gl, camera }, dt, kare?: XRFrame) => {
    xrOturumu.current = gl.xr.getSession();
    if (xrOturumu.current && sablon !== 'bul' && !yerlesti) dogalKavrama();
    const t = xrTut.current;
    const uzay = gl.xr.getReferenceSpace();
    if (!t || !kare || !uzay) return;
    if (!xrOturumu.current) return xrBitir();
    // Referans uzayından sahneye: XR kamerasının ebeveyni başlangıç noktasıdır (ölçekli).
    const koken = camera.parent;
    if (t.isin === null) {
      const p = fizik.konumAl(nesne.id);
      if (!p || !xrElNoktasi(t.kaynak, kare, uzay, nokta)) return;
      if (koken) nokta.applyMatrix4(koken.matrixWorld);
      const olcek = koken?.scale.x ?? 1;
      t.isin = Math.hypot(nokta.x - p.x, nokta.z - p.z) > YAKIN_TUTMA_M * olcek;
    }
    if (t.isin) {
      const poz = kare.getPose(t.kaynak.targetRaySpace, uzay);
      if (!poz) return;
      const m = new THREE.Matrix4().fromArray(poz.transform.matrix);
      if (koken) m.premultiply(koken.matrixWorld);
      isin.origin.setFromMatrixPosition(m);
      isin.direction.set(0, 0, -1).transformDirection(m);
      if (isin.intersectPlane(duzlem, nokta)) fizik.tasi(nesne.id, nokta.x, nokta.z);
      return;
    }
    // Elde: nesne avatar elinin avucuna oturur ve avuçla birlikte döner (6 serbestlik); parmaklar Beden'de nesnenin
    // biçimine sarılır. Bırakınca elin hızıyla çıkar. Beden yoksa (yüklenmediyse) eski yol: çimdik noktası ya da avuç.
    const taraf = t.kaynak.handedness === 'left' ? 'left' : 'right';
    const elN = vrEller[taraf];
    if (t.dogal && !elN.var) return;
    let elQ: THREE.Quaternion | null;
    const avucla = avucGuncel(taraf);
    if (avucla) {
      nokta.copy(avuclar[taraf].nokta);
      elQ = avuclar[taraf].q.clone();
    } else {
      if (t.dogal) nokta.copy(elN.avuc);
      else if (!xrElNoktasi(t.kaynak, kare, uzay, nokta)) return;
      else if (koken) nokta.applyMatrix4(koken.matrixWorld);
      elQ = elDonusu(t.kaynak, kare, uzay, koken);
    }
    if (!elQ) return;
    if (!t.ofset || !t.ofsetQ) {
      const p = fizik.konumAl(nesne.id);
      const q = fizik.donusAl(nesne.id);
      if (!p || !q) return;
      const ters = elQ.clone().invert();
      const nq = new THREE.Quaternion(q.x, q.y, q.z, q.w);
      const r = nesneYuksekligi(nesne.tur);
      const yer = new THREE.Vector3(p.x, p.y, p.z);
      const ofset = yer.clone().sub(nokta);
      if (avucla) {
        // Avuca otur (oyunlardaki "snap"): nesne ele doğal hizaya döner (muz avuçtan enine, levha avuca yatık) ve
        // avucun içine yaslanır; oraya OTURMA süresinde kayarak varır, ışınlanmaz.
        const bicim = nesneBicimi(nesne.tur);
        const hq = eleHizala(bicim, nq, elQ);
        const otur = avucaOturt({ bicim, konum: yer, donus: hq }, nokta, avuclar[taraf].normal);
        t.oturHedef = otur.sub(nokta).applyQuaternion(ters);
        t.oturHedefQ = ters.clone().multiply(hq);
        t.ofset = ofset.applyQuaternion(ters);
      } else {
        t.ofset = (t.dogal ? ofset : ofset.clampLength(0, r * 0.6)).applyQuaternion(ters);
      }
      t.ofsetQ = ters.multiply(nq);
      eldeki[taraf] = { id: nesne.id, tur: nesne.tur };
    }
    if (t.oturHedef && t.oturHedefQ) {
      const a = 1 - Math.exp(-dt / OTURMA);
      t.ofset.lerp(t.oturHedef, a);
      t.ofsetQ.slerp(t.oturHedefQ, a);
    }
    const hedef = t.ofset.clone().applyQuaternion(elQ).add(nokta);
    // Avuçla kavrama: el açılınca (parmak uçları avuçtan tutuş anına göre ACIK_PAY kadar uzaklaşınca) bırak. Nesneye
    // değil ele bakılır: nesnenin avuca oturması ya da hızlı harekette geride kalması bırakma sayılmaz.
    if (t.dogal) {
      const k = kapanma(elN);
      if (t.kapanma0 === null) t.kapanma0 = k;
      else if (k > t.kapanma0 + ACIK_PAY * VR_OLCEK) return elden(t.kaynak);
    }
    fizik.eldeTasi(nesne.id, hedef, elQ.clone().multiply(t.ofsetQ));
    const simdi = performance.now();
    t.iz.push({ t: simdi, p: hedef });
    while (t.iz.length > 2 && simdi - t.iz[0].t > 110) t.iz.shift();
  });

  /** El takibinde avuçla kavrama: başparmak ve en az iki parmak ucu nesnenin yüzeyine değince tutulur. */
  const dogalKavrama = () => {
    const d = oyun.al();
    if (d.bitti || (d.tutulan && d.tutulan !== nesne.id)) return;
    const p = fizik.konumAl(nesne.id);
    const q = fizik.donusAl(nesne.id);
    if (!p || !q) return;
    // Uzaklıklar nesnenin gerçek biçiminden (muz, kalem, levha da kavransın; merkezden ölçmek yalnız küreye uyar).
    const n3 = { bicim: nesneBicimi(nesne.tur), konum: new THREE.Vector3(p.x, p.y, p.z), donus: new THREE.Quaternion(q.x, q.y, q.z, q.w) };
    const yuzey = (v: THREE.Vector3) => dunyaUzakligi(n3, v);
    for (const taraf of ['left', 'right'] as const) {
      const e = vrEller[taraf];
      if (!e.var || e.kumanda || !e.kaynak || xrTut.current?.kaynak === e.kaynak) continue;
      if (eldeki[taraf] && eldeki[taraf]!.id !== nesne.id) continue;
      const sinir = KAVRA_PAY * VR_OLCEK;
      const basparmak = yuzey(e.basparmak) < sinir;
      const avuc = yuzey(e.avuc) < AVUC_PAY * VR_OLCEK;
      if (basparmak && avuc && yakinUclar(e, yuzey, sinir) >= 3) {
        oyun.girdiBildir('vr_el');
        oyun.tut(nesne.id, true);
        if (oyun.al().tutulan === nesne.id) xrTutBasla(e.kaynak, true);
        return;
      }
    }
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
