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
MAKS_UCGEN = 20_000
MAKS_INDIRME_BAYT = 80_000_000
