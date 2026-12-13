import { useEffect, useState } from 'react';
import { api } from '../api/istemci';

interface Kayit {
  ad_tr: string;
  kaynak: string;
  kaynak_url: string;
  lisans: string;
  yazar: string | null;
  atif_metni: string | null;
}

const KAYNAK_ADI: Record<string, string> = { polyhaven: 'Poly Haven' };

/** Kullanılan 3D modellerin kaynakları, yazarları ve lisansları (CC-BY için zorunlu atıf burada). */
export function EmegiGecenler({ geri }: { geri: () => void }) {
  const [liste, setListe] = useState<Kayit[] | null>(null);
  const [hata, setHata] = useState(false);
  useEffect(() => {
    api<Kayit[]>('/api/emegi-gecenler').then(setListe, () => setHata(true));
  }, []);

  return (
    <main className="sayfa">
      <h1>Emeği geçenler</h1>
      <p>
        AEA açık kaynaklıdır. Kodla çizilen nesneler dışında kullanılan 3D modeller aşağıdaki kaynaklardan, lisanslarına
        uygun olarak alınmıştır.
      </p>
      {hata && <p className="uyari">Liste şu an yüklenemedi.</p>}
      {liste && liste.length === 0 && <p>Henüz dış kaynaklı model kullanılmıyor.</p>}
      {liste && liste.length > 0 && (
        <table className="tablo">
          <thead>
            <tr>
              <th>Nesne</th>
              <th>Kaynak</th>
              <th>Yazar</th>
              <th>Lisans</th>
            </tr>
          </thead>
          <tbody>
            {liste.map((k) => (
              <tr key={k.kaynak_url}>
                <td>{k.ad_tr}</td>
                <td>
                  <a href={k.kaynak_url} target="_blank" rel="noreferrer noopener">
                    {KAYNAK_ADI[k.kaynak] ?? k.kaynak}
                  </a>
                </td>
                <td>{k.yazar ?? '—'}</td>
                <td>{k.atif_metni ?? k.lisans}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <p className="kucuk">3D model araması Powered by Poly Haven.</p>
      <h2>Rehber karakter</h2>
      <p>
        Rehber öğretmen MakeHuman topluluğunun CC0 varlıklarıyla (insan modeli, deri, saç, kıyafet; yüz ifadeleri
        "Faceunits 01") MPFB ile üretildi:{' '}
        <a href="http://www.makehumancommunity.org" target="_blank" rel="noreferrer noopener">
          makehumancommunity.org
        </a>
        . Hareketleri Quaternius'un Universal Animation Library paketinden (
        <a href="https://quaternius.com" target="_blank" rel="noreferrer noopener">
          quaternius.com
        </a>
        ), CC0.
      </p>
      <h2>VR odası</h2>
      <p>
        Mobilyalar, bitkiler, oyuncak ördek ve parke Poly Haven'dan (
        <a href="https://polyhaven.com" target="_blank" rel="noreferrer noopener">
          polyhaven.com
        </a>
        ), CC0: Kuutti Siitonen, Amin, Patrik Pangerl, Rico Cilliers, James Ray Cock, Plat251, Dario Barresi ve Charlotte
        Baglioni. Duvar resimleri, çerçeveler ve halılar kodla çizilmiştir.
      </p>
      <h2>Yazı tipi</h2>
      <p>
        VR ekranındaki yazılar Roboto yazı tipiyle çizilir: Copyright 2011 Google Inc., Apache License 2.0 (
        <a href={`${import.meta.env.BASE_URL}yazitipi/LICENSE-Roboto.txt`} target="_blank" rel="noreferrer noopener">
          lisans metni
        </a>
        ). Türkçe harfler için yeniden işlenmiş (MSDF) biçimde kullanılır.
      </p>
      <button className="buyuk-dugme ikincil" onClick={geri}>
        ← Geri
      </button>
    </main>
  );
}
