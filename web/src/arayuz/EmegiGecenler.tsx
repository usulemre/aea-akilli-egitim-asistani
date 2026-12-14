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
      <h2>Öğretmen karakteri</h2>
      <p>
        Bu çalışma, Stan'in{' '}
        <a href="https://sketchfab.com/3d-models/doctor-c15984fb185f4f34baf164c44d04dc34" target="_blank" rel="noreferrer noopener">
          "Doctor"
        </a>{' '}
        modeline (
        <a href="https://sketchfab.com/Stas_SayHallo" target="_blank" rel="noreferrer noopener">
          sketchfab.com/Stas_SayHallo
        </a>
        ) dayanır; lisans{' '}
        <a href="http://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer noopener">
          CC-BY 4.0
        </a>
        . Değişiklikler: stetoskop çıkarıldı, dokular küçültüldü, duruş ve bütün hareketler (el sallama, bakma, anlatma,
        sevinme) bu projede kodla eklendi; ana sayfadaki resim bu modelden çizildi.
      </p>
      <h2>Sınıf</h2>
      <p>
        Bu çalışma, Mumladze28'in{' '}
        <a href="https://sketchfab.com/3d-models/lowpoly-stylized-classroom-35762c5a787e40c8b1daae410c1429de" target="_blank" rel="noreferrer noopener">
          "LowPoly Stylized Classroom"
        </a>{' '}
        modeline (
        <a href="https://sketchfab.com/Mumladze28" target="_blank" rel="noreferrer noopener">
          sketchfab.com/Mumladze28
        </a>
        ) dayanır; lisans{' '}
        <a href="http://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer noopener">
          CC-BY 4.0
        </a>
        . Değişiklikler: ön sıralar ve öğretmen masası çıkarıldı, dokular küçültüldü.
      </p>
      <h2>Işık ve sesler</h2>
      <p>
        Sahnedeki ortam ışığı Poly Haven'ın{' '}
        <a href="https://polyhaven.com/a/school_hall" target="_blank" rel="noreferrer noopener">
          "School Hall"
        </a>{' '}
        HDRI'ıdır (Dimitrios Savva ve Jarod Guest, CC0). Nesneyi alma, bırakma ve doğru cevap sesleri Kenney'in{' '}
        <a href="https://kenney.nl/assets/interface-sounds" target="_blank" rel="noreferrer noopener">
          "Interface Sounds"
        </a>{' '}
        paketindendir (CC0); AAC biçimine çevrildi.
      </p>
      <h2>VR</h2>
      <p>
        Pencerelerin dışındaki bahçe Poly Haven'ın{' '}
        <a href="https://polyhaven.com/a/suburban_garden" target="_blank" rel="noreferrer noopener">
          "Suburban Garden"
        </a>{' '}
        fotoğrafıdır (Dimitrios Savva ve Jarod Guest, CC0). VR'daki kuş sesleri ezwa'nın{' '}
        <a href="https://commons.wikimedia.org/wiki/File:Birds_singing_in_garden.ogg" target="_blank" rel="noreferrer noopener">
          "Birds singing in garden"
        </a>{' '}
        kaydıdır (Wikimedia Commons, kamu malı). VR'daki el modeli Immersive Web'in{' '}
        <a href="https://github.com/immersive-web/webxr-input-profiles" target="_blank" rel="noreferrer noopener">
          WebXR Input Profiles
        </a>{' '}
        projesinden "generic-hand" modelidir (Copyright 2019 Amazon, MIT lisansı); ten rengine boyandı. Çocuğun VR'da
        aşağı bakınca gördüğü kendi bedeni Quaternius'un{' '}
        <a href="https://quaternius.com" target="_blank" rel="noreferrer noopener">
          "Universal Base Characters"
        </a>{' '}
        paketindeki temel karakterdir (CC0); kıyafetleri AEA'da boyandı.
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
