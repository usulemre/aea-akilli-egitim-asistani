import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import type { Etkinlik } from '../etkinlik/sema';
import { Oyun, useDurum } from '../oyun/oyun';
import { Sahne } from '../sahne/Sahne';
import { sustur } from '../ses/ses';
import { denemeKaydet } from '../ilerleme/kayit';
import { elTercihiAl, elTercihiKaydet, type ElTercihi } from './elTercihi';
import { taramaAcikMi, taramaSaglayici } from './tarama';
import { useVrAcik, vrDestekleniyor, vrModulu } from '../sahne/vrDurum';
import { Simge } from './Simge';

// El takibi modeli ve MediaPipe yalnız ✋ açılınca yüklenir.
const ElKontrol = lazy(() => import('./ElKontrol').then((m) => ({ default: m.ElKontrol })));

interface Props {
  etkinlik: Etkinlik;
  /** VR içi menüde seçilebilecek (3D) etkinlikler. */
  etkinlikler?: Etkinlik[];
  menuyeDon: () => void;
}

export function EtkinlikEkrani({ etkinlik: ilk, etkinlikler = [], menuyeDon }: Props) {
  // Tekrar ve VR menüsünden seçim ekranı yeniden kurmadan yapılır: 3D tuval (ve açık VR oturumu) korunur,
  // yalnız oyun ve sahnenin içi yenilenir.
  const [aktif, setAktif] = useState({ etkinlik: ilk, no: 0 });
  const etkinlik = aktif.etkinlik;
  const tekrar = useCallback(() => setAktif((a) => ({ ...a, no: a.no + 1 })), []);
  const sec = useCallback((e: Etkinlik) => setAktif((a) => ({ etkinlik: e, no: a.no + 1 })), []);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const oyun = useMemo(() => new Oyun(etkinlik), [aktif]);
  // Geliştirmede hata ayıklama için: konsoldan __oyun.al() ile durum okunur.
  if (import.meta.env.DEV) (window as unknown as { __oyun: Oyun }).__oyun = oyun;

  const [hazir, setHazir] = useState(false);
  // Kamerayla el kontrolü: çocuğun/öğretmenin tercihi cihazda hatırlanır.
  const [elModu, setElModu] = useState(() => localStorage.getItem('aea.elModu') === '1');
  const [elTercihi] = useState<ElTercihi>(elTercihiAl);
  const elDegistir = () => {
    const yeni = !elModu;
    localStorage.setItem('aea.elModu', yeni ? '1' : '0');
    elTercihiKaydet({});
    setElModu(yeni);
  };
  const sahneHazir = useCallback(() => setHazir(true), []);

  // VR: cihaz destekliyorsa VR parçası arka planda yüklenir; düğmeye basılınca oturum hemen istenir.
  const [vr, setVr] = useState<Awaited<ReturnType<typeof vrModulu>> | null>(null);
  const vrAcik = useVrAcik();
  useEffect(() => {
    let iptal = false;
    void vrDestekleniyor().then((d) => d && vrModulu().then((m) => !iptal && setVr(m)));
    return () => {
      iptal = true;
    };
  }, []);
  useEffect(() => {
    // VR'a girince yönerge gözlükte de duyulsun.
    if (vrAcik) oyun.yonergeyiOku();
  }, [vrAcik, oyun]);

  // Sahne hazır olunca yönergeyi oku; çıkışta sesi ve zamanlayıcıları temizle.
  useEffect(() => {
    if (!hazir) return;
    const z = window.setTimeout(() => oyun.yonergeyiOku(), 400);
    return () => window.clearTimeout(z);
  }, [oyun, hazir]);
  useEffect(
    () => () => {
      // Çıkışta deneme kaydı: tamamlandıysa süre bitişe kadar; değilse en az bir etkileşim olduysa 'yarım'.
      const d = oyun.al();
      const etkilesimOldu = d.bitti || d.yanlisSayisi > 0 || Object.keys(d.yerlesen).length > 0 || d.odak !== null;
      if (etkilesimOldu) {
        denemeKaydet({
          etkinlik_id: oyun.etkinlik.id,
          sonuc: d.bitti ? 'tamamlandi' : 'yarim',
          sure_ms: (oyun.bitisZamani ?? Date.now()) - oyun.baslangicZamani,
          yanlis_sayisi: d.yanlisSayisi,
          ipucu_sayisi: d.ipucuSayisi,
          girdi: oyun.girdi,
        });
      }
      oyun.kapat();
      sustur();
    },
    [oyun],
  );

  // İpucu: belirli süre etkileşim yoksa yönergeyi tekrarla ve hedefi parlat.
  useEffect(() => {
    const z = window.setInterval(() => {
      const d = oyun.al();
      if (!d.bitti && Date.now() - d.sonEtkilesim > etkinlik.zorluk.ipucu_sn * 1000) oyun.ipucuVer();
    }, 1000);
    return () => window.clearInterval(z);
  }, [oyun, etkinlik.zorluk.ipucu_sn]);

  useKlavye(oyun);

  // Tek tuş tarama: nesneler (tutarken kaplar) sırayla vurgulanır; tuş al/bırak/seç yapar (useKlavye).
  useEffect(() => {
    taramaSaglayici(() => {
      const d = oyun.al();
      if (d.bitti) return false;
      if (d.tutulan) oyun.kapGez(1);
      else oyun.nesneGez(1);
      return true;
    });
    return () => taramaSaglayici(null);
  }, [oyun]);

  const bitti = useDurum(oyun, (d) => d.bitti);
  // Başarı kartı biraz gecikmeyle açılır: çocuk önce sonucu (topun sepette olduğunu) görsün.
  const [kartAcik, setKartAcik] = useState(false);
  useEffect(() => setKartAcik(false), [oyun]);
  useEffect(() => {
    if (!bitti) return;
    const z = window.setTimeout(() => setKartAcik(true), 1200);
    return () => window.clearTimeout(z);
  }, [bitti]);
  const mesaj = useDurum(oyun, (d) => d.mesaj);
  const tutuluyor = useDurum(oyun, (d) => d.tutulan !== null);

  return (
    <div className="etkinlik">
      <header className="ust-cubuk">
        <button className="yuvarlak-dugme" onClick={menuyeDon} aria-label="Etkinliklere dön" title="Etkinliklere dön">
          <Simge ad="ev" />
        </button>
        {/* Yönerge ekranın başlığıdır (h1); değişince ekran okuyucu okur. */}
        <h1 className="yonerge" aria-live="polite">
          {etkinlik.yonerge}
        </h1>
        <button
          className={`yuvarlak-dugme${elModu ? ' secili' : ''}`}
          onClick={elDegistir}
          aria-pressed={elModu}
          aria-label={elModu ? 'Kamerayla el kontrolünü kapat' : 'Kamerayla elle oyna'}
          title="Kamerayla elle oyna"
        >
          <Simge ad="el" />
        </button>
        {vr && (
          <button className="yuvarlak-dugme" onClick={() => void vr.vrGir()} aria-label="VR gözlükle oyna" title="VR gözlükle oyna">
            <Simge ad="vr" />
          </button>
        )}
        <button className="dinle-dugme" onClick={() => oyun.yonergeyiOku()} aria-label="Yönergeyi tekrar dinle">
          <Simge ad="ses" /> <span>Tekrar dinle</span>
        </button>
      </header>

      <main className="sahne-alani">
        <Sahne
          oyun={oyun}
          hazir={sahneHazir}
          el={elModu && !vrAcik}
          vrSarici={vr?.VrSarici}
          vrPanel={vr && <vr.VrPanel oyun={oyun} etkinlikler={etkinlikler} sec={sec} tekrar={tekrar} />}
        />
        {elModu && (
          <Suspense fallback={null}>
            <ElKontrol tercih={elTercihi} />
          </Suspense>
        )}
        {!hazir && (
          <div className="sahne-yukleniyor" role="status">
            Hazırlanıyor…
          </div>
        )}
        {mesaj && !kartAcik && (
          <div key={mesaj.no} className={`baloncuk baloncuk-${mesaj.tur}`} role="status">
            {mesaj.tur !== 'yanlis' && mesaj.tur !== 'ipucu' && <Simge ad="yildiz" dolu boyut={26} />}
            {mesaj.tur === 'ipucu' && <Simge ad="bilgi" boyut={26} />}
            <span>{mesaj.metin}</span>
          </div>
        )}
        <p className="klavye-ipucu" aria-hidden="true">
          {taramaAcikMi()
            ? etkinlik.sablon === 'bul'
              ? 'Tek tuş: istediğin yanınca bas'
              : tutuluyor
                ? 'Tek tuş: koyacağın yer yanınca bas'
                : 'Tek tuş: alacağın şey yanınca bas'
            : elModu
            ? etkinlik.sablon === 'bul'
              ? 'El: parmaklarını birleştir = seç'
              : 'El: parmaklarını birleştir = al · elini aç = bırak'
            : etkinlik.sablon === 'bul'
            ? 'Klavye: ← → seç · Boşluk/Enter tamam'
            : tutuluyor
              ? 'Klavye: ← → kap seç · Boşluk/Enter bırak · Esc vazgeç'
              : 'Klavye: ← → seç · Boşluk/Enter al'}
        </p>
      </main>

      {kartAcik && (
        <div className="bitis" role="dialog" aria-modal="true" aria-label="Etkinlik tamamlandı">
          <div className="bitis-kart">
            <div className="bitis-yildizlar" aria-hidden="true">
              <Simge ad="yildiz" dolu boyut={64} />
              <Simge ad="yildiz" dolu boyut={92} />
              <Simge ad="yildiz" dolu boyut={64} />
            </div>
            <p className="bitis-baslik">Aferin!</p>
            <p className="bitis-metin">{etkinlik.geri_bildirim.dogru}</p>
            <div className="bitis-dugmeler">
              <button className="buyuk-dugme" onClick={tekrar} autoFocus>
                <Simge ad="tekrar" /> Tekrar oyna
              </button>
              <button className="buyuk-dugme ikincil" onClick={menuyeDon}>
                <Simge ad="ev" /> Etkinlikler
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * Klavye ve tek tuş denetimi (fare kullanamayan çocuklar için):
 * ← → / Tab: nesneler (tutarken kaplar) arasında gez · Boşluk/Enter: al, bırak, seç · Esc: vazgeç · R: tekrar dinle.
 */
function useKlavye(oyun: Oyun) {
  useEffect(() => {
    const tus = (e: KeyboardEvent) => {
      const d = oyun.al();
      if (d.bitti) return;
      // Butonlar odaktayken Enter/Boşluk butona ait olsun.
      if (e.target instanceof HTMLButtonElement && (e.key === 'Enter' || e.key === ' ')) return;
      if (['ArrowRight', 'ArrowLeft', 'ArrowUp', 'ArrowDown', 'Tab', 'Enter', ' '].includes(e.key)) oyun.girdiBildir(taramaAcikMi() ? 'tarama' : 'klavye');

      const ileri = e.key === 'ArrowRight' || e.key === 'ArrowDown' || (e.key === 'Tab' && !e.shiftKey);
      const geri = e.key === 'ArrowLeft' || e.key === 'ArrowUp' || (e.key === 'Tab' && e.shiftKey);

      if (ileri || geri) {
        e.preventDefault();
        if (d.tutulan) oyun.kapGez(ileri ? 1 : -1);
        else oyun.nesneGez(ileri ? 1 : -1);
      } else if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        if (d.tutulan) oyun.birak(d.kapOdak);
        else if (!d.odak) oyun.nesneGez(1);
        else if (oyun.etkinlik.sablon === 'bul') oyun.sec(d.odak);
        else oyun.tut(d.odak);
      } else if (e.key === 'Escape') {
        if (d.tutulan) oyun.birak(null);
      } else if (e.key === 'r' || e.key === 'R') {
        oyun.yonergeyiOku();
      }
    };
    window.addEventListener('keydown', tus);
    return () => window.removeEventListener('keydown', tus);
  }, [oyun]);
}
