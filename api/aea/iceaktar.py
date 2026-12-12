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
from .kaynaklar import paketler, polyhaven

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


def optimize(girdi: Path, cikti: Path, oran: float = 0.5, doku: int = 1024) -> None:
    _node([
        "npx", "--no-install", "gltf-transform", "optimize", str(girdi), str(cikti),
        "--compress", "meshopt", "--texture-compress", "webp", "--texture-size", str(doku),
        "--simplify-ratio", str(oran), "--simplify-error", "0.001",
    ])


# Doku boyutu basamakları: masadaki küçük nesnede 512 px ile 1024 px arasındaki fark gözle seçilmez,
# indirme boyutunu ise yarıdan fazla düşürür.
DOKU_BASAMAKLARI = (1024, 512, 256)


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
    # Önce hedef boyuta (HEDEF_GLB_BAYT) inen ilk ayar; yoksa üst sınırın (MAKS_GLB_BAYT) altındaki en küçüğü.
    cikti, ucgen = None, 0
    adaylar: list[tuple[int, Path, int]] = []
    for oran in (0.5, 0.25, 0.1):
        for doku in DOKU_BASAMAKLARI:
            aday = gecici / f"cikti-{oran}-{doku}.glb"
            optimize(girdi, aday, oran, doku)
            u = glb_ucgen_sayisi(aday)
            if u > ayarlar.MAKS_UCGEN:
                break  # doku üçgeni değiştirmez: daha çok sadeleştir
            adaylar.append((aday.stat().st_size, aday, u))
            if aday.stat().st_size <= ayarlar.HEDEF_GLB_BAYT:
                cikti, ucgen = aday, u
                break
        if cikti:
            break
    if cikti is None:
        uygun = sorted(a for a in adaylar if a[0] <= ayarlar.MAKS_GLB_BAYT)
        if not uygun:
            enk = min(adaylar, default=(0, None, 0))
            raise IceAktarmaHatasi(f"Optimizasyondan sonra bile çok büyük: {enk[0]} bayt")
        _, cikti, ucgen = uygun[0]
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


def paket_ice_aktar(kaynak_id: str, ad_tr: str, kategori: str, kullanici_id: int | None) -> dict[str, Any]:
    """Kayıtlı bir CC0 paketten (Kenney, Quaternius) tek modeli onay kuyruğuna ekler (bkz. kaynaklar/paketler.py)."""
    with tempfile.TemporaryDirectory(prefix="aea-paket-") as gecici:
        try:
            glb, onizleme, bilgi = paketler.cikar(kaynak_id, Path(gecici) / "girdi")
        except paketler.PaketHatasi as h:
            raise IceAktarmaHatasi(str(h)) from h
        lisans_id = paketler.lisans_kimligi(bilgi["lisans_metni"])
        ad_dosya, boyut, ucgen, ozet = _isle_ve_depola(glb, Path(gecici), kaynak_id.replace(paketler.AYRAC, "_"))
        onizleme_yolu = None
        if onizleme is not None:
            hedef = ayarlar.DEPO_KLASORU / "onizleme" / f"{kaynak_id.lower()}.{ozet[:10]}.png"
            hedef.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(onizleme, hedef)
            onizleme_yolu = f"{ayarlar.DEPO_URL_ONEKI}/onizleme/{hedef.name}"
    yazar = paketler.KAYNAKLAR[bilgi["kaynak"]]
    kanit = {
        "paket": bilgi["ad"], "paket_sayfasi": bilgi["sayfa"], "paket_sha256": bilgi["sha256"], "dosya": glb.name,
        "lisans_metni": bilgi["lisans_metni"], "alinma": datetime.now(timezone.utc).isoformat(timespec="seconds"),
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
            (n["id"], f"nesneler/{ad_dosya}", onizleme_yolu, boyut, ucgen, ozet, bilgi["kaynak"], kaynak_id, bilgi["sayfa"],
             lisans_id, yazar, lisans.atif_metni(f"{bilgi['ad']} – {glb.stem}", yazar, lisans_id, bilgi["sayfa"], yazar), Jsonb(kanit)),
        )
        denetle(b, kullanici_id, "nesne_ice_aktar", f"nesne:{n['id']}", {"kaynak": bilgi["kaynak"], "kaynak_id": kaynak_id})
        b.commit()
    return {"nesne_id": n["id"], "boyut_bayt": boyut, "ucgen": ucgen, "glb": f"nesneler/{ad_dosya}"}


def kucult(nesne_id: int, kullanici_id: int | None = None) -> dict[str, Any]:
    """Katalogdaki bir modeli hedef boyuta (HEDEF_GLB_BAYT) indirir: dokular 512, gerekirse 256 px; geometri aynı.
    Yeni dosya yeni içerik hash'iyle yazılır (manifest sürümü değişir, cihazlar yenisini indirir), eskisi silinir."""
    with baglanti() as b:
        v = b.execute(
            "SELECT nesne_id, surum, glb_yolu, boyut_bayt, kaynak_id FROM nesne_varliklari WHERE nesne_id = %s ORDER BY surum DESC LIMIT 1",
            (nesne_id,),
        ).fetchone()
    if not v or not v["glb_yolu"]:
        raise IceAktarmaHatasi(f"Nesne {nesne_id} için model yok")
    eski = ayarlar.DEPO_KLASORU / v["glb_yolu"]
    if v["boyut_bayt"] <= ayarlar.HEDEF_GLB_BAYT:
        return {"nesne_id": nesne_id, "degisti": False, "boyut_bayt": v["boyut_bayt"]}
    with tempfile.TemporaryDirectory(prefix="aea-kucult-") as gecici:
        en: tuple[int, Path] | None = None
        for doku in DOKU_BASAMAKLARI[1:]:
            aday = Path(gecici) / f"k{doku}.glb"
            optimize(eski, aday, 1.0, doku)
            if dogrula(aday)["hata"]:
                continue
            if en is None or aday.stat().st_size < en[0]:
                en = (aday.stat().st_size, aday)
            if aday.stat().st_size <= ayarlar.HEDEF_GLB_BAYT:
                break
        if en is None or en[0] >= v["boyut_bayt"]:
            return {"nesne_id": nesne_id, "degisti": False, "boyut_bayt": v["boyut_bayt"]}
        ozet = hashlib.sha256(en[1].read_bytes()).hexdigest()
        ad_dosya = f"{v['kaynak_id'].lower().replace('--', '_')}.{ozet[:10]}.glb"
        hedef = ayarlar.DEPO_KLASORU / "nesneler" / ad_dosya
        shutil.copyfile(en[1], hedef)
        ucgen = glb_ucgen_sayisi(hedef)
    with baglanti() as b:
        b.execute(
            "UPDATE nesne_varliklari SET glb_yolu = %s, boyut_bayt = %s, sha256 = %s, ucgen_sayisi = %s WHERE nesne_id = %s AND surum = %s",
            (f"nesneler/{ad_dosya}", en[0], ozet, ucgen, nesne_id, v["surum"]),
        )
        denetle(b, kullanici_id, "nesne_kucult", f"nesne:{nesne_id}", {"once": v["boyut_bayt"], "sonra": en[0]})
        kalan = b.execute("SELECT 1 FROM nesne_varliklari WHERE glb_yolu = %s", (v["glb_yolu"],)).fetchone()
        b.commit()
    if not kalan and eski != hedef:
        eski.unlink(missing_ok=True)
    return {"nesne_id": nesne_id, "degisti": True, "once": v["boyut_bayt"], "boyut_bayt": en[0], "ucgen": ucgen}
