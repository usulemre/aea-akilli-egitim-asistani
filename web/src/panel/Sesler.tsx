import { useEffect, useMemo, useRef, useState } from 'react';
import { api, ApiHatasi } from '../api/istemci';
import type { Etkinlik } from '../etkinlik/sema';
import { ETKINLIKLER } from '../etkinlik/yukle';
import { cumleGruplari } from '../ses/cumleler';
import { konus, sustur } from '../ses/ses';
import { Hata, useIstek } from './ortak';

interface SesKaydi {
  id: number;
  metin: string;
  url: string;
  boyut: number;
}

const EN_UZUN_MS = 20_000;
/** Chrome/Edge/Firefox Opus kaydeder; kap sunucuda içerikten denetlenir. */
const OPUS_TURLERI = ['audio/webm;codecs=opus', 'audio/ogg;codecs=opus'];

/**
 * "Cümleyi kaydet": öğretmen yönergeleri ve geri bildirimleri kendi sesiyle kaydeder.
 * Öğrencileri bu cümleleri sentez yerine öğretmenin sesinden duyar.
 */
export function Sesler() {
  const sesler = useIstek<SesKaydi[]>('/api/sesler');
  const sunucu = useIstek<{ id: string; veri: Etkinlik }[]>('/api/etkinlikler');
  const [hata, setHata] = useState<string | null>(null);
  const [kayitta, setKayitta] = useState<string | null>(null);
  const [gonderiliyor, setGonderiliyor] = useState<string | null>(null);
  const kaydedici = useRef<{ rec: MediaRecorder; akis: MediaStream; zaman: number } | null>(null);

  const gruplar = useMemo(() => {
    const es = new Map(ETKINLIKLER.map((e) => [e.id, e]));
    for (const s of sunucu.veri ?? []) es.set(s.id, s.veri);
    return cumleGruplari([...es.values()]);
  }, [sunucu.veri]);
  const kayitli = useMemo(() => new Map((sesler.veri ?? []).map((s) => [s.metin, s])), [sesler.veri]);
  const tumu = useMemo(() => [...new Set(gruplar.flatMap((g) => g.cumleler))], [gruplar]);
  const kayitliSayi = tumu.filter((c) => kayitli.has(c)).length;

  // Sekmeden çıkılırsa mikrofon açık kalmasın.
  useEffect(
    () => () => {
      const k = kaydedici.current;
      if (k) {
        window.clearTimeout(k.zaman);
        k.rec.onstop = null;
        if (k.rec.state !== 'inactive') k.rec.stop();
        k.akis.getTracks().forEach((t) => t.stop());
      }
    },
    [],
  );

  const yukle = async (metin: string, blob: Blob) => {
    setGonderiliyor(metin);
    try {
      const ses_b64 = await new Promise<string>((tamam, red) => {
        const o = new FileReader();
        o.onload = () => tamam(String(o.result).split(',')[1] ?? '');
        o.onerror = () => red(o.error);
        o.readAsDataURL(blob);
      });
      await api('/api/sesler', { govde: { metin, ses_b64 } });
      sesler.yenile();
    } catch (h) {
      setHata(h instanceof ApiHatasi ? h.message : String(h));
    } finally {
      setGonderiliyor(null);
    }
  };

  const basla = async (metin: string) => {
    if (kaydedici.current) return;
    setHata(null);
    sustur();
    const tur = typeof MediaRecorder !== 'undefined' ? OPUS_TURLERI.find((t) => MediaRecorder.isTypeSupported(t)) : undefined;
    if (!tur) {
      setHata('Bu tarayıcı Opus ses kaydedemiyor. Chrome, Edge veya Firefox kullanın.');
      return;
    }
    let akis: MediaStream;
    try {
      akis = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, channelCount: 1 } });
    } catch {
      setHata('Mikrofona izin verilmedi. Tarayıcının adres çubuğundaki mikrofon simgesinden izin verebilirsiniz.');
      return;
    }
    const parcalar: Blob[] = [];
    const rec = new MediaRecorder(akis, { mimeType: tur, audioBitsPerSecond: 32_000 });
    rec.ondataavailable = (e) => e.data.size && parcalar.push(e.data);
    rec.onstop = () => {
      const k = kaydedici.current;
      if (k) window.clearTimeout(k.zaman);
      akis.getTracks().forEach((t) => t.stop());
      kaydedici.current = null;
      setKayitta(null);
      if (parcalar.length) void yukle(metin, new Blob(parcalar, { type: tur }));
    };
    rec.start();
    kaydedici.current = { rec, akis, zaman: window.setTimeout(() => rec.state !== 'inactive' && rec.stop(), EN_UZUN_MS) };
    setKayitta(metin);
  };

  const bitir = () => {
    const k = kaydedici.current;
    if (k && k.rec.state !== 'inactive') k.rec.stop();
  };

  const sil = async (s: SesKaydi) => {
    setHata(null);
    try {
      await api(`/api/sesler/${s.id}`, { method: 'DELETE' });
      sesler.yenile();
    } catch (h) {
      setHata(h instanceof ApiHatasi ? h.message : String(h));
    }
  };

  const dinle = (metin: string) => {
    sustur();
    const s = kayitli.get(metin);
    if (s) void new Audio(s.url).play();
    else konus(metin);
  };

  return (
    <section className="p-kart p-genis">
      <h2>Sesler</h2>
      <p className="p-not">
        Öğrencileriniz bu cümleleri sizin sesinizden duyar; kaydı olmayan cümleleri cihazın sesi okur. Her cümleyi ayrı
        kaydedin; uzun mesajlar kayıtlı cümlelerden kurulur. Kayıtlar yalnız sizin sınıflarınızdaki öğrencilere gider;
        sildiğinizde sunucudan da silinir. Sessiz bir yerde, mikrofona bir karış uzaklıktan, yavaş ve net konuşun.
      </p>
      <p>
        <strong>
          {kayitliSayi} / {tumu.length}
        </strong>{' '}
        cümle kaydedildi.
      </p>
      {kayitta && (
        <p className="p-kayit-gostergesi" role="status">
          🔴 Mikrofon açık, kaydediliyor (en çok {EN_UZUN_MS / 1000} sn): “{kayitta}”{' '}
          <button className="p-dugme tehlike" onClick={bitir}>
            ■ Bitir
          </button>
        </p>
      )}
      <Hata mesaj={hata ?? sesler.hata ?? sunucu.hata} />
      {gruplar.map((g) => (
        <details key={g.baslik} className="p-ses-grubu" open={g.cumleler.some((c) => !kayitli.has(c))}>
          <summary>
            {g.simge} {g.baslik}{' '}
            <small>
              ({g.cumleler.filter((c) => kayitli.has(c)).length}/{g.cumleler.length})
            </small>
          </summary>
          <table className="p-tablo">
            <tbody>
              {g.cumleler.map((c) => {
                const s = kayitli.get(c);
                return (
                  <tr key={c}>
                    <td aria-label={s ? 'Kaydedildi' : 'Kaydı yok'}>{s ? '✅' : '—'}</td>
                    <td>{c}</td>
                    <td className="p-sag">
                      {kayitta === c ? (
                        <button className="p-dugme tehlike" onClick={bitir}>
                          ■ Bitir
                        </button>
                      ) : (
                        <button
                          className="p-dugme"
                          disabled={kayitta !== null || gonderiliyor !== null}
                          onClick={() => void basla(c)}
                          aria-label={`${s ? 'Yeniden kaydet' : 'Kaydet'}: ${c}`}
                        >
                          {gonderiliyor === c ? 'Gönderiliyor…' : s ? '● Yeniden kaydet' : '● Kaydet'}
                        </button>
                      )}
                      <button className="p-dugme ikincil" onClick={() => dinle(c)} aria-label={`Dinle: ${c}`}>
                        ▶ Dinle
                      </button>
                      {s && (
                        <button className="p-dugme ikincil" onClick={() => void sil(s)} aria-label={`Kaydı sil: ${c}`}>
                          Sil
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </details>
      ))}
    </section>
  );
}
