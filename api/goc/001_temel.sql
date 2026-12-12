-- AEA temel şema. Kişisel veri asgari: öğrenciler için gerçek ad, e-posta, fotoğraf, tanı bilgisi YOK.
CREATE EXTENSION IF NOT EXISTS citext;

CREATE TABLE kullanicilar (
  id           serial PRIMARY KEY,
  rol          text NOT NULL CHECK (rol IN ('ogretmen', 'yonetici')),
  eposta       citext NOT NULL UNIQUE,
  ad           text NOT NULL,
  parola_ozet  text NOT NULL,
  olusturma    timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE siniflar (
  id           serial PRIMARY KEY,
  ogretmen_id  int NOT NULL REFERENCES kullanicilar(id) ON DELETE CASCADE,
  ad           text NOT NULL,
  kod          text NOT NULL UNIQUE,
  olusturma    timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE ogrenciler (
  id           serial PRIMARY KEY,
  sinif_id     int NOT NULL REFERENCES siniflar(id) ON DELETE CASCADE,
  takma_ad     text NOT NULL,
  simge        text NOT NULL,
  resim_sifre_ozet text NOT NULL,
  -- Yalnız tercihler (girdi yöntemi, ses hızı, zorluk). Tanı/engel bilgisi tutulmaz (KVKK md. 6).
  tercihler    jsonb NOT NULL DEFAULT '{}'::jsonb,
  olusturma    timestamptz NOT NULL DEFAULT now(),
  UNIQUE (sinif_id, takma_ad)
);

CREATE TABLE oturumlar (
  belirtec_ozet text PRIMARY KEY,
  kullanici_id  int REFERENCES kullanicilar(id) ON DELETE CASCADE,
  ogrenci_id    int REFERENCES ogrenciler(id) ON DELETE CASCADE,
  son_kullanma  timestamptz NOT NULL,
  CHECK ((kullanici_id IS NULL) <> (ogrenci_id IS NULL))
);

CREATE TABLE etkinlikler (
  id           text PRIMARY KEY,
  veri         jsonb NOT NULL,
  durum        text NOT NULL DEFAULT 'taslak' CHECK (durum IN ('taslak', 'yayinda', 'arsiv')),
  olusturan    int REFERENCES kullanicilar(id) ON DELETE SET NULL,
  guncelleme   timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE nesneler (
  id             serial PRIMARY KEY,
  ad_tr          text NOT NULL,
  es_anlamlilar  text[] NOT NULL DEFAULT '{}',
  kategori       text NOT NULL,
  ozellikler     jsonb NOT NULL DEFAULT '{}'::jsonb,
  durum          text NOT NULL DEFAULT 'taslak' CHECK (durum IN ('taslak', 'onay_bekliyor', 'onayli', 'reddedildi', 'arsiv')),
  olusturan      int REFERENCES kullanicilar(id) ON DELETE SET NULL,
  olusturma      timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE nesne_varliklari (
  id             serial PRIMARY KEY,
  nesne_id       int NOT NULL REFERENCES nesneler(id) ON DELETE CASCADE,
  surum          int NOT NULL,
  glb_yolu       text NOT NULL,
  onizleme_yolu  text,
  boyut_bayt     int NOT NULL,
  ucgen_sayisi   int NOT NULL,
  sha256         text NOT NULL,
  kaynak         text NOT NULL,
  kaynak_id      text NOT NULL,
  kaynak_url     text NOT NULL,
  lisans         text NOT NULL,
  yazar          text,
  atif_metni     text,
  lisans_kaniti  jsonb NOT NULL,
  olusturma      timestamptz NOT NULL DEFAULT now(),
  UNIQUE (nesne_id, surum)
);

CREATE TABLE isler (
  id           bigserial PRIMARY KEY,
  tur          text NOT NULL,
  veri         jsonb NOT NULL,
  durum        text NOT NULL DEFAULT 'bekliyor' CHECK (durum IN ('bekliyor', 'calisiyor', 'bitti', 'hata')),
  sonuc        jsonb,
  hata         text,
  deneme       int NOT NULL DEFAULT 0,
  olusturan    int REFERENCES kullanicilar(id) ON DELETE SET NULL,
  olusturma    timestamptz NOT NULL DEFAULT now(),
  guncelleme   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX isler_bekleyen ON isler (olusturma) WHERE durum = 'bekliyor';

-- Etkinlik denemeleri. Kamera görüntüsü, ses veya video YOK.
CREATE TABLE denemeler (
  id             bigserial PRIMARY KEY,
  istemci_id     uuid NOT NULL UNIQUE,
  ogrenci_id     int NOT NULL REFERENCES ogrenciler(id) ON DELETE CASCADE,
  etkinlik_id    text NOT NULL,
  sonuc          text NOT NULL CHECK (sonuc IN ('tamamlandi', 'yarim')),
  sure_ms        int NOT NULL CHECK (sure_ms >= 0),
  yanlis_sayisi  int NOT NULL CHECK (yanlis_sayisi >= 0),
  ipucu_sayisi   int NOT NULL CHECK (ipucu_sayisi >= 0),
  girdi          text NOT NULL,
  cihaz          text NOT NULL,
  zaman          timestamptz NOT NULL
);
CREATE INDEX denemeler_ogrenci ON denemeler (ogrenci_id, zaman DESC);

CREATE TABLE denetim (
  id            bigserial PRIMARY KEY,
  kullanici_id  int REFERENCES kullanicilar(id) ON DELETE SET NULL,
  eylem         text NOT NULL,
  hedef         text NOT NULL,
  ayrinti       jsonb NOT NULL DEFAULT '{}'::jsonb,
  zaman         timestamptz NOT NULL DEFAULT now()
);
