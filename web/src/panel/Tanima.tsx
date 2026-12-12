import { useEffect, useRef, useState } from 'react';
import { api, ApiHatasi } from '../api/istemci';
import { tanimaAyarla, tanimaPrototipleri, type Manifest } from '../api/icerik';
import { kameraAc, kameraHataMetni, kameraKapat } from '../yz/kamera';
import { gomme, k2Hazirla, K2_MODEL, ortaKare, siniflandir, type K2Sonuc, type Prototip } from '../yz/k2';
import { cocoSinifi } from '../yz/coco';

/**
 * Öğretmen: fotoğraf çek → tanımaya başla (K2). Eğitim yok; her fotoğraf saniyeler içinde örnek olur.
 * Fotoğraflar bu ekranda kalır; sunucuya yalnız gömme vektörleri (768 sayı) gönderilir.
 */

interface Kayit {
  ad: string;
  model: string;
  sayi: number;
}
interface YerelOrnek {
  onizleme: string;
  gomme: Float32Array;
}

export function Tanima() {
  const [kayitlar, setKayitlar] = useState<Kayit[] | null>(null);
  const [ad, setAd] = useState('');
  const [ornekler, setOrnekler] = useState<YerelOrnek[]>([]);
  const [sunucuProt, setSunucuProt] = useState<Prototip[]>([]);
  const [kamera, setKamera] = useState(false);
  const [deneme, setDeneme] = useState<K2Sonuc | null>(null);
  const [durum, setDurum] = useState<string | null>(null);
  const [hata, setHata] = useState<string | null>(null);
  const video = useRef<HTMLVideoElement>(null);
  const akis = useRef<MediaStream | null>(null);

  const yenile = () => {
    api<Kayit[]>('/api/tanima').then(setKayitlar, (e) => setHata(e instanceof ApiHatasi ? e.message : String(e)));
    // Deneme, yayındaki (imzalı) sürüm + bu ekrandaki yeni örneklerle yapılır.
    api<Manifest>('/api/manifest').then(
      (m) => tanimaAyarla(m.tanima).then(() => setSunucuProt(tanimaPrototipleri(K2_MODEL))),
      () => undefined,
    );
  };
  useEffect(yenile, []);
  useEffect(() => () => kameraKapat(akis.current, video.current), []);

  const adTemiz = ad.trim().toLocaleLowerCase('tr');
  const prototipler = (): Prototip[] => {
    const digerleri = sunucuProt.filter((p) => p.ad !== adTemiz);
    const bu = sunucuProt.find((p) => p.ad === adTemiz)?.gommeler ?? [];
    return adTemiz && (bu.length || ornekler.length) ? [...digerleri, { ad: adTemiz, gommeler: [...bu, ...ornekler.map((o) => o.gomme)] }] : digerleri;
  };

  const ornekEkle = async (kaynak: HTMLVideoElement | ImageBitmap) => {
    setDurum('İnceleniyor…');
    await k2Hazirla();
    const g = await gomme(kaynak);
    const b = ortaKare(kaynak);
    const c = document.createElement('canvas');
    c.width = c.height = 96;
    c.getContext('2d')!.drawImage(kaynak, b.x, b.y, b.g, b.h, 0, 0, 96, 96);
    setOrnekler((o) => [...o, { onizleme: c.toDataURL('image/jpeg', 0.7), gomme: g }]);
    setDurum(null);
  };

  const kameraAcKapat = async () => {
    setHata(null);
    if (kamera) {
      kameraKapat(akis.current, video.current);
      akis.current = null;
      setKamera(false);
      return;
    }
    try {
      akis.current = await kameraAc(video.current!);
      setKamera(true);
    } catch (e) {
      setHata(kameraHataMetni(e));
    }
  };

  // Canlı deneme: kamera açıkken ~3 kare/sn sınıflandır.
  useEffect(() => {
    if (!kamera) return;
    let dur = false;
    void (async () => {
      await k2Hazirla();
      while (!dur) {
        const v = video.current;
        const p = prototipler();
        if (v && v.readyState >= 2 && p.length) setDeneme(siniflandir(await gomme(v), p));
        await new Promise((r) => setTimeout(r, 330));
      }
    })();
    return () => {
      dur = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kamera, ornekler, sunucuProt, adTemiz]);

  const kaydet = async () => {
    setHata(null);
    try {
      const r = await api<{ sayi: number }>('/api/tanima', {
        govde: { ad: adTemiz, model: K2_MODEL, gommeler: ornekler.map((o) => Array.from(o.gomme, (x) => +x.toFixed(5))) },
      });
      setDurum(`Kaydedildi: “${adTemiz}” için ${r.sayi} örnek. Öğrenci cihazları bir sonraki açılışta alır.`);
      setOrnekler([]);
      yenile();
    } catch (e) {
      setHata(e instanceof ApiHatasi ? e.message : String(e));
    }
  };

  const sil = async (a: string) => {
    await api(`/api/tanima/${encodeURIComponent(a)}`, { method: 'DELETE' });
    yenile();
  };

  const mevcut = kayitlar?.find((k) => k.ad === adTemiz && k.model === K2_MODEL)?.sayi ?? 0;
  const toplam = mevcut + ornekler.length;

  return (
    <div className="p-iki-sutun">
      <aside className="p-kart">
        <h2>Tanınan nesneler</h2>
        <p className="p-not">Bu nesneler “Kameraya göster” etkinliklerinde tanınır.</p>
        {kayitlar?.length === 0 && <p className="p-not">Henüz yok.</p>}
        <ul className="p-liste">
          {kayitlar?.map((k) => (
            <li key={`${k.ad}-${k.model}`} className="p-satir">
              <button onClick={() => setAd(k.ad)}>
                {k.ad} <small>({k.sayi} foto)</small>
              </button>
              <button className="p-dugme ikincil kucuk" onClick={() => void sil(k.ad)} aria-label={`${k.ad} örneklerini sil`}>
                Sil
              </button>
            </li>
          ))}
        </ul>
        <p className="p-not">Hazır tanınanlar (fotoğraf gerekmez): elma, muz, portakal, top, kitap, bardak, makas, kedi, köpek…</p>
      </aside>
      <section className="p-kart p-genis">
        <h2>Fotoğrafla yeni nesne öğret</h2>
        <div className="p-satir">
          <input placeholder="Nesne adı (ör. silgi, mavi kalem kutusu)" value={ad} onChange={(e) => setAd(e.target.value)} maxLength={60} />
        </div>
        {adTemiz && cocoSinifi(adTemiz) && (
          <p className="p-not">“{adTemiz}” zaten hazır tanınıyor. Yine de sınıfınızdaki nesnenin fotoğraflarını eklemek tanımayı güçlendirir.</p>
        )}
        <p className="p-not">
          Tek fotoğrafla başlayabilirsiniz. En iyi sonuç için <strong>10–20 fotoğraf</strong>: farklı açılardan, farklı arka planlarda,
          farklı ışıkta; nesne çerçevenin ortasında ve büyük olsun. İnsan yüzü çekmeyin. Fotoğraflar bu cihazdan çıkmaz.
        </p>
        <div className="p-satir">
          <button className="p-dugme" onClick={() => void kameraAcKapat()} disabled={!adTemiz}>
            {kamera ? 'Kamerayı kapat' : '📷 Kamerayı aç'}
          </button>
          {kamera && (
            <button className="p-dugme" onClick={() => video.current && void ornekEkle(video.current)}>
              Fotoğraf çek
            </button>
          )}
          <label className={`p-dugme ikincil ${adTemiz ? '' : 'pasif'}`}>
            Dosyadan ekle
            <input
              type="file"
              accept="image/*"
              multiple
              hidden
              disabled={!adTemiz}
              onChange={async (e) => {
                for (const f of Array.from(e.target.files ?? [])) await ornekEkle(await createImageBitmap(f, { imageOrientation: 'from-image' }));
                e.target.value = '';
              }}
            />
          </label>
        </div>
        <div className="tanima-kamera" hidden={!kamera}>
          <video ref={video} muted playsInline />
          <div className="kamera-cerceve" aria-hidden="true" />
          <div className="kamera-gosterge">● Kamera açık</div>
        </div>
        {kamera && deneme && (
          <p className="tanima-sonuc" role="status">
            {deneme.ad ? <>Görüyorum: <strong>{deneme.ad}</strong></> : 'Emin değilim'} ·{' '}
            {deneme.siralama.slice(0, 3).map((s) => `${s.ad} %${Math.round(s.benzerlik * 100)}`).join(' · ')}
          </p>
        )}
        {durum && <p className="p-not" role="status">{durum}</p>}
        {hata && <p className="p-hata" role="alert">{hata}</p>}
        {ornekler.length > 0 && (
          <>
            <h3>Yeni fotoğraflar ({ornekler.length})</h3>
            <div className="tanima-izgara">
              {ornekler.map((o, i) => (
                <button key={i} title="Çıkar" onClick={() => setOrnekler((x) => x.filter((_, j) => j !== i))}>
                  <img src={o.onizleme} alt={`Örnek ${i + 1} (çıkarmak için tıklayın)`} />
                </button>
              ))}
            </div>
          </>
        )}
        <p className={toplam >= 10 ? 'p-not' : 'p-uyari'}>
          “{adTemiz || '…'}” için toplam {toplam} fotoğraf.{' '}
          {toplam === 0 ? '' : toplam < 5 ? 'Tanıma başladı ama zayıf; birkaç fotoğraf daha ekleyin.' : toplam < 10 ? 'İyi gidiyor; 10 fotoğrafa tamamlayın.' : 'Yeterli.'}
        </p>
        <button className="p-dugme" disabled={!ornekler.length || !adTemiz} onClick={() => void kaydet()}>
          Kaydet ve öğrencilere gönder
        </button>
      </section>
    </div>
  );
}
