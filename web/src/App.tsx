import { lazy, Suspense, useEffect, useState } from 'react';
import { ETKINLIKLER } from './etkinlik/yukle';
import type { Etkinlik } from './etkinlik/sema';
import { kayitlariYukle, konus, sesiEtkinlestir, turkceSesVarMi } from './ses/ses';

// 3D sahne (three.js + fizik) ayrı parçada: başlangıç ve menü anında açılır.
const EtkinlikEkrani = lazy(() => import('./arayuz/EtkinlikEkrani').then((m) => ({ default: m.EtkinlikEkrani })));

type Ekran = { tur: 'baslangic' } | { tur: 'menu' } | { tur: 'etkinlik'; etkinlik: Etkinlik; tur_no: number };

export function App() {
  const [ekran, setEkran] = useState<Ekran>({ tur: 'baslangic' });

  useEffect(() => {
    void kayitlariYukle();
  }, []);

  if (ekran.tur === 'baslangic') {
    return (
      <div className="baslangic">
        <h1>AEA</h1>
        <p className="alt-baslik">Akıllı Eğitim Asistanı</p>
        <button
          className="basla-dugme"
          autoFocus
          onClick={() => {
            // Ses ve konuşma ancak bir kullanıcı hareketinden sonra açılabilir (özellikle iOS).
            sesiEtkinlestir();
            setEkran({ tur: 'menu' });
            window.setTimeout(() => konus('Merhaba! Bir oyun seç.'), 250);
          }}
        >
          ▶ Başla
        </button>
      </div>
    );
  }

  if (ekran.tur === 'menu') {
    return (
      <div className="menu">
        <h1 className="menu-baslik">Bir oyun seç</h1>
        {!turkceSesVarMi() && (
          <p className="uyari" role="note">
            Bu cihazda Türkçe ses bulunamadı. Yönergeler ekranda yazılı olarak görünecek.
          </p>
        )}
        <ul className="kartlar">
          {ETKINLIKLER.map((e) => (
            <li key={e.id}>
              <button
                className="kart"
                onClick={() => setEkran({ tur: 'etkinlik', etkinlik: e, tur_no: 0 })}
                onFocus={() => konus(e.baslik)}
                onMouseEnter={() => konus(e.baslik)}
              >
                <span className="kart-simge" aria-hidden="true">
                  {e.simge}
                </span>
                <span className="kart-baslik">{e.baslik}</span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    );
  }

  return (
    <Suspense fallback={<div className="yukleniyor" role="status">Hazırlanıyor…</div>}>
      <EtkinlikEkrani
      // tur_no değişince bileşen sıfırdan kurulur (tekrar oyna).
      key={`${ekran.etkinlik.id}-${ekran.tur_no}`}
      etkinlik={ekran.etkinlik}
      tekrar={() => setEkran({ ...ekran, tur_no: ekran.tur_no + 1 })}
      menuyeDon={() => setEkran({ tur: 'menu' })}
      />
    </Suspense>
  );
}
