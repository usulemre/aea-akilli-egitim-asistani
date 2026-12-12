# AEA API (Aşama 2)

FastAPI + PostgreSQL 17 (pgvector imajı). Hesaplar, sınıflar, etkinlikler, ilerleme kaydı, nesne kataloğu ve 3D model içe aktarma hattı.

## Yerel çalıştırma

```bash
docker compose up -d                       # depo kökünde: PostgreSQL (127.0.0.1:5433)
cd araclar && npm install && cd ..         # glTF doğrulama/optimizasyon araçları
cd api
uv sync
uv run python -m aea.yonet goc
uv run python -m aea.yonet etkinlikleri-yukle ../web/src/etkinlik/veri
AEA_GELISTIRME=1 uv run python -m aea.yonet gelistirme-tohumu
uv run uvicorn aea.ana:app --reload --port 8000   # API: http://localhost:8000/docs
uv run python -m aea.isci                         # ayrı terminal: iş kuyruğu işçisi
uv run pytest                                     # testler (ayrı aea_test veritabanı)
```

API'si olmayan CC0 paketler (Kenney, Quaternius): paket zip'i bir kez elle indirilir ve yerel indekse kaydedilir.
Lisans paketin içindeki `License.txt`'den okunur; CC0 değilse ya da pakette GLB yoksa kaydedilmez. Paketler
`depo/paketler`de durur (git'e girmez); modelleri panelde "Nesne ara" sonuçlarında Poly Haven'dan önce çıkar ve
"… olarak ekle" ile aynı içe aktarma hattından (doğrula → küçült → onay kuyruğu) geçer.

```sh
uv run python -m aea.paket kaydet --zip kenney_food-kit.zip --kaynak kenney --kimlik food-kit \
  --ad "Food Kit" --sayfa https://kenney.nl/assets/food-kit
uv run python -m aea.paket liste
```

**Geliştirme hesapları** (`gelistirme-tohumu`, yalnız `AEA_GELISTIRME=1` iken): `ogretmen@aea.test`, `yonetici@aea.test`; parola `aea/yonet.py` içindeki `GELISTIRME_PAROLASI`. Üretimde gerçek hesaplar `kullanici-ekle` ile açılır (parola sorulur, ekrana yazılmaz).

## Güvenlik özeti

| Konu | Uygulama |
|---|---|
| Parola | Argon2id (`argon2-cffi`) |
| Oturum | Rastgele belirteç, veritabanında yalnız SHA-256 özeti; çerez `HttpOnly`, `SameSite=Lax`, üretimde `Secure` (`AEA_GUVENLI_CEREZ=1`) |
| CSRF | Durum değiştiren her istekte `X-AEA: 1` başlığı zorunlu + SameSite çerez |
| Hız sınırı | Giriş uçlarında IP başına 8 deneme/dk |
| Yetki | Rol tabanlı (öğrenci/öğretmen/yönetici); öğretmen yalnız kendi sınıfını görür, başkasınınki 404 |
| Öğrenci | E-posta yok; sınıf kodu + takma ad + 3 resimli şifre (öğretmene bir kez gösterilir, özeti saklanır) |
| KVKK | Tanı/sağlık verisi alanı yok; öğrenci silme tüm denemeleri siler; denetim günlüğü |
| Model içe aktarma | Yalnız izinli sunuculardan HTTPS indirme, md5 kontrolü, yol geçişi engeli, boyut sınırı, glTF-Validator (harici URI reddi), optimizasyon sonrası yeniden doğrulama, ≤1 MB ve ≤20k üçgen |

## Model içe aktarma hattı

`POST /api/katalog/ice-aktar` → iş kuyruğu → işçi: indir → doğrula → `gltf-transform optimize` (meshopt + WebP 1024 px + sadeleştirme) → sınır yoksa daha çok sadeleştir → içerik özetli dosya adı (`elma.<sha>.glb`) → nesne **onay bekliyor** → yönetici onayı → `/api/manifest` ve `/api/emegi-gecenler`.

Kaynaklar: **Poly Haven** (CC0; User-Agent + "Powered by Poly Haven" koşulu, bkz. #52). Poly Pizza ve Sketchfab sonraki adımda.

Not: Plan KTX2 doku diyordu; KTX2 için `toktx` ikili dosyası gerekiyor. Şimdilik WebP kullanılıyor (Three.js `EXT_texture_webp` destekler); KTX2 VR performans testinde (Aşama 6) yeniden değerlendirilecek.

## Fotoğraf toplama hattı (Aşama 4)

`foto_topla` işi API işçisinde, `foto_analiz` işi Mac işçisinde ([../isci](../isci/README.md)) çalışır.

1. **Arama** (yalnız resmî API ve veri seti dosyaları, kazıma yok):
   - **Openverse:** anonim erişim; `license=cc0,pdm,by,by-sa`, `category=photograph`, 20'lik sayfalar, istekler arasında 1 sn bekleme.
   - **Wikimedia Commons:** `extmetadata` ile her dosyanın lisansı; tanıtıcı User-Agent.
   - **Open Images V7:** yalnız doğrulama alt kümesi (~40 MB CSV, ilk kullanımda iner). Hazır kutular var, kalabalık ve çizim kutuları atlanır.
2. **Lisans** (`lisans.foto_lisansi`): yalnız CC0, PDM, CC-BY ve CC-BY-SA kabul edilir (sürümlü). NC, ND, GFDL, sürümsüz "CC BY" ve tanınmayan her şey elenir. Commons'ta `personality` (kişilik hakkı) kısıtlı dosyalar da elenir. Her fotoğrafın ham lisans alanları, kaynak sayfası, indirme adresi ve alınma zamanı `lisans_kaniti` sütununda saklanır.
3. **İndirme:**
   - Yalnız izinli sunuculardan (`IZINLI_FOTO_SUNUCULARI`), HTTPS ile. Yönlendirme izlenmez. En çok 15 MB.
   - Pillow içeriğe bakarak açar (yalnız JPEG, PNG, WebP). Sıkıştırma bombası sınırı var.
   - EXIF ve GPS dahil tüm üst veri atılır. Fotoğraf en çok 1024 px JPEG olarak yeniden kodlanır; 224 px'ten küçükleri elenir.
4. **Depolama:** `foto_depo/` herkese açık `/depo`'dan **ayrıdır**. Fotoğraflar yalnız öğretmen oturumuyla (`/api/fotograflar/{id}/dosya`) ya da işçi anahtarıyla okunur ve **öğrencilere dağıtılmaz**.
5. **Analiz** (Mac) ve **otomatik karar** (sunucu, `rotalar/fotograf.py` → `ESIK`). Elenme nedenleri: yüz ≥0,85, belirgin bulanık, CLIP alakası <0,5, nesne bulunamadı, nesne görüntünün %2'sinden küçük, kopya (çok kırpımlı pHash ≤12).
6. **Öğretmen onayı:** panel > Fotoğraflar. Onaylama, reddetme, kutu çizme, toplu onay. Onaylananlardan tarayıcıda K2 tanıma örneği üretilir; sunucuya yalnız gömme vektörü gider.

```bash
uv run python -m aea.yonet foto-kararlari-yenile   # eşik değişince otomatik kararları yeniden hesapla
uv run python -m aea.lisans_denetim 200 > denetim.csv   # elle lisans denetimi için rastgele 200 fotoğraf
```

İşçi anahtarı: sunucuda yalnız SHA-256 özeti (`AEA_ISCI_ANAHTAR_OZETI`) tutulur. Tanımlı değilse işçi uçları kapalıdır (503).

## Otomatik model geliştirme (Aşama 5)

**Akış (öğretmen için 3 adım):** Panel → *Nesne öğret* → “mor kalem” yaz.
1. `bilinen.py` ifadeyi nesne + renge ayırır. Nesne K0'da (COCO) varsa ya da yayındaki K2 sürümünde 🟢 ölçülmüşse **eğitim yok**, öğretmen hemen etkinlik oluşturur. Renk (mor) hiçbir zaman eğitilmez; cihazda K1 renk analiziyle ölçülür. Değilse fotoğraf toplama işi kendiliğinden açılır.
2. Öğretmen fotoğrafları onaylar ve “Onayladım, modeli hazırla” der → `k2_aday` işi → Mac işçisi (`isci/k2_aday.py`).
3. Yönetici sürümü yayınladıktan sonra “Etkinlik oluştur” → “Mor kalemi göster” (Türkçe belirtme hâli otomatik).

**Ölçüm (sızıntısız):** Her nesnenin örnekleri gruplara ayrılır (aynı yazar/çekim serisi; öğretmenin aynı günkü çekimi). Bir grup ya tümüyle eğitimde ya tümüyle testte kalır, test ≈%30. Değerlendirme tarayıcıdaki kuralla birebir aynıdır (DINOv2 gömmesi, 1-NN, eşik 0,50, fark 0,02; Python ve tarayıcı gömmeleri kosinüs ≥0,98 uyuşuyor). Çıktılar: doğruluk, nesne bazında duyarlılık/kesinlik, karışıklık matrisi (“emin değilim” sütunuyla), örnek hatalar, 🟢 (test ≥5, ikisi de ≥%80) / 🟡 (≥%60) / 🔴. K2 bir nesnede 🔴 ise ve ≥150 kutulu fotoğraf varsa K3 önerisi gösterilir.

**Sürüm, imza, yayın:** `model_surumleri` (aday → yayında → eski / reddedildi). Yönetici *Modeller* sekmesinde metriklere bakar, “İmzala ve yayınla”ya basar. Ed25519 özel anahtarı yöneticinin tarayıcısında WebCrypto ile üretilir, **dışa aktarılamaz** ve IndexedDB'de durur. Sunucu yalnız açık anahtarı tutar ve imzayı doğrular. Veritabanı kısıtı imzasız ya da onaysız yayını imkânsız kılar. Geri alma: eski sürümde “Bu sürüme geri dön” (yeniden imzalanır). Acil durumda “yayından kaldır” seçilir; cihazlar K0+K1 ile devam eder. Tüm kararlar `denetim` tablosuna yazılır.

**Cihaz doğrulaması:** Manifest yalnız imzalı tanımlayıcıyı taşır. Cihaz imzayı doğrular, sonra dosyanın boyutunu ve SHA-256'sını kontrol eder; biri tutmazsa K2 kapalı kalır. Yayın derlemesinde açık anahtar `VITE_AEA_IMZA_ANAHTARI` ile uygulamaya gömülmelidir. Gömülü anahtar yoksa (yalnız yerel geliştirme) ilk görülen anahtar cihaza sabitlenir. Prototip dosyası yalnız JSON'dur (float16 gömmeler, sınıf başına ≤40, en çeşitli örnekler seçilir); kod çalıştırmaz.

Öğretmenin *Tanıma* sekmesinde kameradan eklediği örnekler de bir sonraki aday modele girer; öğrencilere ancak yönetici yayınlayınca ulaşır.
