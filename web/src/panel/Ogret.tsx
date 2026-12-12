import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { api, ApiHatasi } from '../api/istemci';
import { RENK_ADI } from '../etkinlik/sema';
import { DurumIsareti, type SinifMetrigi } from './Modeller';

/**
 * Öğretmen: "Nesne öğret". En fazla üç adım:
 *  1) "mor kalem" yaz → sistem bilinen mi diye bakar; değilse fotoğraf toplamaya başlar,
 *  2) toplanan fotoğrafları gözden geçir ve "Onayladım" de → Mac işçisi aday modeli hazırlar (yönetici onaylar),
 *  3) "Etkinlik oluştur" → "Mor kalemi göster" etkinliği yayına girer.
 * Renk (mor) için eğitim yapılmaz: tanıma rengi ayrıca (K1) ölçer.
 */

type Durum =
  | 'biliniyor' | 'fotograf_toplaniyor' | 'ogretmen_onayi' | 'model_hazirlaniyor' | 'yonetici_onayi'
  | 'yayinda' | 'reddedildi' | 'yetersiz_ornek' | 'basarisiz';

interface Istek {
  id: number;
  metin: string;
  nesne: string;
  renk: string | null;
  durum: Durum;
  karar: { yontem: 'k0' | 'k2' | null; aciklama: string; uyari: string | null; benzerler: string[] };
  fotograflar: Record<string, number>;
  metrik?: SinifMetrigi | null;
  olusturma: string;
}

const ADIM: Record<Durum, { adim: number; metin: string }> = {
  biliniyor: { adim: 3, metin: 'Zaten tanınıyor: eğitim gerekmedi.' },
  fotograf_toplaniyor: { adim: 1, metin: 'Fotoğraflar toplanıyor ve inceleniyor…' },
  ogretmen_onayi: { adim: 2, metin: 'Fotoğrafları gözden geçirmeniz bekleniyor.' },
  model_hazirlaniyor: { adim: 2, metin: 'Model hazırlanıyor (Mac işçisi)…' },
  yonetici_onayi: { adim: 2, metin: 'Model hazır; yönetici onayı bekleniyor.' },
  yayinda: { adim: 3, metin: 'Tanıma yayında.' },
  reddedildi: { adim: 2, metin: 'Yönetici bu modeli yayınlamadı.' },
  yetersiz_ornek: { adim: 2, metin: 'Yeterli örnek yok; daha çok fotoğraf onaylayın.' },
  basarisiz: { adim: 2, metin: 'Model hazırlanamadı (yöneticiye bildirildi).' },
};
const BEKLEYEN: Durum[] = ['fotograf_toplaniyor', 'model_hazirlaniyor', 'yonetici_onayi'];

const hataMetni = (e: unknown) => (e instanceof ApiHatasi ? e.message : String(e));

export function Ogret({ fotograflaraGit }: { fotograflaraGit: (nesne: string) => void }) {
  const [metin, setMetin] = useState('');
  const [istekler, setIstekler] = useState<Istek[]>([]);
  const [hata, setHata] = useState<string | null>(null);
  const [bilgi, setBilgi] = useState<string | null>(null);

  const yenile = useCallback(() => {
    api<Istek[]>('/api/ogretim').then(setIstekler, (e) => setHata(hataMetni(e)));
  }, []);
  useEffect(yenile, [yenile]);
  // Bekleyen iş varken durumu birkaç saniyede bir yenile.
  const bekliyor = istekler.some((i) => BEKLEYEN.includes(i.durum));
  useEffect(() => {
    if (!bekliyor) return;
    const z = setInterval(yenile, 5000);
    return () => clearInterval(z);
  }, [bekliyor, yenile]);

  const gonder = async (e: FormEvent) => {
    e.preventDefault();
    setHata(null);
    setBilgi(null);
    try {
      const i = await api<Istek>('/api/ogretim', { govde: { metin } });
      setMetin('');
      setBilgi(i.karar.aciklama + (i.karar.uyari ? ` ${i.karar.uyari}` : ''));
      yenile();
    } catch (e2) {
      setHata(hataMetni(e2));
    }
  };

  const eylem = async (yol: string, sonra?: (y: { baslik?: string }) => void) => {
    setHata(null);
    try {
      const y = await api<{ baslik?: string }>(yol, { govde: {} });
      sonra?.(y);
      yenile();
    } catch (e) {
      setHata(hataMetni(e));
    }
  };

  return (
    <section className="p-kart">
      <h2>Nesne öğret</h2>
      <p>Çocuğun kameraya göstereceği nesneyi yazın (ör. “mor kalem”). Renk için ayrıca eğitim gerekmez.</p>
      <form className="p-satir" onSubmit={gonder}>
        <input aria-label="Nesne" value={metin} onChange={(e) => setMetin(e.target.value)} placeholder="mor kalem" maxLength={60} required />
        <button className="p-dugme">Öğret</button>
      </form>
      {bilgi && <p role="status">{bilgi}</p>}
      {hata && <p className="p-hata" role="alert">{hata}</p>}

      <ol className="ogret-liste">
        {istekler.map((i) => (
          <li key={i.id} className="ogret-satir">
            <div>
              <strong>{i.metin}</strong>
              <span className="ogret-adim" aria-label={`Adım ${ADIM[i.durum].adim} / 3`}>{ADIM[i.durum].adim}/3</span>
              <div>
                {ADIM[i.durum].metin} {i.durum === 'biliniyor' && (i.karar.yontem === 'k0' ? '(hazır model)' : '(yayındaki model)')}
                {i.renk && <small> · renk: {RENK_ADI[i.renk as keyof typeof RENK_ADI] ?? i.renk} (renk analiziyle)</small>}
              </div>
              {i.karar.benzerler.length > 0 && i.durum !== 'biliniyor' && (
                <small>Benzer bilinen nesneler: {i.karar.benzerler.join(', ')}</small>
              )}
              {!!Object.keys(i.fotograflar).length && (
                <small>
                  {' '}Fotoğraflar: {i.fotograflar.onaylandi ?? 0} onaylı · {i.fotograflar.onay_bekliyor ?? 0} bekliyor · {i.fotograflar.analiz_bekliyor ?? 0} analizde
                </small>
              )}
              {i.metrik && (
                <div>
                  <DurumIsareti durum={i.metrik.durum} /> Test: {i.metrik.dogru}/{i.metrik.test} doğru
                </div>
              )}
            </div>
            <div className="ogret-eylem">
              {(i.durum === 'ogretmen_onayi' || i.durum === 'yetersiz_ornek' || i.durum === 'reddedildi') && (
                <>
                  <button className="p-dugme ikincil" onClick={() => fotograflaraGit(i.nesne)}>Fotoğrafları incele</button>
                  <button
                    className="p-dugme"
                    disabled={!i.fotograflar.onaylandi}
                    onClick={() => void eylem(`/api/ogretim/${i.id}/bitti`)}
                  >
                    Onayladım, modeli hazırla
                  </button>
                </>
              )}
              {(i.durum === 'biliniyor' || i.durum === 'yayinda') && (
                <button className="p-dugme" onClick={() => void eylem(`/api/ogretim/${i.id}/etkinlik`, (y) => setBilgi(`“${y.baslik}” etkinliği yayında.`))}>
                  Etkinlik oluştur
                </button>
              )}
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}
