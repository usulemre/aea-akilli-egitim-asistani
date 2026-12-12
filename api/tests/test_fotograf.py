import hashlib
import io

import pytest
from PIL import Image

from aea import ayarlar, fotograf_topla
from aea.kaynaklar.fotograf import Aday
from aea.lisans import foto_lisansi
from aea.rotalar.fotograf import FotoAnaliz, otomatik_karar

ANAHTAR = "test-isci-anahtari"


@pytest.mark.parametrize(
    "ham,surum,beklenen",
    [
        ("by", "2.0", ("CC-BY-2.0", "atif_gerekli")),
        ("by-sa", "4.0", ("CC-BY-SA-4.0", "atif_gerekli")),
        ("cc0", None, ("CC0-1.0", "uygun")),
        ("pdm", None, ("PDM", "uygun")),
        ("Public domain", None, ("PDM", "uygun")),
        ("CC BY-SA 3.0 de", None, ("CC-BY-SA-3.0", "atif_gerekli")),
        ("https://creativecommons.org/licenses/by/2.0/", None, ("CC-BY-2.0", "atif_gerekli")),
        ("http://creativecommons.org/publicdomain/zero/1.0/deed.en", None, ("CC0-1.0", "uygun")),
    ],
)
def test_foto_lisansi_kabul(ham, surum, beklenen):
    assert foto_lisansi(ham, surum) == beklenen


@pytest.mark.parametrize(
    "ham", ["CC BY-NC 2.0", "https://creativecommons.org/licenses/by-nd/2.0/", "by-nc-sa", "GFDL", "Attribution", "No restrictions", "CC BY", "", None]
)
def test_foto_lisansi_ret(ham):
    assert foto_lisansi(ham)[1] in ("uygun_degil", "belirsiz")


def test_indirme_adresi_izin_listesi():
    izinli = fotograf_topla.adres_izinli
    assert izinli("https://live.staticflickr.com/1/2_b.jpg")
    assert izinli("https://s3.amazonaws.com/open-images-dataset/validation/abc.jpg")
    assert not izinli("http://live.staticflickr.com/1/2_b.jpg")  # https değil
    assert not izinli("https://s3.amazonaws.com/baska-kova/x.jpg")
    assert not izinli("https://evil.example/upload.wikimedia.org/x.jpg")
    assert not izinli("https://upload.wikimedia.org:8443/x.jpg")
    assert not izinli("https://u:p@upload.wikimedia.org/x.jpg")
    assert not izinli("https://127.0.0.1/x.jpg")
    assert izinli("https://api.openverse.org/v1/images/4bc43a04-ef46-4544-a0c1-63c63f56e276/thumb/")
    assert not izinli("https://api.openverse.org/v1/images/?q=x")


def _jpeg(g=640, y=480, renk=(200, 30, 30), exif=True) -> bytes:
    resim = Image.new("RGB", (g, y), renk)
    b = io.BytesIO()
    if exif:
        e = Image.Exif()
        e[0x010F] = "GizliKameraMarkasi"  # Make
        resim.save(b, "JPEG", exif=e)
    else:
        resim.save(b, "JPEG")
    return b.getvalue()


def test_yeniden_kodlama_ust_veriyi_siler_ve_kucultur():
    veri, g, y = fotograf_topla.yeniden_kodla(_jpeg(3000, 2000))
    assert (g, y) == (1024, 683)
    assert b"GizliKameraMarkasi" not in veri
    assert not Image.open(io.BytesIO(veri)).getexif()


@pytest.mark.parametrize("ham,neden", [(_jpeg(200, 150), "kucuk"), (b"<svg></svg>", "bozuk"), (b"GIF89a" + b"\0" * 50, "bozuk")])
def test_yeniden_kodlama_reddeder(ham, neden):
    with pytest.raises(fotograf_topla.FotoHatasi, match=neden):
        fotograf_topla.yeniden_kodla(ham)


def _analiz(**kw) -> FotoAnaliz:
    v = {"id": 1, "phashler": ["f0f0f0f0f0f0f0f0", "0000ffff0000ffff"], "bulaniklik": 300.0, "yuzler": [], "alaka": 0.9, "owl": {"skor": 0.5, "kutu": [0.1, 0.1, 0.5, 0.5]}}
    return FotoAnaliz(**(v | kw))


def test_otomatik_karar_sirasi():
    assert otomatik_karar(_analiz(), False, []) == ("onay_bekliyor", None, None)
    assert otomatik_karar(_analiz(yuzler=[{"skor": 0.9, "kutu": [0, 0, 10, 10]}], alaka=0.1), False, [])[1] == "yuz"
    assert otomatik_karar(_analiz(bulaniklik=5), False, [])[1] == "bulanik"
    assert otomatik_karar(_analiz(alaka=0.2), False, [])[1] == "alakasiz"
    assert otomatik_karar(_analiz(owl=None), False, [])[1] == "nesne_bulunamadi"
    assert otomatik_karar(_analiz(owl=None), True, [])[0] == "onay_bekliyor"  # Open Images kutusu var
    assert otomatik_karar(_analiz(owl={"skor": 0.5, "kutu": [0.5, 0.5, 0.1, 0.1]}), False, [])[1] == "nesne_kucuk"
    # Kırpılmış kopya: aslının iç kırpımı (2. özet) eşleşir → kopya. Hiçbir özet yakın değilse → değil.
    assert otomatik_karar(_analiz(), False, [(7, ["1234123412341234", "0000ffff0000fff7"])]) == ("otomatik_red", "kopya", 7)
    assert otomatik_karar(_analiz(), False, [(7, ["0f0f0f0f0f0f0f0f", "ffff0000ffff0000"])])[0] == "onay_bekliyor"


@pytest.fixture
def foto_depo(tmp_path, monkeypatch):
    monkeypatch.setattr(ayarlar, "FOTO_DEPO", tmp_path)
    monkeypatch.setattr(ayarlar, "ISCI_ANAHTAR_OZETI", hashlib.sha256(ANAHTAR.encode()).hexdigest())
    return tmp_path


def _sahte_kaynaklar(monkeypatch, adaylar: list[Aday]):
    monkeypatch.setattr(fotograf_topla, "ARAYICILAR", {"openverse": lambda c, t, n: iter(adaylar)})
    monkeypatch.setattr(fotograf_topla, "indir", lambda c, url: _jpeg(renk=(int(url[-5]), 40, 40), exif=True))
    monkeypatch.setattr(fotograf_topla.time, "sleep", lambda s: None)


def _aday(i: int, lisans="by", baslik="eraser on desk") -> Aday:
    return Aday("openverse", f"ov-{i}", f"https://live.staticflickr.com/{i}{i}{i}{i}.jpg", f"https://flickr.com/{i}", baslik, "yazar",
                lisans, "2.0", None, {"id": f"ov-{i}"})


def test_toplama_lisans_ve_uygunsuz_suzgeci_ve_isci_akisi(uygulama, ogretmen, istemci, foto_depo, monkeypatch):
    _sahte_kaynaklar(monkeypatch, [_aday(1), _aday(2, lisans="by-nc"), _aday(3, baslik="beer eraser"), _aday(4), _aday(5, lisans="")])
    s = fotograf_topla.topla("Silgi", ["openverse"], 10, None)
    assert s["eklenen"] == 2
    assert s["elenen"] == {"lisans_uygun_degil": 1, "uygunsuz": 1, "lisans_belirsiz": 1}
    assert len(list((foto_depo / "silgi").glob("*.jpg"))) == 2

    fotolar = ogretmen.get("/api/fotograflar", params={"ad": "silgi"}).json()
    assert [f["durum"] for f in fotolar] == ["analiz_bekliyor"] * 2
    assert fotolar[0]["lisans"] == "CC-BY-2.0"
    assert ogretmen.get(f"/api/fotograflar/{fotolar[0]['id']}/dosya").headers["content-type"] == "image/jpeg"
    assert istemci.get(f"/api/fotograflar/{fotolar[0]['id']}/dosya").status_code == 401
    assert istemci.get(f"/depo/silgi/{fotolar[0]['id']}.jpg").status_code == 404  # herkese açık depoda değil

    # İşçi: anahtarsız/yanlış anahtar reddedilir
    assert istemci.post("/api/isci/is-al").status_code == 401
    assert istemci.post("/api/isci/is-al", headers={"Authorization": "Bearer yanlis"}).status_code == 401
    yetki = {"Authorization": f"Bearer {ANAHTAR}"}
    # Öğretmen oturumu işçi uçlarına erişemez
    assert ogretmen.post("/api/isci/is-al").status_code == 401

    is_ = istemci.post("/api/isci/is-al", headers=yetki).json()
    assert is_["ad_tr"] == "silgi" and "eraser" in is_["terimler"] and len(is_["fotograflar"]) == 2
    assert istemci.get(f"/api/isci/fotograflar/{is_['fotograflar'][0]['id']}", headers=yetki).status_code == 200
    assert istemci.post("/api/isci/is-al", headers=yetki).json() is None  # kuyrukta başka iş yok

    a, b = (f["id"] for f in is_["fotograflar"])
    sonuc = {
        "sonuclar": [
            {"id": a, "phashler": ["ffff0000ffff0000"], "bulaniklik": 200, "yuzler": [], "alaka": 0.92, "owl": {"skor": 0.4, "kutu": [0.2, 0.2, 0.5, 0.5], "sayi": 1}},
            {"id": b, "phashler": ["ffff0000ffff0001"], "bulaniklik": 200, "yuzler": [], "alaka": 0.9, "owl": {"skor": 0.4, "kutu": [0.2, 0.2, 0.5, 0.5], "sayi": 1}},
            {"id": 999999, "phashler": ["0000000000000000"], "bulaniklik": 1, "yuzler": [], "alaka": 0, "owl": None},  # işe ait değil: yok sayılır
        ],
        "olcum": {"sure_sn": 1.2, "tepe_ram_mb": 900},
    }
    y = istemci.post(f"/api/isci/isler/{is_['is_id']}/sonuc", headers=yetki, json=sonuc)
    assert y.json() == {"sayilar": {"onay_bekliyor": 1, "kopya": 1}}
    f1, f2 = ogretmen.get("/api/fotograflar", params={"ad": "silgi"}).json()
    assert (f1["durum"], f1["kutu"], f1["kutu_kaynagi"]) == ("onay_bekliyor", [0.2, 0.2, 0.5, 0.5], "owlv2")
    assert (f2["durum"], f2["red_nedeni"], f2["analiz"]["kopyasi"]) == ("otomatik_red", "kopya", a)

    # Öğretmen kararı: kutu düzeltme + onay; geçersiz kutu reddedilir
    assert ogretmen.post(f"/api/fotograflar/{a}/karar", json={"durum": "onaylandi", "kutu": [0.5, 0.5, 0.8, 0.1]}).status_code == 422
    assert ogretmen.post(f"/api/fotograflar/{a}/karar", json={"durum": "onaylandi", "kutu": [0.1, 0.1, 0.6, 0.6]}).status_code == 200
    f1 = ogretmen.get("/api/fotograflar", params={"ad": "silgi", "durum": "onaylandi"}).json()[0]
    assert f1["kutu_kaynagi"] == "ogretmen"
    assert ogretmen.post("/api/fotograflar/toplu-karar", json={"idler": [a, b], "durum": "reddedildi"}).json() == {"guncellenen": 2}
    ozet = {s["ad"]: s for s in ogretmen.get("/api/fotograflar/ozet").json()}
    assert ozet["silgi"]["sayilar"] == {"reddedildi": 2}

    # Aynı adaylar tekrar toplanınca kopya kayıt oluşmaz
    assert fotograf_topla.topla("silgi", ["openverse"], 10, None)["elenen"]["zaten_var"] == 2


def test_toplama_ucu_yetki_ve_tekrar(uygulama, ogretmen, istemci):
    assert istemci.post("/api/fotograflar/topla", json={"ad": "armut", "kaynaklar": ["openverse"]}).status_code == 401
    assert ogretmen.post("/api/fotograflar/topla", json={"ad": "armut", "kaynaklar": ["flickr"]}).status_code == 422
    assert ogretmen.post("/api/fotograflar/topla", json={"ad": "armut", "kaynaklar": ["openverse"], "adet": 500}).status_code == 422
    assert ogretmen.post("/api/fotograflar/topla", json={"ad": "Armut", "kaynaklar": ["openverse", "commons"]}).status_code == 202
    assert ogretmen.post("/api/fotograflar/topla", json={"ad": "armut", "kaynaklar": ["commons"]}).status_code == 409


def test_isci_anahtari_tanimsizsa_kapali(uygulama, istemci, monkeypatch):
    monkeypatch.setattr(ayarlar, "ISCI_ANAHTAR_OZETI", "")
    assert istemci.post("/api/isci/is-al", headers={"Authorization": "Bearer x"}).status_code == 503
