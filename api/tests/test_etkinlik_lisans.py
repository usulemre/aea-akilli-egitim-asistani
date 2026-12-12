import copy
import json
from pathlib import Path

import pytest

from aea import lisans
from aea.etkinlik_sema import Etkinlik

VERI = Path(__file__).parents[2] / "web/src/etkinlik/veri"
ORNEKLER = {f.name: json.loads(f.read_text()) for f in sorted(VERI.glob("*.json"))}


@pytest.mark.parametrize("ad", list(ORNEKLER))
def test_ornek_etkinlikler_gecerli(ad):
    Etkinlik.model_validate(ORNEKLER[ad])


@pytest.mark.parametrize(
    "bozma, mesaj",
    [
        (lambda e: e["hedef"].update(kap="yok"), "hedef kap"),
        (lambda e: e["nesneler"].append(copy.deepcopy(e["nesneler"][0])), "benzersiz"),
        (lambda e: e["nesneler"][0].update(konum=[9, 0]), "masanın dışında"),
        (lambda e: e.update(sablon="ucur"), "sablon"),
        (lambda e: e.update(fazla="alan"), "fazla"),
    ],
)
def test_bozuk_etkinlik_reddedilir(bozma, mesaj):
    e = copy.deepcopy(ORNEKLER["2-topu-sepete-koy.json"])
    bozma(e)
    with pytest.raises(ValueError) as h:
        Etkinlik.model_validate(e)
    assert mesaj in str(h.value)


def test_ogretmen_etkinlik_kaydeder_yayinlar_ogrenci_manifestte_gorur(ogretmen, ogretmen2):
    e = copy.deepcopy(ORNEKLER["1-ucgeni-bul.json"])
    e["id"] = "kareyi-bul"
    e["hedef"] = {"nesne": "kare-1"}
    e["baslik"] = "Kareyi bul"
    assert ogretmen.put("/api/etkinlikler/kareyi-bul", json=e).status_code == 200
    # Başka öğretmen değiştiremez.
    assert ogretmen2.put("/api/etkinlikler/kareyi-bul", json=e).status_code == 403
    # Başka öğretmen yayından da kaldıramaz.
    assert ogretmen2.post("/api/etkinlikler/kareyi-bul/durum", json={"durum": "taslak"}).status_code == 403
    assert ogretmen.post("/api/etkinlikler/kareyi-bul/durum", json={"durum": "yayinda"}).json()["durum"] == "yayinda"
    m = ogretmen.get("/api/manifest").json()
    assert "kareyi-bul" in [x["id"] for x in m["etkinlikler"]]


@pytest.mark.parametrize(
    "ham, beklenen",
    [
        ("CC0", "uygun"), ("cc0-1.0", "uygun"), ("Public Domain", "uygun"),
        ("CC-BY-4.0", "atif_gerekli"), ("CC BY-SA 3.0", "atif_gerekli"), ("Attribution", "belirsiz"),
        ("CC-BY-NC-4.0", "uygun_degil"), ("CC BY-ND 4.0", "uygun_degil"), ("CC-BY-NC-SA", "uygun_degil"),
        ("Non-Commercial", "uygun_degil"), ("Editorial use only", "belirsiz"), (None, "belirsiz"), ("", "belirsiz"),
    ],
)
def test_lisans_politikasi(ham, beklenen):
    assert lisans.karar(ham) == beklenen


def test_atif_metni_yalniz_by_icin():
    assert lisans.atif_metni("Elma", "Ada", "CC0", "u", "K") is None
    assert "CC-BY-4.0" in lisans.atif_metni("Elma", "Ada", "CC-BY-4.0", "https://x", "Kaynak")


def test_polyhaven_aramasi_kelime_bazli_ve_uygunsuz_icerik_eler(monkeypatch):
    from aea.kaynaklar import polyhaven

    sahte = {
        "football": {"name": "Football", "tags": ["ball", "sport"], "categories": [], "polycount": 4000},
        "classic_laptop": {"name": "Classic Laptop", "tags": ["computer"], "categories": [], "polycount": 9000},
        "cigarette_pack": {"name": "Cigarette Pack", "tags": ["top", "box", "cigarette"], "categories": [], "polycount": 300},
        "bananas": {"name": "Bananas", "tags": ["fruit"], "categories": ["food"], "polycount": 2000},
    }
    monkeypatch.setattr(polyhaven, "_modeller", lambda: sahte)
    assert [x["kaynak_id"] for x in polyhaven.ara("top")] == ["football"]
    assert [x["kaynak_id"] for x in polyhaven.ara("muz")] == ["bananas"]


def test_goster_etkinligi_gecerli_ve_tanima_ornekleri(ogretmen, istemci):
    import math

    Etkinlik.model_validate(ORNEKLER["4-elmayi-goster.json"])
    bozuk = copy.deepcopy(ORNEKLER["4-elmayi-goster.json"])
    bozuk["hedef"]["kap"] = "x"
    with pytest.raises(ValueError):
        Etkinlik.model_validate(bozuk)

    birim = [1 / math.sqrt(768)] * 768
    y = ogretmen.post("/api/tanima", json={"ad": "Silgi", "model": "dinov2-small-q8@8b1f705", "gommeler": [birim, birim]})
    assert y.status_code == 201 and y.json()["sayi"] == 2
    assert ogretmen.post("/api/tanima", json={"ad": "silgi", "model": "dinov2-small-q8@8b1f705", "gommeler": [[0.5] * 768]}).status_code == 422
    assert ogretmen.post("/api/tanima", json={"ad": "silgi", "model": "dinov2-small-q8@8b1f705", "gommeler": [[1.0] * 10]}).status_code == 422
    # Örnekler onaysız yayına çıkmaz: manifestte yayında sürüm yoksa tanıma kaydı yok.
    assert ogretmen.get("/api/manifest").json()["tanima"] is None
    assert istemci.post("/api/tanima", json={"ad": "x", "model": "a@b", "gommeler": [birim]}).status_code in (401, 403)
    assert ogretmen.delete("/api/tanima/silgi").json() == {"silinen": 2}


@pytest.mark.parametrize(
    "dosya,bozma,mesaj",
    [
        ("5-sekilleri-deliklere-koy.json", lambda e: e["kaplar"][0].pop("sekil"), "sekil"),
        ("5-sekilleri-deliklere-koy.json", lambda e: e["kaplar"].pop(0), "uyan bir delik"),
        ("5-sekilleri-deliklere-koy.json", lambda e: e.__setitem__("hedef", {"kap": "delik-kare"}), "hedef boş"),
        ("6-kupleri-ust-uste-koy.json", lambda e: e["hedef"].__setitem__("kural", {"renk": "yesil"}), "küpler"),
        ("6-kupleri-ust-uste-koy.json", lambda e: e.__setitem__("sablon", "tasi"), "taban kabı yalnız"),
        ("2-topu-sepete-koy.json", lambda e: e["kaplar"][0].__setitem__("sekil", "kare"), "sekil"),
        ("8-aynilari-eslestir.json", lambda e: e["kaplar"][0].pop("ornek"), "ornek"),
        ("8-aynilari-eslestir.json", lambda e: e["kaplar"].pop(0), "aynısının tabağı"),
        ("8-aynilari-eslestir.json", lambda e: e.__setitem__("hedef", {"kap": e["kaplar"][0]["id"]}), "hedef boş"),
        ("8-aynilari-eslestir.json", lambda e: e.__setitem__("sablon", "tasi"), "eslesme kabı yalnız"),
        ("2-topu-sepete-koy.json", lambda e: e["kaplar"][0].__setitem__("ornek", {"tur": "top", "renk": "mavi"}), "ornek"),
    ],
)
def test_masaustu_sinif_sablon_kurallari(dosya, bozma, mesaj):
    from pydantic import ValidationError

    from aea.etkinlik_sema import Etkinlik

    e = copy.deepcopy(ORNEKLER[dosya])
    Etkinlik.model_validate(e)
    bozma(e)
    with pytest.raises(ValidationError, match=mesaj):
        Etkinlik.model_validate(e)


def test_onayli_modeller_girissiz_gorunur(istemci):
    y = istemci.get("/api/katalog/onayli")
    assert y.status_code == 200 and isinstance(y.json(), list)


@pytest.mark.parametrize("ham", ["CC-BY-NC-4.0", "CC BY-ND 4.0", "Editorial use only", None])
def test_ice_aktarma_uygunsuz_lisansi_indirmeden_reddeder(monkeypatch, ham):
    from aea import iceaktar
    from aea.kaynaklar import polyhaven

    monkeypatch.setattr(polyhaven, "bilgi", lambda _id: {"lisans": ham})

    def indirilmemeli(_id):
        raise AssertionError("lisansı uygun olmayan model için dosya listesi istenmemeli")

    monkeypatch.setattr(polyhaven, "dosyalar", indirilmemeli)
    with pytest.raises(iceaktar.IceAktarmaHatasi, match="Lisans uygun değil"):
        iceaktar.polyhaven_ice_aktar("ornek", "Örnek", "oyuncak", None)
