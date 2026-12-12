/**
 * VR sınıfı (Aşama 7): aynı etkinlik, aynı masa, aynı kurallar; WebXR ile gözlükte.
 * Ayrı parçada yüklenir (bkz. vrDurum.ts). Geliştirmede Meta'nın öykünücüsü (IWER) gözlüksüz VR oturumu açar.
 *
 * Ölçek: sahne birimleri masaüstü kamerasına göre seçilmiştir (masa 8,4 birim, elma 0,6 birim). Dünyayı küçültmek
 * fiziği bozacağından, oyuncunun başlangıç noktası (XROrigin) VR_OLCEK kat büyütülür: 1 metre = VR_OLCEK birim.
 * Böylece masa ~1,2 m, elma ~8,5 cm görünür ve Rapier aynı birimlerle çalışır.
 *
 * Etkileşim: el çimdiği / kumanda tetiği, nesnelerin mevcut işaretçi olaylarını (tut → taşı → bırak, mıknatıslı
 * kaplar) çağırır; ayrı VR kuralı yoktur.
 */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Container, Content, Text } from '@react-three/uikit';
import { GorunurModel } from './KatalogModeli';
import { renkOnemli, type Etkinlik } from '../etkinlik/sema';
import { useDurum, type Oyun } from '../oyun/oyun';
import { useFrame } from '@react-three/fiber';
import { Matrix4, Vector3, type Group, type Object3D } from 'three';
import { createXRStore, DefaultXRController, DefaultXRHand, useXR, useXRInputSourceStateContext, XR, XROrigin, XRSpace } from '@react-three/xr';
import { useVrAcik, vrAyarla, xrElNoktasi } from './vrDurum';

/** Sahne birimi / metre. */
export const VR_OLCEK = 7;
/** Oturan çocuk için masa üstü yüksekliği (m). */
const MASA_YUKSEKLIGI = 0.62;
/** Masanın ön kenarı (birim) ve çocuğun kenardan uzaklığı (m). */
const MASA_ON_KENAR = 2.6;
const OTURMA_UZAKLIGI = 0.32;
/** Oturan çocuğun gözünün masa üstünden yüksekliği (m). Gerçek boy ne olursa olsun buraya ayarlanır. */
const GOZ_MASA_USTU = 0.45;
const ZEMIN_Y = -MASA_YUKSEKLIGI * VR_OLCEK;

/**
 * Geliştirmede Meta'nın öykünücüsü (IWER): gözlük ve eller fare/klavyeyle yönetilir. Chrome'un kendi WebXR'ı
 * olsa bile (gözlük bağlı değilken) zorla kurulur. Yalnız geliştirmede yüklenir; yayın paketine girmez.
 * Sentetik ortam (SEM) kapalı: dış adresten ortam indirir.
 */
const hazirlik: Promise<void> = import.meta.env.DEV
  ? Promise.all([import('iwer'), import('@iwer/devui')]).then(([{ XRDevice, metaQuest3 }, { DevUI }]) => {
      const cihaz = new XRDevice(metaQuest3);
      cihaz.primaryInputMode = new URLSearchParams(location.search).has('kumanda') ? 'controller' : 'hand';
      cihaz.installRuntime({ forceInstall: true });
      cihaz.installDevUI(DevUI);
      // Otomatik deneme için: konsoldan __xrCihaz ile eller yönetilebilir.
      (window as unknown as { __xrCihaz: unknown }).__xrCihaz = cihaz;
    })
  : Promise.resolve();

/**
 * El: kütüphanenin el modeli dış CDN'den (jsdelivr) indirilir; yayındaki CSP (connect-src 'self') bunu engeller
 * ve gizlilik ilkemize de aykırı. Bu yüzden el, eklem noktalarından kendimiz çizilir (ElIskeleti); tutma (grab),
 * dokunma (touch) ve ışın işaretçileri kütüphanenin. Kumanda modeli de aynı nedenle kapalı (ışın görünür).
 */
function El() {
  return (
    <>
      <DefaultXRHand model={false} teleportPointer={false} />
      <ElIskeleti />
    </>
  );
}

const PARMAK_UCLARI = new Set(['thumb-tip', 'index-finger-tip', 'middle-finger-tip', 'ring-finger-tip', 'pinky-finger-tip']);

function ElIskeleti() {
  const durum = useXRInputSourceStateContext('hand');
  const eklemler = [...durum.inputSource.hand.keys()];
  return (
    <>
      {eklemler.map((e) => (
        <XRSpace key={e} space={durum.inputSource.hand.get(e)!}>
          <mesh>
            <sphereGeometry args={[PARMAK_UCLARI.has(e) ? 0.009 : e === 'wrist' ? 0.018 : 0.007, 10, 8]} />
            <meshStandardMaterial color={PARMAK_UCLARI.has(e) ? '#1a73e8' : '#f2c9a5'} roughness={0.6} />
          </mesh>
        </XRSpace>
      ))}
    </>
  );
}

function Kumanda() {
  return <DefaultXRController model={false} teleportPointer={false} />;
}

const store = createXRStore({
  offerSession: false,
  emulate: false,
  // Işınlanma yok: çocuk yerinde oturur (konfor ve güvenlik).
  hand: El,
  controller: Kumanda,
  // Kumanda düzen tanımı (tetik/kavrama/çubuk) kendi sunucumuzdan: kütüphane varsayılanı dış CDN'dir.
  // Bilinmeyen kumanda kimlikleri bu genel tanıma düşer (public/xr-kumanda).
  baseAssetPath: new URL(`${import.meta.env.BASE_URL}xr-kumanda/`, location.origin).href,
  defaultControllerProfileId: 'aea-kumanda',
  frameRate: 'high',
});

store.subscribe((s, once) => {
  if (once.session && !s.session) vrAyarla(false);
});

/** Kullanıcı hareketi içinde çağrılmalı (düğme tıklaması). Oturum açılırsa true. */
export async function vrGir(): Promise<boolean> {
  try {
    await hazirlik;
    const oturum = await store.enterVR();
    if (!oturum) return false;
    vrAyarla(true);
    return true;
  } catch (e) {
    console.warn('VR oturumu açılamadı', e);
    return false;
  }
}

export function vrCik() {
  void store.getState().session?.end();
}

/** Canvas içinde: XR bağlamı, oturan çocuğun bakış noktası ve VR'a göre ölçeklenmiş sınıf ortamı. */
export function VrSarici({ children }: { children: ReactNode }) {
  useEffect(() => () => vrCik(), []);
  return (
    <XR store={store}>
      <OturmaNoktasi />
      <VrSinif />
      {children}
    </XR>
  );
}

/**
 * Bakış noktası: oturum başında gözlüğün yerden yüksekliği ölçülür ve başlangıç noktası, göz masa üstünün
 * GOZ_MASA_USTU kadar yukarısında olacak biçimde kaydırılır (ayakta / oturarak / farklı boyda aynı görüş).
 */
function OturmaNoktasi() {
  const koken = useRef<Group>(null);
  const oturum = useXR((s) => s.session);
  const ayarlandi = useRef(false);
  useEffect(() => {
    ayarlandi.current = false;
  }, [oturum]);
  useFrame(({ gl }, _dt, kare?: XRFrame) => {
    const o = koken.current;
    const uzay = gl.xr.getReferenceSpace();
    if (!o || !oturum || ayarlandi.current || !kare || !uzay) return;
    // Gözlüğün yerden yüksekliği (metre), WebXR pozundan.
    const basY = kare.getViewerPose(uzay)?.transform.position.y;
    if (basY === undefined || basY < 0.3) return; // poz henüz gelmedi
    o.position.y = (GOZ_MASA_USTU - basY) * VR_OLCEK;
    ayarlandi.current = true;
  });
  return <XROrigin ref={koken} position={[0, ZEMIN_Y, MASA_ON_KENAR + OTURMA_UZAKLIGI * VR_OLCEK]} scale={VR_OLCEK} />;
}

/** Gerçek boyutlu sınıf: zemin masanın 0,62 m altında, masa ayakları zemine iner, tahta ve pencere arka duvarda. */
function VrSinif() {
  const vr = useVrAcik();
  const ayakBoyu = -0.21 - ZEMIN_Y;
  const duvarZ = -3.2 * VR_OLCEK;
  const duvarYuk = 3 * VR_OLCEK;
  if (!vr) return null;
  return (
    <group>
      <mesh receiveShadow position={[0, ZEMIN_Y, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[12 * VR_OLCEK, 12 * VR_OLCEK]} />
        <meshStandardMaterial color="#d9e2e7" roughness={0.95} />
      </mesh>
      {[
        [-4, -2.4],
        [4, -2.4],
        [-4, 2.4],
        [4, 2.4],
      ].map(([x, z]) => (
        <mesh key={`${x}${z}`} position={[x, -0.21 - ayakBoyu / 2, z]} castShadow>
          <boxGeometry args={[0.25, ayakBoyu, 0.25]} />
          <meshStandardMaterial color="#c9ab80" roughness={0.9} />
        </mesh>
      ))}
      <mesh position={[0, ZEMIN_Y + duvarYuk / 2, duvarZ]}>
        <planeGeometry args={[12 * VR_OLCEK, duvarYuk]} />
        <meshStandardMaterial color="#f4efe3" roughness={1} />
      </mesh>
      <mesh position={[-1.2 * VR_OLCEK, ZEMIN_Y + 1.5 * VR_OLCEK, duvarZ + 0.05]}>
        <planeGeometry args={[2.2 * VR_OLCEK, 1.1 * VR_OLCEK]} />
        <meshStandardMaterial color="#2f5d46" roughness={0.9} />
      </mesh>
      <mesh position={[1.8 * VR_OLCEK, ZEMIN_Y + 1.6 * VR_OLCEK, duvarZ + 0.05]}>
        <planeGeometry args={[1.2 * VR_OLCEK, 1.1 * VR_OLCEK]} />
        <meshStandardMaterial color="#bfe3f5" emissive="#bfe3f5" emissiveIntensity={0.3} />
      </mesh>
    </group>
  );
}

// ---------------------------------------------------------------------------
// VR paneli (Aşama 6, 1B'nin ilk hali): masanın arkasında, göz hizasında, çocuğa dönük.

/** Türkçe harfli yazı tipi (Roboto 2.138, Apache-2.0; scripts/yazitipi-uret.mjs). Hazır yazı tiplerinde ğ ş ı İ ç yok. */
const YAZI_TIPI = {
  roboto: {
    medium: `${import.meta.env.BASE_URL}yazitipi/roboto-tr-medium.json`,
    bold: `${import.meta.env.BASE_URL}yazitipi/roboto-tr-bold.json`,
  },
};
const MAVI = '#1a73e8';

interface PanelProps {
  oyun: Oyun;
  etkinlikler: Etkinlik[];
  sec: (e: Etkinlik) => void;
  tekrar: () => void;
}

/**
 * Yönerge ve geri bildirim, başarı kartı ve etkinlik listesi. Düğmeler ≥10 cm (ışınla ya da parmakla basılır).
 * Ölçek: 1 piksel = 1 mm (pixelSize 0.001 m, sahne biriminde VR_OLCEK ile çarpılır).
 */
export function VrPanel({ oyun, etkinlikler, sec, tekrar }: PanelProps) {
  const [menu, setMenu] = useState(false);
  const bitti = useDurum(oyun, (d) => d.bitti);
  const mesaj = useDurum(oyun, (d) => d.mesaj);
  useEffect(() => setMenu(false), [oyun]);
  const e = oyun.etkinlik;
  const { grup, tutBasla, olcek, olcekDegistir } = usePanelTasima();

  // Simge sürükle-bırak: listedeki etkinliğin 3B nesnesi panelden çekilip masaya bırakılırsa etkinlik başlar.
  const [suruklenen, setSuruklenen] = useState<Etkinlik | null>(null);
  const simge = useRef<Group>(null);
  const simgeBas = useRef(new Vector3());
  const simgeSurukle = useXrSurukle((p) => simge.current?.position.copy(p));
  const simgeTut = (x: Etkinlik, o: XrOlay) => {
    simgeBas.current.copy(o.point);
    const tutuldu = simgeSurukle.basla(o, o.point, () => {
      const p = simge.current?.position;
      setSuruklenen(null);
      if (p && masaUstunde(p)) {
        setMenu(false);
        sec(x);
      }
    });
    if (tutuldu) setSuruklenen(x);
  };

  return (
    <>
    {suruklenen && (
      <group ref={simge} position={simgeBas.current.toArray()}>
        <GorunurModel nesne={suruklenen.nesneler[0]} renkOnemli={renkOnemli(suruklenen)} />
      </group>
    )}
    <group ref={grup}>
      <Container
        pixelSize={0.001 * VR_OLCEK}
        sizeX={0.9 * VR_OLCEK}
        sizeY={(menu ? 0.66 : 0.5) * VR_OLCEK}
        fontFamilies={YAZI_TIPI}
        fontFamily="roboto"
        flexDirection="column"
        alignItems="center"
        justifyContent="center"
        gap={24}
        padding={32}
        borderRadius={32}
        backgroundColor="#ffffff"
      >
        {menu ? (
          <EtkinlikListesi
            simgeTut={simgeTut}
            suruklenen={suruklenen}
            etkinlikler={etkinlikler}
            sec={(x) => {
              setMenu(false);
              sec(x);
            }}
            geri={() => setMenu(false)}
          />
        ) : bitti ? (
          <>
            <Text fontSize={64} fontWeight="bold" color={MAVI}>
              Aferin!
            </Text>
            <Text fontSize={40} color="#1f2933" textAlign="center" maxWidth={800}>
              {e.geri_bildirim.dogru}
            </Text>
            <Container flexDirection="row" gap={24}>
              <Dugme metin="Tekrar oyna" onBas={tekrar} birincil />
              <Dugme metin="Etkinlikler" onBas={() => setMenu(true)} />
            </Container>
          </>
        ) : (
          <>
            <Text fontSize={48} fontWeight="bold" color="#1f2933" textAlign="center" maxWidth={820}>
              {e.yonerge}
            </Text>
            <Text fontSize={34} color={mesaj?.tur === 'yanlis' ? '#b45309' : '#4b5563'} textAlign="center" maxWidth={820}>
              {mesaj && mesaj.metin !== e.yonerge ? mesaj.metin : ' '}
            </Text>
            <Container flexDirection="row" gap={24}>
              <Dugme metin="Tekrar dinle" onBas={() => oyun.yonergeyiOku()} birincil />
              <Dugme metin="Etkinlikler" onBas={() => setMenu(true)} />
            </Container>
          </>
        )}
        <Container flexDirection="row" alignItems="center" gap={20} marginTop={8}>
          <Dugme metin="Küçült" onBas={() => olcekDegistir(-1)} genislik={170} kucuk={olcek <= OLCEK_EN_AZ} />
          <Container
            width={300}
            height={64}
            borderRadius={32}
            backgroundColor="#c5d0da"
            hover={{ backgroundColor: '#a9b8c6' }}
            alignItems="center"
            justifyContent="center"
            onPointerDown={(o) => {
              o.stopPropagation();
              tutBasla(o as unknown as XrOlay);
            }}
          >
            <Text fontSize={28} color="#1f2933">
              Tut ve taşı
            </Text>
          </Container>
          <Dugme metin="Büyüt" onBas={() => olcekDegistir(1)} genislik={170} kucuk={olcek >= OLCEK_EN_COK} />
        </Container>
      </Container>
    </group>
    </>
  );
}

/** Masa üstünde mi (sahne birimi): masa 8,4 × 5,2, üstünden en çok ~25 cm yukarıda. */
function masaUstunde(p: Vector3) {
  return Math.abs(p.x) < 4.2 && Math.abs(p.z) < 2.6 && p.y > -0.3 && p.y < 0.25 * VR_OLCEK;
}

// --- Paneli taşıma ve boyut ---------------------------------------------------------------

const PANEL_ANAHTAR = 'aea.vrPanel';
const OLCEK_EN_AZ = 0.7;
const OLCEK_EN_COK = 1.6;
interface PanelYeri {
  x: number;
  y: number;
  z: number;
  olcek: number;
}
const VARSAYILAN_YER: PanelYeri = { x: 0, y: (GOZ_MASA_USTU + 0.05) * VR_OLCEK, z: -2.9, olcek: 1 };
type XrOlay = { pointerState?: { inputSource?: XRInputSource }; point: Vector3 };

function yerAl(): PanelYeri {
  try {
    const y = JSON.parse(localStorage.getItem(PANEL_ANAHTAR) ?? 'null');
    if (y && [y.x, y.y, y.z, y.olcek].every((n) => typeof n === 'number' && isFinite(n))) return y;
  } catch {
    /* bozuk kayıt: varsayılan */
  }
  return VARSAYILAN_YER;
}

/**
 * Tutma çubuğu: çimdik/tetikle tutulunca panel el (yakınsa) ya da ışın (uzaksa, tutulduğu uzaklıkta) ile taşınır;
 * her karede çocuğa döner (yalnız yatay). Bırakınca konum ve boyut cihazda saklanır.
 */
/**
 * VR'da bir şeyi (panel, simge) el ya da ışınla sürükleme. Tutulduğu anda karar verilir: el/kumanda nesneye
 * yakınsa (30 cm) çimdik noktası izlenir, uzaksa ışın üzerinde tutulduğu uzaklıktaki nokta. Tutma noktası ile
 * nesne arasındaki fark korunur. Çimdik/tetik bırakılınca `bitince` çağrılır.
 */
function useXrSurukle(tasi: (p: Vector3) => void) {
  const tut = useRef<{
    kaynak: XRInputSource;
    /** Olay anındaki tutma noktası (dünya). */
    nokta: Vector3;
    fark: Vector3;
    isinUzakligi: number | null;
    temizle: () => void;
    bitince: () => void;
  } | null>(null);
  const oturum = useXR((s) => s.session);
  const g = useRef({ n: new Vector3(), m: new Matrix4(), o: new Vector3() }).current;

  const birak = () => {
    const t = tut.current;
    if (!t) return;
    t.temizle();
    tut.current = null;
    t.bitince();
  };
  useEffect(() => () => tut.current?.temizle(), []);

  /** `nesneKonumu`: sürüklenen şeyin şu anki dünya konumu. */
  const basla = (o: XrOlay, nesneKonumu: Vector3, bitince: () => void) => {
    const kaynak = o.pointerState?.inputSource;
    if (!kaynak || !oturum) return false;
    const bitti = (x: XRInputSourceEvent) => x.inputSource === kaynak && birak();
    oturum.addEventListener('selectend', bitti);
    oturum.addEventListener('squeezeend', bitti);
    tut.current = {
      kaynak,
      nokta: o.point.clone(),
      fark: nesneKonumu.clone().sub(o.point),
      isinUzakligi: null,
      bitince,
      temizle: () => {
        oturum.removeEventListener('selectend', bitti);
        oturum.removeEventListener('squeezeend', bitti);
      },
    };
    return true;
  };

  const isinNoktasi = (k: XRInputSource, kare: XRFrame, uzay: XRReferenceSpace, koken: Object3D | null) => {
    const poz = kare.getPose(k.targetRaySpace, uzay);
    if (!poz) return false;
    g.m.fromArray(poz.transform.matrix);
    if (koken) g.m.premultiply(koken.matrixWorld);
    g.o.setFromMatrixPosition(g.m);
    return true;
  };

  useFrame(({ gl, camera }, _dt, kare?: XRFrame) => {
    const t = tut.current;
    const uzay = gl.xr.getReferenceSpace();
    if (!t || !kare || !uzay) return;
    const koken = camera.parent;
    if (t.isinUzakligi === null) {
      if (!xrElNoktasi(t.kaynak, kare, uzay, g.n)) return;
      if (koken) g.n.applyMatrix4(koken.matrixWorld);
      const uzak = g.n.distanceTo(t.nokta) > 0.3 * VR_OLCEK;
      if (uzak && !isinNoktasi(t.kaynak, kare, uzay, koken)) return;
      t.isinUzakligi = uzak ? g.o.distanceTo(t.nokta) : -1;
    }
    if (t.isinUzakligi < 0) {
      if (!xrElNoktasi(t.kaynak, kare, uzay, g.n)) return;
      if (koken) g.n.applyMatrix4(koken.matrixWorld);
    } else {
      if (!isinNoktasi(t.kaynak, kare, uzay, koken)) return;
      g.n.set(0, 0, -1).transformDirection(g.m).multiplyScalar(t.isinUzakligi).add(g.o);
    }
    tasi(g.n.add(t.fark));
  });

  return { basla };
}

function usePanelTasima() {
  const grup = useRef<Group>(null);
  const [yer, setYer] = useState<PanelYeri>(yerAl);
  const bakis = useRef(new Vector3()).current;

  const kaydet = (y: PanelYeri) => {
    setYer(y);
    localStorage.setItem(PANEL_ANAHTAR, JSON.stringify(y));
  };
  useEffect(() => {
    grup.current?.position.set(yer.x, yer.y, yer.z);
    grup.current?.scale.setScalar(yer.olcek);
  }, [yer]);

  const surukle = useXrSurukle((p) => {
    const g = grup.current;
    if (!g) return;
    g.position.copy(p);
    // Masanın altına inmesin, çok yükselmesin.
    g.position.y = Math.min(Math.max(g.position.y, 0.15 * VR_OLCEK), 1.2 * VR_OLCEK);
  });
  const tutBasla = (o: XrOlay) => {
    const g = grup.current;
    if (!g) return;
    surukle.basla(o, g.position, () => kaydet({ x: g.position.x, y: g.position.y, z: g.position.z, olcek: yer.olcek }));
  };

  useFrame(({ camera }) => {
    const g = grup.current;
    if (!g) return;
    // Çocuğa dön (yalnız yatayda).
    camera.getWorldPosition(bakis);
    g.lookAt(bakis.x, g.position.y, bakis.z);
  });

  const olcekDegistir = (yon: 1 | -1) => {
    const g = grup.current;
    const olcek = Math.round(Math.min(OLCEK_EN_COK, Math.max(OLCEK_EN_AZ, yer.olcek + yon * 0.15)) * 100) / 100;
    kaydet({ x: g?.position.x ?? yer.x, y: g?.position.y ?? yer.y, z: g?.position.z ?? yer.z, olcek });
  };

  return { grup, tutBasla, olcek: yer.olcek, olcekDegistir };
}

function EtkinlikListesi({
  etkinlikler,
  sec,
  geri,
  simgeTut,
  suruklenen,
}: {
  etkinlikler: Etkinlik[];
  sec: (e: Etkinlik) => void;
  geri: () => void;
  simgeTut: (e: Etkinlik, o: XrOlay) => void;
  suruklenen: Etkinlik | null;
}) {
  const [sayfa, setSayfa] = useState(0);
  const SAYFA = 6;
  const sayfaSayisi = Math.max(1, Math.ceil(etkinlikler.length / SAYFA));
  const liste = etkinlikler.slice(sayfa * SAYFA, (sayfa + 1) * SAYFA);
  return (
    <>
      <Text fontSize={44} fontWeight="bold" color="#1f2933">
        Bir oyun seç
      </Text>
      <Text fontSize={26} color="#4b5563">
        Dokun ya da oyuncağı tutup masaya bırak
      </Text>
      <Container flexDirection="row" flexWrap="wrap" justifyContent="center" gap={16} width={820}>
        {liste.map((x) => (
          <Dugme
            key={x.id}
            metin={x.baslik}
            onBas={() => sec(x)}
            genislik={260}
            yaziBoyu={26}
            simge={
              x.nesneler[0] && suruklenen?.id !== x.id ? (
                // Işın 3B modelin kendisine olay iletmiyor: olayı arkadaki yuvarlak yakalar (tutulabilir olduğunu da gösterir).
                <Container
                  width={84}
                  height={84}
                  flexShrink={0}
                  borderRadius={42}
                  backgroundColor="#ffffff"
                  hover={{ backgroundColor: '#fff3c4' }}
                  alignItems="center"
                  justifyContent="center"
                  onPointerDown={(o) => {
                    o.stopPropagation();
                    simgeTut(x, o as unknown as XrOlay);
                  }}
                >
                  <Content width={66} height={66}>
                    <GorunurModel nesne={x.nesneler[0]} renkOnemli={renkOnemli(x)} />
                  </Content>
                </Container>
              ) : undefined
            }
          />
        ))}
      </Container>
      <Container flexDirection="row" gap={24}>
        {sayfaSayisi > 1 && <Dugme metin="Önceki" onBas={() => setSayfa((s) => (s + sayfaSayisi - 1) % sayfaSayisi)} />}
        <Dugme metin="Geri" onBas={geri} />
        {sayfaSayisi > 1 && <Dugme metin="Sonraki" onBas={() => setSayfa((s) => (s + 1) % sayfaSayisi)} />}
      </Container>
    </>
  );
}

function Dugme({
  metin,
  onBas,
  birincil = false,
  genislik,
  kucuk = false,
  simge,
  yaziBoyu = 34,
}: {
  metin: string;
  onBas: () => void;
  birincil?: boolean;
  genislik?: number;
  /** Düğmenin solunda duran 3B simge (uikit Content). */
  simge?: ReactNode;
  yaziBoyu?: number;
  /** Sınırda (daha fazla küçültülemez/büyütülemez): soluk görünür. */
  kucuk?: boolean;
}) {
  return (
    <Container
      height={100}
      minWidth={220}
      width={genislik}
      paddingX={28}
      borderRadius={50}
      flexDirection="row"
      gap={12}
      alignItems="center"
      justifyContent="center"
      backgroundColor={birincil ? MAVI : '#e8eef3'}
      opacity={kucuk ? 0.45 : 1}
      hover={{ backgroundColor: birincil ? '#1557b0' : '#cfdbe5' }}
      active={{ transformScale: 0.96 }}
      onClick={(e) => {
        e.stopPropagation();
        onBas();
      }}
    >
      {simge}
      <Text fontSize={yaziBoyu} fontWeight="medium" color={birincil ? '#ffffff' : '#1f2933'} textAlign="center" flexShrink={1}>
        {metin}
      </Text>
    </Container>
  );
}
