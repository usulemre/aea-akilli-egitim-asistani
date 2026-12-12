import { Fragment, lazy, Suspense, useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { api, ApiHatasi, beniAl, cikisYap, type Ben } from '../api/istemci';
import { RENK_ADI, RENKLER } from '../etkinlik/sema';
import './panel.css';
import { Hata, useIstek } from './ortak';
import { Sesler } from './Sesler';
import { Olusturucu } from './Olusturucu';
import { OgrenciAyarlari } from './OgrenciAyarlari';
import type { Profil } from '../arayuz/profil';

// Tanıma sekmesi yapay zekâ kütüphanelerini getirir: yalnız açılınca yüklenir.
const Fotograflar = lazy(() => import('./Fotograflar').then((m) => ({ default: m.Fotograflar })));
const Tanima = lazy(() => import('./Tanima').then((m) => ({ default: m.Tanima })));
const Ogret = lazy(() => import('./Ogret').then((m) => ({ default: m.Ogret })));
const Modeller = lazy(() => import('./Modeller').then((m) => ({ default: m.Modeller })));

/**
 * Öğretmen ve yönetici paneli (yetişkin arayüzü; çocuk ekranlarından ayrı parça olarak yüklenir).
 * Sınıf/öğrenci yönetimi, ilerleme, nesne arama ve ekleme, onay kuyruğu, etkinlik yayını.
 */

type Sekme = 'siniflar' | 'nesneler' | 'ogret' | 'fotograflar' | 'tanima' | 'onay' | 'modeller' | 'etkinlikler' | 'sesler';

export function Panel() {
  const [ben, setBen] = useState<Ben | null | undefined>(undefined);
  const [sekme, setSekme] = useState<Sekme>('siniflar');
  const [fotoNesne, setFotoNesne] = useState<string | undefined>(undefined);

  useEffect(() => {
    void beniAl().then((b) => setBen(b && b !== 'ulasilamadi' && b.tur !== 'ogrenci' ? b : null));
  }, []);

  if (ben === undefined) return <div className="yukleniyor">Yükleniyor…</div>;
  if (ben === null) return <GirisFormu girdi={setBen} />;

  return (
    <div className="panel">
      <header className="panel-ust">
        <h1 className="panel-baslik">AEA Öğretmen Paneli</h1>
        <nav className="panel-sekmeler" role="tablist">
          <SekmeDugme ad="siniflar" sekme={sekme} sec={setSekme}>Sınıflar</SekmeDugme>
          <SekmeDugme ad="nesneler" sekme={sekme} sec={setSekme}>Nesneler</SekmeDugme>
          <SekmeDugme ad="ogret" sekme={sekme} sec={setSekme}>Nesne öğret</SekmeDugme>
          <SekmeDugme ad="fotograflar" sekme={sekme} sec={setSekme}>Fotoğraflar</SekmeDugme>
          <SekmeDugme ad="tanima" sekme={sekme} sec={setSekme}>Tanıma</SekmeDugme>
          {ben.tur === 'yonetici' && <SekmeDugme ad="onay" sekme={sekme} sec={setSekme}>Onay kuyruğu</SekmeDugme>}
          {ben.tur === 'yonetici' && <SekmeDugme ad="modeller" sekme={sekme} sec={setSekme}>Modeller</SekmeDugme>}
          <SekmeDugme ad="etkinlikler" sekme={sekme} sec={setSekme}>Etkinlikler</SekmeDugme>
          <SekmeDugme ad="sesler" sekme={sekme} sec={setSekme}>Sesler</SekmeDugme>
        </nav>
        <span className="panel-kim">
          {ben.ad} ({ben.tur === 'yonetici' ? 'yönetici' : 'öğretmen'})
        </span>
        <button
          className="p-dugme ikincil"
          onClick={async () => {
            await cikisYap().catch(() => undefined);
            setBen(null);
          }}
        >
          Çıkış
        </button>
        <a className="p-dugme ikincil" href="#/">
          Çocuk ekranı
        </a>
      </header>
      <main className="panel-govde">
        {sekme === 'siniflar' && <Siniflar />}
        {sekme === 'nesneler' && <Nesneler />}
        {sekme === 'fotograflar' && (
          <Suspense fallback={<p>Yükleniyor…</p>}>
            <Fotograflar baslangic={fotoNesne} />
          </Suspense>
        )}
        {sekme === 'tanima' && (
          <Suspense fallback={<p>Yükleniyor…</p>}>
            <Tanima />
          </Suspense>
        )}
        {sekme === 'ogret' && (
          <Suspense fallback={<p>Yükleniyor…</p>}>
            <Ogret
              fotograflaraGit={(n) => {
                setFotoNesne(n);
                setSekme('fotograflar');
              }}
            />
          </Suspense>
        )}
        {sekme === 'onay' && <OnayKuyrugu />}
        {sekme === 'modeller' && (
          <Suspense fallback={<p>Yükleniyor…</p>}>
            <Modeller />
          </Suspense>
        )}
        {sekme === 'etkinlikler' && <Etkinlikler />}
        {sekme === 'sesler' && <Sesler />}
      </main>
    </div>
  );
}

function SekmeDugme({ ad, sekme, sec, children }: { ad: Sekme; sekme: Sekme; sec: (s: Sekme) => void; children: ReactNode }) {
  return (
    <button role="tab" aria-selected={sekme === ad} className={sekme === ad ? 'secili' : ''} onClick={() => sec(ad)}>
      {children}
    </button>
  );
}

// ---------------------------------------------------------------------------

function GirisFormu({ girdi }: { girdi: (b: Ben) => void }) {
  const [eposta, setEposta] = useState('');
  const [parola, setParola] = useState('');
  const [hata, setHata] = useState<string | null>(null);
  const gonder = async (e: FormEvent) => {
    e.preventDefault();
    setHata(null);
    try {
      girdi(await api<Ben>('/api/hesap/giris', { govde: { eposta, parola } }));
    } catch (h) {
      setHata(h instanceof ApiHatasi ? h.message : 'Bir sorun oldu');
    }
  };
  return (
    <div className="panel panel-giris">
      <form onSubmit={gonder} className="p-kart">
        <h1>Öğretmen girişi</h1>
        <label>
          E-posta
          <input type="email" value={eposta} onChange={(e) => setEposta(e.target.value)} autoComplete="username" required />
        </label>
        <label>
          Parola
          <input type="password" value={parola} onChange={(e) => setParola(e.target.value)} autoComplete="current-password" required />
        </label>
        <Hata mesaj={hata} />
        <button className="p-dugme">Giriş</button>
        <a href="#/">← Çocuk ekranına dön</a>
      </form>
    </div>
  );
}

// ---------------------------------------------------------------------------

interface Sinif {
  id: number;
  ad: string;
  kod: string;
  ogrenci_sayisi: number;
}
interface Ogrenci {
  id: number;
  takma_ad: string;
  simge: string;
  tercihler: Profil;
}
interface IlerlemeSatiri {
  ogrenci_id: number;
  takma_ad: string;
  simge: string;
  etkinlik_id: string;
  deneme: number;
  tamamlanan: number;
  ort_sure_sn: number | null;
  ort_yanlis: number;
  ort_ipucu: number;
  son: string;
}

function Siniflar() {
  const { veri: siniflar, hata, yenile } = useIstek<Sinif[]>('/api/siniflar');
  const [secili, setSecili] = useState<number | null>(null);
  const [yeniAd, setYeniAd] = useState('');
  const [islemHata, setIslemHata] = useState<string | null>(null);

  useEffect(() => {
    if (secili === null && siniflar?.length) setSecili(siniflar[0].id);
  }, [siniflar, secili]);

  const olustur = async (e: FormEvent) => {
    e.preventDefault();
    try {
      const s = await api<Sinif>('/api/siniflar', { govde: { ad: yeniAd } });
      setYeniAd('');
      setSecili(s.id);
      yenile();
    } catch (h) {
      setIslemHata(h instanceof ApiHatasi ? h.message : String(h));
    }
  };

  const sinif = siniflar?.find((s) => s.id === secili);
  return (
    <div className="p-iki-sutun">
      <aside className="p-kart">
        <h2>Sınıflarım</h2>
        <Hata mesaj={hata ?? islemHata} />
        <ul className="p-liste">
          {siniflar?.map((s) => (
            <li key={s.id}>
              <button className={s.id === secili ? 'secili' : ''} onClick={() => setSecili(s.id)}>
                {s.ad} <small>({s.ogrenci_sayisi} öğrenci)</small>
              </button>
            </li>
          ))}
        </ul>
        <form onSubmit={olustur} className="p-satir">
          <input placeholder="Yeni sınıf adı" value={yeniAd} onChange={(e) => setYeniAd(e.target.value)} required maxLength={60} />
          <button className="p-dugme">Ekle</button>
        </form>
      </aside>
      {sinif && <SinifAyrinti key={sinif.id} sinif={sinif} degisti={yenile} />}
    </div>
  );
}

function SinifAyrinti({ sinif, degisti }: { sinif: Sinif; degisti: () => void }) {
  const ogr = useIstek<Ogrenci[]>(`/api/siniflar/${sinif.id}/ogrenciler`);
  const il = useIstek<IlerlemeSatiri[]>(`/api/siniflar/${sinif.id}/ilerleme`);
  const [takma, setTakma] = useState('');
  const [kart, setKart] = useState<{ takma_ad: string; simge: string; resimler: string[] } | null>(null);
  const [silinecek, setSilinecek] = useState<number | null>(null);
  const [ayar, setAyar] = useState<number | null>(null);
  const [hata, setHata] = useState<string | null>(null);

  const islem = async (f: () => Promise<void>) => {
    setHata(null);
    try {
      await f();
    } catch (h) {
      setHata(h instanceof ApiHatasi ? h.message : String(h));
    }
  };

  const ekle = (e: FormEvent) => {
    e.preventDefault();
    void islem(async () => {
      const o = await api<Ogrenci & { resimler: string[] }>(`/api/siniflar/${sinif.id}/ogrenciler`, { govde: { takma_ad: takma } });
      setKart(o);
      setTakma('');
      ogr.yenile();
      degisti();
    });
  };

  return (
    <section className="p-kart p-genis">
      <h2>
        {sinif.ad} <span className="p-kod" title="Öğrenciler bu kodla girer">Sınıf kodu: {sinif.kod}</span>
      </h2>
      <Hata mesaj={hata ?? ogr.hata} />

      {kart && (
        <div className="p-sifre-karti" role="dialog" aria-label="Öğrenci şifre kartı">
          <p>
            <strong>
              {kart.simge} {kart.takma_ad}
            </strong>{' '}
            için resimli şifre (sırayla):
          </p>
          <p className="p-sifre">{kart.resimler.join('  →  ')}</p>
          <p className="p-not">Bu şifre yalnız şimdi gösteriliyor. Öğrencinin kartına yazın ya da yazdırın.</p>
          <div className="p-satir">
            <button className="p-dugme" onClick={() => window.print()}>Yazdır</button>
            <button className="p-dugme ikincil" onClick={() => setKart(null)}>Kapat</button>
          </div>
        </div>
      )}

      <h3>Öğrenciler</h3>
      <p className="p-not">Yalnız takma ad kullanın. Gerçek ad, tanı veya sağlık bilgisi girmeyin.</p>
      <table className="p-tablo">
        <tbody>
          {ogr.veri?.map((o) => (
            <Fragment key={o.id}>
              <tr>
                <td>{o.simge}</td>
                <td>
                  {o.takma_ad}
                  <br />
                  <small className="p-not">{profilOzeti(o.tercihler)}</small>
                </td>
                <td className="p-sag">
                  <button className="p-dugme ikincil" aria-expanded={ayar === o.id} onClick={() => setAyar(ayar === o.id ? null : o.id)}>
                    Ayarlar
                  </button>
                <button
                  className="p-dugme ikincil"
                  onClick={() =>
                    void islem(async () => {
                      const r = await api<{ resimler: string[] }>(`/api/siniflar/${sinif.id}/ogrenciler/${o.id}/yeni-sifre`, { govde: {} });
                      setKart({ ...o, resimler: r.resimler });
                    })
                  }
                >
                  Yeni şifre
                </button>
                {silinecek === o.id ? (
                  <>
                    <span className="p-uyari">Tüm kayıtları silinecek, geri alınamaz.</span>
                    <button
                      className="p-dugme tehlike"
                      onClick={() =>
                        void islem(async () => {
                          await api(`/api/siniflar/${sinif.id}/ogrenciler/${o.id}`, { method: 'DELETE' });
                          setSilinecek(null);
                          ogr.yenile();
                          il.yenile();
                          degisti();
                        })
                      }
                    >
                      Evet, sil
                    </button>
                    <button className="p-dugme ikincil" onClick={() => setSilinecek(null)}>Vazgeç</button>
                  </>
                ) : (
                  <button className="p-dugme ikincil" onClick={() => setSilinecek(o.id)}>Sil</button>
                )}
              </td>
              </tr>
              {ayar === o.id && (
                <tr>
                  <td colSpan={3}>
                    <OgrenciAyarlari
                      yol={`/api/siniflar/${sinif.id}/ogrenciler/${o.id}/tercihler`}
                      baslangic={o.tercihler}
                      kapat={(k) => {
                        setAyar(null);
                        if (k) ogr.yenile();
                      }}
                    />
                  </td>
                </tr>
              )}
            </Fragment>
          ))}
        </tbody>
      </table>
      <form onSubmit={ekle} className="p-satir">
        <input placeholder="Takma ad (ör. Ali K.)" value={takma} onChange={(e) => setTakma(e.target.value)} required maxLength={40} />
        <button className="p-dugme">Öğrenci ekle</button>
      </form>

      <h3>
        İlerleme <button className="p-dugme ikincil kucuk" onClick={il.yenile}>Yenile</button>
      </h3>
      {il.veri && il.veri.length === 0 && <p className="p-not">Henüz kayıtlı deneme yok.</p>}
      {il.veri && il.veri.length > 0 && (
        <table className="p-tablo">
          <thead>
            <tr>
              <th>Öğrenci</th>
              <th>Etkinlik</th>
              <th>Tamamlanan / deneme</th>
              <th>Ort. süre</th>
              <th>Ort. yanlış</th>
              <th>Ort. ipucu</th>
              <th>Son</th>
            </tr>
          </thead>
          <tbody>
            {il.veri.map((s) => (
              <tr key={`${s.ogrenci_id}-${s.etkinlik_id}`}>
                <td>
                  {s.simge} {s.takma_ad}
                </td>
                <td>{s.etkinlik_id}</td>
                <td>
                  {s.tamamlanan} / {s.deneme}
                </td>
                <td>{s.ort_sure_sn !== null ? `${s.ort_sure_sn} sn` : '—'}</td>
                <td>{s.ort_yanlis}</td>
                <td>{s.ort_ipucu}</td>
                <td>{new Date(s.son).toLocaleString('tr-TR', { dateStyle: 'short', timeStyle: 'short' })}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}

// ---------------------------------------------------------------------------

interface DisSonuc {
  kaynak: string;
  kaynak_id: string;
  ad: string;
  onizleme: string | null;
  sayfa: string;
  lisans: string;
  yazar: string | null;
  ucgen: number | null;
  katalogda: boolean;
}
interface KatalogKaydi {
  id: number;
  ad_tr: string;
  kategori: string;
  durum: string;
  onizleme_yolu: string | null;
  boyut_bayt: number | null;
  ucgen_sayisi: number | null;
  lisans: string | null;
  yazar: string | null;
  kaynak_url: string | null;
  glb_url: string | null;
  lisans_kaniti: Record<string, unknown> | null;
  ozellikler: { renk?: string } | null;
}
interface Is {
  id: number;
  durum: 'bekliyor' | 'calisiyor' | 'bitti' | 'hata';
  hata: string | null;
}

function LisansRozeti({ lisans }: { lisans: string | null }) {
  const l = (lisans ?? '').toUpperCase();
  const [sinif, metin] = !l
    ? ['belirsiz', '⚪ Belirsiz']
    : /NC|ND/.test(l)
      ? ['uygun-degil', '🔴 Uygun değil']
      : l.startsWith('CC0') || l === 'PDM'
        ? ['uygun', '🟢 CC0']
        : ['atif', `🟡 ${lisans} (atıf)`];
  return <span className={`p-rozet ${sinif}`}>{metin}</span>;
}

const kb = (b: number | null) => (b ? `${Math.round(b / 1024)} KB` : '—');

function Nesneler() {
  const [q, setQ] = useState('');
  const [sonuc, setSonuc] = useState<{ katalog: KatalogKaydi[]; dis: DisSonuc[]; uyarilar: string[]; atif: string[] } | null>(null);
  const [hata, setHata] = useState<string | null>(null);
  const [isler, setIsler] = useState<Record<string, Is>>({});
  const katalog = useIstek<KatalogKaydi[]>('/api/katalog/nesneler?durum=onayli');

  const ara = async (e?: FormEvent) => {
    e?.preventDefault();
    setHata(null);
    try {
      setSonuc(await api(`/api/katalog/ara?q=${encodeURIComponent(q)}`));
    } catch (h) {
      setHata(h instanceof ApiHatasi ? h.message : String(h));
    }
  };

  const ekle = async (d: DisSonuc) => {
    setHata(null);
    try {
      const { is_id } = await api<{ is_id: number }>('/api/katalog/ice-aktar', {
        govde: { kaynak: d.kaynak, kaynak_id: d.kaynak_id, ad_tr: q.trim().toLocaleLowerCase('tr'), kategori: 'genel' },
      });
      setIsler((s) => ({ ...s, [d.kaynak_id]: { id: is_id, durum: 'bekliyor', hata: null } }));
      // İş bitene kadar 2 sn'de bir durum sor.
      const sor = async () => {
        const i = await api<Is>(`/api/isler/${is_id}`);
        setIsler((s) => ({ ...s, [d.kaynak_id]: i }));
        if (i.durum === 'bekliyor' || i.durum === 'calisiyor') window.setTimeout(() => void sor(), 2000);
      };
      window.setTimeout(() => void sor(), 1500);
    } catch (h) {
      setHata(h instanceof ApiHatasi ? h.message : String(h));
    }
  };

  const IS_METNI: Record<Is['durum'], string> = {
    bekliyor: '⏳ Sırada… (işçi çalışmıyorsa bekler)',
    calisiyor: '⚙️ İndiriliyor ve küçültülüyor…',
    bitti: '✅ Eklendi, yönetici onayı bekliyor',
    hata: '❌ Eklenemedi',
  };

  return (
    <div>
      <section className="p-kart">
        <h2>Nesne ara</h2>
        <form onSubmit={ara} className="p-satir">
          <input placeholder="ör. elma, top, kalem" value={q} onChange={(e) => setQ(e.target.value)} required maxLength={60} />
          <button className="p-dugme">Ara</button>
        </form>
        <Hata mesaj={hata} />
        {sonuc && (
          <>
            {sonuc.uyarilar.map((u) => (
              <p key={u} className="p-uyari">{u}</p>
            ))}
            {sonuc.katalog.length > 0 && (
              <>
                <h3>AEA kataloğunda</h3>
                <div className="p-izgara">
                  {sonuc.katalog.map((k) => (
                    <KatalogKarti key={k.id} k={k} />
                  ))}
                </div>
              </>
            )}
            <h3>Ücretsiz kaynaklarda</h3>
            {sonuc.dis.length === 0 && <p className="p-not">Sonuç yok. Başka bir kelime deneyin (ör. İngilizcesi).</p>}
            <div className="p-izgara">
              {sonuc.dis.map((d) => {
                const i = isler[d.kaynak_id];
                return (
                  <article key={d.kaynak_id} className="p-sonuc">
                    {d.onizleme ? <img src={d.onizleme} alt="" loading="lazy" referrerPolicy="no-referrer" /> : <div className="p-onizleme-yok" aria-hidden="true">🧊</div>}
                    <strong>{d.ad}</strong>
                    <LisansRozeti lisans={d.lisans} />
                    <small>
                      {[d.ucgen ? `${d.ucgen.toLocaleString('tr-TR')} üçgen` : '', d.yazar ?? ''].filter(Boolean).join(' · ')}
                    </small>
                    <a href={d.sayfa} target="_blank" rel="noreferrer noopener">Kaynakta gör</a>
                    {d.katalogda ? (
                      <span className="p-not">Zaten katalogda</span>
                    ) : i ? (
                      <span className="p-not" role="status">
                        {IS_METNI[i.durum]} {i.hata && <small>({i.hata})</small>}
                      </span>
                    ) : (
                      <button className="p-dugme" onClick={() => void ekle(d)}>
                        “{q}” olarak ekle
                      </button>
                    )}
                  </article>
                );
              })}
            </div>
            <p className="p-not">Kaynaklar (CC0): {sonuc.atif.join(' · ')}. İndirilmiş paketler (Kenney, Quaternius) önce gelir.</p>
          </>
        )}
      </section>
      <section className="p-kart">
        <h2>Onaylı nesneler</h2>
        <Hata mesaj={katalog.hata} />
        {katalog.veri?.length === 0 && <p className="p-not">Henüz onaylı nesne yok.</p>}
        <div className="p-izgara">
          {katalog.veri?.map((k) => (
            <KatalogKarti key={k.id} k={k} />
          ))}
        </div>
      </section>
    </div>
  );
}

function KatalogKarti({ k, children }: { k: KatalogKaydi; children?: ReactNode }) {
  return (
    <article className="p-sonuc">
      {k.onizleme_yolu && <img src={k.onizleme_yolu} alt="" loading="lazy" referrerPolicy="no-referrer" />}
      <strong>
        {k.ad_tr} {k.ozellikler?.renk && <small>({RENK_ADI[k.ozellikler.renk as keyof typeof RENK_ADI] ?? k.ozellikler.renk})</small>}
      </strong>
      <LisansRozeti lisans={k.lisans} />
      <small>
        {kb(k.boyut_bayt)} · {k.ucgen_sayisi?.toLocaleString('tr-TR') ?? '—'} üçgen · {k.durum}
      </small>
      {k.kaynak_url && (
        <a href={k.kaynak_url} target="_blank" rel="noreferrer noopener">
          Kaynak ({k.yazar ?? 'bilinmiyor'})
        </a>
      )}
      {children}
    </article>
  );
}

// ---------------------------------------------------------------------------

function OnayKuyrugu() {
  const { veri, hata, yenile } = useIstek<KatalogKaydi[]>('/api/katalog/nesneler?durum=onay_bekliyor');
  const [renk, setRenk] = useState<Record<number, string>>({});
  const [islemHata, setIslemHata] = useState<string | null>(null);

  const karar = async (k: KatalogKaydi, karar: 'onayli' | 'reddedildi') => {
    setIslemHata(null);
    try {
      await api(`/api/katalog/nesneler/${k.id}/karar`, {
        govde: { karar, ...(renk[k.id] ? { ozellikler: { renk: renk[k.id] } } : {}) },
      });
      yenile();
    } catch (h) {
      setIslemHata(h instanceof ApiHatasi ? h.message : String(h));
    }
  };

  return (
    <section className="p-kart">
      <h2>
        Onay bekleyen nesneler <button className="p-dugme ikincil kucuk" onClick={yenile}>Yenile</button>
      </h2>
      <p className="p-not">
        Onaydan önce kontrol edin: lisans kaynağı açık mı, nesne doğru mu, çocuk için uygun mu? Renk seçerseniz model yalnız o
        renkteki nesnelerin yerine kullanılır.
      </p>
      <Hata mesaj={hata ?? islemHata} />
      {veri?.length === 0 && <p className="p-not">Bekleyen yok.</p>}
      <div className="p-izgara">
        {veri?.map((k) => (
          <KatalogKarti key={k.id} k={k}>
            {k.lisans_kaniti && (
              <details>
                <summary>Lisans kanıtı</summary>
                <pre>{JSON.stringify(k.lisans_kaniti, null, 1)}</pre>
              </details>
            )}
            {k.glb_url && (
              <a href={k.glb_url} download>
                GLB dosyası
              </a>
            )}
            <label>
              Renk{' '}
              <select value={renk[k.id] ?? ''} onChange={(e) => setRenk((r) => ({ ...r, [k.id]: e.target.value }))}>
                <option value="">— (her renk)</option>
                {RENKLER.map((r) => (
                  <option key={r} value={r}>
                    {RENK_ADI[r]}
                  </option>
                ))}
              </select>
            </label>
            <div className="p-satir">
              <button className="p-dugme" onClick={() => void karar(k, 'onayli')}>Onayla</button>
              <button className="p-dugme tehlike" onClick={() => void karar(k, 'reddedildi')}>Reddet</button>
            </div>
          </KatalogKarti>
        ))}
      </div>
    </section>
  );
}

// ---------------------------------------------------------------------------

interface EtkinlikKaydi {
  id: string;
  durum: 'taslak' | 'yayinda' | 'arsiv';
  veri: { baslik: string; simge: string; sablon: string; yonerge: string };
}

function Etkinlikler() {
  const { veri, hata, yenile } = useIstek<EtkinlikKaydi[]>('/api/etkinlikler');
  const [islemHata, setIslemHata] = useState<string | null>(null);
  const [yeni, setYeni] = useState(false);
  const durumDegis = async (id: string, durum: EtkinlikKaydi['durum']) => {
    setIslemHata(null);
    try {
      await api(`/api/etkinlikler/${id}/durum`, { govde: { durum } });
      yenile();
    } catch (h) {
      setIslemHata(h instanceof ApiHatasi ? h.message : String(h));
    }
  };
  if (yeni) {
    return (
      <Olusturucu
        kapat={(k) => {
          setYeni(false);
          if (k) yenile();
        }}
      />
    );
  }
  return (
    <section className="p-kart">
      <h2>Etkinlikler</h2>
      <p className="p-not">Yayındaki etkinlikler, giriş yapan öğrencilerin cihazlarına otomatik gelir.</p>
      <button className="p-dugme" onClick={() => setYeni(true)}>
        + Yeni etkinlik
      </button>
      <Hata mesaj={hata ?? islemHata} />
      <table className="p-tablo">
        <thead>
          <tr>
            <th></th>
            <th>Başlık</th>
            <th>Şablon</th>
            <th>Yönerge</th>
            <th>Durum</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          {veri?.map((e) => (
            <tr key={e.id}>
              <td>{e.veri.simge}</td>
              <td>{e.veri.baslik}</td>
              <td>{e.veri.sablon}</td>
              <td>{e.veri.yonerge}</td>
              <td>{e.durum === 'yayinda' ? '🟢 Yayında' : e.durum === 'taslak' ? '📝 Taslak' : '📦 Arşiv'}</td>
              <td className="p-sag">
                {e.durum === 'yayinda' ? (
                  <button className="p-dugme ikincil" onClick={() => void durumDegis(e.id, 'taslak')}>Yayından kaldır</button>
                ) : (
                  <button className="p-dugme" onClick={() => void durumDegis(e.id, 'yayinda')}>Yayınla</button>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

function profilOzeti(p: Profil): string {
  const girdi = { standart: 'fare/dokunma/klavye', tarama: `tek tuş (${(p.tarama_ms / 1000).toFixed(1)} sn)`, el: 'kamerayla el' }[p.girdi];
  const destek = { destekli: 'destekli', standart: 'standart destek', bagimsiz: 'bağımsız' }[p.zorluk];
  return `${girdi} · ${destek}`;
}
