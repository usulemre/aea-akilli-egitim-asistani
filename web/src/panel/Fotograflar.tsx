import { useCallback, useEffect, useRef, useState, type FormEvent, type PointerEvent } from 'react';
import { api, ApiHatasi } from '../api/istemci';

/**
 * Öğretmen: açık lisanslı fotoğrafları otomatik topla → otomatik eleme → onay ızgarası → tanıma örneği.
 * Fotoğraflar öğrencilere gönderilmez; yalnız onaylananlardan cihazda gömme vektörü çıkarılır.
 */

type Durum = 'analiz_bekliyor' | 'onay_bekliyor' | 'otomatik_red' | 'onaylandi' | 'reddedildi';
type Kutu = [number, number, number, number];

interface Foto {
  id: number;
  ad_tr: string;
  kaynak: string;
  kaynak_sayfa: string | null;
  baslik: string | null;
  yazar: string | null;
  lisans: string;
  durum: Durum;
  red_nedeni: string | null;
  analiz: { alaka?: number; bulaniklik?: number; yuzler?: { skor: number }[]; owl?: { skor: number } | null; kopyasi?: number } | null;
  kutu: Kutu | null;
  kutu_kaynagi: string | null;
}
interface IsOzeti {
  id: number;
  tur: 'foto_topla' | 'foto_analiz';
  durum: 'bekliyor' | 'calisiyor' | 'bitti' | 'hata';
  sonuc: { eklenen?: number; elenen?: Record<string, number>; sayilar?: Record<string, number>; olcum?: { sure_sn?: number } } | null;
  hata: string | null;
}
interface Ozet {
  ad: string;
  sayilar: Partial<Record<Durum, number>>;
  isler: IsOzeti[];
}

const KAYNAKLAR = [
  ['openverse', 'Openverse'],
  ['commons', 'Wikimedia Commons'],
  ['openimages', 'Open Images (hazır kutulu)'],
] as const;

const SEKMELER: [Durum, string][] = [
  ['onay_bekliyor', 'Onay bekliyor'],
  ['onaylandi', 'Onaylandı'],
  ['otomatik_red', 'Otomatik elendi'],
  ['reddedildi', 'Reddedildi'],
  ['analiz_bekliyor', 'Analiz bekliyor'],
];

const RED: Record<string, string> = {
  yuz: '🙂 İnsan yüzü (gizlilik)',
  bulanik: '🌫️ Bulanık',
  alakasiz: '❓ Nesneyle ilgisiz görünüyor',
  nesne_bulunamadi: '🔍 Nesne bulunamadı',
  nesne_kucuk: '🔎 Nesne çok küçük',
  kopya: '📑 Kopya',
};

const ELENEN: Record<string, string> = {
  lisans_uygun_degil: 'lisans uygun değil',
  lisans_belirsiz: 'lisans belirsiz',
  uygunsuz: 'uygunsuz içerik',
  kisilik_hakki: 'kişilik hakkı kısıtı',
  zaten_var: 'zaten vardı',
  izinsiz_sunucu: 'izinsiz sunucu',
  kucuk: 'çok küçük',
  bozuk: 'bozuk dosya',
};

function hataMetni(e: unknown) {
  return e instanceof ApiHatasi ? e.message : String(e);
}

function LisansRozeti({ lisans }: { lisans: string }) {
  const cc0 = lisans === 'CC0-1.0' || lisans === 'PDM';
  return <span className={`p-rozet ${cc0 ? 'uygun' : 'atif'}`}>{cc0 ? `🟢 ${lisans}` : `🟡 ${lisans}`}</span>;
}

function isMetni(i: IsOzeti): string {
  if (i.tur === 'foto_topla') {
    if (i.durum === 'bekliyor') return '⏳ Toplama sırada';
    if (i.durum === 'calisiyor') return '⚙️ Fotoğraflar aranıyor ve indiriliyor…';
    if (i.durum === 'hata') return `❌ Toplama başarısız: ${i.hata ?? ''}`;
    const el = Object.entries(i.sonuc?.elenen ?? {})
      .map(([k, n]) => `${n} ${ELENEN[k] ?? k}`)
      .join(', ');
    return `✅ ${i.sonuc?.eklenen ?? 0} fotoğraf alındı${el ? ` · elenen: ${el}` : ''}`;
  }
  if (i.durum === 'bekliyor') return '⏳ Analiz için Mac işçisi bekleniyor (Mac kapalıysa sırada kalır)';
  if (i.durum === 'calisiyor') return '⚙️ Analiz ediliyor (kopya, bulanıklık, yüz, alaka, kutu)…';
  if (i.durum === 'hata') return `❌ Analiz başarısız: ${i.hata ?? ''}`;
  return `✅ Analiz bitti${i.sonuc?.olcum?.sure_sn ? ` (${i.sonuc.olcum.sure_sn} sn)` : ''}`;
}

export function Fotograflar() {
  const [ozet, setOzet] = useState<Ozet[]>([]);
  const [secili, setSecili] = useState<string | null>(null);
  const [hata, setHata] = useState<string | null>(null);
  const [ad, setAd] = useState('');
  const [kaynaklar, setKaynaklar] = useState<string[]>(['openverse', 'commons', 'openimages']);
  const [adet, setAdet] = useState(30);

  const ozetYenile = useCallback(() => {
    api<Ozet[]>('/api/fotograflar/ozet').then(setOzet, (e) => setHata(hataMetni(e)));
  }, []);
  useEffect(ozetYenile, [ozetYenile]);

  // Süren iş varken özet 3 sn'de bir yenilenir.
  const suruyor = ozet.some((o) => o.isler.some((i) => i.durum === 'bekliyor' || i.durum === 'calisiyor'));
  useEffect(() => {
    if (!suruyor) return;
    const z = window.setInterval(ozetYenile, 3000);
    return () => window.clearInterval(z);
  }, [suruyor, ozetYenile]);

  const topla = async (e: FormEvent) => {
    e.preventDefault();
    setHata(null);
    const a = ad.trim().toLocaleLowerCase('tr');
    try {
      await api('/api/fotograflar/topla', { govde: { ad: a, kaynaklar, adet } });
      setSecili(a);
      setAd('');
      ozetYenile();
    } catch (h) {
      setHata(hataMetni(h));
    }
  };

  return (
    <div className="p-iki-sutun">
      <aside>
        <section className="p-kart">
          <h2>Fotoğraf topla</h2>
          <form onSubmit={topla}>
            <div className="p-satir">
              <input placeholder="Nesne adı (ör. silgi)" value={ad} onChange={(e) => setAd(e.target.value)} maxLength={60} required />
            </div>
            <fieldset className="foto-kaynaklar">
              <legend>Kaynaklar (yalnız ticari kullanıma ve değişikliğe izinli lisanslar)</legend>
              {KAYNAKLAR.map(([k, etiket]) => (
                <label key={k}>
                  <input
                    type="checkbox"
                    checked={kaynaklar.includes(k)}
                    onChange={(e) => setKaynaklar((s) => (e.target.checked ? [...s, k] : s.filter((x) => x !== k)))}
                  />{' '}
                  {etiket}
                </label>
              ))}
            </fieldset>
            <label className="p-not">
              En çok{' '}
              <input type="number" min={3} max={90} value={adet} onChange={(e) => setAdet(+e.target.value)} style={{ width: 64 }} /> fotoğraf
            </label>
            <div className="p-satir">
              <button className="p-dugme" disabled={!kaynaklar.length || !ad.trim()}>
                Topla
              </button>
            </div>
          </form>
          <Hata mesaj={hata} />
        </section>
        <section className="p-kart">
          <h2>Nesneler</h2>
          {ozet.length === 0 && <p className="p-not">Henüz toplanmış fotoğraf yok.</p>}
          <ul className="p-liste">
            {ozet.map((o) => (
              <li key={o.ad}>
                <button className={secili === o.ad ? 'secili' : ''} onClick={() => setSecili(o.ad)}>
                  {o.ad}{' '}
                  <small>
                    ({o.sayilar.onay_bekliyor ?? 0} bekliyor · {o.sayilar.onaylandi ?? 0} onaylı)
                  </small>
                </button>
              </li>
            ))}
          </ul>
        </section>
      </aside>
      {secili ? (
        <Izgara key={secili} ad={secili} ozet={ozet.find((o) => o.ad === secili)} degisti={ozetYenile} />
      ) : (
        <section className="p-kart">
          <h2>Nasıl çalışır?</h2>
          <ol className="p-not">
            <li>Nesne adını yazın; sistem açık lisanslı fotoğrafları Openverse, Commons ve Open Images'tan bulur.</li>
            <li>Lisansı uygun olmayan, kopya, bulanık, ilgisiz ya da insan yüzü içeren fotoğraflar otomatik elenir.</li>
            <li>Kalanları siz onaylarsınız: yanlış olanı reddedin, kutuyu gerekirse düzeltin.</li>
            <li>Onaylananlardan “tanıma örneği” oluşturun: “Kameraya göster” etkinliklerinde bu nesne tanınır.</li>
          </ol>
          <p className="p-not">Fotoğraflar öğrencilere gönderilmez. Her fotoğrafın kaynağı, yazarı ve lisansı kayıt altındadır.</p>
        </section>
      )}
    </div>
  );
}

function Hata({ mesaj }: { mesaj: string | null }) {
  return mesaj ? (
    <p className="p-hata" role="alert">
      {mesaj}
    </p>
  ) : null;
}

function Izgara({ ad, ozet, degisti }: { ad: string; ozet: Ozet | undefined; degisti: () => void }) {
  const [sekme, setSekme] = useState<Durum>('onay_bekliyor');
  const [fotolar, setFotolar] = useState<Foto[]>([]);
  const [hata, setHata] = useState<string | null>(null);
  const [durum, setDurum] = useState<string | null>(null);

  const yenile = useCallback(() => {
    api<Foto[]>(`/api/fotograflar?ad=${encodeURIComponent(ad)}&durum=${sekme}`).then(setFotolar, (e) => setHata(hataMetni(e)));
  }, [ad, sekme]);
  useEffect(yenile, [yenile]);
  // Analiz bitince ızgara da yenilensin.
  const isImza = ozet?.isler.map((i) => `${i.id}:${i.durum}`).join(',');
  useEffect(yenile, [isImza, yenile]);

  const karar = async (f: Foto, d: Durum, kutu?: Kutu) => {
    setHata(null);
    try {
      await api(`/api/fotograflar/${f.id}/karar`, { govde: { durum: d, ...(kutu ? { kutu } : {}) } });
      setFotolar((s) => (d === sekme ? s.map((x) => (x.id === f.id ? { ...x, kutu: kutu ?? x.kutu } : x)) : s.filter((x) => x.id !== f.id)));
      degisti();
    } catch (h) {
      setHata(hataMetni(h));
    }
  };

  const topluOnay = async () => {
    try {
      await api('/api/fotograflar/toplu-karar', { govde: { idler: fotolar.map((f) => f.id), durum: 'onaylandi' } });
      yenile();
      degisti();
    } catch (h) {
      setHata(hataMetni(h));
    }
  };

  // Onaylananlardan K2 tanıma örneği: fotoğraf bu tarayıcıda kutuya kırpılır, yalnız gömme vektörü gönderilir.
  const tanimaOrnegi = async () => {
    setHata(null);
    try {
      const k2 = await import('../yz/k2');
      setDurum('Tanıma modeli hazırlanıyor…');
      await k2.k2Hazirla();
      const onayli = await api<Foto[]>(`/api/fotograflar?ad=${encodeURIComponent(ad)}&durum=onaylandi`);
      const mevcut = (await api<{ ad: string; model: string; sayi: number }[]>('/api/tanima')).find((t) => t.ad === ad && t.model === k2.K2_MODEL)?.sayi ?? 0;
      const secilen = onayli.slice(0, Math.max(0, Math.min(30, 40 - mevcut)));
      if (!secilen.length) {
        setDurum(mevcut >= 40 ? 'Bu nesne için örnek sınırı (40) dolu.' : 'Önce fotoğraf onaylayın.');
        return;
      }
      const gommeler: number[][] = [];
      for (const [i, f] of secilen.entries()) {
        setDurum(`Örnek çıkarılıyor ${i + 1}/${secilen.length}…`);
        const g = await createImageBitmap(await (await fetch(`/api/fotograflar/${f.id}/dosya`)).blob());
        const k = f.kutu;
        // Kutu etrafında %10 pay: nesne kenarları kesilmesin.
        const bolge = k
          ? (() => {
              const pay = 0.1;
              const x = Math.max(0, (k[0] - k[2] * pay) * g.width), y = Math.max(0, (k[1] - k[3] * pay) * g.height);
              const gg = Math.min(g.width - x, k[2] * (1 + 2 * pay) * g.width), hh = Math.min(g.height - y, k[3] * (1 + 2 * pay) * g.height);
              return { x, y, g: gg, h: hh };
            })()
          : undefined;
        gommeler.push(Array.from(await k2.gomme(g, bolge), (v) => +v.toFixed(5)));
        g.close();
      }
      const r = await api<{ sayi: number }>('/api/tanima', { govde: { ad, model: k2.K2_MODEL, gommeler } });
      setDurum(`“${ad}” için ${r.sayi} tanıma örneği var. Öğrenci cihazları bir sonraki açılışta alır.`);
    } catch (h) {
      setDurum(null);
      setHata(hataMetni(h));
    }
  };

  return (
    <section className="p-kart p-genis">
      <h2>{ad}</h2>
      {ozet?.isler.map((i) => (
        <p key={i.id} className="p-not" role="status">
          {isMetni(i)}
        </p>
      ))}
      <div className="panel-sekmeler alt-sekmeler" role="tablist">
        {SEKMELER.map(([d, etiket]) => (
          <button key={d} role="tab" aria-selected={sekme === d} className={sekme === d ? 'secili' : ''} onClick={() => setSekme(d)}>
            {etiket} ({ozet?.sayilar[d] ?? 0})
          </button>
        ))}
      </div>
      <div className="p-satir">
        {sekme === 'onay_bekliyor' && fotolar.length > 0 && (
          <button className="p-dugme ikincil" onClick={() => void topluOnay()}>
            Görünen {fotolar.length} fotoğrafın tümünü onayla
          </button>
        )}
        {sekme === 'onaylandi' && fotolar.length > 0 && (
          <button className="p-dugme" onClick={() => void tanimaOrnegi()}>
            Onaylananlardan tanıma örneği oluştur
          </button>
        )}
      </div>
      {durum && (
        <p className="p-not" role="status">
          {durum}
        </p>
      )}
      <Hata mesaj={hata} />
      {fotolar.length === 0 && <p className="p-not">Bu bölümde fotoğraf yok.</p>}
      <div className="foto-izgara">
        {fotolar.map((f) => (
          <FotoKarti key={f.id} f={f} karar={karar} />
        ))}
      </div>
    </section>
  );
}

function FotoKarti({ f, karar }: { f: Foto; karar: (f: Foto, d: Durum, kutu?: Kutu) => Promise<void> }) {
  const [duzenle, setDuzenle] = useState(false);
  const [yeniKutu, setYeniKutu] = useState<Kutu | null>(null);
  const alan = useRef<HTMLDivElement>(null);
  const bas = useRef<[number, number] | null>(null);
  const kutu = yeniKutu ?? f.kutu;
  const yuzUyarisi = (f.analiz?.yuzler ?? []).some((y) => y.skor >= 0.6);

  const konum = (e: PointerEvent): [number, number] => {
    const r = alan.current!.getBoundingClientRect();
    return [Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), Math.min(1, Math.max(0, (e.clientY - r.top) / r.height))];
  };
  const ciz = (e: PointerEvent) => {
    if (!bas.current) return;
    const [x0, y0] = bas.current;
    const [x1, y1] = konum(e);
    setYeniKutu([Math.min(x0, x1), Math.min(y0, y1), Math.abs(x1 - x0), Math.abs(y1 - y0)]);
  };

  return (
    <figure className={`foto-kart ${yuzUyarisi ? 'yuz-uyari' : ''}`}>
      <div
        ref={alan}
        className={`foto-alan ${duzenle ? 'duzenle' : ''}`}
        onPointerDown={(e) => {
          if (!duzenle) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          bas.current = konum(e);
        }}
        onPointerMove={ciz}
        onPointerUp={(e) => {
          ciz(e);
          bas.current = null;
        }}
      >
        <img src={`/api/fotograflar/${f.id}/dosya`} alt={f.baslik ?? f.ad_tr} loading="lazy" draggable={false} />
        {kutu && (
          <div
            className="foto-kutu"
            style={{ left: `${kutu[0] * 100}%`, top: `${kutu[1] * 100}%`, width: `${kutu[2] * 100}%`, height: `${kutu[3] * 100}%` }}
            title={`Kutu: ${f.kutu_kaynagi ?? 'yeni'}`}
          />
        )}
      </div>
      <figcaption>
        <div className="p-satir foto-ust">
          <LisansRozeti lisans={f.lisans} />
          {f.kaynak_sayfa && (
            <a href={f.kaynak_sayfa} target="_blank" rel="noopener noreferrer">
              {f.kaynak} ↗
            </a>
          )}
        </div>
        <small className="foto-yazar">{f.yazar ?? 'yazar bilinmiyor'}</small>
        {f.red_nedeni && <strong className="foto-red">{RED[f.red_nedeni] ?? f.red_nedeni}</strong>}
        {yuzUyarisi && f.red_nedeni !== 'yuz' && <strong className="foto-red">⚠️ Olası yüz: dikkatle bakın</strong>}
        {f.analiz?.alaka !== undefined && (
          <small className="p-not">
            Alaka %{Math.round(f.analiz.alaka * 100)}
            {f.analiz.owl ? ` · kutu %${Math.round(f.analiz.owl.skor * 100)}` : f.kutu_kaynagi ? ` · kutu: ${f.kutu_kaynagi}` : ''}
          </small>
        )}
        {duzenle ? (
          <div className="p-satir">
            <small>Nesnenin çevresine sürükleyerek kutu çizin.</small>
            <button
              className="p-dugme kucuk"
              disabled={!yeniKutu || yeniKutu[2] < 0.02 || yeniKutu[3] < 0.02}
              onClick={() => void karar(f, 'onaylandi', yeniKutu!).then(() => setDuzenle(false))}
            >
              Kaydet ve onayla
            </button>
            <button
              className="p-dugme kucuk ikincil"
              onClick={() => {
                setDuzenle(false);
                setYeniKutu(null);
              }}
            >
              Vazgeç
            </button>
          </div>
        ) : (
          <div className="p-satir">
            {f.durum !== 'onaylandi' && (
              <button className="p-dugme kucuk" onClick={() => void karar(f, 'onaylandi')} aria-label={`Fotoğraf ${f.id} onayla`}>
                ✓ Onayla
              </button>
            )}
            {f.durum !== 'reddedildi' && (
              <button className="p-dugme kucuk tehlike" onClick={() => void karar(f, 'reddedildi')} aria-label={`Fotoğraf ${f.id} reddet`}>
                ✗ Reddet
              </button>
            )}
            {f.durum !== 'analiz_bekliyor' && (
              <button className="p-dugme kucuk ikincil" onClick={() => setDuzenle(true)}>
                ✎ Kutu
              </button>
            )}
          </div>
        )}
      </figcaption>
    </figure>
  );
}
