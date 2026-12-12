-- K2 tanıma örnekleri: öğretmen fotoğrafından cihazda çıkarılan gömme vektörleri.
-- Fotoğrafın kendisi sunucuya gelmez; vektörden fotoğraf geri üretilemez.
CREATE TABLE tanima_ornekleri (
  id          serial PRIMARY KEY,
  ad_tr       citext NOT NULL,
  model       text NOT NULL,
  gomme       real[] NOT NULL,
  olusturan   int REFERENCES kullanicilar(id) ON DELETE SET NULL,
  olusturma   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX tanima_ad ON tanima_ornekleri (ad_tr, model);
