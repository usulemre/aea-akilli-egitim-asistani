-- Otomatik toplanan eğitim fotoğrafları. Fotoğraflar kullanıcılara DAĞITILMAZ;
-- yalnız öğretmen onayı ve tanıma örneği üretimi için tutulur. Her birinin lisans kanıtı saklanır.
CREATE TABLE fotograflar (
  id            bigserial PRIMARY KEY,
  ad_tr         citext NOT NULL,
  dosya         text NOT NULL,
  sha256        text NOT NULL,
  genislik      int NOT NULL,
  yukseklik     int NOT NULL,
  kaynak        text NOT NULL CHECK (kaynak IN ('openverse', 'commons', 'openimages')),
  kaynak_id     text NOT NULL,
  kaynak_sayfa  text,
  baslik        text,
  yazar         text,
  lisans        text NOT NULL,
  lisans_url    text,
  lisans_kaniti jsonb NOT NULL,
  durum         text NOT NULL DEFAULT 'analiz_bekliyor'
                CHECK (durum IN ('analiz_bekliyor', 'onay_bekliyor', 'otomatik_red', 'onaylandi', 'reddedildi')),
  red_nedeni    text,
  analiz        jsonb,
  kutu          real[],           -- [x, y, genişlik, yükseklik], 0–1 arası
  kutu_kaynagi  text,             -- openimages | owlv2 | ogretmen
  olusturan     int REFERENCES kullanicilar(id) ON DELETE SET NULL,
  olusturma     timestamptz NOT NULL DEFAULT now(),
  karar_veren   int REFERENCES kullanicilar(id) ON DELETE SET NULL,
  karar_zamani  timestamptz,
  UNIQUE (ad_tr, sha256),
  UNIQUE (ad_tr, kaynak, kaynak_id)
);
CREATE INDEX fotograflar_ad_durum ON fotograflar (ad_tr, durum);
