# AEA web uygulaması

React + Vite + Three.js (react-three-fiber) + Rapier fizik. Tüm işlemler tarayıcıda çalışır; sunucu gerekmez.

## Çalıştırma

```bash
cd web
npm install
npm run dev        # http://localhost:5173 (aynı ağdaki tablet/telefon için ekrandaki "Network" adresi)
npm run build      # dist/ klasörüne statik site
```

Gereksinim: Node.js 20.19+. Hesaplı kullanım (sınıf girişi, öğretmen paneli, katalog modelleri) için API'yi de çalıştırın: [api/README.md](../api/README.md). Vite `/api` ve `/depo` isteklerini `http://localhost:8000`'e yönlendirir (`AEA_API` ile değiştirilebilir). API yoksa uygulama misafir modunda yerleşik etkinliklerle çalışır.

- Çocuk ekranı: `/` · Öğretmen/yönetici paneli: `/#/panel`
- Çevrimdışı: Service Worker yalnız derlenmiş sürümde (`npm run build && npx vite preview`) etkindir.

## Yapı

| Klasör | İçerik |
|---|---|
| `src/etkinlik/sema.ts` | Etkinlik JSON şeması v0 + çalışma zamanı doğrulaması |
| `src/etkinlik/veri/*.json` | Etkinlikler (kod yazmadan yeni etkinlik eklenir) |
| `src/oyun/oyun.ts` | Etkinlik motoru: `işaret / tut / bırak / seç` olaylarını kurallara göre değerlendirir |
| `src/oyun/fizik.ts` | Nesne hareketi (tutma, taşıma, mıknatıslı bırakma, geri gönderme) |
| `src/sahne/` | 3D sahne, masa, kaplar, kodla üretilen modeller |
| `src/ses/ses.ts` | Sesli yönerge: kayıtlı dosya → yoksa tarayıcının Türkçe sesi; yumuşak efekt sesleri |
| `src/arayuz/` | Etkinlik ekranı, klavye denetimi, ipucu zamanlayıcısı, başarı kartı |
| `src/yz/` | Cihazda yapay zekâ: K0 MediaPipe nesne algılama, K1 renk (saf JS), K2 DINOv2 gömme + prototip, `tanici.ts` karar katmanı |
| `src/arayuz/GosterEkrani.tsx` | “Kameraya göster” etkinliği (kamera açık göstergesi, çerçeve, birkaç kare kararlılık, fotoğraf yedeği) |
| `src/panel/Tanima.tsx` | Öğretmen: fotoğraf çek → tanı; sunucuya yalnız gömme vektörü gider |
| `src/olcum/Olcum.tsx` | `/#/olcum` ölçüm sayfası: hız, bellek, K0/K1 doğruluğu, K2 öğrenme eğrisi ve eşik taraması |
| `public/ses/index.json` | Kayıtlı sesler: `{ "Topu al ve sepete koy.": "topu-al.ogg" }` |

## Denetimler

- **Fare / dokunma:** nesneye bas, sürükle, kabın üstünde bırak (mıknatıs yakın bırakılanı içine oturtur).
- **Klavye / tek tuş:** ← → (veya Tab) nesne seç → Boşluk/Enter al → ← → kap seç → Boşluk/Enter bırak · Esc vazgeç · R yönergeyi tekrar dinle.
- 15–20 sn etkileşim olmazsa yönerge tekrarlanır ve hedef nesne turuncu halkayla parlar.

## Yeni etkinlik ekleme

`src/etkinlik/veri/` içine yeni bir JSON dosyası koyun. Şablonlar: `bul`, `tasi`, `siniflandir`, `goster` (kamera; `hedef.goster = { nesne, renk? }`, nesne ve kap gerekmez). Alanlar için mevcut üç dosyaya ve `sema.ts`'e bakın; hatalı dosya uygulama açılırken açıklayıcı bir hatayla reddedilir.

## Yapay zekâ dosyaları ve ölçüm

- `npm run dev` / `npm run build` önce `scripts/yz-hazirla.mjs`'i çalıştırır: EfficientDet-Lite0 (Apache-2.0) ve DINOv2-small q8 (Apache-2.0) **sabit sürüm ve SHA-256** ile `public/modeller/`'e iner; MediaPipe ve ONNX Runtime WASM'ı `node_modules`'tan kopyalanır. Hepsi kendi sitemizden sunulur (~44 MB; yalnız kamera etkinliği açılınca iner, sonra önbellekte kalır).
- Kamera görüntüsü cihazda işlenir. Derlenmiş sürümde CSP `connect-src 'self'` ile sayfa başka adrese bağlanamaz; yayında aynı başlıklar `public/_headers` ile gönderilir.
- Ölçüm: `/#/olcum` → klasör seçin (`set/elma/*.jpg`, renk için `set/kirmizi/*.jpg`). Geliştirmede `AEA_TEST_SET=/yol/set npm run dev` ile klasör sunucudan okunur (yalnız `vite` geliştirme sunucusu, derlemeye girmez).

## Kamerayla el kontrolü

Etkinlik ekranındaki ✋ düğmesi ön kamerayı açar (görüntü cihazdan çıkmaz; köşede küçük önizleme ve “Kamera açık” yazısı görünür).
- Elini kameraya göster: ekrandaki büyük halka elini izler.
- Başparmak ile işaret parmağını birleştir: nesneyi al (Bul oyununda: seç). Elini aç: bırak (altında vurgulanan kaba düşer).
- Halka, parmaklar yaklaştıkça dolar; düğmelerin (Tekrar dinle, Tekrar oyna) üstünde çimdik = tıklama.
- Çimdik yapamayan çocuklar için bekleyerek seçim: `localStorage['aea.elAyari'] = '{"bekleyerek":true}'` (öğretmen paneli ayarı sonraki adımda). Halka 1,3 sn'de dolar.
- Hareket mantığı testleri: `npm run test:birim`.

İpucu: Yüz ve el iyi aydınlansın, el kameradan 40–80 cm uzakta olsun. Kameranın ortadaki %70'lik alanı tüm ekrana yayılır; kolu çok açmak gerekmez.

## VR (gözlük)

VR destekleyen tarayıcıda (Quest Browser) etkinlik ekranında 🥽 düğmesi görünür: aynı etkinlik, oturan çocuğa göre ayarlanmış sınıfta açılır. Çimdikle (ya da kumandanın kavrama/tetik tuşuyla) tutulur, el ile taşınır, bırakılınca mıknatıslı kaba yerleşir. Kod `src/sahne/vr.tsx` (ayrı parça, yalnız VR cihazında iner) ve `src/sahne/vrDurum.ts`.

- Gözlüksüz geliştirme: `npm run dev` ile açınca 🥽 düğmesi her zaman görünür ve Meta'nın öykünücüsü (IWER, MIT) açılır; eller ve baş sayfadaki panellerden fareyle yönetilir. Kumanda kipi için adrese `?kumanda=1` ekleyin. Öykünücü yalnız geliştirmede yüklenir, derlemeye girmez.
- Dış bağlantı yok: el eklem noktalarından çizilir; kumanda düzeni `public/xr-kumanda/`'dan okunur (kütüphanenin varsayılanı dış CDN'dir).
- VR paneli (`VrPanel`, @react-three/uikit): masanın arkasında göz hizasında; yönerge, başarı kartı ve etkinlik listesi. Seçim ve tekrar 3D tuvali yeniden kurmaz (VR oturumu kapanmasın diye).
- Yazı tipi: uikit'in hazır yazı tiplerinde Türkçe harfler eksik. `public/yazitipi/roboto-tr-*.json`, Roboto 2.138 (Apache-2.0) TTF'inden üretildi: `node scripts/yazitipi-uret.mjs <Roboto-Medium.ttf> <Roboto-Bold.ttf>` (TTF'ler depoda tutulmaz; googlefonts/roboto-2 v2.138 `roboto-unhinted.zip`). Yeni karakter gerekirse betikteki `KARAKTERLER`'e ekleyip yeniden üretin.
- Rehber (`sahne/Rehber.tsx`): beyaz önlüklü, güler yüzlü öğretmen; model `public/karakter/ogretmen.glb`: Stan'in "Doctor" modeli (Sketchfab, CC-BY 4.0, atıf `public/karakter/LICENSE.txt` ve Emeği geçenler sayfasında), stetoskop çıkarıldı, gltf-transform ile 20 MB → 1,1 MB. Modelin hazır hareketi yok; bütün hareketler kemiklere koddan verilir: düz duruş, nefes, başı ve gözleriyle çocuğa bakma, el sallama, konuşurken elleriyle anlatma, ara doğruda baş sallama, bitişte kollar havada sevinme. Çene kemiği yok, ağız açılmaz. Ana sayfadaki resim (`public/karakter/ogretmen-portre.webp`) aynı modelden çizildi. Ekranda ve VR'da gerçek boyda (1,65 m), masanın karşısında, hafif solda durur.
- Sınıf (`sahne/Sinif.tsx`): ekranda ve VR'da aynı stilize sınıf, `public/oda/sinif/sinif.glb` (Mumladze28, "LowPoly Stylized Classroom", Sketchfab, CC-BY 4.0; atıf `LICENSE.txt`'de ve Emeği geçenler sayfasında). Ön sıralar ve öğretmen masası işleme sırasında çıkarıldı (etkinlik masası ve öğretmen orada); 2,4 MB, ~75 bin üçgen. Tahta karşıda, öğretmen önünde durur. Masanın ahşap dokusu `sahne/ahsap.ts` (kodla).
- Işık ve görsel efektler: ortam ışığı `public/oda/isik/school_hall_1k.hdr` (Poly Haven, CC0, 1,7 MB; inene kadar three.js RoomEnvironment). Yalnız ekranda `sahne/Efektler.tsx` (@react-three/postprocessing): yumuşak ortam gölgesi (N8AO; dokunmatik ve ≤4 çekirdekli cihazlarda kapalı), hafif parıltı, vinyet, ACES ton eşleme, SMAA. VR'da kapalı (WebXR'de çalışmaz, Quest'te kare hızını düşürür).
- Ödül ve sesler: etkinlik bitince `sahne/Konfeti.tsx` masanın iki köşesinden konfeti patlatır (ekranda ve VR'da; hareketi azaltma tercihinde kapalı). Alma, bırakma, ara doğru, bitiş ve seçme sesleri `public/ses/efekt/*.m4a` (Kenney "Interface Sounds", CC0, toplam 28 KB, önbelleğe alınır); yüklenmezse eski sentez sesleri çalar. Olumsuz/uyarı sesi bilinçli olarak yok.
- VR'da "oradayım" hissi (`sahne/VrDuyular.tsx`, `sahne/vrEller.ts`):
  - Gerçek eller: Immersive Web "generic-hand" modeli (MIT, ten rengine boyandı), `public/xr-kumanda/generic-hand`; parmaklar el takibine göre bükülür.
  - Uzamsal ses (HRTF): öğretmenin kayıtlı sesi ağzından, alma/bırakma/doğru sesleri nesnenin yerinden gelir; baş dönünce ses de döner. Sistem sesiyle (speechSynthesis) okunan cümleler düz kalır. Başka kökenden gelen kayıtlar da düz çalar (CORS).
  - Ortam: pencerenin dışından kısık kuş sesleri (`public/ses/ortam`, kamu malı) ve hafif oda uğultusu (kodla); öğretmen konuşurken kısılır. Pencerelerden gerçek bir bahçe görünür (`public/oda/manzara`, Poly Haven CC0, ekranda da).
  - Dokunma: tutunca ve bırakınca kumanda kısa titrer, doğru yerleştirmede güçlü titrer. Avuçla masadaki nesneler itilebilir (avuçta görünmez kinematik küre; tutarken kapalı; bir karede 6 cm'den hızlı sıçramada itmez). Masadan düşen nesne yerine döner. Elle tutulan nesne elin yüksekliğini de izler.
  - Canlı öğretmen: ipucunda hedef nesneye bakar ve en yakın koluyla parmağını uzatıp gösterir; çocuk elini başının üstünde sallarsa o da el sallar.
  - Giriş: görüntü siyahtan yumuşakça açılır; kenarlar daha düşük çözünürlükte çizilir (foveation 0,5).
- Önbellek: VR parçası ve yazı tipleri ön önbelleğe girmez (her cihaza inmesin); ilk VR açılışında iner ve çevrimdışı için saklanır.
- Gerçek cihazda ölçülecekler (72 fps, el takibi kararlılığı) yol haritasında 🥽 ile işaretli.

## Erişilebilirlik taraması

Geliştirme sunucusu açıkken tarayıcı konsolunda axe-core yüklenip sayfa taranır (WCAG 2.0/2.1/2.2 A+AA):

```js
const s = document.createElement('script');
s.src = '/@fs' + '<web klasörünün tam yolu>' + '/node_modules/axe-core/axe.min.js';
document.head.appendChild(s);
// yüklenince:
(await axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] } })).violations
```

Her panel sekmesi, oluşturucu şablonları ve çocuk ekranları (başlangıç, giriş, menü, etkinlik, bitiş, kamera) ayrı ayrı taranır.
