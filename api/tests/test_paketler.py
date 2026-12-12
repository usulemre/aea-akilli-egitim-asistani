import json
import struct
import zipfile

import pytest

from aea import ayarlar
from aea.kaynaklar import paketler

PNG = b"\x89PNG\r\n\x1a\n" + b"0" * 16
CC0 = "License: (Creative Commons Zero, CC0)\nhttp://creativecommons.org/publicdomain/zero/1.0/"


def _glb(js: dict) -> bytes:
    j = json.dumps(js).encode()
    j += b" " * (-len(j) % 4)
    return b"glTF" + struct.pack("<II", 2, 20 + len(j)) + struct.pack("<I4s", len(j), b"JSON") + j


def _paket(tmp_path, lisans=CC0, uyeler=None):
    z = tmp_path / "paket.zip"
    with zipfile.ZipFile(z, "w") as f:
        f.writestr("License.txt", lisans)
        for ad, veri in (uyeler or {
            "Models/GLB format/banana.glb": _glb({"images": [{"uri": "Textures/colormap.png"}]}),
            "Models/GLB format/Textures/colormap.png": PNG,
            "Models/GLB format/bookcaseOpenLow.glb": _glb({}),
            "Models/GLB format/rice-ball.glb": _glb({}),
            "Models/GLB format/knife.glb": _glb({}),
            "Previews/banana.png": PNG,
        }).items():
            f.writestr(ad, veri)
    return z


@pytest.fixture
def depo(tmp_path, monkeypatch):
    monkeypatch.setattr(ayarlar, "DEPO_KLASORU", tmp_path / "depo")
    return tmp_path


def _kaydet(z):
    return paketler.kaydet(z, kaynak="kenney", kimlik="food-kit", ad="Food Kit", sayfa="https://kenney.nl/assets/food-kit")


def test_kayit_arama_onizleme_ve_cikarma(depo):
    assert _kaydet(_paket(depo))["model_sayisi"] == 4
    assert [x["kaynak_id"] for x in paketler.ara("muz")] == ["food-kit--banana"]
    assert [x["kaynak_id"] for x in paketler.ara("raf")] == ["food-kit--bookcaseOpenLow"]  # camelCase kelimelere ayrılır
    assert paketler.ara("bıçak") == [] and paketler.ara("knife") == []  # uygunsuz içerik elenir
    assert paketler.ara("muz")[0]["onizleme"].endswith("food-kit--banana")
    assert paketler.onizleme("food-kit--banana") == PNG
    glb, on, bilgi = paketler.cikar("food-kit--banana", depo / "cikti")
    assert (glb.parent / "Textures/colormap.png").read_bytes() == PNG  # GLB'nin istediği doku da alınır
    assert on is not None and bilgi["lisans"] == "CC0-1.0"


@pytest.mark.parametrize("metin", ["License: CC BY-NC 4.0", "All rights reserved"])
def test_cc0_olmayan_paket_kaydedilmez(depo, metin):
    with pytest.raises(paketler.PaketHatasi, match="CC0"):
        _kaydet(_paket(depo, lisans=metin))


def test_glb_olmayan_paket_ve_guvensiz_yol(depo):
    with pytest.raises(paketler.PaketHatasi, match="GLB"):
        _kaydet(_paket(depo, uyeler={"Models/a.fbx": b"x"}))
    _kaydet(_paket(depo, uyeler={"a.glb": _glb({"images": [{"uri": "../../disari.png"}]})}))
    with pytest.raises(paketler.PaketHatasi):
        paketler.cikar("food-kit--a", depo / "cikti")
    with pytest.raises(paketler.PaketHatasi):
        paketler.cikar("food-kit--yok", depo / "cikti")


def test_paket_ice_aktarma_yalniz_ogretmen_ve_gecerli_kaynak(istemci, ogretmen):
    assert istemci.get("/api/katalog/paket-onizleme/food-kit--banana").status_code in (401, 403)
    assert ogretmen.get("/api/katalog/paket-onizleme/yok--yok").status_code == 404
    y = ogretmen.post("/api/katalog/ice-aktar", json={"kaynak": "baska", "kaynak_id": "a--b", "ad_tr": "x", "kategori": "x"})
    assert y.status_code == 422
