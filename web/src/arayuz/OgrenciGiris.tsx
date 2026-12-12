import { useEffect, useRef, useState } from 'react';
import { api, ApiHatasi, type Ben } from '../api/istemci';
import { efekt, konus } from '../ses/ses';

interface SinifBilgi {
  sinif: string;
  ogrenciler: { takma_ad: string; simge: string }[];
  resimler: string[];
}

/** Öğrenci girişi: sınıf kodu → kendi kartını seç → 3 resimli şifre. E-posta ve yazı gerektirmez (kod hariç). */
export function OgrenciGiris({ girdi, geri }: { girdi: (b: Ben) => void; geri: () => void }) {
  const [kod, setKod] = useState(() => localStorage.getItem('aea.sinifKodu') ?? '');
  const [sinif, setSinif] = useState<SinifBilgi | null>(null);
  const [secilen, setSecilen] = useState<{ takma_ad: string; simge: string } | null>(null);
  const [resimler, setResimler] = useState<string[]>([]);
  const [hata, setHata] = useState<string | null>(null);
  const [bekle, setBekle] = useState(false);
  const kodAlani = useRef<HTMLInputElement>(null);

  const sinifiAc = async (k: string) => {
    setHata(null);
    setBekle(true);
    try {
      const s = await api<SinifBilgi>(`/api/hesap/sinif/${encodeURIComponent(k.trim().toUpperCase())}`);
      localStorage.setItem('aea.sinifKodu', k.trim().toUpperCase());
      setSinif(s);
      konus('Adını bul ve dokun.');
    } catch (e) {
      setHata(e instanceof ApiHatasi ? e.message : 'Bir sorun oldu');
    } finally {
      setBekle(false);
    }
  };

  // Kayıtlı kod varsa doğrudan sınıfı aç (aynı cihazı kullanan sınıf için).
  useEffect(() => {
    if (kod.length >= 6) void sinifiAc(kod);
    else kodAlani.current?.focus();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const resimSec = async (r: string) => {
    if (bekle || resimler.length >= 3 || !secilen || !sinif) return;
    efekt('tik');
    const yeni = [...resimler, r];
    setResimler(yeni);
    if (yeni.length < 3) return;
    setBekle(true);
    try {
      const b = await api<Ben>('/api/hesap/ogrenci-giris', {
        govde: { sinif_kodu: localStorage.getItem('aea.sinifKodu'), takma_ad: secilen.takma_ad, resimler: yeni },
      });
      efekt('tamam');
      girdi(b);
    } catch (e) {
      const m = e instanceof ApiHatasi ? e.message : 'Bir sorun oldu';
      setHata(m);
      konus(m);
      window.setTimeout(() => setResimler([]), 900);
    } finally {
      setBekle(false);
    }
  };

  if (!sinif) {
    return (
      <div className="giris">
        <h1>Sınıfımla gir</h1>
        <form
          className="giris-form"
          onSubmit={(e) => {
            e.preventDefault();
            void sinifiAc(kod);
          }}
        >
          <label htmlFor="sinif-kodu">Sınıf kodu</label>
          <input
            id="sinif-kodu"
            ref={kodAlani}
            className="kod-alani"
            value={kod}
            onChange={(e) => setKod(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8))}
            autoComplete="off"
            autoCapitalize="characters"
            inputMode="text"
            maxLength={8}
          />
          {hata && <p className="hata" role="alert">{hata}</p>}
          <div className="satir">
            <button type="button" className="buyuk-dugme ikincil" onClick={geri}>
              ← Geri
            </button>
            <button className="buyuk-dugme" disabled={kod.length < 4 || bekle}>
              Devam →
            </button>
          </div>
        </form>
      </div>
    );
  }

  if (!secilen) {
    return (
      <div className="giris">
        <h1>{sinif.sinif}</h1>
        <p className="alt-baslik">Adına dokun</p>
        <ul className="ogrenci-kartlari">
          {sinif.ogrenciler.map((o) => (
            <li key={o.takma_ad}>
              <button
                className="ogrenci-kart"
                onClick={() => {
                  setSecilen(o);
                  setHata(null);
                  konus('Şifre resimlerine sırayla dokun.');
                }}
                onFocus={() => konus(o.takma_ad)}
              >
                <span className="kart-simge" aria-hidden="true">
                  {o.simge}
                </span>
                <span>{o.takma_ad}</span>
              </button>
            </li>
          ))}
        </ul>
        <button
          className="buyuk-dugme ikincil"
          onClick={() => {
            localStorage.removeItem('aea.sinifKodu');
            setSinif(null);
            setKod('');
          }}
        >
          Başka sınıf
        </button>
      </div>
    );
  }

  return (
    <div className="giris">
      <h1>
        <span aria-hidden="true">{secilen.simge}</span> {secilen.takma_ad}
      </h1>
      <p className="alt-baslik">Şifre resimlerine sırayla dokun</p>
      <div className="sifre-noktalari" role="img" aria-label={`${resimler.length} resim seçildi`}>
        {[0, 1, 2].map((i) => (
          <span key={i} className={i < resimler.length ? 'dolu' : ''}>
            {resimler[i] ?? ''}
          </span>
        ))}
      </div>
      {hata && <p className="hata" role="alert">{hata}</p>}
      <div className="resim-izgara">
        {sinif.resimler.map((r) => (
          <button key={r} className="resim-dugme" onClick={() => void resimSec(r)} disabled={bekle}>
            {r}
          </button>
        ))}
      </div>
      <button
        className="buyuk-dugme ikincil"
        onClick={() => {
          setSecilen(null);
          setResimler([]);
          setHata(null);
        }}
      >
        ← Ben değilim
      </button>
    </div>
  );
}
