import base64

from conftest import Istemci
from test_hesap_yetki import _sinif_ve_ogrenci

from aea import ayarlar

# İçerik denetimi kap imzasına ve Opus başlığına bakar; tam bir dosya gerekmez.
OGG_OPUS = b"OggS" + b"\x00" * 24 + b"OpusHead" + b"\x01\x01" + b"\x00" * 200
WEBM_OPUS = b"\x1a\x45\xdf\xa3" + b"\x00" * 60 + b"A_OPUS" + b"\x00" * 300


def _yukle(c: Istemci, metin: str, veri: bytes):
    return c.post("/api/sesler", json={"metin": metin, "ses_b64": base64.b64encode(veri).decode()})


def test_ses_kaydi_yalniz_kendi_ogrencilerine_gider(istemci, ogretmen, ogretmen2, tmp_path, monkeypatch):
    monkeypatch.setattr(ayarlar, "DEPO_KLASORU", tmp_path)
    s, o = _sinif_ve_ogrenci(ogretmen, "Sesliler", "Deniz")

    y = _yukle(ogretmen, "Topu  al ve sepete koy.", OGG_OPUS)
    assert y.status_code == 201
    kayit = y.json()
    assert kayit["metin"] == "Topu al ve sepete koy."  # boşluklar sadeleşir
    assert kayit["url"].endswith(".ogg") and (tmp_path / kayit["url"].removeprefix("/depo/")).read_bytes() == OGG_OPUS
    # Aynı cümle yeniden kaydedilince yenisi geçer, eski dosya silinir.
    y2 = _yukle(ogretmen, "Topu al ve sepete koy.", WEBM_OPUS).json()
    assert y2["id"] == kayit["id"] and y2["url"].endswith(".webm")
    assert not (tmp_path / kayit["url"].removeprefix("/depo/")).exists()
    assert [x["metin"] for x in ogretmen.get("/api/sesler").json()] == ["Topu al ve sepete koy."]

    # Opus olmayan içerik (uzantı/başlık ne derse desin) reddedilir.
    assert _yukle(ogretmen, "Merhaba", b"RIFF" + b"\x00" * 100 + b"WAVE").status_code == 415
    assert _yukle(ogretmen, "Merhaba", b"OggS" + b"\x00" * 100 + b"Vorbis").status_code == 415

    # Öğrenci manifestinde kendi öğretmeninin sesi var; başka öğretmenin öğrencisinde yok.
    assert istemci.post("/api/hesap/ogrenci-giris", json={"sinif_kodu": s["kod"], "takma_ad": "Deniz", "resimler": o["resimler"]}).status_code == 200
    assert istemci.get("/api/manifest").json()["sesler"]["Topu al ve sepete koy."]["url"] == y2["url"]
    s2, o2 = _sinif_ve_ogrenci(ogretmen2, "Başkası", "Ece")
    istemci.post("/api/hesap/cikis", json={})
    istemci.post("/api/hesap/ogrenci-giris", json={"sinif_kodu": s2["kod"], "takma_ad": "Ece", "resimler": o2["resimler"]})
    assert istemci.get("/api/manifest").json()["sesler"] == {}

    # Öğrenci ses yükleyemez; başka öğretmen silemez; sahibi silince dosya da gider.
    assert _yukle(istemci, "x", OGG_OPUS).status_code == 403
    assert ogretmen2.delete(f"/api/sesler/{kayit['id']}").status_code == 404
    assert ogretmen.delete(f"/api/sesler/{kayit['id']}").json() == {"silindi": True}
    assert not (tmp_path / y2["url"].removeprefix("/depo/")).exists()
