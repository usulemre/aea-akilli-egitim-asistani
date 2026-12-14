# AEA Yol Haritası

Başlangıç: **14 Aralık 2026** · Toplam: ~21 hafta · Her aşama sonunda demo ve onay; bir sonraki aşama ancak onaydan sonra başlar.
İşaretler: ⚠ = resmî kaynakta doğrulanacak · 🥽 = Quest 3S'te gerçek cihaz testi şart.
Ayrıntılı gerekçeler: [PLAN.md](PLAN.md) · Pano: [AEA Yol Haritası](https://github.com/users/usulemre/projects/1) · [Milestones](https://github.com/usulemre/aea-akilli-egitim-asistani/milestones)

| Aşama | Süre | Başlangıç | Bitiş |
|---|---|---|---|
| 1 – Temel web prototipi | 2 hafta | 14.12.2026 | 28.12.2026 |
| 2 – 3D nesne kütüphanesi + hesaplar | 3 hafta | 29.12.2026 | 18.01.2027 |
| 3 – Yapay zekâ | 3 hafta | 19.01.2027 | 08.02.2027 |
| 4 – Otomatik fotoğraf toplama | 2 hafta | 09.02.2027 | 22.02.2027 |
| 5 – Otomatik model geliştirme | 3 hafta | 23.02.2027 | 15.03.2027 |
| 6 – VR sanal ekran | 3 hafta + cihaz | 16.03.2027 | 05.04.2027 |
| 7 – VR eğitim ortamı | 3 hafta | 06.04.2027 | 26.04.2027 |
| 8 – Ses ve erişilebilirlik | 2 hafta | 27.04.2027 | 10.05.2027 |

---

## Aşama 1 – Temel web prototipi
**Kapsam**
- Vite + React + react-three-fiber + Rapier ile 3D sahne
- 8–10 Kenney/Quaternius (CC0) nesnesi: elma, muz, top, sepet, kutu, kalem, üçgen, kare, daire
- Girdi soyutlaması: fare, dokunma, klavye (`işaret / tut / bırak` olayları)
- 3 etkinlik: "Bul", "Topu sepete koy", "Kırmızıları kutuya koy"
- Etkinlik JSON şeması v0
- Temel ses: 10 kayıtlı cümle + Web Speech API yedeği, "Tekrar dinle" düğmesi

**Başarı kriterleri**
- [ ] Mac M2'de Chrome/Safari ≥60 fps; tablette ≥30 fps — M2 Chrome ölçüldü (yayın derlemesi, 13.12.2026): 60 fps (ekran sınırı), karelerin %95'i ≤17,7 ms; Safari ve tablet ölçülecek
- [x] 3 etkinlik yalnız klavyeyle de tamamlanabiliyor — gerçek tuşlarla: Üçgeni bul (→ → Enter), Topu sepete koy (→ Boşluk → Boşluk), Kırmızıları kutuya koy (3 nesne); menüye dönüş ve seçim Tab/Enter
- [x] İlk yükleme <10 MB — boş önbellekle: sayfa + ilk etkinlik 1,3 MB ağ, arka planda çevrimdışı önbellek 4,2 MB (sıkıştırmasız); toplam ≤5,5 MB
- [ ] Bir özel eğitim öğretmeniyle deneme: "anlaşılır" geri bildirimi

## Aşama 2 – 3D nesne kütüphanesi + hesaplar
**Kapsam**
- FastAPI + PostgreSQL (yerel); roller (öğrenci/öğretmen/yönetici), öğrenci için sınıf kodu + resimli şifre
- Katalog şeması ve lisans kanıt kaydı
- Kenney/Quaternius yerel indeksi; Poly Haven, Poly Pizza, Sketchfab araması
- İçe aktarma hattı: glTF-Validator → gltf-transform → önizleme → yönetici onayı
- Manifest + Service Worker önbelleği + indirme ilerleme ekranı
- Öğretmen paneli v1 (nesne, etkinlik); ilerleme kaydı (IndexedDB → senkron)

**Başarı kriterleri**
- [ ] "elma" ara → ekle → başka cihazda görünüyor
- [x] ND/NC/belirsiz lisanslı model reddediliyor — lisans kararı ve içe aktarma kapısı testli (indirme başlamadan reddeder)
- [x] Optimize GLB ≤1 MB — kayıtlı 12 modelin en büyüğü 589 KB; yeni hedef 300 KB (#2)
- [x] Çevrimdışı ikinci açılış çalışıyor — yayın derlemesi, sunucu kapatıldıktan sonra: menü (8 etkinlik) ve dokulu modellerle etkinlik açıldı
- [x] Yetkisiz rol erişim testleri reddediliyor — oturumsuz 401, öğrenci/öğretmen yetki dışı 403, CSRF'siz istek 403 (api/tests)
- [ ] Yayına çıkış (R2, alan adı, VPS) **ayrı onayla**

## Aşama 3 – Yapay zekâ
**Kapsam**
- K0: MediaPipe nesne algılama (COCO)
- K1: renk (HSV) ve şekil (saf JS: renk maskesi → dışbükey gövde → yuvarlaklık + dikdörtgen doluluğu; OpenCV.js gerekmedi)
- K2: DINOv2-small ile prototip tabanlı yeni nesne tanıma (eğitimsiz)
- "Kameraya göster" etkinliği; öğretmen "fotoğraf çek → tanı" akışı
- Benchmark sayfası (fps, gecikme, bellek, model boyutu)

**Başarı kriterleri**
- [ ] 10 sınıflık gerçek test setinde K0 ≥%85, K2 (20 foto) ≥%80; 1/5/20 foto eğrisi raporlandı
- [ ] İyi ışıkta renk doğruluğu ≥%90
- [ ] M2 ≥20 fps, orta Android ≥8 fps
- [ ] Ağ izlemesinde sunucuya kamera karesi gitmediği doğrulandı

## Aşama 4 – Otomatik fotoğraf toplama
**Kapsam**
- Openverse, Wikimedia Commons, Open Images bağlayıcıları
- Lisans izin listesi + kanıt kaydı
- pHash kopya, bulanıklık, CLIP alaka, yüz filtresi
- OWLv2 otomatik kutulama; öğretmen onay ızgarası
- PostgreSQL iş kuyruğu + Mac M2 işçisi

**Başarı kriterleri**
- [ ] 5 nesnede uçtan uca çalışıyor
- [ ] Elle denetlenen 200 fotoğrafta lisans hatası 0
- [ ] Alaka filtresi sonrası yanlış nesne <%10
- [ ] Kopyaların ≥%95'i ayıklanıyor

## Aşama 5 – Otomatik model geliştirme
**Kapsam**
- "Biliniyor mu?" kontrolü → K2/K3 karar ağacı
- Eğitim/test ayrımı, metrik ekranı (doğruluk, karışıklık matrisi)
- Model sürümleme, Ed25519 imzalı manifest, geri alma, yönetici onayı
- K3 detektör adaylarının M2 karşılaştırması (SSDLite / RT-DETR-r18 / MediaPipe Model Maker)

**Başarı kriterleri**
- [x] "mor kalem" senaryosu öğretmen için ≤3 adım (yaz → fotoğrafları onayla → etkinlik oluştur; 12.12.2026)
- [x] Bilinen nesnede eğitim tetiklenmiyor (K0/COCO ya da yayındaki modelde 🟢 sınıf; test ile güvence altında)
- [x] Geri alma <1 dk (yerelde 35 ms; cihazlar bir sonraki açılışta/etkinlikte alır)
- [x] M2'de K3 ince ayarı ≤6 saat, tepe RAM ≤12 GB — SSDLite320: 2.000 kutu × 50 tur ≈0,8 sa, ~1,2 GB; RT-DETR-r18: ≈6,5 sa, ~6,7 GB MPS (≤1.800 kutu ya da ≤45 turda 6 saatin altında). MediaPipe Model Maker elendi (bkz. D7)

## Ara adım – Kamerayla el kontrolü (cihazsız)
Planın §2, §3, §12 ve §14 bölümlerinde vardı, takvime yazılmamıştı. Quest gelene kadar 3D sahne PC kamerasıyla elle kullanılır; hareket sözlüğü VR ile aynıdır.

**Kapsam**
- MediaPipe Hand Landmarker (cihazda, kare gönderilmez); imleç = başparmak ile işaret parmağı ucunun ortası (One Euro süzgeci)
- Çimdik = tut / seç, el açma = bırak (histerezisli eşikler), el kaybolursa 450 ms sonra bırakma
- Bekleyerek seçim (çimdik yapamayan çocuklar için), ekran düğmelerine çimdikle ya da bekleyerek basma
- Etkinlik ekranında ✋ düğmesi; tercih cihazda hatırlanır; ilerleme kaydında girdi `kamera_el`
- Masaüstü 3D sınıf (Aşama 7'nin cihazsız kısmı): raf, delikli şekil kutusu, üst üste koyma

**Başarı kriterleri**
- [x] Hareket mantığı birim testleri (6/6, `npm run test:birim`)
- [x] Sahne + el modeli M2'de ≥30 fps — el görünmezken 60 fps / 11,4 ms; gerçek elle oynarken 51 fps / 18 ms
- [x] "Topu sepete koy" ve "Kırmızıları kutuya koy" yalnız el olaylarıyla tamamlanıyor (çimdik ve bekleyerek)
- [ ] Gerçek elle 20 denemede tut-bırak isabeti ≥%90, istemeden bırakma <%10 (kullanıcı ölçecek)
- [x] Masaüstü 3D sınıf (#65): delikli şekil kutusu (`delik`), üst üste koyma (`ust_uste`, taban), raf, sınıf ortamı; 3 örnek etkinlik. Öğretmen panelinden bu şablonlarla oluşturma Aşama 8'deki kodsuz oluşturucuda

## Aşama 6 – VR sanal ekran
**Kapsam**
- IWSDK ve R3F/@react-three/xr 2 günlük karşılaştırma
- 1A: Quest Browser penceresi için VR teması (büyük hedefler, hover'sız etkileşim)
- 1B: @react-three/uikit ile WebXR içi AEA ekranı (taşıma, ölçekleme, düz/kavisli, dokunma, simge sürükle-bırak, sayfalar)
- 1C: HTML-in-Canvas özellik testi

**Başarı kriterleri** 🥽
- [ ] Quest 3S'te 72 fps
- [ ] Parmakla basma isabeti ≥%95 (≥64 mm hedef)
- [ ] Ekran taşıma ve ölçekleme 5/5
- [ ] Simge sürükle-bırak çalışıyor
- [ ] 1A'da çimdikle tıklama doğrulandı
- [ ] 10 dk kullanımda rahatsızlık bildirimi yok

## Aşama 7 – VR eğitim ortamı
**Kapsam**
- Sanal sınıf (masa, raf, sepet, kutu, delikli kutu, oyuncaklar, hayvanlar)
- El ile tutma/bırakma, mıknatıslı hedef, fizik, üst üste koyma
- Mod 1B ↔ Mod 2 geçişi; aynı etkinlik JSON'unun VR oluşturucusu

**Başarı kriterleri** 🥽
- [ ] "Topu sepete koy": 10 yaş üstü 3 çocuğun en az 2'si ilk denemede başarılı (gözetimli)
- [ ] İstemeden düşürme <%10
- [ ] Mod geçişi <1 sn; 72 fps

**Cihazsız yapılan (öykünücüyle, Meta IWER)**
- [x] Aynı etkinlik JSON'unun VR oluşturucusu (#44): etkinlik ekranında 🥽 düğmesi (yalnız VR destekleyen cihazda görünür; VR kodu ayrı parça, 43 KB sıkıştırılmış, yalnız o cihazlarda iner). Aynı masa, kaplar, fizik ve kurallar
- [x] El ile tutma/bırakma (#42): çimdikle tut, elin peşinden taşı, bırakınca mıknatıslı kaba yerleş. Kumandada kavrama/tetik. Uzaktan ışınla tutma da var. Öykünücüde "Topu sepete koy" elle ve kumandayla 0 yanlışla bitti; girdi `vr_el` / `vr_kol` olarak kaydediliyor
- [x] Oturan çocuk görüşü: oturum başında baş yüksekliği ölçülür, göz masa üstünün 45 cm yukarısına ayarlanır; masa ~1,2 m, ışınlanma yok
- [x] Dış bağlantı yok: el kütüphanenin CDN modeli yerine eklem noktalarından çiziliyor; kumanda düzeni kendi sunucumuzdan (`public/xr-kumanda`)
- [x] VR içi panel (Aşama 6, 1B'nin ilk hali; @react-three/uikit, MIT): yönerge ve geri bildirim, "Tekrar dinle", başarı kartı ("Aferin!", Tekrar oyna), etkinlik listesi (sayfalı). VR'dan çıkmadan etkinlik değiştirme ve tekrar oynama: tuval ve oturum korunur, yalnız sahne yenilenir. Öykünücüde kumanda ışınıyla denendi
- [x] Türkçe yazı tipi: uikit'in hazır yazı tiplerinde ğ ş ı İ ç yok → Roboto 2.138 (Apache-2.0) TTF'inden 127 karakterlik MSDF üretildi (`web/scripts/yazitipi-uret.mjs`), lisans ve atıf Emeği geçenler sayfasında
- [x] Paneli taşıma ve boyut (#38): alttaki "Tut ve taşı" çubuğu çimdik/tetikle tutulur; yakınsa el, uzaksa ışın (tutulduğu uzaklıkta) ile taşınır, panel hep çocuğa döner. "Küçült / Büyüt" (0,7–1,6 kat). Konum ve boyut cihazda saklanır. Öykünücüde kumandayla denendi
- [x] Simge sürükle-bırak (#39): VR menüsünde her etkinliğin yanında kendi 3B nesnesi (simge); simge el ya da ışınla tutulup masaya bırakılınca etkinlik başlar, başka yere bırakılırsa listeye döner. Kısa dokunuş da seçer. Öykünücüde kumandayla denendi (masaya bırakma → etkinlik değişti; masa dışı → değişmedi)
- [ ] 1B'nin kalanı: kavisli ekran (gerçek cihazda okunabilirliğe göre); iki elle ölçekleme yerine çocuk için düğmeler seçildi
- [x] VR oyun ve öğrenme odası: Poly Haven (CC0) gerçekçi mobilya, bitki ve laminat parke (8 model + 1 doku, küçültülmüş ~1,9 MB) ile gerçek ölçüde oda: okuma köşesi, konsol, çekmeceli dolap, pencereden gün ışığı; duvar resimleri, çerçeveler, halılar ve yumuşak gölgeler kodla. Masaüstü sahne de aynı odanın sade hâlini kullanır. Gerçek zamanlı gölge yok (Quest için). Yalnız VR'da iner
- [ ] Başka ortamlar (muayene odası, mutfak, market) ve öğretmenin etkinliğe ortam seçmesi
- [x] Rehber karakter (ilk sürüm Kenney Mini Characters, gerçekçi değildi; yerini aşağıdaki aldı)
- [x] Gerçekçi rehber öğretmen: MakeHuman/MPFB ile üretilmiş giyinik kadın öğretmen (CC0) + Quaternius Universal Animation Library hareketleri (CC0), Blender'da iskelete aktarıldı. 1,3 MB (38 bin üçgen, 2 hareket, 15 yüz şekli). Dik durur (gövde ve bacaklar dinlenme duruşunda, kayıtlı hareketten yalnız kollar/eller), hep gülümser, hafif nefes alır; konuşurken elleriyle konuşur ve ağzı hece ritminde oynar, 2–5 sn'de bir göz kırpar, başı ve boynu çocuğa döner, ara sıra masaya göz atar; ara doğruda ve başarıda baş sallar, kocaman gülümser (yanaklar kalkar). Ekranda masanın solunda yerde, VR'da gerçek boyda (1,65 m) masanın sol arkasında. Üretim betikleri `araclar/karakter`
- [x] Çocuklara göre yeniden tasarım: insan öğretmen yerine beyaz önlüklü, papyonlu, sevimli ayıcık öğretmen (kodla; model dosyası yok). Masanın karşısında çocukla yüz yüze durur; açılışta ve dokununca el sallar, konuşurken ağzı ve eli oynar, ara doğruda baş sallar, bitişte zıplar. İnsan öğretmen modeli ve `araclar/karakter` betikleri kaldırıldı (git geçmişinde duruyor)
- [x] Işık ve efektler: Poly Haven "School Hall" HDRI ortam ışığı (CC0); ekranda yumuşak ortam gölgesi, parıltı, vinyet, ACES ton eşleme ve kenar yumuşatma (@react-three/postprocessing; VR'da kapalı, zayıf cihazda AO kapalı)
- [x] Ödül ve sesler: bitişte konfeti (ekran + VR); alma, bırakma ve doğru sesleri Kenney "Interface Sounds" (CC0, 28 KB)
- [x] VR'da "oradayım" hissi: gerçek eller (önce Immersive Web generic-hand; sonra bedenin kendi elleri), uzamsal ses (öğretmenin sesi ağzından, nesne sesleri yerinden), titreşim, avuçla itme, elin yüksekliğini izleyen tutma, pencere dışında bahçe (CC0) ve kısık kuş sesleri (kamu malı), öğretmenin ipucunda parmakla göstermesi ve el sallamaya karşılık vermesi, girişte yumuşak açılma (öykünücüde denendi; gerçek Quest'te titreşim, ses ve kare hızı ölçülecek)
- [x] Gerçekçi tutma ve kendi beden: tutulan nesne eli 6 eksende izler (döner), hızlı bırakınca fırlar (hız sınırlı, masadan düşen yerine döner); insan tutuşu (oyunlardaki yöntem): nesnenin biçimine göre hazır tutuş duruşu (küre, uzun, kutu, levha); nesne ele doğal hizaya döner (muz avuçtan enine, levha avuca yatık) ve avucun içine kayarak oturur; parmaklar gerçek elden tutuş duruşuna 0,14 sn'de yumuşakça geçer, boğum boğum (kök, orta, uç) kapanıp nesnenin yüzeyine oturur; nesneye yaslanan başparmak önce açılıp yüzeyi izleyerek kıvrılır. Parmak başına serbestlik: nesneye değen parmak tutuşta kilitli kalır, değmeyen parmak gerçek parmağı izler ama nesnenin içine giremez. Elle kavrama da nesnenin gerçek biçiminden ölçülür. Tutmadan önce parmaklar gerçek el ya da kumanda tuşlarıyla oynar. El takibinde çimdik gerekmez: başparmak ve iki parmak nesneyi sarınca avuçla kavranır, el açılınca (parmak uçları avuçtan uzaklaşınca) bırakılır. Elde tutulan nesne yüze getirilip evrilip çevrilebilir (masa sınırı yok, tutulduğu duruş korunur) ve öbür ele verilebilir. Ayrı el modeli yok: parmak hareketleri bedenin kendi ellerine aktarılır (kol, bilek, el tek parça); kumandada da el görünür. Aşağı bakınca çocuk kendi bedenini görür (Quaternius, CC0; sweatshirt, kot, spor ayakkabı kodla boyandı, 120 KB): kollar bileklere IK ile uzanır, ayaklar yere basar ve çocuk yürüyünce adım atar; yalnız gerçek yürüme (çubukla kayma yok). Öykünücüde denendi; Quest bacakları izlemez, bacaklar tahmindir
- [ ] Pişmiş ışık (lightmap): şimdilik gerekmiyor, sınıf modelinin dokuları ışığı zaten boyalı taşıyor; Quest'te gölge maliyeti ölçülünce yeniden bakılacak
- [x] Profesyonel sınıf: kodla çizilen oda ve Poly Haven mobilyaları yerine stilize sınıf modeli (Sketchfab, Mumladze28, CC-BY 4.0; ön sıralar ve öğretmen masası çıkarıldı, 2,4 MB). Ekranda ve VR'da aynı sınıf; kara tahta karşıda, öğretmen önünde
- [x] Profesyonel görünüm: ayıcığın yerine stilize, beyaz önlüklü öğretmen (Sketchfab "Doctor", Stan, CC-BY 4.0; stetoskop çıkarıldı, 1,1 MB). Duruş, bakış, el sallama, anlatma, baş sallama ve sevinç kodla kemiklere verilir; ana sayfada aynı modelden portre
- [x] Çocuk odası: açık mavi/krem duvarlar, renkli bayrak süsü, alfabe-sayı posteri, armut koltuklu okuma köşesi, renkli kutulu oyuncak rafı, oyun halıları (hepsi kodla); ekranda yalnız iki resim (sade)
- [ ] Konuşurken ağız hareketi (modelde çene kemiği yok: yüz şekli eklemek gerekir); göz kırpma
- [ ] Gerçek Quest'te 72 fps, el takibi kararlılığı, çocuk denemesi 🥽

## Aşama 8 – Ses ve erişilebilirlik
**Kapsam**
- Türkçe TTS adaylarının lisans ve dinleme testi
- Tüm yönerge setinin üretimi/kaydı (hal ekli nesne kayıtları); öğretmen ses kaydı
- Tek tuş (switch) tarama, zorluk profilleri
- Kodsuz etkinlik oluşturucu v2 (tüm şablonlar); WCAG 2.2 AA (paneller)

**Başarı kriterleri**
- [ ] Her etkinlik yalnız sesle anlaşılabiliyor — öğretmen değerlendirmesi bekliyor (yönerge açılışta okunur, taramada nesne adları okunur, tüm cümleler öğretmen sesiyle kaydedilebilir)
- [x] Tek tuşla tüm etkinlikler tamamlanabiliyor — 6 3D etkinlik yalnız tek tuşla bitti (1–6 basış, 0 yanlış); menü ve bitiş penceresi de taranıyor (#49)
- [x] axe taraması hatasız — axe-core 4.14, WCAG 2.0/2.1/2.2 A+AA: 9 panel sekmesi, oluşturucunun 6 şablonu, öğrenci ayarları, giriş formu ve 9 çocuk ekranında 0 ihlal (3 bulgu düzeltildi: onay kutusu hedef boyutu, iki geçersiz aria-label)
- [ ] Öğretmen yeni etkinliği kod yazmadan ≤5 dk'da oluşturuyor — geliştirici ölçümü 54 sn (önizleme + yayın dahil); gerçek öğretmenle ölçülecek

**Yapılanlar**
- Türkçe TTS: ticari kullanıma açıkça uygun model yok (D8); ana kaynak öğretmen sesi, yedek Web Speech (#46)
- Öğretmen ses kaydı: Panel > Sesler, cümle cümle Opus kaydı; öğrenciye yalnız kendi öğretmeninin sesi gider (#48)
- Tek tuş tarama ve öğrenci profilleri: girdi, tarama hızı, destek düzeyi, konuşma hızı, el ayarları (#49)
- Kodsuz etkinlik oluşturucu: 7 şablon (Eşleştir dahil: örnekli tabaklar, nesneye ya da renge göre), hâl ekli otomatik metin, otomatik yerleşim/çeldirici, önizleme (#50)
- Hareketi azalt: CSS animasyonları ve 3D'de nabız/zıplama kısılır (#51)
