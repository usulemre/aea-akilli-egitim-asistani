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
