import { useEffect, useRef, useState } from 'react';
import { BEKLEME_MS, BEKLEME_PX, elDurumu } from '../oyun/elDurumu';
import { elHazirla, elSec, ElYorumlayici } from '../yz/el';
import type { ElTercihi } from './elTercihi';
import { kameraHataMetni, kameraKapat } from '../yz/kamera';

/**
 * Kamerayla el kontrolü: ön kamerayı açar, eli izler, ekranda büyük bir imleç çizer.
 * Sahnedeki nesneler ElSurucu ile, ekrandaki düğmeler (Tekrar dinle, Tekrar oyna…) doğrudan buradan kullanılır.
 * Görüntü cihazdan çıkmaz; köşedeki küçük önizleme yalnız çocuğun kendini görmesi içindir.
 */

/** İmlecin altındaki tıklanabilir DOM öğesi (sahne tuvali hariç). */
function dugmeBul(x: number, y: number): HTMLElement | null {
  const e = document.elementFromPoint(x, y);
  const d = e?.closest('button, a[href], [role="button"]');
  return d instanceof HTMLElement && !d.hasAttribute('disabled') ? d : null;
}

export function ElKontrol({ tercih }: { tercih: ElTercihi }) {
  const video = useRef<HTMLVideoElement>(null);
  const imlec = useRef<HTMLDivElement>(null);
  const [durum, setDurum] = useState<'yukleniyor' | 'hazir' | 'el_yok' | 'hata'>('yukleniyor');
  const [hata, setHata] = useState<string | null>(null);

  useEffect(() => {
    let kapandi = false;
    let akis: MediaStream | null = null;
    let cerceve = 0;
    const yorum = new ElYorumlayici(tercih);
    const dugmeBekleme = { x: 0, y: 0, t: 0, hedef: null as HTMLElement | null };
    let sonDurum = '';
    let sonVideoZamani = -1;
    const olcum = { kare: 0, toplamMs: 0, bas: performance.now() };
    elDurumu.aktif = true;
    elDurumu.beklemeAcik = tercih.bekleyerek;
    document.body.classList.add('el-modu');

    const durumYaz = (d: typeof durum) => {
      if (d !== sonDurum) {
        sonDurum = d;
        setDurum(d);
      }
    };

    (async () => {
      try {
        const [model, a] = await Promise.all([
          elHazirla(),
          navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } } }),
        ]);
        akis = a;
        const v = video.current!;
        if (kapandi) return kameraKapat(akis, v);
        v.srcObject = akis;
        v.muted = true;
        v.playsInline = true;
        await v.play();

        const dongu = () => {
          if (kapandi) return;
          cerceve = requestAnimationFrame(dongu);
          if (v.readyState < 2 || v.currentTime === sonVideoZamani) return; // yeni kare yoksa model çalışmaz
          sonVideoZamani = v.currentTime;
          const t = performance.now();
          const sonuc = model.detectForVideo(v, t);
          olcum.kare++;
          olcum.toplamMs += performance.now() - t;
          const noktalar = elSec(sonuc, tercih.el);
          const c = yorum.besle(noktalar, t, v.videoWidth / v.videoHeight || 4 / 3);
          const px = c.imlec ? { x: c.imlec.x * innerWidth, y: c.imlec.y * innerHeight } : null;
          elDurumu.imlec = px;
          elDurumu.cimdik = c.cimdik;
          durumYaz(px ? 'hazir' : 'el_yok');

          // Düğme üstündeyse olay düğmeye gider (çimdik = tıklama); değilse sahneye.
          const dugme = px ? dugmeBul(px.x, px.y) : null;
          if (c.olay === 'tut' && dugme) dugme.click();
          else if (c.olay) elDurumu.olaylar.push(c.olay);

          let dugmeOran = 0;
          if (tercih.bekleyerek && px) {
            if (dugme !== dugmeBekleme.hedef || Math.hypot(px.x - dugmeBekleme.x, px.y - dugmeBekleme.y) > BEKLEME_PX) {
              Object.assign(dugmeBekleme, { x: px.x, y: px.y, t: t, hedef: dugme });
            }
            if (dugme) {
              dugmeOran = Math.min(1, (t - dugmeBekleme.t) / BEKLEME_MS);
              if (dugmeOran >= 1) {
                dugme.click();
                dugmeBekleme.t = t + 1500;
              }
            }
          }

          const el = imlec.current;
          if (el) {
            el.hidden = !px;
            if (px) el.style.transform = `translate(${px.x}px, ${px.y}px)`;
            el.classList.toggle('cimdik', c.cimdik);
            el.classList.toggle('hedefte', !!dugme || !!elDurumu.hover);
            // Çimdik yaklaştıkça ve bekleme ilerledikçe halka dolar.
            const yakinlik = Math.max(0, Math.min(1, (tercih.birakEsik - c.oran) / (tercih.birakEsik - tercih.tutEsik)));
            el.style.setProperty('--dolum', String(Math.max(dugmeOran, elDurumu.bekleme, c.cimdik ? 1 : yakinlik * 0.6)));
          }
          if (import.meta.env.DEV && performance.now() - olcum.bas > 5000) {
            (window as unknown as { __elOlcum: unknown }).__elOlcum = {
              model_ms: +(olcum.toplamMs / olcum.kare).toFixed(1),
              kare_sn: +((olcum.kare * 1000) / (performance.now() - olcum.bas)).toFixed(1),
            };
            Object.assign(olcum, { kare: 0, toplamMs: 0, bas: performance.now() });
          }
        };
        dongu();
      } catch (e) {
        if (kapandi) return;
        setHata(kameraHataMetni(e));
        durumYaz('hata');
      }
    })();

    return () => {
      kapandi = true;
      cancelAnimationFrame(cerceve);
      kameraKapat(akis, video.current);
      Object.assign(elDurumu, { aktif: false, imlec: null, cimdik: false, olaylar: [], hover: null, bekleme: 0 });
      document.body.classList.remove('el-modu');
    };
  }, [tercih]);

  return (
    <>
      <div className="el-kamera" aria-live="polite">
        <video ref={video} className="el-onizleme" hidden={!tercih.onizleme} aria-hidden="true" />
        <span className="el-durum">
          📷 Kamera açık ·{' '}
          {durum === 'yukleniyor' ? 'Hazırlanıyor…' : durum === 'el_yok' ? 'Elini kameraya göster' : durum === 'hata' ? hata : '✋ El hazır'}
        </span>
      </div>
      <div ref={imlec} className="el-imlec" hidden aria-hidden="true" />
    </>
  );
}
