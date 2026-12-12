-- Öğretmenin kendi sesiyle kaydettiği yönerge/geri bildirim cümleleri (Aşama 8).
-- Öğrencileri bu cümleleri sentez yerine öğretmenin sesinden duyar. Ses kişisel veridir: yalnız öğretmenin kendi
-- sınıflarındaki öğrencilere dağıtılır; öğretmen silince dosya da silinir.
CREATE TABLE ses_kayitlari (
  id           serial PRIMARY KEY,
  ogretmen_id  int NOT NULL REFERENCES kullanicilar(id) ON DELETE CASCADE,
  metin        text NOT NULL CHECK (length(metin) BETWEEN 1 AND 300),
  dosya        text NOT NULL,
  sha256       text NOT NULL,
  boyut        int NOT NULL CHECK (boyut > 0),
  olusturma    timestamptz NOT NULL DEFAULT now(),
  UNIQUE (ogretmen_id, metin)
);
