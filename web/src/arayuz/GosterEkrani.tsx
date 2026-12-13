import { useEffect, useMemo, useRef, useState } from 'react';
import type { Etkinlik } from '../etkinlik/sema';
import { efekt, konus, sustur } from '../ses/ses';
import { denemeKaydet } from '../ilerleme/kayit';
import { tanimaPrototipleri } from '../api/icerik';
import { kameraAc, kameraHataMetni, kameraKapat, dosyadanGoruntu } from '../yz/kamera';
import { Kararlilik, K2_MODEL, Tanici, yanlisMetni, type KareSonucu } from '../yz/tanici';
import { Simge } from './Simge';

interface Props {
  etkinlik: Etkinlik;
  tekrar: () => void;
  menuyeDon: () => void;
}

type Asama = 'izin' | 'hazirlaniyor' | 'izliyor' | 'bitti' | 'hata';

/**
 * "Kameraya göster" etkinliği. Kamera görüntüsü yalnız bu cihazda işlenir, hiçbir kare gönderilmez.
 * Kamera açıkken ekranda her zaman "● Kamera açık" göstergesi durur; etkinlik bitince kamera hemen kapanır.
 */
export function GosterEkrani({ etkinlik, tekrar, menuyeDon }: Props) {
  const hedef = etkinlik.hedef.goster!;
  const tanici = useMemo(() => new Tanici(hedef, tanimaPrototipleri(K2_MODEL)), [hedef]);
  const video = useRef<HTMLVideoElement>(null);
  const akis = useRef<MediaStream | null>(null);
  const [asama, setAsama] = useState<Asama>('izin');
  const [hata, setHata] = useState<string | null>(null);
  const [mesaj, setMesaj] = useState<{ metin: string; tur: 'dogru' | 'yanlis' | 'ipucu'; no: number } | null>(null);
  const [kartAcik, setKartAcik] = useState(false);
  const baslangic = useRef(Date.now());
  const sayac = useRef({ yanlis: 0, ipucu: 0, sonEtkilesim: Date.now(), sonYanlisSesi: 0, bitis: 0 });
  const [hata_ayikla, setHataAyikla] = useState('');
  // Ön kamerada görüntü ayna gibi gösterilir (çocuk elini doğal yönde görsün); analiz etkilenmez.
  const [ayna, setAyna] = useState(true);

  const bildir = (metin: string, tur: 'dogru' | 'yanlis' | 'ipucu') => {
    setMesaj((m) => ({ metin, tur, no: (m?.no ?? 0) + 1 }));
    konus(metin);
  };

  // Açılışta yönergeyi oku; çıkışta kamerayı kapat ve denemeyi kaydet.
  useEffect(() => {
    const z = window.setTimeout(() => konus(etkinlik.yonerge), 400);
    return () => {
      window.clearTimeout(z);
      kameraKapat(akis.current, video.current);
      sustur();
      const s = sayac.current;
      if (s.bitis || s.yanlis || akis.current) {
        denemeKaydet({
          etkinlik_id: etkinlik.id,
          sonuc: s.bitis ? 'tamamlandi' : 'yarim',
          sure_ms: (s.bitis || Date.now()) - baslangic.current,
          yanlis_sayisi: s.yanlis,
          ipucu_sayisi: s.ipucu,
          girdi: 'kamera',
        });
      }
    };
  }, [etkinlik]);

  const sonucuIsle = (s: KareSonucu) => {
    const z = sayac.current;
    if (s.tur === 'dogru') {
      z.bitis = Date.now();
      kameraKapat(akis.current, video.current);
      akis.current = null;
      setAsama('bitti');
      efekt('tamam');
      bildir(etkinlik.geri_bildirim.dogru, 'dogru');
      window.setTimeout(() => setKartAcik(true), 1200);
    } else if (s.tur === 'konum') {
      // Konum ipucu yanlış sayılmaz; aynı seyreklikte söylenir.
      if (Date.now() - z.sonYanlisSesi > 6000) {
        z.sonYanlisSesi = Date.now();
        z.sonEtkilesim = Date.now();
        bildir(s.ipucu === 'uzaklastir' ? 'Biraz uzaklaştır, hepsi görünsün.' : 'Biraz yaklaştır.', 'ipucu');
      }
    } else if (s.tur !== 'yok' && Date.now() - z.sonYanlisSesi > 6000) {
      // Yanlış geri bildirimi seyrek ve nazik: aynı uyarı arka arkaya tekrarlanmaz.
      z.yanlis++;
      z.sonYanlisSesi = Date.now();
      z.sonEtkilesim = Date.now();
      bildir(yanlisMetni(s, hedef, etkinlik.geri_bildirim.yanlis), 'yanlis');
    }
  };

  // Tanıma döngüsü: ~4 kare/sn (pil ve ısınma için her kareyi işlemez).
  useEffect(() => {
    if (asama !== 'izliyor') return;
    let dur = false;
    const karar = new Kararlilik();
    const dongu = async () => {
      while (!dur) {
        const t = performance.now();
        const v = video.current;
        if (v && v.readyState >= 2) {
          try {
            const s = await tanici.kare(v);
            if (import.meta.env.DEV) setHataAyikla(`${s.tur} ${'yontem' in s ? s.yontem : 'gorulen' in s ? s.gorulen : 'renk' in s ? s.renk : 'ipucu' in s ? s.ipucu : ''} · ${(performance.now() - t).toFixed(0)} ms`);
            const k = karar.ekle(s);
            if (k && !dur) sonucuIsle(k);
            if (k?.tur === 'dogru') return;
          } catch (e) {
            console.warn('Tanıma hatası', e);
          }
        }
        await new Promise((r) => setTimeout(r, Math.max(30, 250 - (performance.now() - t))));
      }
    };
    void dongu();
    return () => {
      dur = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [asama, tanici]);

  // İpucu: uzun süre sonuç yoksa yönergeyi tekrarla.
  useEffect(() => {
    if (asama !== 'izliyor') return;
    const z = window.setInterval(() => {
      const s = sayac.current;
      if (Date.now() - s.sonEtkilesim > etkinlik.zorluk.ipucu_sn * 1000) {
        s.ipucu++;
        s.sonEtkilesim = Date.now();
        bildir(`${etkinlik.yonerge} Çerçevenin içine tut.`, 'ipucu');
      }
    }, 1000);
    return () => window.clearInterval(z);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [asama]);

  const kamerayiBaslat = async () => {
    setHata(null);
    setAsama('hazirlaniyor');
    try {
      const [a] = await Promise.all([kameraAc(video.current!), tanici.hazirla()]);
      akis.current = a;
      setAyna(a.getVideoTracks()[0]?.getSettings().facingMode !== 'environment');
      sayac.current.sonEtkilesim = Date.now();
      setAsama('izliyor');
    } catch (e) {
      kameraKapat(akis.current, video.current);
      akis.current = null;
      setHata(e instanceof DOMException || (e as { name?: string })?.name ? kameraHataMetni(e) : 'Tanıma hazırlanamadı. İnternet bağlantısını kontrol edin.');
      setAsama('hata');
    }
  };

  const fotografla = async (dosya: File | undefined) => {
    if (!dosya) return;
    setHata(null);
    setAsama('hazirlaniyor');
    try {
      await tanici.hazirla();
      const g = await dosyadanGoruntu(dosya);
      const s = await tanici.kare(g);
      setAsama('izin');
      if (s.tur === 'yok') bildir('Göremedim. Nesneyi yakından, aydınlıkta çekelim.', 'ipucu');
      else sonucuIsle(s);
    } catch {
      setHata('Fotoğraf incelenemedi.');
      setAsama('hata');
    }
  };

  return (
    <div className="etkinlik">
      <header className="ust-cubuk">
        <button className="yuvarlak-dugme" onClick={menuyeDon} aria-label="Etkinliklere dön" title="Etkinliklere dön">
          <Simge ad="ev" />
        </button>
        <p className="yonerge" aria-live="polite">
          {etkinlik.yonerge}
        </p>
        <button className="dinle-dugme" onClick={() => konus(etkinlik.yonerge)} aria-label="Yönergeyi tekrar dinle">
          <Simge ad="ses" /> <span>Tekrar dinle</span>
        </button>
      </header>

      <main className="sahne-alani kamera-alani">
        <video ref={video} className={`kamera-video ${asama === 'izliyor' ? '' : 'gizli'} ${ayna ? 'ayna' : ''}`} muted playsInline />
        {asama === 'izliyor' && (
          <>
            <div className="kamera-cerceve" aria-hidden="true" />
            <div className="kamera-gosterge" role="status">
              ● Kamera açık
            </div>
            {import.meta.env.DEV && <div className="kamera-ayikla">{hata_ayikla}</div>}
          </>
        )}

        {(asama === 'izin' || asama === 'hata') && (
          <div className="kamera-baslat">
            {!tanici.taninabilir ? (
              <p className="uyari" role="alert">
                “{hedef.nesne}” için henüz tanıma örneği yok. Öğretmen panelindeki “Tanıma” bölümünden fotoğraf ekleyin.
              </p>
            ) : (
              <>
                <button className="basla-dugme" onClick={() => void kamerayiBaslat()} autoFocus>
                  📷 Kamerayı aç
                </button>
                <label className="metin-dugme">
                  🖼️ Fotoğraf çek / seç
                  <input type="file" accept="image/*" capture="environment" hidden onChange={(e) => void fotografla(e.target.files?.[0])} />
                </label>
                <p className="kucuk">Görüntü yalnız bu cihazda incelenir, hiçbir yere gönderilmez.</p>
              </>
            )}
            {hata && (
              <p className="hata" role="alert">
                {hata}
              </p>
            )}
          </div>
        )}
        {asama === 'hazirlaniyor' && (
          <div className="sahne-yukleniyor" role="status">
            Hazırlanıyor…
          </div>
        )}
        {mesaj && !kartAcik && (
          <div key={mesaj.no} className={`baloncuk baloncuk-${mesaj.tur}`} role="status">
            {mesaj.tur === 'yanlis' ? '🤔 ' : mesaj.tur === 'ipucu' ? '👀 ' : '⭐ '}
            {mesaj.metin}
          </div>
        )}
      </main>

      {kartAcik && (
        <div className="bitis" role="dialog" aria-modal="true" aria-label="Etkinlik tamamlandı">
          <div className="bitis-kart">
            <div className="bitis-yildiz" aria-hidden="true">
              ⭐
            </div>
            <p className="bitis-metin">{etkinlik.geri_bildirim.dogru}</p>
            <div className="bitis-dugmeler">
              <button className="buyuk-dugme" onClick={tekrar} autoFocus>
                🔁 Tekrar oyna
              </button>
              <button className="buyuk-dugme ikincil" onClick={menuyeDon}>
                🏠 Etkinlikler
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
