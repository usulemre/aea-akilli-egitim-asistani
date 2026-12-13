import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { ETKINLIKLER } from './etkinlik/yukle';
import { etkinlikDogrula, type Etkinlik } from './etkinlik/sema';
import { kayitlariYukle, konus, ogretmenSesleriniAyarla, sesiEtkinlestir, turkceSesVarMi } from './ses/ses';
import { beniAl, cikisYap, type Ben } from './api/istemci';
import { manifestAl, manifestEtkinlikleri, manifestiUnut, modelleriAyarla, modelleriHazirla, tanimaAyarla, varsayilanModeller } from './api/icerik';
import { ogrenciOturumuAyarla } from './ilerleme/kayit';
import { OgrenciGiris } from './arayuz/OgrenciGiris';
import { EmegiGecenler } from './arayuz/EmegiGecenler';
import { profilAl, profilUygula, zorlukUygula } from './arayuz/profil';
import { taramaAcikMi, taramayiBaslat, yerelTaramaAyarla } from './arayuz/tarama';
import { EtkinlikResmi, SABLON_RENGI, Simge } from './arayuz/Simge';

profilUygula(profilAl());
taramayiBaslat();

// 3D sahne (three.js + fizik) ve öğretmen paneli ayrı parçalarda: başlangıç ve menü anında açılır.
const EtkinlikEkrani = lazy(() => import('./arayuz/EtkinlikEkrani').then((m) => ({ default: m.EtkinlikEkrani })));
const Panel = lazy(() => import('./panel/Panel').then((m) => ({ default: m.Panel })));
const GosterEkrani = lazy(() => import('./arayuz/GosterEkrani').then((m) => ({ default: m.GosterEkrani })));
const Olcum = lazy(() => import('./olcum/Olcum').then((m) => ({ default: m.Olcum })));

type Ekran =
  | { tur: 'baslangic' }
  | { tur: 'ogrenci-giris' }
  | { tur: 'menu' }
  | { tur: 'emegi-gecenler' }
  | { tur: 'etkinlik'; etkinlik: Etkinlik; tur_no: number };

const adres = () => (window.location.hash.startsWith('#/panel') ? 'panel' : window.location.hash.startsWith('#/olcum') ? 'olcum' : 'cocuk');

export function App() {
  const [sayfa, setSayfa] = useState(adres);
  useEffect(() => {
    const f = () => setSayfa(adres());
    window.addEventListener('hashchange', f);
    return () => window.removeEventListener('hashchange', f);
  }, []);

  if (sayfa !== 'cocuk') {
    return (
      <Suspense fallback={<div className="yukleniyor" role="status">Hazırlanıyor…</div>}>
        {sayfa === 'panel' ? <Panel /> : <Olcum />}
      </Suspense>
    );
  }
  return <CocukUygulamasi />;
}

/** Öğretmenin oluşturucudan açtığı önizleme (#/onizleme): kaydedilmemiş etkinliği doğrudan oynatır. */
function onizlemeAl(): Etkinlik | null {
  if (!window.location.hash.startsWith('#/onizleme')) return null;
  try {
    return etkinlikDogrula(JSON.parse(localStorage.getItem('aea.onizleme') ?? 'null'));
  } catch {
    return null;
  }
}

function CocukUygulamasi() {
  const [ekran, setEkran] = useState<Ekran>(() => {
    const o = onizlemeAl();
    return o ? { tur: 'etkinlik', etkinlik: zorlukUygula(o), tur_no: 0 } : { tur: 'baslangic' };
  });
  const [ben, setBen] = useState<Ben | null>(null);
  const [etkinlikler, setEtkinlikler] = useState<Etkinlik[]>(ETKINLIKLER);
  const [hazirlik, setHazirlik] = useState<number | null>(null);
  const [cevrimdisi, setCevrimdisi] = useState(false);

  /** Girişsiz: onaylı gerçekçi modeller herkese açık listeden gelir (yoksa kodla çizilen modeller). */
  const varsayilanlariYukle = useCallback(async () => {
    const m = await varsayilanModeller();
    modelleriAyarla(m);
    if (m.length) {
      await modelleriHazirla(m, setHazirlik);
      setHazirlik(null);
    }
  }, []);

  /** Öğrenci oturumu varsa sunucudaki etkinlikleri ve onaylı modelleri yükler. */
  const icerikYukle = useCallback(async (b: Ben | null) => {
    setBen(b);
    ogrenciOturumuAyarla(b?.tur === 'ogrenci');
    // Öğretmenin ayarladığı profil (çevrimdışı açılışta cihazdaki son profil kalır).
    if (!b) profilUygula(null);
    else if (b.tercihler) profilUygula(b.tercihler);
    if (!b) {
      setEtkinlikler(ETKINLIKLER);
      void varsayilanlariYukle();
      ogretmenSesleriniAyarla({});
      setCevrimdisi(false);
      return;
    }
    const s = await manifestAl();
    if (!s) return;
    setCevrimdisi(s.cevrimdisi);
    const es = manifestEtkinlikleri(s.manifest);
    setEtkinlikler(es.length ? es : ETKINLIKLER);
    modelleriAyarla(s.manifest.nesneler);
    ogretmenSesleriniAyarla(s.manifest.sesler ?? {});
    await tanimaAyarla(s.manifest.tanima); // imza + SHA-256 doğrulanır; bozuksa K2 kapalı kalır
    if (s.manifest.nesneler.length) {
      await modelleriHazirla(s.manifest.nesneler, setHazirlik);
      setHazirlik(null);
    }
  }, [varsayilanlariYukle]);

  useEffect(() => {
    void kayitlariYukle();
    void beniAl().then((b) => {
      if (b === 'ulasilamadi') {
        // Çevrimdışı açılış: daha önce giriş yapmış öğrencinin içeriği cihazda.
        if (localStorage.getItem('aea.manifest')) {
          return icerikYukle({ tur: 'ogrenci', id: 0, ad: localStorage.getItem('aea.ogrenciAdi') ?? '' });
        }
        return varsayilanlariYukle();
      }
      if (b?.tur === 'ogrenci') return icerikYukle(b);
      return varsayilanlariYukle();
    });
  }, [icerikYukle, varsayilanlariYukle]);

  const cikis = async () => {
    try {
      await cikisYap();
    } catch {
      /* çevrimdışı: yerel durumu yine de temizle */
    }
    manifestiUnut();
    localStorage.removeItem('aea.ogrenciAdi');
    await icerikYukle(null);
    setEkran({ tur: 'baslangic' });
  };

  if (ekran.tur === 'baslangic') {
    return (
      <div className="baslangic">
        <div className="baslangic-icerik">
        <p className="marka">
          <span className="marka-isaret" aria-hidden="true">
            AEA
          </span>
          Akıllı Eğitim Asistanı
        </p>
        <h1>{ben?.ad ? `${ben.ad}, hoş geldin!` : 'Oyna, dinle, öğren.'}</h1>
        <p className="alt-baslik">Öğretmenin seni sınıfta bekliyor. Hazır olunca başla.</p>
        <button
          className="basla-dugme"
          autoFocus
          onClick={() => {
            // Ses ve konuşma ancak bir kullanıcı hareketinden sonra açılabilir (özellikle iOS).
            sesiEtkinlestir();
            setEkran({ tur: 'menu' });
            window.setTimeout(() => konus('Merhaba! Bir oyun seç.'), 250);
          }}
        >
          <Simge ad="oyna" dolu boyut={40} /> Başla
        </button>
        <nav className="alt-baglantilar">
          {ben ? (
            <button className="metin-dugme" onClick={() => void cikis()}>
              Çıkış yap
            </button>
          ) : (
            <button
              className="metin-dugme"
              onClick={() => {
                sesiEtkinlestir();
                setEkran({ tur: 'ogrenci-giris' });
              }}
            >
              <Simge ad="okul" /> Sınıfımla gir
            </button>
          )}
          {(!ben || profilAl().girdi !== 'tarama') && <TaramaDugmesi />}
          <a className="metin-dugme" href="#/panel">
            <Simge ad="ogretmen" /> Öğretmen
          </a>
        </nav>
        </div>
        <figure className="baslangic-ogretmen" aria-hidden="true">
          <img
            className="ogretmen-resmi"
            src={`${import.meta.env.BASE_URL}karakter/ogretmen-portre.webp`}
            alt=""
            width={720}
            height={900}
          />
          <figcaption className="konusma-balonu">Merhaba! Birlikte oynayalım mı?</figcaption>
        </figure>
      </div>
    );
  }

  if (ekran.tur === 'ogrenci-giris') {
    return (
      <OgrenciGiris
        geri={() => setEkran({ tur: 'baslangic' })}
        girdi={(b) => {
          localStorage.setItem('aea.ogrenciAdi', b.ad);
          void icerikYukle(b);
          setEkran({ tur: 'menu' });
          window.setTimeout(() => konus(`Merhaba ${b.ad}! Bir oyun seç.`), 250);
        }}
      />
    );
  }

  if (ekran.tur === 'emegi-gecenler') {
    return <EmegiGecenler geri={() => setEkran({ tur: 'menu' })} />;
  }

  if (ekran.tur === 'menu') {
    return (
      <div className="menu">
        <header className="menu-ust">
          <button className="yuvarlak-dugme" onClick={() => setEkran({ tur: 'baslangic' })} aria-label="Başa dön" title="Başa dön">
            <Simge ad="geri" />
          </button>
          <h1 className="menu-baslik">Bir oyun seç</h1>
          <span className="menu-bosluk" />
        </header>
        {hazirlik !== null && (
          <div
            className="hazirlik"
            role="progressbar"
            aria-label="İçerik hazırlanıyor"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(hazirlik * 100)}
          >
            <span>Hazırlanıyor… %{Math.round(hazirlik * 100)}</span>
            <div className="hazirlik-cubuk">
              <div style={{ width: `${hazirlik * 100}%` }} />
            </div>
          </div>
        )}
        {cevrimdisi && (
          <p className="uyari" role="note">
            İnternet yok: son indirilen etkinlikler gösteriliyor. Sonuçlar bağlantı gelince gönderilecek.
          </p>
        )}
        {!turkceSesVarMi() && (
          <p className="uyari" role="note">
            Bu cihazda Türkçe ses bulunamadı. Yönergeler ekranda yazılı olarak görünecek.
          </p>
        )}
        <ul className="kartlar">
          {etkinlikler.map((e) => (
            <li key={e.id}>
              <button
                className="kart"
                style={{ '--kart-zemin': SABLON_RENGI[e.sablon].zemin, '--kart-vurgu': SABLON_RENGI[e.sablon].vurgu } as React.CSSProperties}
                onClick={() => setEkran({ tur: 'etkinlik', etkinlik: zorlukUygula(e), tur_no: 0 })}
                data-kendi-okur
                onFocus={() => konus(e.baslik)}
                onMouseEnter={() => konus(e.baslik)}
              >
                <span className="kart-resim">
                  <EtkinlikResmi sablon={e.sablon} raf={e.kaplar.some((k) => k.tur === 'raf')} />
                </span>
                <span className="kart-baslik">{e.baslik}</span>
              </button>
            </li>
          ))}
        </ul>
        <nav className="alt-baglantilar">
          <button className="metin-dugme" onClick={() => setEkran({ tur: 'emegi-gecenler' })}>
            Emeği geçenler
          </button>
        </nav>
      </div>
    );
  }

  return (
    <Suspense fallback={<div className="yukleniyor" role="status">Hazırlanıyor…</div>}>
      {ekran.etkinlik.sablon === 'goster' ? (
        // Kamera etkinliği: 3D sahne yüklenmez; yapay zekâ modelleri yalnız burada iner.
        <GosterEkrani
          key={`${ekran.etkinlik.id}-${ekran.tur_no}`}
          etkinlik={ekran.etkinlik}
          tekrar={() => setEkran({ ...ekran, tur_no: ekran.tur_no + 1 })}
          menuyeDon={() => setEkran({ tur: 'menu' })}
        />
      ) : (
        <EtkinlikEkrani
          // Tekrar oyna bileşenin içinde yapılır (3D tuval ve VR oturumu korunur).
          key={`${ekran.etkinlik.id}-${ekran.tur_no}`}
          etkinlik={ekran.etkinlik}
          etkinlikler={etkinlikler.filter((e) => e.sablon !== 'goster')}
          menuyeDon={() => setEkran({ tur: 'menu' })}
        />
      )}
    </Suspense>
  );
}

/** Girişsiz cihazda tek tuş taramayı aç/kapat (öğrencinin profili varsa öğretmen panelinden ayarlanır). */
function TaramaDugmesi() {
  const [acik, setAcik] = useState(taramaAcikMi);
  return (
    <button
      className="metin-dugme"
      aria-pressed={acik}
      onClick={() => {
        yerelTaramaAyarla(!acik);
        setAcik(!acik);
      }}
    >
      <Simge ad="tarama" /> Tek tuşla oyna: {acik ? 'açık' : 'kapalı'}
    </button>
  );
}
