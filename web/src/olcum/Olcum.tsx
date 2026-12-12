import { useRef, useState } from 'react';
import { algila, k0Hazirla } from '../yz/k0';
import { gomme, k2Hazirla, siniflandir, type Prototip } from '../yz/k2';
import { cocoSinifi } from '../yz/coco';
import { baskinRenk } from '../yz/renk';
import { sekilBul } from '../yz/sekil';
import { kameraAc, kameraHataMetni, kameraKapat } from '../yz/kamera';
import { RENK_ADI, RENKLER, type Renk } from '../etkinlik/sema';
import '../panel/panel.css';

/** Şekil klasörleri (K1 şekil ölçümü): set/ucgen/…, set/kare/…, set/daire/… */
const SEKIL_KLASOR: Record<string, 'ucgen' | 'kare' | 'daire'> = { ucgen: 'ucgen', üçgen: 'ucgen', kare: 'kare', daire: 'daire' };
/** Kamerayla çekerken hazır etiketler (serbest etiket de yazılabilir). */
const HAZIR_ETIKETLER = ['ucgen', 'kare', 'daire', ...RENKLER, 'elma', 'muz', 'top', 'bardak', 'kitap', 'kalem'];
const ETIKET_ADI = (e: string) => (e === 'ucgen' ? 'üçgen' : (RENK_ADI as Record<string, string>)[e] ?? e);

/**
 * Ölçüm setini kamerayla çekip etiketlemek (klasör hazırlamadan). Kareler yalnız bu sekmede tutulur;
 * şekil ve renk etiketlerinde her çekimden sonra K1'in o karede ne gördüğü hemen yazılır.
 */
function KameraylaCek({ ekle, yaz }: { ekle: (o: Ornek) => void; yaz: (s: string) => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const akis = useRef<MediaStream | null>(null);
  const [acik, setAcik] = useState(false);
  const [etiket, setEtiket] = useState('ucgen');
  const [serbest, setSerbest] = useState('');
  const [sayilar, setSayilar] = useState<Record<string, number>>({});
  const [hata, setHata] = useState<string | null>(null);

  const ac = async () => {
    setHata(null);
    try {
      akis.current = await kameraAc(video.current!);
      setAcik(true);
    } catch (e) {
      setHata(kameraHataMetni(e));
    }
  };
  const kapat = () => {
    kameraKapat(akis.current, video.current);
    akis.current = null;
    setAcik(false);
  };
  const cek = async () => {
    const v = video.current;
    const s = ad((serbest.trim() || etiket).trim());
    if (!v || !s) return;
    const goruntu = await createImageBitmap(v);
    const no = (sayilar[s] ?? 0) + 1;
    setSayilar({ ...sayilar, [s]: no });
    ekle({ sinif: s, ad: `kamera/${s}/${no}`, goruntu });
    // Anlık geri bildirim: Göster ekranıyla aynı kırpma (ortadaki %80, 160 px).
    if (SEKIL_KLASOR[s] || (RENKLER as readonly string[]).includes(s)) {
      const c = document.createElement('canvas');
      const G = goruntu.width, Y = goruntu.height, olcek = 160 / Math.max(G, Y) / 0.8;
      c.width = Math.round(G * 0.8 * olcek);
      c.height = Math.round(Y * 0.8 * olcek);
      const ctx = c.getContext('2d', { willReadFrequently: true })!;
      ctx.drawImage(goruntu, G * 0.1, Y * 0.1, G * 0.8, Y * 0.8, 0, 0, c.width, c.height);
      const veri = ctx.getImageData(0, 0, c.width, c.height);
      if (SEKIL_KLASOR[s]) {
        const r = sekilBul(veri);
        yaz(`${ETIKET_ADI(s)} #${no}: gördüğü → ${r.sekil ? ETIKET_ADI(r.sekil) : `karar yok (${r.neden})`} · y${r.yuvarlaklik.toFixed(2)} d${r.doluluk.toFixed(2)}`);
      } else {
        const r = baskinRenk(veri);
        yaz(`${ETIKET_ADI(s)} #${no}: gördüğü → ${r.renk ? RENK_ADI[r.renk] : 'belirsiz'} (pay ${r.pay.toFixed(2)})`);
      }
    } else {
      yaz(`${s} #${no} eklendi.`);
    }
  };

  return (
    <section className="p-kart">
      <h2>Kamerayla çek ve etiketle</h2>
      <p className="p-not">
        Klasör hazırlamadan ölçüm seti: etiketi seçin, nesneyi gösterip “Çek”e basın. Her etikette 10–20 çekim, farklı ışık ve arka planla.
        Fotoğraflar bu sekmede kalır, hiçbir yere gönderilmez; sayfa kapanınca silinir.
      </p>
      <div className="olcum-kamera">
        <video ref={video} muted playsInline aria-label="Kamera görüntüsü" hidden={!acik} />
        {acik && <span className="kamera-gostergesi">● Kamera açık</span>}
      </div>
      {hata && <p className="p-hata" role="alert">{hata}</p>}
      <div className="p-satir">
        <label>
          Etiket
          <select value={etiket} onChange={(e) => setEtiket(e.target.value)}>
            {HAZIR_ETIKETLER.map((e) => (
              <option key={e} value={e}>
                {ETIKET_ADI(e)}
              </option>
            ))}
          </select>
        </label>
        <label>
          ya da başka nesne
          <input value={serbest} maxLength={30} placeholder="ör. silgi" onChange={(e) => setSerbest(e.target.value)} />
        </label>
        {acik ? (
          <>
            <button className="p-dugme" onClick={() => void cek()}>
              📸 Çek
            </button>
            <button className="p-dugme ikincil" onClick={kapat}>
              Kamerayı kapat
            </button>
          </>
        ) : (
          <button className="p-dugme ikincil" onClick={() => void ac()}>
            Kamerayı aç
          </button>
        )}
      </div>
      {Object.keys(sayilar).length > 0 && (
        <p className="p-not">Çekilen: {Object.entries(sayilar).map(([k, n]) => `${ETIKET_ADI(k)} ${n}`).join(' · ')}</p>
      )}
    </section>
  );
}

/**
 * Ölçüm sayfası (#/olcum): modellerin bu cihazdaki hızı ve etiketli fotoğraf setindeki doğruluğu.
 * Fotoğraflar yalnız bu sekmede işlenir; hiçbir yere gönderilmez.
 * Set biçimi: klasör/sinif_adi/foto.jpg (sınıf adı Türkçe nesne adı ya da renk adı: kirmizi, mavi…).
 */

interface Ornek {
  sinif: string;
  ad: string;
  goruntu: ImageBitmap;
}

const ad = (s: string) => s.toLocaleLowerCase('tr').replace('cilek', 'çilek');
const sure = async <T,>(f: () => Promise<T>): Promise<[T, number]> => {
  const t = performance.now();
  const s = await f();
  return [s, performance.now() - t];
};
const ort = (a: number[]) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : NaN);
const yuzde = (x: number) => (Number.isFinite(x) ? `%${(x * 100).toFixed(1)}` : '—');
const ms = (x: number) => (Number.isFinite(x) ? `${x.toFixed(0)} ms` : '—');

/** Tekrarlanabilir karıştırma (aynı tohum → aynı bölme). */
function karistir<T>(a: T[], tohum: number): T[] {
  const b = [...a];
  let s = tohum;
  for (let i = b.length - 1; i > 0; i--) {
    s = (s * 1103515245 + 12345) & 0x7fffffff;
    const j = s % (i + 1);
    [b[i], b[j]] = [b[j], b[i]];
  }
  return b;
}

export function Olcum() {
  const [ornekler, setOrnekler] = useState<Ornek[]>([]);
  const [gunluk, setGunluk] = useState<string[]>([]);
  const [calisiyor, setCalisiyor] = useState(false);
  const yaz = (s: string) => setGunluk((g) => [...g, s]);

  const dosyalardanYukle = async (liste: FileList | null) => {
    if (!liste) return;
    const yeni: Ornek[] = [];
    for (const f of Array.from(liste)) {
      if (!f.type.startsWith('image/')) continue;
      const parca = (f.webkitRelativePath || f.name).split('/');
      const sinif = parca.length > 1 ? parca[parca.length - 2] : f.name.split('_')[0];
      yeni.push({ sinif: ad(sinif), ad: f.name, goruntu: await createImageBitmap(f, { imageOrientation: 'from-image' }) });
    }
    setOrnekler(yeni);
    yaz(`${yeni.length} fotoğraf yüklendi (${new Set(yeni.map((o) => o.sinif)).size} sınıf).`);
  };

  // Yalnız geliştirme sunucusu: AEA_TEST_SET klasörü /__testset/ altında sunulur (bkz. vite.config.ts).
  const yerelSetiYukle = async () => {
    const liste = (await (await fetch('/__testset/index.json')).json()) as string[];
    const yeni: Ornek[] = [];
    for (const yol of liste) {
      const b = await (await fetch(`/__testset/${yol}`)).blob();
      yeni.push({ sinif: ad(yol.split('/')[0]), ad: yol, goruntu: await createImageBitmap(b) });
    }
    setOrnekler(yeni);
    yaz(`Yerel set: ${yeni.length} fotoğraf, ${new Set(yeni.map((o) => o.sinif)).size} sınıf.`);
  };

  const calistir = async () => {
    setCalisiyor(true);
    setGunluk([]);
    try {
      yaz(`Cihaz: ${navigator.hardwareConcurrency} çekirdek · crossOriginIsolated=${self.crossOriginIsolated} · ${navigator.userAgent.slice(0, 90)}`);
      const [, t0] = await sure(() => k0Hazirla());
      yaz(`K0 (MediaPipe EfficientDet-Lite0) hazırlanma: ${ms(t0)}`);
      const [, t2] = await sure(() => k2Hazirla());
      yaz(`K2 (DINOv2-small q8) hazırlanma: ${ms(t2)}`);
      if (!ornekler.length) {
        yaz('Fotoğraf yok: yalnız hazırlanma süreleri ölçüldü.');
        return;
      }

      // --- Hız ---
      const k0s: number[] = [], k2s: number[] = [], k1s: number[] = [];
      const gommeler = new Map<Ornek, Float32Array>();
      const k0Sonuc = new Map<Ornek, Awaited<ReturnType<typeof algila>>>();
      for (const o of ornekler) {
        const [a, ta] = await sure(() => algila(o.goruntu));
        k0s.push(ta);
        k0Sonuc.set(o, a);
        const [g, tg] = await sure(() => gomme(o.goruntu, { x: 0, y: 0, g: o.goruntu.width, h: o.goruntu.height }));
        k2s.push(tg);
        gommeler.set(o, g);
      }
      const c = document.createElement('canvas');
      for (const o of ornekler.slice(0, 30)) {
        c.width = o.goruntu.width;
        c.height = o.goruntu.height;
        const ctx = c.getContext('2d', { willReadFrequently: true })!;
        ctx.drawImage(o.goruntu, 0, 0);
        const t = performance.now();
        baskinRenk(ctx.getImageData(0, 0, c.width, c.height));
        k1s.push(performance.now() - t);
      }
      // İlk çağrı ısınma içerir; ortalamada ilk 2 ölçüm atılır.
      yaz(`Hız (görüntü başına ort.): K0 ${ms(ort(k0s.slice(2)))} (≈${(1000 / ort(k0s.slice(2))).toFixed(1)} fps) · K2 ${ms(ort(k2s.slice(2)))} (≈${(1000 / ort(k2s.slice(2))).toFixed(1)} fps) · K1 renk ${ms(ort(k1s))}`);
      const bellek = (performance as unknown as { memory?: { usedJSHeapSize: number } }).memory;
      if (bellek) yaz(`JS bellek: ${(bellek.usedJSHeapSize / 1e6).toFixed(0)} MB`);

      const siniflar = [...new Set(ornekler.map((o) => o.sinif))];

      // --- K0 doğruluğu: COCO'da karşılığı olan sınıflar ---
      const cocoOrnek = ornekler.filter((o) => cocoSinifi(o.sinif));
      if (cocoOrnek.length) {
        const dogru = cocoOrnek.filter((o) => k0Sonuc.get(o)!.some((a) => a.sinif === cocoSinifi(o.sinif) && a.skor >= 0.4));
        yaz(`K0 doğruluğu (hedef sınıf ≥0.4 skorla bulundu): ${yuzde(dogru.length / cocoOrnek.length)} (${dogru.length}/${cocoOrnek.length})`);
        for (const s of siniflar.filter((x) => cocoSinifi(x))) {
          const os = cocoOrnek.filter((o) => o.sinif === s);
          yaz(`   ${s}: ${yuzde(os.filter((o) => dogru.includes(o)).length / os.length)} (${os.length} foto)`);
        }
        const kacan = cocoOrnek.filter((o) => !dogru.includes(o));
        yaz(`   Bulunamayanlar: ${kacan.map((o) => `${o.ad} [${k0Sonuc.get(o)!.map((a) => `${a.sinif} ${a.skor.toFixed(2)}`).join(', ') || 'hiçbir şey'}]`).join(' · ')}`);
      }

      // --- K1 renk: sınıf adı renk olan klasörler ---
      const renkOrnek = ornekler.filter((o) => (RENKLER as readonly string[]).includes(o.sinif));
      if (renkOrnek.length) {
        let d = 0, belirsiz = 0;
        for (const o of renkOrnek) {
          c.width = o.goruntu.width;
          c.height = o.goruntu.height;
          const ctx = c.getContext('2d', { willReadFrequently: true })!;
          ctx.drawImage(o.goruntu, 0, 0);
          const r = baskinRenk(ctx.getImageData(0, 0, c.width, c.height));
          if (r.renk === null) belirsiz++;
          else if (r.renk === (o.sinif as Renk)) d++;
        }
        yaz(`K1 renk doğruluğu: ${yuzde(d / renkOrnek.length)} · belirsiz: ${yuzde(belirsiz / renkOrnek.length)} (${renkOrnek.length} foto; ${RENKLER.map((r) => RENK_ADI[r]).join(', ')})`);
      }

      // --- K1 şekil: klasör adı ucgen/kare/daire; fotoğrafın ortası (%80) 160 px'e küçültülür (Göster ekranıyla aynı) ---
      const sekilOrnek = ornekler.filter((o) => SEKIL_KLASOR[o.sinif]);
      if (sekilOrnek.length) {
        let d = 0, belirsiz = 0;
        const sureler: number[] = [], yanlislar: string[] = [], nedenler: Record<string, number> = {};
        for (const o of sekilOrnek) {
          const G = o.goruntu.width, Y = o.goruntu.height, olcek = 160 / Math.max(G, Y) / 0.8;
          c.width = Math.round(G * 0.8 * olcek);
          c.height = Math.round(Y * 0.8 * olcek);
          const ctx = c.getContext('2d', { willReadFrequently: true })!;
          ctx.drawImage(o.goruntu, G * 0.1, Y * 0.1, G * 0.8, Y * 0.8, 0, 0, c.width, c.height);
          const t = performance.now();
          const r = sekilBul(ctx.getImageData(0, 0, c.width, c.height));
          sureler.push(performance.now() - t);
          if (r.sekil === null) {
            belirsiz++;
            nedenler[r.neden ?? '?'] = (nedenler[r.neden ?? '?'] ?? 0) + 1;
          } else if (r.sekil === SEKIL_KLASOR[o.sinif]) d++;
          else yanlislar.push(`${o.ad} → ${r.sekil} (y${r.yuvarlaklik.toFixed(2)} d${r.doluluk.toFixed(2)})`);
        }
        const karar = sekilOrnek.length - belirsiz;
        yaz(`K1 şekil: doğru ${yuzde(d / sekilOrnek.length)} · karar vermedi ${yuzde(belirsiz / sekilOrnek.length)} ${JSON.stringify(nedenler)} · karar verdiğinde doğru ${yuzde(d / Math.max(1, karar))} · ${ms(ort(sureler))}/foto (${sekilOrnek.length} foto)`);
        if (yanlislar.length) yaz(`   Yanlışlar: ${yanlislar.join(' · ')}`);
      }

      // --- K2: 1/5/20 fotoğrafla öğrenme eğrisi (eğitimsiz, prototip) ---
      const k2Sinif = siniflar.filter((s) => !(RENKLER as readonly string[]).includes(s) && !SEKIL_KLASOR[s]);
      if (k2Sinif.length >= 2) {
        yaz(`K2 öğrenme eğrisi (${k2Sinif.length} sınıf; her sınıftan k foto öğret, kalanlarla sına; 5 farklı bölme ortalaması):`);
        for (const k of [1, 5, 10, 20]) {
          const dogrular: number[] = [], bilinmiyor: number[] = [], acikDogru: number[] = [];
          for (let tohum = 1; tohum <= 5; tohum++) {
            const prot: Prototip[] = [];
            const test: Ornek[] = [];
            for (const s of k2Sinif) {
              const os = karistir(ornekler.filter((o) => o.sinif === s), tohum * 7919 + s.length);
              if (os.length <= k) continue;
              prot.push({ ad: s, gommeler: os.slice(0, k).map((o) => gommeler.get(o)!) });
              test.push(...os.slice(k));
            }
            if (prot.length < 2) continue;
            let d = 0, b = 0, ad2 = 0;
            for (const o of test) {
              const kapali = siniflandir(gommeler.get(o)!, prot, -1, 0); // en yakın sınıf (eşiksiz)
              const acik = siniflandir(gommeler.get(o)!, prot); // ürün ayarı: eşik + fark
              if (kapali.ad === o.sinif) d++;
              if (acik.ad === null) b++;
              else if (acik.ad === o.sinif) ad2++;
            }
            dogrular.push(d / test.length);
            bilinmiyor.push(b / test.length);
            acikDogru.push(ad2 / Math.max(1, test.length - b));
          }
          if (dogrular.length) {
            yaz(`   ${String(k).padStart(2)} foto: doğruluk ${yuzde(ort(dogrular))} · ürün ayarında "emin değilim" ${yuzde(ort(bilinmiyor))}, emin olduğunda doğru ${yuzde(ort(acikDogru))}`);
          } else {
            yaz(`   ${String(k).padStart(2)} foto: yeterli fotoğraf yok`);
          }
        }
      }
      // Eşik taraması (20 foto): "emin değilim" oranı ile emin olunca doğruluk arasındaki denge.
      if (k2Sinif.length >= 2) {
        yaz('K2 eşik taraması (20 foto, 5 bölme): eşik/fark → emin değilim · emin olunca doğru');
        for (const esik of [0.4, 0.45, 0.5, 0.55, 0.6]) {
          const satir: string[] = [];
          for (const fark of [0, 0.01, 0.02, 0.03]) {
            const bil: number[] = [], dog: number[] = [];
            for (let tohum = 1; tohum <= 5; tohum++) {
              const prot: Prototip[] = [];
              const test: Ornek[] = [];
              for (const s of k2Sinif) {
                const os = karistir(ornekler.filter((o) => o.sinif === s), tohum * 7919 + s.length);
                if (os.length <= 20) continue;
                prot.push({ ad: s, gommeler: os.slice(0, 20).map((o) => gommeler.get(o)!) });
                test.push(...os.slice(20));
              }
              let b = 0, d = 0;
              for (const o of test) {
                const r = siniflandir(gommeler.get(o)!, prot, esik, fark);
                if (r.ad === null) b++;
                else if (r.ad === o.sinif) d++;
              }
              bil.push(b / test.length);
              dog.push(d / Math.max(1, test.length - b));
            }
            satir.push(`${fark}: ${yuzde(ort(bil))}·${yuzde(ort(dog))}`);
          }
          yaz(`   ${esik.toFixed(2)} → ${satir.join('  |  ')}`);
        }
      }
      yaz('Bitti.');
    } catch (e) {
      yaz(`HATA: ${e instanceof Error ? e.message : String(e)}`);
      console.error(e);
    } finally {
      setCalisiyor(false);
    }
  };

  return (
    <div className="panel">
      <main className="panel-govde">
        <section className="p-kart">
          <h1>Yapay zekâ ölçümü</h1>
          <p className="p-not">
            Bu cihazda modellerin hızını ve etiketli fotoğraflardaki doğruluğunu ölçer. Fotoğraflar bu sekmeden çıkmaz.
            Klasör yapısı: <code>set/elma/1.jpg</code>, <code>set/kalem/…</code>; renk ölçümü için <code>set/kirmizi/…</code>; şekil ölçümü
            için <code>set/ucgen/…</code>, <code>set/kare/…</code>, <code>set/daire/…</code>.
          </p>
          <div className="p-satir">
            <label className="p-dugme ikincil">
              Fotoğraf klasörü seç
              <input
                type="file"
                multiple
                accept="image/*"
                hidden
                webkitdirectory=""
                onChange={(e) => void dosyalardanYukle(e.target.files)}
              />
            </label>
            {import.meta.env.DEV && (
              <button className="p-dugme ikincil" onClick={() => void yerelSetiYukle()}>
                Yerel test setini yükle (geliştirme)
              </button>
            )}
            <button className="p-dugme" disabled={calisiyor} onClick={() => void calistir()}>
              {calisiyor ? 'Ölçülüyor…' : 'Ölçümü başlat'}
            </button>
            <a className="p-dugme ikincil" href="#/">
              Çocuk ekranı
            </a>
          </div>
        </section>
        <KameraylaCek ekle={(o) => setOrnekler((l) => [...l, o])} yaz={yaz} />
        <section className="p-kart">
          <pre className="olcum-gunluk" aria-live="polite">{gunluk.join('\n') || 'Henüz ölçüm yok.'}</pre>
        </section>
      </main>
    </div>
  );
}
