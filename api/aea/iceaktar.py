"""3D model içe aktarma hattı: indir → doğrula → optimize et → sınırları denetle → depola → onay kuyruğu.

Her adım başarısız olursa iş 'hata' olur ve hiçbir şey kataloğa girmez.
"""

import hashlib
import json
import shutil
import struct
import subprocess
import tempfile
from datetime import datetime, timezone
from pathlib import Path, PurePosixPath
from typing import Any
from urllib.parse import urlparse

import httpx
from psycopg.types.json import Jsonb

from . import ayarlar, lisans
from .db import baglanti, denetle
from .kaynaklar import polyhaven

IZINLI_INDIRME_SUNUCULARI = {"dl.polyhaven.org"}


class IceAktarmaHatasi(Exception):
    pass


def _guvenli_yol(kok: Path, goreli: str) -> Path:
    p = PurePosixPath(goreli)
    if p.is_absolute() or ".." in p.parts or not goreli:
        raise IceAktarmaHatasi(f"Güvensiz dosya yolu: {goreli}")
    return kok.joinpath(*p.parts)


def _indir(c: httpx.Client, url: str, hedef: Path, md5: str | None, toplam: list[int]) -> None:
    if urlparse(url).scheme != "https" or urlparse(url).hostname not in IZINLI_INDIRME_SUNUCULARI:
        raise IceAktarmaHatasi(f"İzin verilmeyen indirme adresi: {url}")
    hedef.parent.mkdir(parents=True, exist_ok=True)
    h = hashlib.md5()
    with c.stream("GET", url) as y, open(hedef, "wb") as f:
        y.raise_for_status()
        for parca in y.iter_bytes(1 << 16):
            toplam[0] += len(parca)
            if toplam[0] > ayarlar.MAKS_INDIRME_BAYT:
                raise IceAktarmaHatasi("İndirme boyutu sınırı aşıldı")
            h.update(parca)
            f.write(parca)
    if md5 and h.hexdigest() != md5:
        raise IceAktarmaHatasi(f"Bozuk indirme (md5 uyuşmuyor): {hedef.name}")


def _node(betik: list[str], zaman_asimi: int = 180) -> str:
    s = subprocess.run(betik, cwd=ayarlar.ARACLAR_KLASORU, capture_output=True, text=True, timeout=zaman_asimi)
    if s.returncode != 0:
        raise IceAktarmaHatasi((s.stderr or s.stdout).strip()[-500:])
    return s.stdout


def dogrula(dosya: Path) -> dict[str, Any]:
    return json.loads(_node(["node", "dogrula.mjs", str(dosya)]))


def optimize(girdi: Path, cikti: Path, oran: float = 0.5) -> None:
    _node([
        "npx", "--no-install", "gltf-transform", "optimize", str(girdi), str(cikti),
        "--compress", "meshopt", "--texture-compress", "webp", "--texture-size", "1024",
        "--simplify-ratio", str(oran), "--simplify-error", "0.001",
    ])


def glb_ucgen_sayisi(dosya: Path) -> int:
    """GLB JSON bölümünden üçgen sayısı (TRIANGLES modu, indisli/indissiz)."""
    veri = dosya.read_bytes()
    if veri[:4] != b"glTF":
        raise IceAktarmaHatasi("GLB değil")
    uzunluk, tur = struct.unpack_from("<II", veri, 12)
    if tur != 0x4E4F534A:
        raise IceAktarmaHatasi("GLB JSON bölümü yok")
    j = json.loads(veri[20 : 20 + uzunluk])
    erisim = j.get("accessors", [])
    toplam = 0
    for m in j.get("meshes", []):
        for p in m.get("primitives", []):
            if p.get("mode", 4) != 4:
                continue
            idx = p.get("indices")
            sayi = erisim[idx]["count"] if idx is not None else erisim[p["attributes"]["POSITION"]]["count"]
            toplam += sayi // 3
    return toplam


def _isle_ve_depola(girdi: Path, gecici: Path, kaynak_id: str) -> tuple[str, int, int, str]:
    """Doğrula → küçült (≤ MAKS_GLB_BAYT, ≤ MAKS_UCGEN) → yeniden doğrula → içerik hash'li adla depola."""
    rapor = dogrula(girdi)
    if rapor["hata"]:
        raise IceAktarmaHatasi("glTF doğrulama hatası: " + "; ".join(rapor["mesajlar"]))
    cikti = gecici / "cikti.glb"
    for oran in (0.5, 0.25, 0.1):
        optimize(girdi, cikti, oran)
        ucgen = glb_ucgen_sayisi(cikti)
        if cikti.stat().st_size <= ayarlar.MAKS_GLB_BAYT and ucgen <= ayarlar.MAKS_UCGEN:
            break
    else:
        raise IceAktarmaHatasi(f"Optimizasyondan sonra bile çok büyük: {cikti.stat().st_size} bayt, {ucgen} üçgen")
    son_rapor = dogrula(cikti)
    if son_rapor["hata"]:
        raise IceAktarmaHatasi("Optimize edilmiş dosya geçersiz: " + "; ".join(son_rapor["mesajlar"]))
    ozet = hashlib.sha256(cikti.read_bytes()).hexdigest()
    ad_dosya = f"{kaynak_id.lower()}.{ozet[:10]}.glb"
    hedef = ayarlar.DEPO_KLASORU / "nesneler" / ad_dosya
    hedef.parent.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(cikti, hedef)
    return ad_dosya, hedef.stat().st_size, ucgen, ozet


def polyhaven_ice_aktar(kaynak_id: str, ad_tr: str, kategori: str, kullanici_id: int | None) -> dict[str, Any]:
    bilgi = polyhaven.bilgi(kaynak_id)
    if lisans.karar(bilgi["lisans"]) not in ("uygun", "atif_gerekli"):
        raise IceAktarmaHatasi(f"Lisans uygun değil: {bilgi['lisans']}")
    dosyalar = polyhaven.dosyalar(kaynak_id)

    with tempfile.TemporaryDirectory(prefix="aea-ice-") as gecici:
        kok = Path(gecici) / "girdi"
        kok.mkdir()
        toplam = [0]
        with httpx.Client(headers={"User-Agent": ayarlar.KULLANICI_AJANI}, timeout=60, follow_redirects=False) as c:
            g = dosyalar["gltf"]
            _indir(c, g["url"], kok / "model.gltf", g.get("md5"), toplam)
            for yol, v in dosyalar["include"].items():
                _indir(c, v["url"], _guvenli_yol(kok, yol), v.get("md5"), toplam)

        ad_dosya, boyut, ucgen, ozet = _isle_ve_depola(kok / "model.gltf", Path(gecici), kaynak_id)

    kanit = {
        "kaynak_api": f"{polyhaven.API}/info/{kaynak_id}",
        "dosya_api": f"{polyhaven.API}/files/{kaynak_id}",
        "lisans_sayfasi": "https://polyhaven.com/license",
        "alinma": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "ozgun_ucgen": bilgi.get("ucgen"),
        "cozunurluk": dosyalar["cozunurluk"],
    }
    with baglanti() as b:
        n = b.execute(
            """INSERT INTO nesneler (ad_tr, kategori, durum, olusturan) VALUES (%s, %s, 'onay_bekliyor', %s) RETURNING id""",
            (ad_tr, kategori, kullanici_id),
        ).fetchone()
        b.execute(
            """INSERT INTO nesne_varliklari (nesne_id, surum, glb_yolu, onizleme_yolu, boyut_bayt, ucgen_sayisi, sha256,
                     kaynak, kaynak_id, kaynak_url, lisans, yazar, atif_metni, lisans_kaniti)
               VALUES (%s, 1, %s, %s, %s, %s, %s, 'polyhaven', %s, %s, %s, %s, %s, %s)""",
            (n["id"], f"nesneler/{ad_dosya}", polyhaven.ONIZLEME.format(id=kaynak_id), boyut, ucgen, ozet,
             kaynak_id, bilgi["sayfa"], bilgi["lisans"], bilgi["yazar"],
             lisans.atif_metni(bilgi["ad"], bilgi["yazar"], bilgi["lisans"], bilgi["sayfa"], "Poly Haven"), Jsonb(kanit)),
        )
        denetle(b, kullanici_id, "nesne_ice_aktar", f"nesne:{n['id']}", {"kaynak": "polyhaven", "kaynak_id": kaynak_id})
        b.commit()
    return {"nesne_id": n["id"], "boyut_bayt": boyut, "ucgen": ucgen, "glb": f"nesneler/{ad_dosya}"}


# API'si olmayan CC0 paket kaynakları (plan §4): paket bir kez elle indirilir, modeller buradan eklenir.
PAKET_KAYNAKLARI = {"kenney": "Kenney", "quaternius": "Quaternius"}


def paket_ice_aktar(
    glb: Path, *, kaynak: str, kaynak_id: str, paket: str, sayfa: str, lisans_metni: str, paket_sha256: str,
    ad_tr: str, kategori: str, onizleme: Path | None = None, kullanici_id: int | None = None,
) -> dict[str, Any]:
    """Elle indirilmiş bir paketten tek GLB'yi onay kuyruğuna ekler. Lisans paketin kendi License.txt'sinden okunur."""
    if kaynak not in PAKET_KAYNAKLARI:
        raise IceAktarmaHatasi(f"Bilinmeyen paket kaynağı: {kaynak}")
    if not sayfa.startswith("https://"):
        raise IceAktarmaHatasi("Paket sayfası https adresi olmalı")
    ham = "CC0" if "creative commons zero" in lisans_metni.lower() or "cc0" in lisans_metni.lower() else None
    lisans_id = lisans.normallestir(ham)
    if lisans.karar(lisans_id) not in ("uygun", "atif_gerekli"):
        raise IceAktarmaHatasi("Paket lisansı uygun değil ya da okunamadı")
    yazar = PAKET_KAYNAKLARI[kaynak]
    with tempfile.TemporaryDirectory(prefix="aea-paket-") as gecici:
        ad_dosya, boyut, ucgen, ozet = _isle_ve_depola(glb, Path(gecici), f"{kaynak}_{kaynak_id}")
    onizleme_yolu = None
    if onizleme is not None:
        hedef = ayarlar.DEPO_KLASORU / "onizleme" / f"{kaynak}_{kaynak_id.lower()}.png"
        hedef.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(onizleme, hedef)
        onizleme_yolu = f"{ayarlar.DEPO_URL_ONEKI}/onizleme/{hedef.name}"
    kanit = {
        "paket": paket, "paket_sayfasi": sayfa, "paket_sha256": paket_sha256, "dosya": glb.name,
        "lisans_metni": lisans_metni[:2000],
        "alinma": datetime.now(timezone.utc).isoformat(timespec="seconds"),
    }
    with baglanti() as b:
        n = b.execute(
            "INSERT INTO nesneler (ad_tr, kategori, durum, olusturan) VALUES (%s, %s, 'onay_bekliyor', %s) RETURNING id",
            (ad_tr, kategori, kullanici_id),
        ).fetchone()
        b.execute(
            """INSERT INTO nesne_varliklari (nesne_id, surum, glb_yolu, onizleme_yolu, boyut_bayt, ucgen_sayisi, sha256,
                     kaynak, kaynak_id, kaynak_url, lisans, yazar, atif_metni, lisans_kaniti)
               VALUES (%s, 1, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)""",
            (n["id"], f"nesneler/{ad_dosya}", onizleme_yolu, boyut, ucgen, ozet, kaynak, kaynak_id, sayfa, lisans_id,
             yazar, lisans.atif_metni(f"{paket} – {kaynak_id}", yazar, lisans_id, sayfa, yazar), Jsonb(kanit)),
        )
        denetle(b, kullanici_id, "nesne_ice_aktar", f"nesne:{n['id']}", {"kaynak": kaynak, "kaynak_id": kaynak_id})
        b.commit()
    return {"nesne_id": n["id"], "boyut_bayt": boyut, "ucgen": ucgen, "glb": f"nesneler/{ad_dosya}"}
