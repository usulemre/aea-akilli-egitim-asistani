# AEA – Akıllı Eğitim Asistanı · Teknik Araştırma, Mimari ve Aşamalı Yol Haritası (v2)

> Durum: **onaylı plan.** Her aşama ayrı onayla başlar. Yol haritası: [YOL_HARITASI.md](YOL_HARITASI.md) · Doğrulama listesi: [DOGRULAMA_LISTESI.md](DOGRULAMA_LISTESI.md)
> Tarih: 12 Aralık 2026. "⚠" = resmî kaynakta veya gerçek cihazda yeniden doğrulanacak. "🥽" = Quest 3S'te gerçek cihaz testi şart.
> v2'de eklenenler: VR Sanal Web Ekranı, iki VR modu, hesaplar ve ilerleme takibi, öğretmen/yönetici paneli, kodsuz etkinlik oluşturucu, güvenlik/KVKK, 8 aşamalı takvim ve başarı kriterleri.

---

## 0. Context

Özel eğitim öğrencileri için web tabanlı, 3D etkileşimli, Türkçe sesli yönergeli, VR destekli bir eğitim platformu. Öğretmen bir nesne adı veya fotoğrafla içerik hazırlayabilecek. Sistem ücretsiz 3D modelleri ve lisanslı fotoğrafları bulacak, gerekirse tanıma modelini geliştirecek. Çocuklar bilgisayar, tablet, telefon ve Quest'te çalışabilecek.
Kısıtlar: ücretsiz/açık kaynak, Mac M2 16 GB ile geliştirme, kullanıcı başına AI API maliyeti yok, kamera görüntüsü cihazda kalır, merkezi içerik/model yönetimi.

**Lisans politikası (varsayılan):** Sadece ticari kullanıma ve değişikliğe izin veren içerik kabul edilir (CC0, CC-BY, CC-BY-SA, MIT, Apache-2.0, BSD). NC ve ND otomatik reddedilir. Bugünden sıkı başlamak, ileride içerik silme riskini ortadan kaldırır.

---

## 1. On iki soruya net cevaplar

| # | Soru | Cevap |
|---|---|---|
| 1 | M2 16 GB'ta hangi AI eğitimleri? | **Rahat:** embedding çıkarma, prototip/kNN, küçük sınıflandırıcı ince ayarı, OWLv2 ile otomatik kutulama, ONNX dönüşümü ve int8/fp16 quantization. **Mümkün ama yavaş (1–6 saat):** küçük detektör (SSDLite, RT-DETR-r18) ince ayarı. **Gerçekçi değil:** detektörü sıfırdan eğitmek, 7B+ modelleri ince ayarlamak. (§10) |
| 2 | Tek fotoğrafla yeni nesne tanıma? | **Evet, sınırlı.** Embedding benzerliğiyle eğitim olmadan çalışır. Aynı nesnede, benzer açı ve ışıkta iyi sonuç verir. Farklı açıda, ışıkta ya da aynı türden başka bir nesnede zayıf kalır. 10–30 fotoğrafla belirgin şekilde güçlenir. (§7) |
| 3 | Fotoğrafları otomatik bulup eğitim verisine dönüştürmek? | **Evet, yarı otomatik.** Açık lisanslı API'ler (Openverse, Wikimedia Commons, Open Images) kullanılır, ardından otomatik kalite, kopya ve alaka filtresi ile otomatik kutulama yapılır. **Son kararı öğretmen veya yönetici verir.** (§6) |
| 4 | Ücretsiz 3D modelleri otomatik bulup aktarmak? | **Evet.** Poly Haven, Poly Pizza ve Sketchfab (öğretmen girişiyle) API'leri ile Kenney ve Quaternius'un yerel indeksi kullanılır. Lisans rozeti, optimizasyon ve onay adımları vardır. Kazıma (scraping) yapılmaz. (§4) |
| 5 | Modelleri kendi sunucumuzda saklayıp dağıtmak? | **Evet.** CC0, CC-BY ve CC-BY-SA modeller (atıfla) ve Apache/MIT AI modelleri yeniden dağıtılabilir. Depo olarak Cloudflare R2 seçildi, çünkü indirme (egress) ücreti yok. (§9, §13) |
| 6 | AI'yı kullanıcı cihazında ücretsiz çalıştırmak? | **Evet.** MediaPipe ve ONNX Runtime Web/Transformers.js tarayıcıda WASM/WebGPU üzerinde çalışır. Kullanıcı başına maliyet sıfırdır. Bedeli, ilk açılıştaki 20–40 MB'lık indirme ve zayıf cihazlarda düşük kare hızıdır. |
| 7 | Quest 3S tarayıcısında VR sanal ekran? | **Evet, iki yoldan.** (a) Quest Browser'ın kendi penceresi büyük, taşınabilir, yeniden boyutlandırılabilir bir sanal ekrandır (genişlik 500–2000 px). Ek kod gerektirmez ama kontrolü sistemdedir. (b) WebXR içinde AEA'nın kendi 3D ekranı olur: tam kontrol sağlar ama arayüzün 3D'de yeniden kurulması gerekir. **Normal HTML sayfası WebXR içinde kendiliğinden görünmez.** 🥽 (§11) |
| 8 | Sitedeki simgeleri elle tutup taşımak? | **Evet.** (a) yolunda el ışını ve çimdik, sayfaya işaretçi (pointer) olayı olarak iletilir; standart sürükle-bırak çalışır ⚠🥽. (b) yolunda simgeler 3D nesnedir; tutulabilir, ekrandan çekilip sınıfa bile taşınabilir. |
| 9 | Sanal ekranı elle büyütüp küçültmek? | **Evet.** (a) yolunda Horizon OS köşe tutamaçlarıyla yapılır. (b) yolunda AEA'nın tutamaçları ve iki elle çimdik-ölçekleme kullanılır. 🥽 |
| 10 | 3D sınıfta nesneleri elle tutup taşımak? | **Evet.** WebXR Hand Input, Quest Browser'da resmî olarak destekleniyor; tutma ve fizik kütüphanelerde hazır. 🥽 |
| 11 | Ayrı VR uygulaması olmadan? | **Evet.** Hepsi aynı web sitesinden, WebXR ile çalışır. Mağaza ve kurulum gerekmez (istenirse PWA olarak eklenebilir). |
| 12 | Hepsi mümkün olduğunca ücretsiz nasıl? | Tüm yazılım açık kaynaklıdır, içerik CC0 ağırlıklıdır, AI cihazda çalışır, eğitim Mac'te yapılır. Statik dosyalar Cloudflare Pages ve R2'den sunulur. Küçük API ve veritabanı Oracle Always Free'de (0 €) ya da Hetzner'de (~5 €/ay) çalışır. **Gerçek gider: alan adı (~10–15 $/yıl), birkaç bin kullanıcıdan sonra ~5–25 €/ay.** (§16) |

**Kritik sınırlamalar (ilk baştan bilinmeli):**
- **Meta Quest yaş sınırı: 10 yaş altı kullanamaz. 10–12 yaş için veli tarafından yönetilen hesap gerekir** ([Meta](https://www.meta.com/help/quest/734738691458324/), [veli bilgisi](https://www.meta.com/quest/parent-info/)). Bu nedenle VR modu 10 yaş ve üstü, öğretmen gözetiminde kullanılacak; küçük çocuklar için PC/tablet modu ana yol olacak.
- VR'da gözlüğün kamerasıyla **gerçek nesne tanıma** web'de şimdilik kapsam dışı.
- Normal webcam gerçek derinlik vermez; el takibi 2.5D'dir.

---

## 2. Genel mimari (en az bileşen)

```
┌────────────────────────── Kullanıcı cihazı (PC / tablet / telefon / Quest) ──────────────────────────┐
│ Tek React + Vite SPA (PWA, Service Worker önbellek)                                                    │
│  ├─ 2D arayüz: öğrenci ekranı, öğretmen paneli, yönetici paneli (React DOM)                            │
│  ├─ 3D çekirdek: Three.js + react-three-fiber + Rapier fizik                                           │
│  ├─ XR: @react-three/xr (WebXR, el girişi) + @react-three/uikit (3D arayüz: VR Sanal Ekran)            │
│  ├─ Girdi soyutlaması: fare · dokunma · klavye · tek tuş tarama · webcam-el (MediaPipe) · VR eller     │
│  ├─ Yerel AI: MediaPipe Tasks Vision + Transformers.js/ONNX Runtime Web + renk analizi (saf JS)        │
│  ├─ Ses: önceden üretilmiş Opus dosyaları + Web Speech API yedeği                                      │
│  └─ Etkinlik motoru: aynı etkinlik JSON'u → 2D / 3D / VR oluşturucu (renderer)                         │
└───────────────────────────────────────────────────────────────────────────────────────────────────────┘
        │ statik dosyalar (CDN)                         │ JSON API (HTTPS, oturum çerezi)
┌───────▼──────────────────┐            ┌───────────────▼────────────────────────────────────┐
│ Cloudflare Pages + R2    │◄─imzalı────│ FastAPI (tek servis)                               │
│ SPA, glb, önizleme, AI   │  yükleme   │ kimlik/rol, katalog, etkinlik, ilerleme, lisans,   │
│ modelleri, ses, manifest │            │ sürüm, iş kuyruğu │ PostgreSQL + pgvector          │
└──────────────────────────┘            └───────────────▲────────────────────────────────────┘
                                                        │ iş çeker / sonuç yükler (API anahtarı)
                                     ┌──────────────────┴────────────────────────────┐
                                     │ Mac M2 "eğitim işçisi" (Python, PyTorch MPS)    │
                                     │ foto toplama · kalite · OWLv2 · embedding ·     │
                                     │ eğitim · ONNX · quantization · gltf optimizasyon│
                                     └─────────────────────────────────────────────────┘
```

**Elenen veya ertelenen teknolojiler ve nedenleri:**
| Teknoloji | Karar | Neden |
|---|---|---|
| Next.js | ❌ | SSR gerekmiyor; statik SPA ücretsiz CDN'den sunulur. |
| Babylon.js | ❌ (alternatif) | Apache-2.0 ve güçlü bir seçenek, ama React entegrasyonu ve pmndrs XR/uikit ekosistemi için Three.js seçildi. İkisi birlikte kullanılmaz. |
| Meta Immersive Web SDK (IWSDK) | 🔶 Aşama 6 başında 2 günlük deneme | MIT lisanslı, Three.js tabanlı; Havok fizik, tek/iki elle ve uzaktan tutma, uikit tabanlı uzamsal arayüz ve emülatör içeriyor ([Meta blog](https://developers.meta.com/vr/blog/immersive-web-sdk-1-0/)). Ancak React değil, ECS tabanlı ve kendi Three.js çatalını (super-three) istiyor. PC/tablet ile aynı kodu paylaşma avantajı R3F'te kalıyor. Deneme, VR tutma kalitesi R3F'te yetersiz kalırsa geçişi değerlendirmek için. |
| TensorFlow.js | ❌ | MediaPipe + ONNX Runtime Web yeterli; üçüncü bir çalışma zamanı gereksiz. |
| OpenCV.js | ❌ (gerekmedi) | ~8 MB WASM. Renk ve şekil analizi saf JS ile yapıldı (web/src/yz/sekil.ts, kare başına ~1,4 ms); gerçek fotoğrafta yetersiz kalırsa yedek OpenCV değil, öğretilen nesne (K2) yolu. |
| Redis/Celery | ❌ | İş kuyruğu PostgreSQL tablosunda tutulur (`FOR UPDATE SKIP LOCKED`). |
| Ayrı vektör veritabanı | ❌ | pgvector yeterli. |
| MinIO | ❌ | Geliştirmede yerel klasör, yayında R2 (S3 API). |
| CVAT, AutoGluon, MMDetection, Detectron2 | ❌ (§8) | M2'de ağır veya CUDA odaklı; görevleri daha basit araçlarla karşılanıyor. |
| Ultralytics YOLO | ❌ | AGPL-3.0 veya ücretli kurumsal lisans ([lisans](https://www.ultralytics.com/license)). |
| Sunucuda GPU | ❌ | Eğitim Mac'te yapılır. |

---

## 3. Kesin teknoloji listesi (kartlar)

Biçim: **Ne işe yarar · Neden · Alternatif · Lisans · Ücretsiz sınır · Donanım · Zorluk · Boyut · Performans · Risk**

### 3.1 İstemci
| Teknoloji | Kart |
|---|---|
| **React + Vite** | Tek SPA (öğrenci, öğretmen, yönetici) · hızlı derleme, statik çıktı · Next.js · MIT · sınırsız · her cihazda · düşük · ~150 KB gz · – · düşük |
| **Three.js** ([threejs.org](https://threejs.org)) | 3D motor · glTF/KTX2/meshopt, WebXR · Babylon · MIT · – · Quest'te low-poly sahnede 72–90 fps hedefi 🥽 · orta · ~150 KB gz · iyi · sürüm kırılmaları (sürüm sabitlenecek) |
| **@react-three/fiber + drei** | Three.js'i React bileşenleriyle kullanmak · kod sadeliği · saf Three · MIT |
| **@react-three/xr** ([pmndrs/xr](https://github.com/pmndrs/xr)) | WebXR oturumu, el/kontrolcü, işaretçi olayları, tutma · tek kodla PC ve VR · IWSDK · MIT · – · orta · küçük · iyi · Quest tarayıcı güncellemelerinde davranış değişebilir 🥽 |
| **@react-three/uikit** ([pmndrs/uikit](https://github.com/pmndrs/uikit), LICENSE = **MIT**, doğrulandı) | WebXR içinde flexbox düzenli 3D arayüz (butonlar, ızgaralar, kaydırma) · VR Sanal Ekranının temeli; Meta'nın IWSDK'sı da bunu kullanıyor ([Meta](https://developers.meta.com/horizon/documentation/web/iwsdk-guide-spatial-ui/)) · three-mesh-ui, HTML-in-Canvas · MIT · – · orta · ~200 KB · GPU hızlandırmalı · DOM'dan ayrı ikinci bir arayüz katmanı demek (§11 tasarım kuralıyla sınırlanacak) |
| **Rapier** (@react-three/rapier) ([rapier.rs](https://rapier.rs)) | Fizik (bırakma, sepet, delik, üst üste koyma) · WASM, deterministik · cannon-es, Havok · Apache-2.0 · ~1.5 MB · iyi |
| **WebXR Device API + Hand Input** ([W3C](https://www.w3.org/TR/webxr-hand-input-1/), [Meta](https://developers.meta.com/horizon/documentation/web/webxr-hands/)) | Kurulumsuz VR ve 25 eklemli el · ayrı uygulama gerekmez · Unity native · açık standart · HTTPS ve kullanıcı izni şart · 🥽 |
| **MediaPipe Tasks Vision** ([dok.](https://ai.google.dev/edge/mediapipe/solutions/guide)) | Webcam el takibi (21 nokta), COCO nesne algılama, görüntü embedding · tek pakette üç ihtiyaç · TF.js · Apache-2.0 · – · M2'de 30+ fps, orta Android'de 10–20 fps · düşük · el ~7.5 MB, detektör 4–13 MB, embedder ~4 MB · COCO'da kalem, armut ve şekiller yok |
| **Transformers.js / ONNX Runtime Web** ([TJS](https://huggingface.co/docs/transformers.js), [ORT](https://onnxruntime.ai/docs/tutorials/web/)) | DINOv2-small embedding; ileride özel detektör · WebGPU/WASM · TF.js · Apache-2.0 / MIT · – · orta · DINOv2-S q8 ~25 MB · görüntü başına 30–150 ms · Quest ve iOS'ta WebGPU ⚠🥽 |

### 3.2 Sunucu
| Teknoloji | Kart |
|---|---|
| **FastAPI** | API, kimlik, iş kuyruğu, imzalı yükleme · Mac işçisiyle aynı Python ekosistemi · Django · MIT · 1 vCPU / 2–4 GB yeter |
| **PostgreSQL + pgvector** | Her şey için tek veritabanı · PostgreSQL License |
| **Cloudflare R2** ([fiyat](https://developers.cloudflare.com/r2/pricing/)) | Dosya deposu + CDN · **egress ücreti yok**; ücretsiz kota 10 GB-ay, 1M A sınıfı ve 10M B sınıfı işlem; sonrası 0,015 $/GB-ay · B2, Hetzner Object Storage · özel alan adı gerekli |
| **Cloudflare Pages** | SPA barındırma · ücretsiz · dosya başına ~25 MiB sınırı ⚠ → büyük modeller R2'de tutulur |
| **Sunucu** | **Oracle Always Free ARM** (0 €, boşta kalan instance geri alınabilir) veya **Hetzner CX23** (~4–6 €/ay, 20 TB trafik; Haziran 2026 fiyat güncellemesi ⚠) |

### 3.3 Mac M2 işçisi
PyTorch (MPS) · OWLv2 (Apache-2.0, otomatik kutu) · OpenCLIP (alaka kontrolü) · DINOv2-small (Apache-2.0) · imagehash + OpenCV (kopya ve bulanıklık) · gltf-transform (MIT, 3D optimizasyon) · Khronos glTF-Validator (Apache-2.0) · onnx + onnxruntime (dönüşüm, quantization) · Pillow (yeniden kodlama, EXIF temizliği).

### 3.4 Ses
Bkz. §15. Ana yöntem önceden üretilmiş veya kaydedilmiş sesler; Web Speech API yedek.

---

## 4. Ücretsiz 3D model kaynakları

| Kaynak | Lisans | Ticari | Kendi sunucuda saklama ve dağıtma | Atıf | GLB/glTF | Otomasyon | Not |
|---|---|---|---|---|---|---|---|
| **Kenney** ([link](https://kenney.nl/assets)) | CC0 | ✅ | ✅ | gerekmez | ✅ çoğu pakette | API yok → paketler bir kez alınıp yerel AEA indeksine eklenir | Low-poly, çocuk dostu, 10–300 KB |
| **Quaternius** ([link](https://quaternius.com), [bundle](https://quaternius.itch.io/quaternius-lowpoly-bundle)) | CC0 (paket bazında kontrol ⚠) | ✅ | ✅ | gerekmez | ✅ | API yok → aynı yöntem | Hayvanlar, meyveler, animasyonlu karakterler |
| **Poly Haven** ([link](https://polyhaven.com/models)) | CC0 | ✅ | ✅ | gerekmez | ✅ | Açık API ⚠ kullanım koşulları | Fotogerçekçi, 5–50 MB → mutlaka optimize edilmeli |
| **Poly Pizza** ([link](https://poly.pizza)) | CC0 veya CC-BY (model bazında) | ✅ | ✅ | CC-BY'de zorunlu | ✅ | API (anahtar ⚠) | Low-poly toplayıcı |
| **Sketchfab** ([Download API](https://sketchfab.com/developers/download-api), [kurallar](https://sketchfab.com/developers/download-api/guidelines), [API sözleşmesi](https://sketchfab.com/developers/terms)) | CC0, BY, BY-SA, **NC, ND** (model bazında) | yalnız uygun olanlar | CC0/BY/BY-SA ✅; ND (optimizasyon değişiklik sayılır) ve NC → reddedilir | CC0 dışında zorunlu, ayrıca "Sketchfab'den" ibaresi | ✅ glTF/GLB/USDZ | API var, ama **son kullanıcının Sketchfab hesabıyla girişi** gerekiyor | En geniş arama; öğretmen kendi hesabını bağlar |
| **Smithsonian 3D** ([link](https://3d.si.edu)) | Çoğu CC0 (öğe bazında) | ✅ | ✅ | gerekmez | ✅ | Open Access API | Ağır ama eğitimsel |
| **Khronos glTF Sample Assets** | Öğe bazında | çoğu ✅ | ✅ | bazılarında | ✅ | GitHub | Test amaçlı |
| **OpenGameArt** | Karışık | karışık | karışık | karışık | az | yok | Sadece elle ve CC0 filtresiyle |
| **ambientCG** | CC0 | ✅ | ✅ | – | doku | API | Sınıf zemini ve masa dokuları |

**"elma" arama akışı:** (1) AEA kataloğu → (2) Kenney/Quaternius yerel indeksi (Türkçe-İngilizce eş anlamlılar) → (3) Poly Haven, Poly Pizza ve (bağlıysa) Sketchfab API'leri, sadece indirilebilir ve izinli lisanslar → (4) sonuç kartları: önizleme, lisans rozeti (🟢 CC0 / 🟡 atıf gerekli / 🔴 uygun değil / ⚪ belirsiz), boyut, üçgen sayısı → (5) "Ekle" işi: indir → lisans kanıtı (URL, yazar, lisans, tarih, sayfa görüntüsü) → glTF-Validator → gltf-transform (≤1 MB, ≤20k üçgen, KTX2 1024 px; VR için ayrıca ≤10k üçgen LOD) → önizlemeyi öğretmen tarayıcısı Three.js ile oluşturup yükler → yönetici onayı → yayın → (6) otomatik "Emeği geçenler" sayfası.
**Kural:** API'si veya açık izni olmayan siteden otomatik indirme yapılmaz.

---

## 5. Merkezi nesne kataloğu ve içerik dağıtımı

**Tablolar:** `objects` (ad_tr, eş anlamlılar, kategori, renk/şekil/özellik, durum) · `object_assets` (sürüm, glb, lod_vr, önizleme, boyut, üçgen sayısı, sha256, kaynak, lisans, yazar, atıf, lisans_kanıtı) · `recognizers` (COCO sınıfı / prototip / özel detektör, sürüm) · `activities` · `model_releases` · `jobs` · `photos` (lisans, pHash, embedding, kalite, onay) · `users`, `classes`, `enrollments`, `attempts` (§12, §14).

**Dağıtım:** İstemci küçük, imzalı bir `manifest.json` çeker (nesne → URL + sha256 + boyut). Etkinlik açılınca **sadece gerekli dosyalar** indirilir. Dosya adları içerik hash'i taşır (`elma.3f9a.glb`); önbellek süresi sonsuzdur, yeni sürüm yeni URL demektir. İlerleme çubuğu "Hazırlanıyor… %60" gösterir. `navigator.storage.persist()` istenir. Her açılışta eksik veya bozuk (sha256 uyuşmayan) dosyalar yeniden indirilir. iOS Safari 7 gün etkileşim olmayan siteyi temizleyebilir; sistem bunu tolere eder.

---

## 6. Otomatik fotoğraf bulma hattı (dört ayrı işlem)

İlke: Bulunabilen fotoğraf kullanılabilir demek değildir. **Fotoğraflar kullanıcılara dağıtılmaz**, sadece model veya prototip dağıtılır. Yine de her fotoğrafın lisans kaydı tutulur.

| İşlem | Yöntem |
|---|---|
| **1. Bulma** | (a) **Öğretmenin çektiği fotoğraflar (öncelikli):** telefon sihirbazı "15 fotoğraf: farklı açı, arka plan, ışık". (b) **Openverse API** (`license_type=commercial,modification`; anahtar gerekir, limitler ⚠). (c) **Wikimedia Commons API** (dosya bazında lisans). (d) **Open Images V7** (etiketler CC-BY 4.0, görüntüler CC-BY 2.0 olarak listelenmiş ⚠; **kutular hazır**). (e) Hugging Face veri setleri: lisansı açıkça uygun olanlar (kart kontrolüyle). |
| **2. İndirme** | Sadece API'nin verdiği URL'den, hız sınırına uyarak, genel bir istemci adıyla. Google Görseller veya Pinterest kazıma yok. Unsplash, Pexels ve Pixabay CC değil; varsayılan olarak kapalı ⚠. |
| **3. Lisans kontrolü** | İzin listesi: CC0, PDM, CC-BY, CC-BY-SA. NC, ND veya bilinmeyen lisans "reddet/belirsiz" olur. Kanıt kaydı tutulur. Otomatik kontrol %100 değildir → yönetici onayı. |
| **4. Kalite ve etiketleme** | pHash ve embedding ile kopya ayıklama · Laplacian ile bulanıklık · minimum çözünürlük · CLIP ile "bu gerçekten mor kalem mi" skoru · OWLv2 ile otomatik kutu · kutuda renk doğrulama · **yüz tespiti: insan yüzü içeren fotoğraf reddedilir (KVKK)** · öğretmen için ızgara onay ekranı (tek tıkla çıkar veya kutuyu düzelt). |

---

## 7. Fotoğraftan nesne tanıma yaklaşımı

Kademeli "en ucuz yeterli yöntem":

| Kademe | Ne zaman | Yöntem | Eğitim | Dağıtılan |
|---|---|---|---|---|
| **K0 Hazır model** | COCO'da var (elma, muz, portakal, köpek, kedi, kuş, inek, at, araba, bardak, kitap, sandalye, kaşık, top) | MediaPipe EfficientDet-Lite0 | yok | 4–13 MB, bir kez |
| **K1 Özellik** | Renk veya şekil ("kırmızı elma", "üçgen") | K0 kutusu + HSV renk; şekil için saf JS kontur analizi (dışbükey gövde, yuvarlaklık, dikdörtgen doluluğu) | yok | birkaç KB |
| **K2 Prototip / az örnek (ANA)** | COCO'da yok (kalem, silgi, armut, çilek, sınıftaki oyuncak) | DINOv2-small embedding → sınıf prototipleri → kosinüs benzerliği + eşik. "Kameraya göster" etkinliğinde ekran ortası bölgesi; gerekirse genel nesne kutusu | **yok** (saniyeler) | sınıf başına 2–10 KB; model bir kez ~25 MB |
| **K3 İnce ayarlı detektör** | Kalabalık sahnede birden çok nesnenin konumu gerekiyorsa ve K2 yetersizse | torchvision SSDLite-MobileNetV3 / RT-DETR-r18 ([Apache-2.0](https://github.com/lyuwenyu/RT-DETR)) / MediaPipe Model Maker ([dok.](https://ai.google.dev/edge/mediapipe/solutions/customization/object_detector), arm64 ⚠) | M2'de 1–6 saat | 5–30 MB |

**Segmentasyon ve eşleştirme:** OWLv2'nin görüntü rehberli modu ([HF](https://huggingface.co/docs/transformers/en/model_doc/owlv2)) referans fotoğraftan kutu bulur; bu **Mac'te otomatik etiketleme** için kullanılır (tarayıcı için ağır, ~600 MB). Arka plan ayırma (segmentasyon), sadece veri temizliği için Mac'te, ihtiyaç olursa eklenir.

**Tek fotoğraf yeterli mi?** ✅ Aynı fiziksel nesne, benzer açı ve ışık, sade arka plan. ⚠ Arka veya yan yüz, ışık değişimi, karmaşık arka plan, el ile kısmen kapanma. ❌ Kategori genellemesi (her elma), çok benzer sınıflar (armut ile ayva), uzaktaki ince nesneler (kalem).
**Ürün akışı:** "Tek fotoğrafla başla; sistem 10 tane daha isteyecek." Her yeni fotoğraf prototipi anında güçlendirir.
**Renk kuralı:** DINOv2 renk değişimine kısmen duyarsızdır. Bu yüzden "mor kalem / kırmızı kalem" ayrımı K1 renk analizine bırakılır. "Mor kalem" = kalem (K2) + mor (K1); **renk varyantları için eğitim gerekmez.**
**Ölçüm:** Aşama 3'te 1, 5 ve 20 fotoğrafla gerçek doğruluk ölçülecek (tahminler ölçümle değiştirilecek).

---

## 8. Otomatik model geliştirme mimarisi

**Araçların görevleri ayrıldı:**
| Görev | Seçilen | Değerlendirilen ve elenen |
|---|---|---|
| Etiketleme (kutu çizme) | OWLv2 otomatik + paneldeki basit onay/düzeltme ekranı | **CVAT** (MIT; güçlü ama Docker'da çok servisli ve 16 GB'ta ağır, öğretmen için karmaşık; toplu zor işte geçici açılabilir) · Label Studio (Apache-2.0, aynı rolde yedek) |
| Eğitim | PyTorch + torchvision (BSD) / RT-DETR / MediaPipe Model Maker, Mac M2'de | **MMDetection, Detectron2** (Apache-2.0, CUDA/Linux odaklı, M2'de derleme sorunlu) |
| Model seçimi ve otomasyon | Kural tabanlı karar ağacı (K0→K1→K2→K3) + PG iş kuyruğu | **AutoGluon/AutoML** (asıl gücü tablo verisinde; algılama tarafı MMDetection'a bağlı ve ağır) |
| Model keşfi | Hugging Face Hub | – |
| Model barındırma ve dağıtım | Kendi R2 depomuz (sürümlü, imzalı) | HF Hub (barındırabilir, ama dağıtımı kendi kontrolümüzde tutuyoruz) |
| Hızlı elle deneme | Google Teachable Machine (ücretsiz, API'si yok) | otomasyona dahil değil |

**"mor kalem" akışı:** (1) ayrıştır: kalem + mor → (2) zaten biliniyor mu: COCO, prototipler, CLIP metin benzerliği, pgvector; öğretmen fotoğraflarında ≥%80 doğruluk varsa **eğitim yok** → (3) bilinmiyorsa fotoğraf toplama işi → (4) kalite, OWLv2 ve CLIP → (5) öğretmen onayı → (6) eğitim/test ayrımı %70/%30 (aynı çekim serisi aynı tarafta; test setinde mutlaka gerçek sınıf fotoğrafı) → (7) K2; eşik altında kalırsa ve ≥150 kutulu örnek varsa K3 → (8) Mac işçisi çalıştırır, süre ve tepe bellek loglanır → (9) görülmemiş test seti: doğruluk, sınıf bazlı precision/recall, karışıklık matrisi → (10) 🟢/🟡/🔴 + örnek hatalar → (11) aday `model_release` → (12) **yönetici onayı** → imzalı manifest → yayın; tek tıkla geri alma.
Mac kapalıysa işler kuyrukta bekler ("işleniyor"). Bu, ücretsiz mimarinin bilinçli bedelidir.

---

## 9. Merkezi model ve içerik dağıtımı

- **Sürümleme:** `model_releases(ad, semver, dosyalar[sha256], metrikler, durum: aday/onaylı/yayında/geri_alındı)`. Yayında sadece bir sürüm olur; eskiler silinmez.
- **İmza:** Manifest, yöneticinin Ed25519 anahtarıyla Mac'te imzalanır. İstemci WebCrypto ile doğrular (desteklemiyorsa sadece sha256 kontrolü yapar ⚠). Sunucu ele geçirilse bile sahte model dağıtılamaz.
- **Biçimler:** Sadece ONNX, tflite, safetensors ve JSON prototip dosyaları (kod çalıştırmaz). Mac işçisi internetten **pickle `.pt` yüklemez** (`weights_only=True` / safetensors).
- **İstemci güncellemesi:** Açılışta manifest karşılaştırılır; yeni sürüm arka planda iner, sonraki etkinlikte devreye girer (etkinlik ortasında değişmez).

---

## 10. M2 / 16 GB eğitim planı

| İş | Durum | Tahmini |
|---|---|---|
| DINOv2-S / CLIP-B ile 1.000 foto embedding (MPS) | ✅ | 1–3 dk, <2 GB |
| Prototip/kNN, lineer sınıflandırıcı | ✅ | saniyeler |
| OWLv2-base ile 1.000 foto otomatik kutu | ✅ | 20–50 dk, 3–4 GB |
| MobileNet/EfficientNet ince ayarı (5k foto) | ✅ | 10–40 dk |
| SSDLite / RT-DETR-r18 detektör ince ayarı (2–5k kutu) | 🔶 | 1–6 saat; MPS operatör eksiklerinde CPU'ya düşebilir |
| ONNX dışa aktarım + int8 dinamik / fp16 quantization | ✅ | dakikalar; boyut %50–75 azalır, doğruluk mutlaka yeniden ölçülür |
| gltf-transform ile 1.000 model | ✅ | dakikalar |
| Detektörü sıfırdan (COCO ölçeği) eğitmek | ❌ | günler-haftalar |
| 7B+ görsel dil modeli ince ayarı | ❌ | bellek yetmez |
| Fotoğraftan kaliteli 3D model üretmek | ❌ deneysel | kapsam dışı |

**Kurallar:** Python 3.11 sanal ortamı; `PYTORCH_ENABLE_MPS_FALLBACK=1`; batch boyutu belleğe göre otomatik; her işte süre, tepe RAM (`psutil`) ve MPS kullanımı loglanır; uzun işler gece kuyruğunda çalışır; Mac uyku moduna geçmesin diye `caffeinate`.

---

## 11. VR Sanal Web Ekranı mimarisi (Mod 1)

**Temel gerçek:** WebXR "immersive-vr" oturumu açıldığında sayfanın HTML'i (DOM) gözlükte **görünmez**; sadece WebGL ile çizilenler görünür. DOM Overlay yalnız el cihazlarındaki AR'da var. Bu nedenle üç katmanlı bir çözüm öneriyorum:

| Katman | Ne | Kontrol | Durum |
|---|---|---|---|
| **1A – Quest Browser penceresi** (ek kod yok) | AEA sitesi Quest Browser'da normal açılır. Pencere sistemde büyütülür, küçültülür (genişlik 500–2000 px), taşınır, "beni takip et" veya "alana sabitle" yapılabilir ([Meta browser specs](https://developers.meta.com/horizon/documentation/web/browser-specs/), [Meta windows](https://developers.meta.com/horizon/design/windows/)). Pencere uzaklaşınca kavisli görünüyor (üçüncü taraf kaynak ⚠). | Ellerle: el ışını + çimdik = tıklama/sürükleme 🥽⚠. Ekran boyutu ve konumu **Horizon OS tarafından** yönetilir; site bunu programla değiştiremez. | Hazır, ücretsiz. Öğretmen paneli dahil **tüm site** burada kullanılır. |
| **1B – AEA Sanal Ekranı (WebXR içinde)** | Çocuk arayüzü (etkinlik seçimi, simgeler, menü, sayfalar) **@react-three/uikit ile 3D'de** çizilir. Aynı tasarım belirteçleri (renk, boyut) ve aynı veri kullanılır. | Üst tutma çubuğuyla **taşıma** (sağ/sol, yukarı/aşağı, yakın/uzak) · köşe tutamaçları veya **iki elle çimdik** ile büyütme/küçültme · **düz veya kavisli** seçimi (kavisli: panel yaya dizilmiş dilimlerden oluşur) · parmak ucuyla **dokunarak basma** veya uzaktan ışın + çimdik · simgeyi **tutup taşıma, sürükle-bırak**, simgeyi iki elle büyütme · sayfa geçişleri (uikit içinde yönlendirme) · konum ve boyut cihazda hatırlanır | Aşama 6'nın ana işi. 🥽 |
| **1C – Gerçek HTML'in 3D'ye taşınması (gelecek)** | **HTML-in-Canvas API**: Chrome 157'de kararlı sürüme geçti (Ekim 2026), Three.js'te deneysel `HTMLTexture` var ([Chrome blog](https://developer.chrome.com/blog/html-in-canvas), [WICG](https://github.com/WICG/html-in-canvas)). Gerçek, etkileşimli DOM'u WebGL dokusuna çizer. | Quest Browser desteği **doğrulanmadı** ([Meta forum sorusu](https://communityforums.atmeta.com/questions-and-discussions-26/html-in-canvas-canvas-draw-element-support-in-meta-quest-browser-for-webxr-ui-179078)) ⚠🥽 | Aşama 6'da özellik tespitiyle denenir; destek gelirse 1B'nin yerini kademeli alabilir. |

**Neden tüm siteyi 1B'ye taşımıyoruz:** Öğretmen ve yönetici panelleri (form, tablo, dosya yükleme) 3D'de yeniden yazılırsa iki kat iş ve bakım çıkar. Kural: **çocuğun VR'da kullandığı ekranlar 1B'de; yetişkin panelleri 1A'da** (veya 1C gelirse doğrudan).
**Kavisli ekran:** WebXR Layers'ın silindir katmanı Quest'te var ([Meta](https://developers.meta.com/horizon/documentation/web/webxr-layers/), [MDN](https://developer.mozilla.org/en-US/docs/Web/API/XRWebGLBinding/createCylinderLayer)) ve metni net gösterir, ama etkileşim (ışının UV'ye çevrilmesi) elle yazılmalı ⚠. Bu yüzden ilk sürümde segmentli kavis, silindir katmanı ise netlik iyileştirmesi olarak deneme.
**Mod geçişi:** 1A'dan VR'a geçiş "VR'a gir" butonuyla olur (kullanıcı hareketi şart). 1B ile 2 (sınıf) **aynı WebXR oturumunda** anında değişir: ekran yana kayar, sınıf görünür. Simge ekrandan çekilip sınıfa 3D nesne olarak bırakılabilir (iki modun köprüsü).

---

## 12. VR el takibi ve etkileşim mimarisi (Mod 2 + ortak)

**Gerçek el takibi ve kamera tabanlı el takibi farklıdır:**
| | WebXR Hand Input (Quest) | MediaPipe Hand Landmarker (webcam) |
|---|---|---|
| Kaynak | Gözlüğün kendi kameraları, işletim sistemi | Tek RGB webcam, tarayıcıda model |
| Çıktı | 25 eklem, **metrik 3D konum**, dünya koordinatında | 21 nokta, x/y görüntü + **göreli z** |
| Kullanım | Doğrudan tutma, 6 serbestlik derecesi | 2.5D: düzlemde taşıma, çimdikle tut/bırak |
| Gecikme | düşük | ~50–100 ms, ışığa bağlı |

**Hareket sözlüğü (iki modda da aynı):**
| Hareket | Algılama | Eylem |
|---|---|---|
| İşaret etme | işaret parmağı ışını / parmak ucu | vurgulama |
| Çimdik (başparmak + işaret, mesafe < ~2 cm, histerezisle) | eklem mesafesi | tut / tıkla |
| El açma (çimdik bırakma veya parmakların açılması) | mesafe > eşik | bırak |
| Parmakla dokunma | parmak ucu ile buton düzlemi çarpışması | buton basma (dokunsal karşılık: ses ve görsel) |
| İki elle çimdik + açma/kapama | iki el mesafesi | ekran veya nesne ölçekleme |

**Sınıf (Mod 2):** Masa, sandalye, raf, sepet, kutu, delikli şekil kutusu, oyuncaklar ve hayvanlar (Kenney/Quaternius, VR LOD'u). Rapier fizik: tutulan nesne kinematik olur, bırakılınca dinamik. **Yardımcılar:** mıknatıslı hedef (yakınsa yerine oturur), büyük tutma alanı, yer çekimini kapatma, nesne düşerse otomatik geri dönme, oturarak kullanım (masa yüksekliği otomatik), sınır ve konfor (hareket yok, ışınlanma yok; çocuk yerinde durur).
**Olay → geri bildirim:** `nesne_bırakıldı(top, sepet)` → kural motoru → "Harika! Topu sepete koydun." + görsel ödül.

**🥽 Quest 3S test listesi (her biri ayrı test edilecek):** el takibinin oturum içinde açılması · çimdik ile tutma kararlılığı · el açarak bırakma · parmakla buton basma · simge tutma/taşıma · ekranı taşıma · iki elle ölçekleme · kavisli ekran okunabilirliği · 72 fps sürdürme · 1A'da çimdikle sayfa tıklama ve sürükle-bırak · Türkçe `speechSynthesis` · Service Worker önbelleği · WebGPU/WASM AI performansı · HTML-in-Canvas desteği · 15 dakikalık oturumda ısınma ve pil.

---

## 13. Hesaplar, öğretmen ve yönetici paneli

**Roller:** öğrenci · öğretmen · yönetici (rol tabanlı yetki, FastAPI bağımlılıklarıyla).
**Giriş:**
- Öğretmen/yönetici: e-posta + parola (Argon2id), httpOnly/SameSite oturum çerezi; **yönetici için zorunlu TOTP iki adımlı doğrulama** (pyotp, MIT).
- **Öğrenci: e-posta yok.** Öğretmenin verdiği sınıf kodu + **resimli şifre** (3 resim seçme) veya öğretmen ekranındaki QR kodu; takma ad. Quest'te QR kodu gözlükle okutulamayabilir → kısa kod girişi ⚠🥽.
- Üçüncü taraf ücretli kimlik servisi yok.

**Öğretmen paneli:** etkinlik oluştur (§14) · nesne ara ve ekle · fotoğraf ekle veya "otomatik topla" · sesli yönerge kaydet veya seç · zorluk ayarı · öğrenci ve sınıf yönetimi · **ilerleme ekranı** (etkinlik bazında başarı, süre, ipucu sayısı, kullanılan girdi yöntemi; haftalık eğilim; BEP hedefleriyle ilişkilendirme için serbest not).
**Yönetici paneli:** nesne kütüphanesi ve lisans denetimi (kanıt görüntüsüyle) · onay kuyruğu (nesne, fotoğraf seti, model) · eğitim işlerini izleme (durum, süre, bellek, log) · model sürümleri (karşılaştırma, yayınla, geri al) · kullanıcı ve hesap yönetimi · denetim günlüğü (kim neyi onayladı).
**İlerleme verisi akışı:** Etkinlik denemesi cihazda IndexedDB'ye yazılır, çevrimiçi olunca senkronize edilir. Asgari alanlar: öğrenci_id (takma), etkinlik_id, sonuç, süre, ipucu sayısı, girdi türü, cihaz türü. **Kamera görüntüsü, ses kaydı veya video yok.**

---

## 14. Kodsuz etkinlik oluşturma sistemi

**Şablon + yuva modeli:** Öğretmen şablon seçer, boşlukları doldurur.
| Şablon | Yuvalar | Örnek |
|---|---|---|
| **Bul / Seç** | hedef nesne, özellik (renk/şekil), çeldirici sayısı | "Üçgeni bul" |
| **Taşı ve Bırak** | nesne, hedef kap (sepet/kutu/delik) | "Kırmızı elmayı sepete koy" |
| **Sınıflandır** | kural (renk/kategori), kaplar | "Kırmızıları kutuya koy" |
| **Eşleştir** | çiftler | "Aynı hayvanları eşleştir" |
| **Göster (kamera)** | gerçek nesne, renk | "Mavi kalemi göster" |
| **Üst üste koy / Delikten geçir** | nesneler, sıra | "Küpleri üst üste koy" |

**Etkinlik JSON şeması (sürümlü):** `{şablon, nesneler, hedefler, kural, yönerge_ses_parçaları, geri_bildirim{doğru, yanlış, ipucu}, zorluk{çeldirici, hedef_boyutu, süre, mıknatıs, otomatik_tekrar}, desteklenen_modlar[2d, 3d, vr, kamera]}`.
**Tek tanım, üç oluşturucu:** 2D/tablet (büyük kartlar, dokun-sürükle) · 3D masaüstü (fare/webcam-el) · VR sınıf. Örneğin "Taşı ve Bırak" 2D'de sürükle-bırak kartına, VR'da gerçek sepete dönüşür.
**Önizleme** butonu, **taslak → yayın** akışı; etkinlikler sunucuda saklanır, manifestle cihazlara gider.

---

## 15. Sesli yönergeler ve geri bildirim

| Seçenek | Türkçe | Çevrimdışı | Kalite | Boyut | Lisans | Karar |
|---|---|---|---|---|---|---|
| **Web Speech API** | cihaza göre (macOS Yelda, Android Google tr) | çoğunlukla | değişken | 0 | tarayıcı/OS | yedek; Quest'te Türkçe ses ⚠🥽 |
| **Önceden üretilmiş/kaydedilmiş Opus dosyaları** | ✅ | ✅ (önbellek) | tutarlı | 5–15 KB/cümle | kaynağa bağlı | **ANA YÖNTEM** |
| **İnsan sesi kaydı (öğretmen/gönüllü)** | ✅ | ✅ | en sıcak ses, özel eğitimde değerli | aynı | bizim | **ANA kaynak**; panelde "cümleyi kaydet" |
| Piper tr_TR-dfki | ✅ | ✅ | iyi | ~63 MB | **CC BY-NC-SA 4.0 → ticari değil** ([model kartı](https://huggingface.co/rhasspy/piper-voices/blob/main/tr/tr_TR/dfki/medium/MODEL_CARD)) | sadece ticari olmayan senaryoda |
| MMS-TTS tur, Coqui XTTS-v2 | ✅ | ✅ | orta/iyi | – | ticari değil | ❌ |
| EMA Lightning / FreyaTTS-small | ✅ | ✅ | ⚠ dinlenecek | ⚠ | Kart Apache-2.0, ama **eğitim verisinin lisansı belirtilmemiş** (D8, 12.12.2026) | Geliştiriciden yazılı onay alınmadan kullanılmaz; ana kaynak insan sesi kaydı |
| macOS `say` çıktısı | ✅ | – | iyi | – | Apple sistem seslerinin dağıtımı kısıtlı ⚠ | ❌ dağıtım için |

**Türkçe ek sorunu:** "Kırmızı **elmayı** bul" gibi ekli cümleler parça birleştirmeyle bozulur. Bu yüzden nesne başına hal ekli kayıtlar (elma, elmayı, elmaya) + kalıp cümleler kullanılır; ses parçaları etkinlik JSON'unda tanımlanır. "🔊 Tekrar dinle" düğmesi her ekranda bulunur.

---

## 16. Maliyet ve ücretsiz kullanım analizi

Varsayımlar: optimize GLB 0,5–1,5 MB · ilk ziyaret ~40–60 MB · tekrar ziyaret 0–5 MB · önbellek silinmesi ve yeni cihazlar için ×3 pay · ilerleme verisi kullanıcı başına <1 MB/yıl.

| Kalem | Pilot (≤100) | ~1.000 aktif/ay | ~10.000 aktif/ay | Not |
|---|---|---|---|---|
| Yazılım lisansları | 0 | 0 | 0 | MIT/Apache/BSD/PostgreSQL |
| 3D model kaynakları | 0 | 0 | 0 | CC0/CC-BY |
| Fotoğraf kaynakları | 0 | 0 | 0 | Openverse/Commons/Open Images + öğretmen |
| AI modelleri | 0 | 0 | 0 | Apache/MIT ağırlıklar |
| Model eğitimi | 0 (Mac elektriği) | 0 | 0 | bulut GPU yok |
| Sunucu (API + DB) | 0 (Oracle) / ~5 € | ~5–6 € | ~10–20 € | Hetzner ⚠ |
| Veritabanı | sunucuda | sunucuda | sunucuda | ayrı ücret yok; günlük yedek R2'ye |
| Depolama (R2) | 0 | 0 | 0–1 $ | 5.000 nesne ≈ 7,5 GB + modeller + ses |
| İndirme trafiği | 0 | 0 (~150 GB) | 0 (~1,5 TB) | **R2'de egress ücretsiz.** Aynı trafik AWS S3'te ≈135 $/ay |
| Model güncellemeleri | 0 | 0 | 0 | prototip güncellemesi KB'lar; detektör 5–30 MB × kullanıcı → 10k kullanıcıda ~300 GB, R2'de ücretsiz |
| Statik site | 0 | 0 | 0 | Cloudflare Pages |
| Alan adı | 10–15 $/yıl | aynı | aynı | zorunlu |
| E-posta (parola sıfırlama) | 0 | 0 | 0 | düşük hacim; ücretsiz SMTP kotası ⚠ veya yöneticinin elle sıfırlaması |
| Kullanıcı başına AI | 0 | 0 | 0 | cihazda çalışır |
| VR | 0 | 0 | 0 | WebXR; mağaza ücreti yok (cihaz donanımı hariç) |
| **Toplam** | **0–5 €/ay** | **~5–6 €/ay** | **~10–25 €/ay** | |

**Ücretsiz kullanımın gerçek sınırları:** R2'de 10 GB'tan sonra 0,015 $/GB-ay ödenir. Cloudflare ve Oracle ücretsiz katmanları şirket politikasına bağlıdır, garanti değildir. Oracle boşta kalan instance'ı geri alabilir. **Asıl darboğaz para değil:** Mac'in eğitim işçisi olarak açık olması, yönetici onay emeği ve sunucunun tek kişiyle bakımı. Sunucu yükü düşük kalır, çünkü ağır dosyalar CDN'den sunulur ve API sadece JSON döner. Tek küçük VPS 10.000 aktif kullanıcıyı rahat taşır (tahmin; yük testiyle doğrulanacak).

---

## 17. Güvenlik ve gizlilik planı (KVKK)

| Konu | Önlem |
|---|---|
| **Veri asgariliği** | Öğrenci: takma ad, sınıf, ilerleme. Gerçek ad, TC kimlik no, fotoğraf, ses yok. **Tanı veya engel bilgisi tutulmaz** (sağlık verisi = KVKK md. 6 özel nitelikli kişisel veri); sadece "tercih profili" (girdi yöntemi, ses hızı, zorluk) tutulur. |
| **Rıza ve aydınlatma** | Veli aydınlatma metni ve açık rızası (öğrenci reşit değil); öğretmen hesap açarken onay alır. Kamera erişimi sadece tarayıcı izniyle ve kamera etkinliğinde istenir; ekranda "kamera açık" göstergesi. |
| **Kamera** | Görüntü cihazda işlenir; **sunucuya hiçbir kare gönderilmez** (Content-Security-Policy `connect-src` ile kısıtlanır, kodda yükleme yolu yok). |
| **Yurt dışına aktarım** | Cloudflare, Hetzner (Almanya) ve Oracle sunucuları yurt dışı aktarım demektir. 2024 KVKK md. 9 değişikliği: standart sözleşme + Kurum'a 5 iş günü içinde bildirim ⚠ hukuki görüş. **Alternatif:** kişisel veri içeren API ve veritabanı Türkiye'de bir VPS'te, sadece kişisel veri içermeyen içerik (GLB, model, ses) yurt dışı CDN'de. Pilot öncesi karar verilecek. |
| **VERBİS** | Kayıt yükümlülüğü ve istisna durumu ⚠ hukuki kontrol. |
| **Saklama ve silme** | İlerleme verisi eğitim yılı + 1 yıl tutulur, sonra anonimleştirilir veya silinir. Öğretmen veya veli talebiyle "öğrenciyi sil" (kademeli silme + yedeklerden 30 gün içinde). Fotoğraf veri seti onaydan sonra sadece Mac'te ve özel kovada kalır. |
| **Kimlik ve yetki** | Argon2id, oturum çerezi (httpOnly, Secure, SameSite=Lax), CSRF koruması, giriş hız sınırı, yönetici için TOTP, rol tabanlı yetki, denetim günlüğü. |
| **Güvenli dosya yükleme** | Boyut sınırı; uzantı değil içerik türü kontrolü (magic bytes); görseller Pillow ile **yeniden kodlanır** (EXIF ve GPS temizlenir); GLB **glTF-Validator** ile doğrulanır, harici URI'ler ve uzantılar reddedilir; yüklemeler doğrudan R2'ye imzalı ve süreli URL ile yapılır, onaylanana kadar "karantina" klasöründe bekler; isteğe bağlı ClamAV taraması. |
| **Model dosyaları** | Sadece ONNX/tflite/safetensors/JSON; Ed25519 imzalı manifest; istemcide sha256 doğrulaması (§9). |
| **Web güvenliği** | Sıkı CSP, HTTPS (WebXR ve kamera için zaten zorunlu), bağımlılık taraması (npm audit, pip-audit), günlük şifreli DB yedeği. |

---

## 18. Aşamalı geliştirme takvimi ve başarı kriterleri

Tahmini süreler tek geliştirici + Claude Code temposuna göredir. Her aşama sonunda demo ve onay, sonra bir sonraki aşama başlar.

| Aşama | Süre | Kapsam | Test ve başarı kriterleri |
|---|---|---|---|
| **1 – Temel web prototipi** | 2 hafta | Vite+React+R3F+Rapier; 8–10 Kenney/Quaternius nesnesi; girdi soyutlaması (fare, dokunma, klavye); 3 etkinlik (Bul, Topu sepete koy, Kırmızıları sınıflandır); etkinlik JSON v0; temel ses (10 kayıtlı cümle + Web Speech) ve "Tekrar dinle" | M2 Chrome/Safari'de ≥60 fps; iPad/Android tablette ≥30 fps; 3 etkinlik yalnız klavyeyle de tamamlanabiliyor; ilk yükleme <10 MB; bir özel eğitim öğretmeniyle deneme, "anlaşılır" geri bildirimi |
| **2 – Nesne kütüphanesi + hesaplar** | 3 hafta | FastAPI + PostgreSQL (yerelde); hesaplar ve roller, öğrenci resimli şifre; katalog şeması; Kenney/Quaternius indeksi; Poly Haven, Poly Pizza ve Sketchfab araması; içe aktarma hattı (doğrulama, optimizasyon, önizleme, onay); manifest + Service Worker + ilerleme çubuğu; öğretmen paneli v1 (nesne ve etkinlik); ilerleme kaydı | "elma" araması → ekleme → başka cihazda görünme; lisansı ND/NC/belirsiz olan model reddediliyor; optimize GLB ≤1 MB; çevrimdışı ikinci açılış çalışıyor; yetkisiz rol erişim testleri başarısız oluyor (beklenen); **yayına çıkış (R2, alan adı, VPS) ayrı onayla** |
| **3 – Yapay zekâ** | 3 hafta | K0 MediaPipe detektör; K1 renk ve şekil; K2 DINOv2 prototip; "Kameraya göster" etkinliği; öğretmen "fotoğraf çek → tanı"; benchmark sayfası | 10 sınıflık gerçek test setinde K0 sınıflarında ≥%85, K2'de 20 fotoğrafla ≥%80 (1/5/20 foto eğrisi raporlanır); renk doğruluğu iyi ışıkta ≥%90; M2'de ≥20 fps, orta Android'de ≥8 fps; ağ izlemesinde **sunucuya kamera karesi gitmediği** doğrulanır |
| **4 – Otomatik fotoğraf toplama** | 2 hafta | Openverse, Commons ve Open Images bağlayıcıları; lisans izin listesi ve kanıt kaydı; pHash, bulanıklık, CLIP ve yüz filtresi; OWLv2 kutu; onay ızgarası; PG kuyruğu + Mac işçisi | 5 nesnede uçtan uca çalışıyor; elle denetlenen 200 fotoğrafta lisans hatası 0; alaka filtresinden sonra yanlış nesne oranı <%10; kopyaların ≥%95'i ayıklanıyor |
| **5 – Otomatik model geliştirme** | 3 hafta | §8 akışı; metrik ekranı; sürümleme, imzalı manifest, geri alma; yönetici onayı; K3 adaylarının M2 karşılaştırması | "mor kalem" senaryosu öğretmen müdahalesi ≤3 adımda tamamlanıyor; bilinen nesnede eğitim tetiklenmiyor; geri alma <1 dk; M2'de K3 ince ayarı ≤6 saat ve tepe RAM ≤12 GB |
| **6 – VR Sanal Ekran** | 3 hafta + cihaz | IWSDK ve R3F için 2 günlük karşılaştırma; 1A için VR teması (büyük hedefler, hover'a bağlı olmayan etkileşim); 1B uikit ekranı (taşıma, ölçekleme, kavis, dokunma, simge sürükle-bırak, sayfalar); 1C HTML-in-Canvas özellik testi | 🥽 Quest 3S'te: 72 fps; parmakla basma isabeti ≥%95 (≥64 mm hedef boyutunda); ekran taşıma ve ölçekleme 5 denemede 5; simge sürükle-bırak çalışıyor; 1A'da çimdikle tıklama doğrulanmış; 10 dk kullanımda rahatsızlık bildirimi yok |
| **7 – VR Eğitim Ortamı** | 3 hafta | Sanal sınıf; VR LOD'ları; tutma, bırakma, mıknatıs, fizik; delikli kutu, üst üste koyma; Mod 1B ↔ Mod 2 geçişi; aynı etkinlik JSON'unun VR oluşturucusu | 🥽 "Topu sepete koy" ilk denemede 10 yaş üstü 3 çocuğun en az 2'sinde başarılı (gözetimli); tutma kararlılığı (istemeden düşürme) <%10; mod geçişi <1 sn; 72 fps |
| **8 – Ses ve erişilebilirlik** | 2 hafta | Türkçe TTS aday lisans ve dinleme testi; tüm yönerge setinin üretimi veya kaydı; öğretmen ses kaydı; tek tuş tarama; zorluk profilleri; etkinlik oluşturucu v2 (tüm şablonlar); WCAG 2.2 AA (paneller) | Her etkinlik yalnız sesle anlaşılabiliyor (öğretmen değerlendirmesi); tek tuşla tüm etkinlikler tamamlanabiliyor; otomatik erişilebilirlik taraması (axe) hatasız; öğretmen yeni etkinliği kod yazmadan ≤5 dakikada oluşturuyor |

**Toplam:** ~21 hafta (~5 ay). Aşama 6–7 Quest 3S cihazına erişime bağlıdır.

---

## 19. Gerçekçi olmayan veya yanıltıcı beklentiler

1. Tek fotoğrafla her açıda ve ışıkta yüksek doğruluk: garanti edilemez.
2. Lisansın %100 otomatik doğrulanması: mümkün değil; insan onayı şart.
3. Normal web sayfasının WebXR içinde kendiliğinden görünmesi: **olmaz**; 1A, 1B veya 1C gerekir.
4. Sitenin Quest Browser penceresinin boyutunu veya kavisini programla değiştirmesi: **olmaz** (sistem kontrolünde).
5. Webcam'den gerçek derinlik: yok.
6. Kötü ışıkta mor/lacivert ayrımı: güvenilmez.
7. Tarayıcı önbelleğinin kalıcı olması: garanti değil (özellikle iOS).
8. Sınırsız ücretsiz barındırma: yok.
9. İnsansız model yayını: önerilmez (çocuğa yanlış "doğru" geri bildirimi verme riski).
10. 10 yaş altı çocukla Quest kullanımı: Meta koşullarına aykırı.
11. Quest gözlük kamerasıyla web'de gerçek nesne tanıma: kapsam dışı.

---

## 20. Uygulama öncesi doğrulama listesi (⚠)

Poly Haven, Poly Pizza ve Openverse API koşulları ve limitleri · Sketchfab API sözleşmesi tam metni · RF-DETR ve MediaPipe Model Maker (arm64) · Türkçe TTS model kartları · Hetzner güncel fiyatı ve Cloudflare Pages dosya sınırı · Quest Browser'da çimdikle DOM tıklama, Türkçe TTS, WebGPU ve HTML-in-Canvas · WebXR silindir katmanı · KVKK yurt dışı aktarım ve VERBİS için hukuki görüş · Meta yaş politikasının Türkiye için geçerli hali.

## 21. Kaynaklar
- VR/XR: [Meta WebXR Hands](https://developers.meta.com/horizon/documentation/web/webxr-hands/) · [Meta Browser specs](https://developers.meta.com/horizon/documentation/web/browser-specs/) · [Meta Windows tasarımı](https://developers.meta.com/horizon/design/windows/) · [Meta WebXR Layers](https://developers.meta.com/horizon/documentation/web/webxr-layers/) · [MDN createCylinderLayer](https://developer.mozilla.org/en-US/docs/Web/API/XRWebGLBinding/createCylinderLayer) · [IWSDK 1.0](https://developers.meta.com/vr/blog/immersive-web-sdk-1-0/) · [IWSDK spatial UI](https://developers.meta.com/horizon/documentation/web/iwsdk-guide-spatial-ui/) · [pmndrs/uikit](https://github.com/pmndrs/uikit) · [pmndrs/xr](https://github.com/pmndrs/xr) · [HTML-in-Canvas (Chrome)](https://developer.chrome.com/blog/html-in-canvas) · [WICG html-in-canvas](https://github.com/WICG/html-in-canvas) · [Quest Browser sürüm geçmişi](https://en.wikipedia.org/wiki/Meta_Quest_Browser)
- Yaş: [Meta hesap yaşı](https://www.meta.com/help/quest/734738691458324/) · [Meta veli bilgisi](https://www.meta.com/quest/parent-info/)
- Depolama/sunucu: [Cloudflare R2 fiyat](https://developers.cloudflare.com/r2/pricing/) · [Hetzner Cloud](https://www.hetzner.com/cloud/) · [Hetzner 2026 incelemesi](https://betterstack.com/community/guides/web-servers/hetzner-cloud-review/)
- 3D: [Kenney](https://kenney.nl/assets) · [Quaternius bundle](https://quaternius.itch.io/quaternius-lowpoly-bundle) · [Poly Haven](https://polyhaven.com/models) · [Sketchfab Download API kuralları](https://sketchfab.com/developers/download-api/guidelines) · [Sketchfab API sözleşmesi](https://sketchfab.com/developers/terms)
- Fotoğraf: [Openverse](https://openverse.org) · [Openverse ToS (arşiv)](https://webcf.waybackmachine.org/web/20240518175049/https://docs.openverse.org/terms_of_service.html)
- AI: [RT-DETR](https://github.com/lyuwenyu/RT-DETR) · [RF-DETR lisans](https://roboflow.com/model-licenses/rf-detr) · [Ultralytics lisans](https://www.ultralytics.com/license) · [OWLv2 model kartı](https://huggingface.co/google/owlv2-base-patch16) · [OWLv2 dokümanı](https://huggingface.co/docs/transformers/en/model_doc/owlv2) · [MediaPipe Model Maker](https://ai.google.dev/edge/mediapipe/solutions/customization/object_detector)
- Ses: [Piper tr_TR-dfki model kartı](https://huggingface.co/rhasspy/piper-voices/blob/main/tr/tr_TR/dfki/medium/MODEL_CARD) · [Türkçe TTS karşılaştırması (ikincil)](https://www.ssdnodes.com/learn/open-source-turkish-tts-models-compared)
