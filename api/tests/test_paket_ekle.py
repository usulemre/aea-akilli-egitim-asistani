import json
import struct

import pytest

from aea.iceaktar import IceAktarmaHatasi, paket_ice_aktar
from aea.paket_ekle import _glb_dis_kaynaklari


def _glb(tmp_path, js):
    j = json.dumps(js).encode()
    j += b" " * (-len(j) % 4)
    veri = b"glTF" + struct.pack("<II", 2, 20 + len(j)) + struct.pack("<I4s", len(j), b"JSON") + j
    p = tmp_path / "m.glb"
    p.write_bytes(veri)
    return p


def test_glb_dis_kaynaklari_yalniz_goreli(tmp_path):
    p = _glb(tmp_path, {"images": [{"uri": "Textures/color%20map.png"}, {"uri": "data:image/png;base64,AA"}],
                        "buffers": [{"byteLength": 4}, {"uri": "https://ornek.org/x.bin"}]})
    assert _glb_dis_kaynaklari(p) == ["Textures/color map.png"]


@pytest.mark.parametrize("metin", ["License: CC BY-NC 4.0", "All rights reserved"])
def test_paket_lisansi_cc0_degilse_reddedilir(tmp_path, metin):
    with pytest.raises(IceAktarmaHatasi):
        paket_ice_aktar(_glb(tmp_path, {}), kaynak="kenney", kaynak_id="x", paket="P", sayfa="https://kenney.nl/assets/p",
                        lisans_metni=metin, paket_sha256="0", ad_tr="x", kategori="x")


def test_bilinmeyen_paket_kaynagi_reddedilir(tmp_path):
    with pytest.raises(IceAktarmaHatasi):
        paket_ice_aktar(_glb(tmp_path, {}), kaynak="baska", kaynak_id="x", paket="P", sayfa="https://x.org",
                        lisans_metni="CC0", paket_sha256="0", ad_tr="x", kategori="x")
