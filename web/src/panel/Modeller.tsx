import { useCallback, useEffect, useState } from 'react';
import { api, ApiHatasi } from '../api/istemci';
import { anahtarUret, imzala, imzaDestekleniyor, yerelAnahtar } from '../yz/imza';

/**
 * Yönetici: model sürümleri. Aday sürümün metriklerine bakılır; uygunsa bu tarayıcıdaki anahtarla imzalanıp yayınlanır.
 * Geri alma: eski bir sürümü yeniden imzalayıp yayınlamak (tek tık). İmzasız/onaysız sürüm yayına çıkamaz.
 */

export type Renk = 'yesil' | 'sari' | 'kirmizi';

export interface SinifMetrigi {
  egitim: number;
  test: number;
  dogru: number;
  duyarlilik: number | null;
  kesinlik: number | null;
  durum: Renk;
  ogretmen_testte: boolean;
}

interface Metrikler {
  genel: { dogruluk: number | null; test: number; bilinmiyor: number; durum: Renk };
  siniflar: Record<string, SinifMetrigi>;
  karisiklik: Record<string, Record<string, number>>;
  hatalar: { kaynak: 'foto' | 'ornek'; id: number; gercek: string; tahmin: string | null; benzerlik: number }[];
  yetersiz: Record<string, number>;
  k3_onerisi: boolean;
  olcum: { sure_sn: number; ornek: number; tepe_ram_mb?: number };
}

interface Surum {
  id: number;
  surum: number;
  model: string;
  boyut: number;
  siniflar: string[];
  metrikler: Metrikler;
  durum: 'aday' | 'yayinda' | 'eski' | 'reddedildi';
  imzali: boolean;
  olusturma: string;
  karar_veren: string | null;
  karar_zamani: string | null;
  karar_notu: string | null;
}

const ISARET: Record<Renk, string> = { yesil: '🟢', sari: '🟡', kirmizi: '🔴' };
const ACIKLAMA: Record<Renk, string> = {
  yesil: 'İyi: yayınlanabilir',
  sari: 'Orta: daha çok/çeşitli fotoğraf önerilir',
  kirmizi: 'Zayıf: çocuk yanlış geri bildirim alabilir',
};

export function DurumIsareti({ durum }: { durum: Renk }) {
  return <span title={ACIKLAMA[durum]} aria-label={ACIKLAMA[durum]}>{ISARET[durum]}</span>;
}

const yuzde = (x: number | null) => (x == null ? '–' : `%${Math.round(x * 100)}`);
const hataMetni = (e: unknown) => (e instanceof ApiHatasi ? e.message : String(e));

export function Modeller() {
  const [surumler, setSurumler] = useState<Surum[]>([]);
  const [sunucuAnahtari, setSunucuAnahtari] = useState<string | null | undefined>(undefined);
  const [yerel, setYerel] = useState<string | null>(null);
  const [acik, setAcik] = useState<number | null>(null);
  const [hata, setHata] = useState<string | null>(null);
  const [bilgi, setBilgi] = useState<string | null>(null);

  const yenile = useCallback(() => {
    api<Surum[]>('/api/modeller').then((s) => {
      setSurumler(s);
      setAcik((a) => a ?? s.find((x) => x.durum === 'aday')?.id ?? null);
    }, (e) => setHata(hataMetni(e)));
    api<{ acik_anahtar: string } | null>('/api/imza/anahtar').then((a) => setSunucuAnahtari(a?.acik_anahtar ?? null), () => undefined);
    if (imzaDestekleniyor()) void yerelAnahtar().then((a) => setYerel(a?.acik ?? null));
  }, []);
  useEffect(yenile, [yenile]);

  const anahtarHazir = !!yerel && yerel === sunucuAnahtari;

  const anahtarOlustur = async () => {
    setHata(null);
    try {
      const a = await anahtarUret();
      await api('/api/imza/anahtar', { govde: { acik_anahtar: a } });
      setBilgi('Yeni imza anahtarı oluşturuldu. Öğrenci uygulaması derlenirken bu açık anahtar gömülmelidir (VITE_AEA_IMZA_ANAHTARI).');
      yenile();
    } catch (e) {
      setHata(e instanceof Error && e.name === 'NotSupportedError' ? 'Bu tarayıcı Ed25519 imzasını desteklemiyor (güncel Chrome, Safari ya da Firefox gerekir).' : hataMetni(e));
    }
  };

  const yayinla = async (s: Surum) => {
    setHata(null);
    const t0 = performance.now();
    try {
      const { metin } = await api<{ metin: string }>(`/api/modeller/${s.id}/imzalanacak`);
      await api(`/api/modeller/${s.id}/yayinla`, { govde: { imza: await imzala(metin) } });
      setBilgi(`Sürüm ${s.surum} yayında (${Math.round(performance.now() - t0)} ms). Cihazlar bir sonraki açılışta/etkinlikte kullanır.`);
      yenile();
    } catch (e) {
      setHata(hataMetni(e));
    }
  };

  const basit = async (yol: string, govde: unknown, mesaj: string) => {
    setHata(null);
    try {
      await api(yol, { govde });
      setBilgi(mesaj);
      yenile();
    } catch (e) {
      setHata(hataMetni(e));
    }
  };

  const yayindaki = surumler.find((s) => s.durum === 'yayinda');

  return (
    <section className="p-kart">
      <h2>Tanıma modelleri</h2>
      {hata && <p className="p-hata" role="alert">{hata}</p>}
      {bilgi && <p role="status">{bilgi}</p>}

      <div className="model-anahtar">
        {sunucuAnahtari === undefined ? null : anahtarHazir ? (
          <p>🔑 İmza anahtarı bu tarayıcıda hazır. <code className="model-kod">{yerel}</code></p>
        ) : (
          <p>
            {sunucuAnahtari ? 'Kayıtlı imza anahtarı bu tarayıcıda değil. ' : 'Henüz imza anahtarı yok. '}
            Yayınlamak için anahtar gerekir; özel anahtar yalnız bu tarayıcıda saklanır, dışarı çıkarılamaz.
            {' '}
            <button className="p-dugme kucuk" onClick={() => void anahtarOlustur()}>
              {sunucuAnahtari ? 'Yeni anahtar oluştur (eskisini geçersiz kılar)' : 'İmza anahtarı oluştur'}
            </button>
          </p>
        )}
      </div>

      <div className="p-satir">
        <button className="p-dugme ikincil" onClick={() => void basit('/api/modeller/aday', {}, 'Aday model işi kuyrukta (Mac işçisi çalışınca hazırlanır).')}>
          Yeni aday hazırlat
        </button>
        {yayindaki && (
          <button className="p-dugme tehlike" onClick={() => void basit('/api/modeller/yayindan-kaldir', {}, 'Tanıma modeli yayından kaldırıldı.')}>
            Acil: yayından kaldır
          </button>
        )}
        <button className="p-dugme ikincil" onClick={yenile}>Yenile</button>
      </div>

      <table className="p-tablo">
        <thead>
          <tr><th>Sürüm</th><th>Durum</th><th>Nesneler</th><th>Genel</th><th>Oluşturma</th><th /></tr>
        </thead>
        <tbody>
          {surumler.map((s) => (
            <tr key={s.id} className={acik === s.id ? 'secili' : ''}>
              <td>
                <button className="p-bag" onClick={() => setAcik(acik === s.id ? null : s.id)} aria-expanded={acik === s.id}>
                  v{s.surum}
                </button>
              </td>
              <td>{{ aday: 'aday', yayinda: '✅ yayında', eski: 'eski', reddedildi: 'reddedildi' }[s.durum]}</td>
              <td>{s.siniflar.join(', ')}</td>
              <td>
                <DurumIsareti durum={s.metrikler.genel.durum} /> {yuzde(s.metrikler.genel.dogruluk)}
              </td>
              <td>{new Date(s.olusturma).toLocaleString('tr-TR')}</td>
              <td className="model-eylem">
                {s.durum === 'aday' && (
                  <>
                    <button className="p-dugme kucuk" disabled={!anahtarHazir} onClick={() => void yayinla(s)}>İmzala ve yayınla</button>
                    <button className="p-dugme kucuk ikincil" onClick={() => void basit(`/api/modeller/${s.id}/reddet`, { not: '' }, `Sürüm ${s.surum} reddedildi.`)}>
                      Reddet
                    </button>
                  </>
                )}
                {s.durum === 'eski' && (
                  <button className="p-dugme kucuk ikincil" disabled={!anahtarHazir} onClick={() => void yayinla(s)}>Bu sürüme geri dön</button>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {!surumler.length && <p>Henüz sürüm yok.</p>}

      {surumler.filter((s) => s.id === acik).map((s) => <Ayrinti key={s.id} s={s} />)}
    </section>
  );
}

function Ayrinti({ s }: { s: Surum }) {
  const m = s.metrikler;
  const adlar = Object.keys(m.siniflar);
  const sutunlar = [...adlar, 'bilinmiyor'];
  return (
    <div className="model-ayrinti">
      <h3>v{s.surum} · {s.model}</h3>
      <p>
        <DurumIsareti durum={m.genel.durum} /> {ACIKLAMA[m.genel.durum]} · görülmemiş {m.genel.test} test örneğinde doğruluk {yuzde(m.genel.dogruluk)}
        {m.genel.bilinmiyor > 0 && ` · ${m.genel.bilinmiyor} kez “emin değilim”`} · {m.olcum.ornek} örnek, {m.olcum.sure_sn} sn
        {m.olcum.tepe_ram_mb ? `, tepe RAM ${m.olcum.tepe_ram_mb} MB` : ''} · dosya {(s.boyut / 1024).toFixed(0)} KB
      </p>
      {m.k3_onerisi && <p>⚠ K2 bazı nesnelerde zayıf ve yeterli kutulu örnek var: ince ayarlı detektör (K3) denenebilir.</p>}
      {Object.keys(m.yetersiz).length > 0 && (
        <p>Yetersiz örnek nedeniyle dışarıda kalanlar: {Object.entries(m.yetersiz).map(([a, n]) => `${a} (${n})`).join(', ')}</p>
      )}

      <table className="p-tablo">
        <thead>
          <tr><th>Nesne</th><th /><th>Eğitim</th><th>Test</th><th>Duyarlılık</th><th>Kesinlik</th><th>Öğretmen fotoğrafı testte</th></tr>
        </thead>
        <tbody>
          {adlar.map((a) => {
            const x = m.siniflar[a];
            return (
              <tr key={a}>
                <td>{a}</td>
                <td><DurumIsareti durum={x.durum} /></td>
                <td>{x.egitim}</td>
                <td>{x.dogru}/{x.test}</td>
                <td>{yuzde(x.duyarlilik)}</td>
                <td>{yuzde(x.kesinlik)}</td>
                <td>{x.ogretmen_testte ? 'evet' : '–'}</td>
              </tr>
            );
          })}
        </tbody>
      </table>

      <h3>Karışıklık matrisi</h3>
      <p><small>Satır: gerçek nesne · sütun: modelin cevabı. Köşegen dışındaki sayılar hatalardır.</small></p>
      <div className="model-matris-kap">
        <table className="p-tablo model-matris">
          <thead>
            <tr><th />{sutunlar.map((c) => <th key={c} scope="col">{c}</th>)}</tr>
          </thead>
          <tbody>
            {adlar.map((a) => (
              <tr key={a}>
                <th scope="row">{a}</th>
                {sutunlar.map((c) => {
                  const n = m.karisiklik[a]?.[c] ?? 0;
                  return <td key={c} className={n ? (c === a ? 'dogru' : 'yanlis') : ''}>{n || ''}</td>;
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {m.hatalar.length > 0 && (
        <>
          <h3>Örnek hatalar</h3>
          <div className="model-hatalar">
            {m.hatalar.map((h) => (
              <figure key={`${h.kaynak}${h.id}`} className="model-hata">
                {h.kaynak === 'foto' ? <img src={`/api/fotograflar/${h.id}/dosya`} alt={h.gercek} loading="lazy" /> : <div className="model-hata-yok">öğretmen örneği #{h.id}</div>}
                <figcaption>
                  {h.gercek} → <strong>{h.tahmin ?? 'emin değil'}</strong> ({h.benzerlik.toFixed(2)})
                </figcaption>
              </figure>
            ))}
          </div>
        </>
      )}
      {s.karar_veren && <p><small>Karar: {s.karar_veren}, {s.karar_zamani && new Date(s.karar_zamani).toLocaleString('tr-TR')}{s.karar_notu ? ` – ${s.karar_notu}` : ''}</small></p>}
    </div>
  );
}
