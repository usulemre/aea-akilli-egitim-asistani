"""Elle indirilmiş CC0 paketten (Kenney, Quaternius) modeli onay kuyruğuna ekler.

    uv run python -m aea.paket_ekle --zip food-kit.zip --uye "Models/GLB format/banana.glb" \
        --kaynak kenney --paket "Food Kit" --sayfa https://kenney.nl/assets/food-kit --ad muz --kategori meyve \
        [--onizleme-uye Previews/banana.png]

Lisans, paketin içindeki License.txt'den okunur; CC0 değilse eklenmez. Zip açılmaz: yalnız istenen üyeler okunur.
"""

import argparse
import hashlib
import json
import struct
import tempfile
import zipfile
from pathlib import Path, PurePosixPath
from urllib.parse import unquote

from .db import havuz_kapat
from .iceaktar import paket_ice_aktar


def _uye(z: zipfile.ZipFile, ad: str, hedef: Path, goreli: str | None = None) -> Path:
    yol = PurePosixPath(goreli or PurePosixPath(ad).name)
    if PurePosixPath(ad).is_absolute() or ".." in PurePosixPath(ad).parts or yol.is_absolute() or ".." in yol.parts:
        raise SystemExit(f"Güvensiz yol: {ad}")
    bilgi = z.getinfo(ad)
    if bilgi.file_size > 20 * 1024 * 1024:
        raise SystemExit(f"Dosya çok büyük: {ad}")
    cikti = hedef / yol
    cikti.parent.mkdir(parents=True, exist_ok=True)
    cikti.write_bytes(z.read(bilgi))
    return cikti


def _glb_dis_kaynaklari(glb: Path) -> list[str]:
    """GLB'nin JSON bölümündeki göreli dosya adresleri (ör. Textures/colormap.png). data: ve http(s) dışarıda."""
    veri = glb.read_bytes()
    if veri[:4] != b"glTF":
        return []
    uzunluk = struct.unpack_from("<I", veri, 12)[0]
    js = json.loads(veri[20 : 20 + uzunluk])
    adresler = [x.get("uri") for k in ("images", "buffers") for x in js.get(k, [])]
    return [unquote(u) for u in adresler if u and not u.startswith(("data:", "http:", "https:"))]


def main() -> None:
    a = argparse.ArgumentParser()
    for ad in ("--zip", "--uye", "--kaynak", "--paket", "--sayfa", "--ad", "--kategori"):
        a.add_argument(ad, required=True)
    a.add_argument("--onizleme-uye")
    a.add_argument("--kimlik", help="kaynak_id (varsayılan: dosya adı)")
    g = a.parse_args()
    zip_yolu = Path(g.zip)
    with zipfile.ZipFile(zip_yolu) as z, tempfile.TemporaryDirectory(prefix="aea-uye-") as d:
        lisans_adi = next((n for n in z.namelist() if PurePosixPath(n).name.lower() in ("license.txt", "licence.txt")), None)
        if not lisans_adi:
            raise SystemExit("Pakette License.txt yok")
        lisans_metni = z.read(lisans_adi).decode("utf-8", "replace")
        glb = _uye(z, g.uye, Path(d))
        # Pakette dokular GLB'nin yanında ayrı dosya olabilir: yalnız GLB'nin istedikleri, aynı göreli yolla alınır.
        for adres in _glb_dis_kaynaklari(glb):
            _uye(z, str(PurePosixPath(g.uye).parent / adres), Path(d), adres)
        onizleme = _uye(z, g.onizleme_uye, Path(d)) if g.onizleme_uye else None
        sonuc = paket_ice_aktar(
            glb, kaynak=g.kaynak, kaynak_id=g.kimlik or PurePosixPath(g.uye).stem, paket=g.paket, sayfa=g.sayfa,
            lisans_metni=lisans_metni, paket_sha256=hashlib.sha256(zip_yolu.read_bytes()).hexdigest(),
            ad_tr=g.ad, kategori=g.kategori, onizleme=onizleme,
        )
    havuz_kapat()
    print(json.dumps(sonuc, ensure_ascii=False))


if __name__ == "__main__":
    main()
