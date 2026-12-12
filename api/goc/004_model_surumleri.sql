-- Aşama 5: model sürümleri (imzalı, yönetici onaylı), imza anahtarları ve öğretmenin "nesne öğret" istekleri.

CREATE TABLE imza_anahtarlari (
  id          serial PRIMARY KEY,
  acik_anahtar text NOT NULL UNIQUE,   -- Ed25519 açık anahtarı (ham 32 bayt, base64)
  aktif       boolean NOT NULL DEFAULT true,
  olusturan   int REFERENCES kullanicilar(id) ON DELETE SET NULL,
  olusturma   timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX imza_tek_aktif ON imza_anahtarlari (aktif) WHERE aktif;

CREATE TABLE model_surumleri (
  id           serial PRIMARY KEY,
  tur          text NOT NULL CHECK (tur IN ('k2_prototip')),
  surum        int NOT NULL,
  model        text NOT NULL,             -- gömme modeli (ör. dinov2-small-q8@8b1f705)
  dosya        text NOT NULL,             -- depoda göreli yol (içerik özetli ad)
  sha256       text NOT NULL,
  boyut        int NOT NULL,
  siniflar     text[] NOT NULL,
  metrikler    jsonb NOT NULL,
  durum        text NOT NULL DEFAULT 'aday' CHECK (durum IN ('aday', 'yayinda', 'eski', 'reddedildi')),
  tanimlayici  text,                      -- imzalanan kanonik JSON metni
  imza         text,                      -- Ed25519 imzası (base64)
  imza_anahtari int REFERENCES imza_anahtarlari(id),
  is_id        bigint,
  olusturma    timestamptz NOT NULL DEFAULT now(),
  karar_veren  int REFERENCES kullanicilar(id) ON DELETE SET NULL,
  karar_zamani timestamptz,
  karar_notu   text,
  UNIQUE (tur, surum),
  -- Yayında ya da eski (bir kez yayınlanmış) sürüm mutlaka imzalıdır: onaysız/imzasız yayın veritabanı düzeyinde imkânsız.
  CHECK (durum NOT IN ('yayinda', 'eski') OR (imza IS NOT NULL AND tanimlayici IS NOT NULL AND karar_veren IS NOT NULL))
);
CREATE UNIQUE INDEX model_tek_yayinda ON model_surumleri (tur) WHERE durum = 'yayinda';

CREATE TABLE ogretim_istekleri (
  id           serial PRIMARY KEY,
  metin        text NOT NULL,
  nesne        citext NOT NULL,
  renk         text,
  karar        jsonb NOT NULL,            -- "zaten biliniyor mu?" sonucu
  foto_is_id   bigint,
  aday_is_id   bigint,
  ogretmen_bitti boolean NOT NULL DEFAULT false,
  olusturan    int REFERENCES kullanicilar(id) ON DELETE SET NULL,
  olusturma    timestamptz NOT NULL DEFAULT now()
);
