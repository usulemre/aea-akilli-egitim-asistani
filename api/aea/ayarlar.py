"""Ortam değişkenlerinden ayarlar. Gizli değerler koda yazılmaz."""

import os
from pathlib import Path

KOK = Path(__file__).resolve().parent.parent

VERITABANI_URL = os.environ.get("AEA_VERITABANI_URL", "postgresql://aea:aea_yerel@127.0.0.1:5433/aea")

# Yerel dosya deposu (geliştirme). Yayında Cloudflare R2'ye (S3 API) geçilecek.
DEPO_KLASORU = Path(os.environ.get("AEA_DEPO", KOK / "depo"))
DEPO_URL_ONEKI = os.environ.get("AEA_DEPO_URL", "/depo")

# Üretimde True olmalı (çerez yalnız HTTPS).
GUVENLI_CEREZ = os.environ.get("AEA_GUVENLI_CEREZ", "0") == "1"
OTURUM_GUN = 30

# Geliştirmede Vite sunucusundan gelen isteklere izin.
IZINLI_KOKENLER = [k for k in os.environ.get("AEA_KOKENLER", "http://localhost:5173,http://localhost:5181").split(",") if k]

# Dış API'lere giden isteklerde genel uygulama adı (kişisel bilgi içermez).
KULLANICI_AJANI = "AEA-EgitimAsistani/0.1 (+https://github.com/usulemre/aea-akilli-egitim-asistani)"

# Node araçları (glTF doğrulama/optimizasyon).
ARACLAR_KLASORU = KOK.parent / "araclar"

# İçe aktarılan model sınırları.
MAKS_GLB_BAYT = 1_000_000
# Hedef (#2): nesne başına ≤300 KB. Ulaşılamazsa MAKS_GLB_BAYT altındaki en küçük sürüm kabul edilir.
HEDEF_GLB_BAYT = 300_000
MAKS_UCGEN = 20_000
MAKS_INDIRME_BAYT = 80_000_000

# Toplanan fotoğraflar: herkese açık /depo'dan AYRI, yalnız yetkili uçtan sunulur. Kullanıcılara dağıtılmaz.
FOTO_DEPO = Path(os.environ.get("AEA_FOTO_DEPO", KOK / "foto_depo"))
# Fotoğraf indirmeye izin verilen sunucular (API'lerin verdiği adreslerin barındığı yerler).
IZINLI_FOTO_SUNUCULARI = {
    "live.staticflickr.com",
    "upload.wikimedia.org",
    "thumb.wikimedia.org",
    "api.openverse.org",  # yalnız /v1/images/<kimlik>/thumb/ (Openverse'in resmî küçük görsel ucu)
    "s3.amazonaws.com",  # Open Images (CVDF kopyası, yalnız /open-images-dataset/ yolu)
}
MAKS_FOTO_BAYT = 15_000_000
FOTO_UZUN_KENAR = 1024
FOTO_EN_KISA_KENAR = 224

# Mac işçisinin API anahtarının SHA-256 özeti (anahtarın kendisi sunucuda tutulmaz).
ISCI_ANAHTAR_OZETI = os.environ.get("AEA_ISCI_ANAHTAR_OZETI", "")
