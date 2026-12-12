import { useState, type FormEvent } from 'react';
import { api, ApiHatasi } from '../api/istemci';
import type { Profil } from '../arayuz/profil';

/**
 * Öğrencinin nasıl oynadığı: girdi yöntemi, tarama hızı, zorluk, konuşma hızı, el ayarları.
 * Tanı/engel sorulmaz; öğretmen yalnız ihtiyaca göre seçer. Öğrenci bir sonraki girişte (veya sayfa yenilenince) alır.
 */
export function OgrenciAyarlari({
  yol,
  baslangic,
  kapat,
}: {
  yol: string;
  baslangic: Profil;
  kapat: (kaydedilen?: Profil) => void;
}) {
  const [p, setP] = useState<Profil>(baslangic);
  const [hata, setHata] = useState<string | null>(null);
  const [bekle, setBekle] = useState(false);

  const kaydet = async (e: FormEvent) => {
    e.preventDefault();
    setBekle(true);
    setHata(null);
    try {
      kapat(await api<Profil>(yol, { method: 'PUT', govde: p }));
    } catch (h) {
      setHata(h instanceof ApiHatasi ? h.message : String(h));
      setBekle(false);
    }
  };

  return (
    <form className="p-ayarlar" onSubmit={kaydet} aria-label="Öğrenci ayarları">
      <fieldset>
        <legend>Nasıl oynuyor?</legend>
        {(
          [
            ['standart', 'Fare, dokunma veya klavye'],
            ['tarama', 'Tek tuş (seçenekler sırayla yanar, tuşla seçer)'],
            ['el', 'Kamerayla el'],
          ] as const
        ).map(([d, ad]) => (
          <label key={d} className="p-secenek">
            <input type="radio" name="girdi" checked={p.girdi === d} onChange={() => setP({ ...p, girdi: d })} /> {ad}
          </label>
        ))}
      </fieldset>

      {p.girdi === 'tarama' && (
        <label>
          Tarama hızı: her seçenekte {(p.tarama_ms / 1000).toFixed(1)} sn
          <input
            type="range"
            min={800}
            max={6000}
            step={100}
            value={p.tarama_ms}
            onChange={(e) => setP({ ...p, tarama_ms: Number(e.target.value) })}
          />
        </label>
      )}

      {p.girdi === 'el' && (
        <fieldset>
          <legend>El</legend>
          <label>
            Hangi el
            <select value={p.el.taraf} onChange={(e) => setP({ ...p, el: { ...p.el, taraf: e.target.value as Profil['el']['taraf'] } })}>
              <option value="herhangi">Hangisi görünürse</option>
              <option value="sag">Sağ el</option>
              <option value="sol">Sol el</option>
            </select>
          </label>
          <label className="p-secenek">
            <input
              type="checkbox"
              checked={p.el.bekleyerek}
              onChange={(e) => setP({ ...p, el: { ...p.el, bekleyerek: e.target.checked } })}
            />{' '}
            Çimdik yerine bekleyerek seçsin (eli nesnenin üstünde tutunca)
          </label>
        </fieldset>
      )}

      <fieldset>
        <legend>Destek düzeyi</legend>
        {(
          [
            ['destekli', 'Destekli: nesne hedefe yaklaşınca yerine oturur, ipucu erken gelir'],
            ['standart', 'Etkinliğin kendi ayarı'],
            ['bagimsiz', 'Bağımsız: yerine oturma yok, ipucu geç gelir'],
          ] as const
        ).map(([d, ad]) => (
          <label key={d} className="p-secenek">
            <input type="radio" name="zorluk" checked={p.zorluk === d} onChange={() => setP({ ...p, zorluk: d })} /> {ad}
          </label>
        ))}
      </fieldset>

      <label>
        Konuşma hızı: {p.ses_hizi < 0.85 ? 'yavaş' : p.ses_hizi > 1.05 ? 'hızlı' : 'normal'}
        <input
          type="range"
          min={0.6}
          max={1.3}
          step={0.05}
          value={p.ses_hizi}
          onChange={(e) => setP({ ...p, ses_hizi: Number(e.target.value) })}
        />
      </label>

      <label className="p-secenek">
        <input type="checkbox" checked={p.rehber} onChange={(e) => setP({ ...p, rehber: e.target.checked })} /> Rehber karakter
        (yönergeyi söyleyen kişi). Çocuğu dağıtıyorsa kapatın.
      </label>

      {hata && (
        <p className="p-hata" role="alert">
          {hata}
        </p>
      )}
      <div className="p-satir">
        <button className="p-dugme" disabled={bekle}>
          Kaydet
        </button>
        <button type="button" className="p-dugme ikincil" onClick={() => kapat()}>
          Vazgeç
        </button>
      </div>
    </form>
  );
}
