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
    <div className="sayfa">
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
      <button className="buyuk-dugme ikincil" onClick={geri}>
        ← Geri
      </button>
    </div>
  );
}
