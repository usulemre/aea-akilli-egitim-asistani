import json
import uuid
from datetime import datetime, timezone
from pathlib import Path

from conftest import Istemci

ETKINLIK = json.loads((Path(__file__).parents[2] / "web/src/etkinlik/veri/2-topu-sepete-koy.json").read_text())


def _sinif_ve_ogrenci(ogretmen: Istemci, ad="Papatyalar", takma="Ali"):
    s = ogretmen.post("/api/siniflar", json={"ad": ad}).json()
    o = ogretmen.post(f"/api/siniflar/{s['id']}/ogrenciler", json={"takma_ad": takma}).json()
    return s, o


def test_saglik(istemci):
    assert istemci.get("/api/saglik").json() == {"durum": "iyi"}


def test_yanlis_parola_ve_bilinmeyen_eposta_ayni_hata(istemci, ogretmen):
    a = istemci.post("/api/hesap/giris", json={"eposta": "ogretmen1@ornek.test", "parola": "yanlis"})
    b = istemci.post("/api/hesap/giris", json={"eposta": "yok@ornek.test", "parola": "yanlis"})
    assert a.status_code == b.status_code == 401
    assert a.json() == b.json()


def test_giris_hiz_siniri(istemci):
    kodlar = [istemci.post("/api/hesap/giris", json={"eposta": "x@y.z", "parola": "p"}).status_code for _ in range(10)]
    assert kodlar[:8] == [401] * 8 and kodlar[8:] == [429, 429]


def test_csrf_basligi_olmadan_reddedilir(uygulama, ogretmen):
    from fastapi.testclient import TestClient

    ham = TestClient(uygulama, cookies=ogretmen.cookies)
    assert ham.post("/api/siniflar", json={"ad": "x"}).status_code == 403


def test_oturumsuz_erisim_401(istemci):
    for yol in ("/api/siniflar", "/api/etkinlikler", "/api/manifest", "/api/hesap/ben"):
        assert istemci.get(yol).status_code == 401, yol


def test_ogrenci_resimli_sifre_ile_girer_ve_deneme_kaydeder(istemci, ogretmen):
    s, o = _sinif_ve_ogrenci(ogretmen)
    assert len(o["resimler"]) == 3 and len(set(o["resimler"])) == 3
    liste = istemci.get(f"/api/hesap/sinif/{s['kod'].lower()}").json()
    assert [x["takma_ad"] for x in liste["ogrenciler"]] == ["Ali"]
    assert "resim_sifre_ozet" not in json.dumps(liste)

    yanlis = list(reversed(o["resimler"]))
    assert istemci.post("/api/hesap/ogrenci-giris", json={"sinif_kodu": s["kod"], "takma_ad": "Ali", "resimler": yanlis}).status_code == 401
    y = istemci.post("/api/hesap/ogrenci-giris", json={"sinif_kodu": s["kod"], "takma_ad": "Ali", "resimler": o["resimler"]})
    assert y.status_code == 200 and y.json()["tur"] == "ogrenci"

    d = {"istemci_id": str(uuid.uuid4()), "etkinlik_id": "topu-sepete-koy", "sonuc": "tamamlandi", "sure_ms": 12000,
         "yanlis_sayisi": 1, "ipucu_sayisi": 0, "girdi": "fare", "cihaz": "masaustu",
         "zaman": datetime.now(timezone.utc).isoformat()}
    assert istemci.post("/api/denemeler", json={"denemeler": [d]}).json() == {"alinan": 1, "yeni": 1}
    # Aynı deneme ikinci kez gelirse (çevrimdışı senkron tekrarı) çift kayıt olmaz.
    assert istemci.post("/api/denemeler", json={"denemeler": [d]}).json() == {"alinan": 1, "yeni": 0}

    # Öğrenci öğretmen uçlarına erişemez.
    assert istemci.get("/api/siniflar").status_code == 403
    assert istemci.put("/api/etkinlikler/topu-sepete-koy", json=ETKINLIK).status_code == 403

    il = ogretmen.get(f"/api/siniflar/{s['id']}/ilerleme").json()
    assert il[0]["takma_ad"] == "Ali" and il[0]["tamamlanan"] == 1 and il[0]["ort_sure_sn"] == 12.0


def test_ogretmen_baskasinin_sinifini_goremez(ogretmen, ogretmen2):
    s, o = _sinif_ve_ogrenci(ogretmen, "Laleler", "Ayşe")
    for yol in (f"/api/siniflar/{s['id']}/ogrenciler", f"/api/siniflar/{s['id']}/ilerleme"):
        assert ogretmen2.get(yol).status_code == 404
    assert ogretmen2.delete(f"/api/siniflar/{s['id']}/ogrenciler/{o['id']}").status_code == 404
    assert ogretmen2.post(f"/api/siniflar/{s['id']}/ogrenciler", json={"takma_ad": "Sızma"}).status_code == 404


def test_ogrenci_silme_denemeleri_de_siler(istemci, ogretmen):
    s, o = _sinif_ve_ogrenci(ogretmen, "Güller", "Can")
    assert ogretmen.delete(f"/api/siniflar/{s['id']}/ogrenciler/{o['id']}").json() == {"silindi": True}
    assert ogretmen.get(f"/api/siniflar/{s['id']}/ogrenciler").json() == []


def test_yonetici_uclari_ogretmene_kapali(ogretmen, yonetici):
    assert ogretmen.post("/api/katalog/nesneler/1/karar", json={"karar": "onayli"}).status_code == 403
    assert ogretmen.get("/api/isler").status_code == 403
    assert yonetici.get("/api/isler").status_code == 200


def test_ogrenci_tercih_profili(istemci, ogretmen, ogretmen2):
    s, o = _sinif_ve_ogrenci(ogretmen, "Laleler", "Ece")
    yol = f"/api/siniflar/{s['id']}/ogrenciler/{o['id']}/tercihler"
    # Varsayılan profil eksiksiz döner.
    varsayilan = ogretmen.get(f"/api/siniflar/{s['id']}/ogrenciler").json()[0]["tercihler"]
    assert varsayilan["girdi"] == "standart" and varsayilan["rehber"] is True

    yeni = {
        "girdi": "tarama",
        "tarama_ms": 2500,
        "zorluk": "destekli",
        "ses_hizi": 0.8,
        "el": {"taraf": "sol", "bekleyerek": True},
        "rehber": False,
    }
    assert ogretmen.put(yol, json=yeni).json() == yeni
    # Tanı/engel gibi alanlar ve sınır dışı değerler kabul edilmez (yalnız tercih tutulur).
    assert ogretmen.put(yol, json={**yeni, "tani": "otizm"}).status_code == 422
    assert ogretmen.put(yol, json={**yeni, "tarama_ms": 100}).status_code == 422
    # Başka öğretmen bu öğrenciyi göremez/değiştiremez.
    assert ogretmen2.put(yol, json=yeni).status_code == 404

    y = istemci.post("/api/hesap/ogrenci-giris", json={"sinif_kodu": s["kod"], "takma_ad": "Ece", "resimler": o["resimler"]})
    assert y.json()["tercihler"] == yeni
    assert istemci.get("/api/hesap/ben").json()["tercihler"] == yeni
    # Öğrenci kendi profilini değiştiremez.
    assert istemci.put(yol, json={**yeni, "zorluk": "bagimsiz"}).status_code == 403
