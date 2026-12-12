import { useMemo, useState } from 'react';
import { api, ApiHatasi } from '../api/istemci';
import { EtkinlikHatasi, NESNE_TURLERI, RENK_ADI, RENKLER, TUR_ADI, type DelikSekli, type Etkinlik, type NesneTuru, type Renk } from '../etkinlik/sema';
import { SABLON_BILGI, etkinlikKur, kimlikUret, metinUret, type Metinler, type Secimler } from '../etkinlik/olusturucu';
import { etkinlikCumleleri } from '../ses/cumleler';

type Sablon = Secimler['sablon'];

const VARSAYILAN: { [S in Sablon]: Extract<Secimler, { sablon: S }> } = {
  bul: { sablon: 'bul', tur: 'ucgen', celdirici: 2 },
  tasi: { sablon: 'tasi', tur: 'top', kap: 'sepet', celdirici: 1 },
  siniflandir: { sablon: 'siniflandir', renk: 'kirmizi', kap: 'kutu', hedefSayisi: 2, celdirici: 2 },
  goster: { sablon: 'goster', nesne: 'kalem', renk: 'mavi' },
  delik: { sablon: 'delik', sekiller: ['ucgen', 'kare', 'daire'] },
  ust_uste: { sablon: 'ust_uste', kupSayisi: 3, celdirici: 1 },
  eslestir: { sablon: 'eslestir', neye: 'tur', tur: 'top', ciftSayisi: 3 },
};

const METIN_ALANLARI: [keyof Metinler, string][] = [
  ['baslik', 'Başlık (menüde)'],
  ['yonerge', 'Yönerge (çocuğa okunur)'],
  ['dogru', 'Bitince söylenen'],
  ['yanlis', 'Yanlışta söylenen'],
  ['ara_dogru', 'Her doğru adımda söylenen'],
];

/**
 * Kodsuz etkinlik oluşturucu: şablon seç → birkaç seçim → metinler kendiliğinden yazılır → önizle → kaydet.
 * Nesne yerleşimi ve çeldiriciler otomatik; öğretmen yalnız ne öğretmek istediğini seçer.
 */
export function Olusturucu({ kapat }: { kapat: (kaydedildi: boolean) => void }) {
  const [s, setS] = useState<Secimler>(VARSAYILAN.bul);
  const [elle, setElle] = useState<Partial<Metinler>>({});
  const [destek, setDestek] = useState({ miknatis: true, ipucu_sn: 20 });
  const [hata, setHata] = useState<string | null>(null);
  const [bekle, setBekle] = useState(false);
  const id = useMemo(() => ({ v: '' }), []);

  const otomatik = metinUret(s);
  const metin: Metinler = { ...otomatik, ...elle };
  const sonuc = useMemo((): { e: Etkinlik } | { hata: string } => {
    try {
      return { e: etkinlikKur(s, metin, destek, id.v || 'onizleme') };
    } catch (h) {
      return { hata: h instanceof EtkinlikHatasi ? h.message.replace(/^Etkinlik "[^"]*": /, '') : String(h) };
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [JSON.stringify(s), JSON.stringify(metin), destek.miknatis, destek.ipucu_sn]);

  const guncelle = (y: Partial<Secimler>) => setS({ ...s, ...y } as Secimler);
  const sablonSec = (sab: Sablon) => {
    setS(VARSAYILAN[sab]);
    setElle({});
  };

  const onizle = () => {
    if (!('e' in sonuc)) return;
    localStorage.setItem('aea.onizleme', JSON.stringify(sonuc.e));
    window.open(`${window.location.pathname}#/onizleme`, '_blank', 'noopener');
  };

  const kaydet = async (yayinla: boolean) => {
    if (!('e' in sonuc)) return;
    setBekle(true);
    setHata(null);
    try {
      if (!id.v) id.v = kimlikUret(metin.baslik);
      const e = { ...sonuc.e, id: id.v };
      await api(`/api/etkinlikler/${e.id}`, { method: 'PUT', govde: e });
      if (yayinla) await api(`/api/etkinlikler/${e.id}/durum`, { govde: { durum: 'yayinda' } });
      kapat(true);
    } catch (h) {
      setHata(h instanceof ApiHatasi ? h.message : String(h));
      setBekle(false);
    }
  };

  return (
    <section className="p-kart p-genis p-olusturucu" aria-label="Yeni etkinlik">
      <h2>Yeni etkinlik</h2>

      <fieldset>
        <legend>1. Ne tür bir etkinlik?</legend>
        <div className="p-sablonlar">
          {(Object.keys(SABLON_BILGI) as Sablon[]).map((k) => (
            <button
              key={k}
              type="button"
              className={`p-sablon${s.sablon === k ? ' secili' : ''}`}
              aria-pressed={s.sablon === k}
              onClick={() => sablonSec(k)}
            >
              <span aria-hidden="true">{SABLON_BILGI[k].simge}</span>
              <strong>{SABLON_BILGI[k].ad}</strong>
              <small>{SABLON_BILGI[k].aciklama}</small>
            </button>
          ))}
        </div>
      </fieldset>

      <fieldset>
        <legend>2. Seçimler</legend>
        <div className="p-secimler">
          {(s.sablon === 'bul' || s.sablon === 'tasi') && (
            <>
              <Sec etiket="Nesne" deger={s.tur} secenekler={NESNE_TURLERI.map((t) => [t, TUR_ADI[t]])} degis={(v) => guncelle({ tur: v as NesneTuru })} />
              <RenkSec deger={s.renk} bos="Fark etmez" degis={(r) => guncelle({ renk: r })} />
              {s.sablon === 'tasi' && (
                <Sec
                  etiket="Nereye"
                  deger={s.kap}
                  secenekler={[['sepet', 'Sepet'], ['kutu', 'Kutu'], ['raf', 'Raf']]}
                  degis={(v) => guncelle({ kap: v as 'sepet' })}
                />
              )}
              <Sayi etiket="Çeldirici sayısı" deger={s.celdirici} min={0} max={4} degis={(v) => guncelle({ celdirici: v })} />
            </>
          )}
          {s.sablon === 'siniflandir' && (
            <>
              <RenkSec deger={s.renk} degis={(r) => r && guncelle({ renk: r })} />
              <Sec etiket="Nereye" deger={s.kap} secenekler={[['sepet', 'Sepet'], ['kutu', 'Kutu']]} degis={(v) => guncelle({ kap: v as 'sepet' })} />
              <Sayi etiket="Toplanacak nesne" deger={s.hedefSayisi} min={1} max={4} degis={(v) => guncelle({ hedefSayisi: v })} />
              <Sayi etiket="Başka renkte nesne" deger={s.celdirici} min={0} max={4} degis={(v) => guncelle({ celdirici: v })} />
            </>
          )}
          {s.sablon === 'goster' && (
            <>
              <label>
                Gerçek nesne
                <input value={s.nesne} maxLength={40} onChange={(e) => guncelle({ nesne: e.target.value })} />
              </label>
              <RenkSec deger={s.renk} bos="Fark etmez" degis={(r) => guncelle({ renk: r })} />
              <p className="p-not">Sistem bu nesneyi tanımıyorsa önce “Nesne öğret” sekmesinden öğretin.</p>
            </>
          )}
          {s.sablon === 'delik' && (
            <div role="group" aria-label="Delikler">
              {(['ucgen', 'kare', 'daire'] as DelikSekli[]).map((d) => (
                <label key={d} className="p-secenek">
                  <input
                    type="checkbox"
                    checked={s.sekiller.includes(d)}
                    onChange={(e) => guncelle({ sekiller: e.target.checked ? [...s.sekiller, d] : s.sekiller.filter((x) => x !== d) })}
                  />{' '}
                  {TUR_ADI[d]}
                </label>
              ))}
            </div>
          )}
          {s.sablon === 'eslestir' && (
            <>
              <div role="radiogroup" aria-label="Neye göre eşleşsin">
                <label className="p-secenek">
                  <input type="radio" name="neye" checked={s.neye === 'tur'} onChange={() => guncelle({ neye: 'tur' })} /> Farklı nesneler
                  (elma–elma, top–top)
                </label>
                <label className="p-secenek">
                  <input type="radio" name="neye" checked={s.neye === 'renk'} onChange={() => guncelle({ neye: 'renk' })} /> Aynı nesnenin
                  renkleri (kırmızı top–kırmızı top)
                </label>
              </div>
              {s.neye === 'renk' && (
                <label>
                  Nesne
                  <select value={s.tur} onChange={(e) => guncelle({ tur: e.target.value as NesneTuru })}>
                    {NESNE_TURLERI.map((t) => (
                      <option key={t} value={t}>
                        {TUR_ADI[t]}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <Sayi etiket="Çift sayısı" deger={s.ciftSayisi} min={2} max={4} degis={(v) => guncelle({ ciftSayisi: v })} />
            </>
          )}
          {s.sablon === 'ust_uste' && (
            <>
              <Sayi etiket="Küp sayısı" deger={s.kupSayisi} min={2} max={4} degis={(v) => guncelle({ kupSayisi: v })} />
              <Sayi etiket="Küp olmayan nesne" deger={s.celdirici} min={0} max={2} degis={(v) => guncelle({ celdirici: v })} />
            </>
          )}
        </div>
      </fieldset>

      <fieldset>
        <legend>3. Söylenecekler (kendiliğinden yazıldı; isterseniz değiştirin)</legend>
        {METIN_ALANLARI.filter(([k]) => k !== 'ara_dogru' || otomatik.ara_dogru !== undefined).map(([k, etiket]) => (
          <label key={k}>
            {etiket}
            <input value={metin[k] ?? ''} maxLength={200} onChange={(e) => setElle({ ...elle, [k]: e.target.value })} />
          </label>
        ))}
        {Object.keys(elle).length > 0 && (
          <button type="button" className="metin-dugme" onClick={() => setElle({})}>
            Otomatik metne dön
          </button>
        )}
      </fieldset>

      {s.sablon !== 'goster' && (
        <fieldset>
          <legend>4. Destek</legend>
          <label className="p-secenek">
            <input type="checkbox" checked={destek.miknatis} onChange={(e) => setDestek({ ...destek, miknatis: e.target.checked })} /> Nesne
            hedefe yaklaşınca yerine otursun (mıknatıs)
          </label>
          <Sayi etiket="İpucu (saniye işlem olmazsa)" deger={destek.ipucu_sn} min={5} max={120} degis={(v) => setDestek({ ...destek, ipucu_sn: v })} />
        </fieldset>
      )}

      {'e' in sonuc ? (
        <p className="p-not">
          Masada: {sonuc.e.nesneler.map((n) => `${RENK_ADI[n.renk]} ${TUR_ADI[n.tur]}`).join(', ') || '—'}. Kaydedilecek cümle sayısı:{' '}
          {etkinlikCumleleri(sonuc.e).length} (Sesler sekmesinden kendi sesinizle kaydedebilirsiniz).
        </p>
      ) : (
        <p className="p-hata" role="alert">
          {sonuc.hata}
        </p>
      )}
      {hata && (
        <p className="p-hata" role="alert">
          {hata}
        </p>
      )}
      <div className="p-satir">
        <button type="button" className="p-dugme ikincil" disabled={!('e' in sonuc)} onClick={onizle}>
          👁 Önizle (yeni sekme)
        </button>
        <button type="button" className="p-dugme ikincil" disabled={!('e' in sonuc) || bekle} onClick={() => void kaydet(false)}>
          Taslak olarak kaydet
        </button>
        <button type="button" className="p-dugme" disabled={!('e' in sonuc) || bekle} onClick={() => void kaydet(true)}>
          Kaydet ve yayınla
        </button>
        <button type="button" className="p-dugme ikincil" onClick={() => kapat(false)}>
          Vazgeç
        </button>
      </div>
    </section>
  );
}

function Sec({ etiket, deger, secenekler, degis }: { etiket: string; deger: string; secenekler: [string, string][]; degis: (v: string) => void }) {
  return (
    <label>
      {etiket}
      <select value={deger} onChange={(e) => degis(e.target.value)}>
        {secenekler.map(([v, a]) => (
          <option key={v} value={v}>
            {a}
          </option>
        ))}
      </select>
    </label>
  );
}

function RenkSec({ deger, bos, degis }: { deger?: Renk; bos?: string; degis: (r: Renk | undefined) => void }) {
  return (
    <label>
      Renk
      <select value={deger ?? ''} onChange={(e) => degis((e.target.value || undefined) as Renk | undefined)}>
        {bos && <option value="">{bos}</option>}
        {RENKLER.map((r) => (
          <option key={r} value={r}>
            {RENK_ADI[r]}
          </option>
        ))}
      </select>
    </label>
  );
}

function Sayi({ etiket, deger, min, max, degis }: { etiket: string; deger: number; min: number; max: number; degis: (v: number) => void }) {
  return (
    <label>
      {etiket}
      <input
        type="number"
        min={min}
        max={max}
        value={deger}
        onChange={(e) => degis(Math.min(max, Math.max(min, Math.round(Number(e.target.value) || min))))}
      />
    </label>
  );
}
