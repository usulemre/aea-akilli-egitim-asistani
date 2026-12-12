"""Açık lisanslı fotoğraf kaynakları: yalnız resmî API'ler / resmî veri seti dosyaları, kazıma yok.

- Openverse: anonim erişim; küçük sayfalar, istekler arasında bekleme ("toplu indirme için değil" kuralına uyulur).
- Wikimedia Commons: MediaWiki API, dosya bazında lisans (extmetadata); tanıtıcı User-Agent zorunlu.
- Open Images V7 (yalnız doğrulama alt kümesi): etiketler CC BY 4.0, görüntüler kaynakta CC BY 2.0 olarak listelenmiş;
  Google lisansı doğrulamaz → her görüntünün kendi satırındaki lisans/yazar kaydı kanıt olarak saklanır, son karar insanda.
"""

import csv
import gzip
import html
import json
import re
import time
from dataclasses import asdict, dataclass, field
from pathlib import Path
from typing import Any, Iterator
from urllib.parse import urlparse

import httpx

from .. import ayarlar

OPENVERSE = "https://api.openverse.org/v1/images/"
OPENVERSE_KUCUK = "https://api.openverse.org/v1/images/{id}/thumb/"
COMMONS = "https://commons.wikimedia.org/w/api.php"
OI_DOSYALAR = {
    "siniflar": "https://storage.googleapis.com/openimages/v7/oidv7-class-descriptions-boxable.csv",
    "kutular": "https://storage.googleapis.com/openimages/v5/validation-annotations-bbox.csv",
    "bilgi": "https://storage.googleapis.com/openimages/2018_04/validation/validation-images-with-rotation.csv",
}
OI_GORUNTU = "https://s3.amazonaws.com/open-images-dataset/validation/{id}.jpg"
OI_SAYFA = "https://storage.googleapis.com/openimages/web/visualizer/index.html?type=detection&set=valtest&c=&id={id}"

BEKLEME_SN = 1.0  # dış API istekleri arasında


@dataclass
class Aday:
    kaynak: str
    kaynak_id: str
    indirme_url: str
    kaynak_sayfa: str | None
    baslik: str | None
    yazar: str | None
    lisans_ham: str
    lisans_surum: str | None
    lisans_url: str | None
    kanit: dict[str, Any] = field(default_factory=dict)
    kutu: list[float] | None = None  # Open Images hazır kutusu [x, y, g, h] (0–1)
    etiketler: list[str] = field(default_factory=list)

    def sozluk(self) -> dict[str, Any]:
        return asdict(self)


def istemci() -> httpx.Client:
    # Yönlendirme izlenmez: her indirme adresi izin listesinden kontrol edilir.
    # Kütüphane adı eklenmez: Flickr CDN "python-httpx" içeren istekleri 502 ile reddediyor.
    return httpx.Client(headers={"User-Agent": ayarlar.KULLANICI_AJANI}, timeout=30, follow_redirects=False)


def _yaziya(h: str | None) -> str | None:
    if not h:
        return None
    t = html.unescape(re.sub(r"<[^>]+>", " ", h))
    return re.sub(r"\s+", " ", t).strip()[:300] or None


# --- Openverse -----------------------------------------------------------------------------------

def openverse_ara(c: httpx.Client, terim: str, adet: int) -> Iterator[Aday]:
    sayfa = 1
    verilen = 0
    while verilen < adet and sayfa <= 3:
        y = c.get(OPENVERSE, params={
            "q": terim, "license": "cc0,pdm,by,by-sa", "page_size": 20, "page": sayfa, "mature": "false",
            "category": "photograph",
        })
        y.raise_for_status()
        sonuclar = y.json().get("results", [])
        for r in sonuclar:
            url = r.get("url") or ""
            # Özgün dosya izin listesi dışındaki bir sunucudaysa Openverse'in kendi küçük görsel ucu kullanılır (~600 px).
            if urlparse(url).hostname not in ayarlar.IZINLI_FOTO_SUNUCULARI:
                url = OPENVERSE_KUCUK.format(id=r["id"])
            yield Aday(
                kaynak="openverse",
                kaynak_id=r["id"],
                indirme_url=url,
                kaynak_sayfa=r.get("foreign_landing_url"),
                baslik=(r.get("title") or "")[:200] or None,
                yazar=(r.get("creator") or "")[:200] or None,
                lisans_ham=r.get("license") or "",
                lisans_surum=r.get("license_version"),
                lisans_url=r.get("license_url"),
                kanit={k: r.get(k) for k in ("id", "license", "license_version", "license_url", "provider", "source",
                                              "creator", "creator_url", "foreign_landing_url", "url", "attribution")},
                etiketler=[t.get("name", "") for t in (r.get("tags") or []) if isinstance(t, dict)][:30],
            )
            verilen += 1
        if len(sonuclar) < 20:
            return
        sayfa += 1
        time.sleep(BEKLEME_SN)


# --- Wikimedia Commons ---------------------------------------------------------------------------

def commons_ara(c: httpx.Client, terim: str, adet: int) -> Iterator[Aday]:
    y = c.get(COMMONS, params={
        "action": "query", "format": "json", "formatversion": 2,
        "generator": "search", "gsrsearch": f"{terim} filetype:bitmap", "gsrnamespace": 6, "gsrlimit": min(adet, 50),
        "prop": "imageinfo", "iiprop": "url|extmetadata|size|mime", "iiurlwidth": ayarlar.FOTO_UZUN_KENAR,
        "iiextmetadatafilter": "LicenseShortName|LicenseUrl|Artist|UsageTerms|AttributionRequired|Restrictions|ObjectName|Categories",
    })
    y.raise_for_status()
    sayfalar = sorted(y.json().get("query", {}).get("pages", []), key=lambda p: p.get("index", 0))
    for p in sayfalar:
        ii = (p.get("imageinfo") or [{}])[0]
        if ii.get("mime") not in ("image/jpeg", "image/png", "image/webp"):
            continue
        m = {k: v.get("value") for k, v in (ii.get("extmetadata") or {}).items()}
        yield Aday(
            kaynak="commons",
            kaynak_id=str(p["pageid"]),
            indirme_url=ii.get("thumburl") or ii.get("url") or "",
            kaynak_sayfa=ii.get("descriptionurl"),
            baslik=_yaziya(m.get("ObjectName")) or p.get("title"),
            yazar=_yaziya(m.get("Artist")),
            lisans_ham=_yaziya(m.get("LicenseShortName")) or "",
            lisans_surum=None,
            lisans_url=m.get("LicenseUrl"),
            kanit={"title": p.get("title"), **{k: _yaziya(v) if k == "Artist" else v for k, v in m.items()}},
            etiketler=[s for s in (m.get("Categories") or "").split("|") if s][:30],
        )


# --- Open Images V7 (doğrulama alt kümesi) ------------------------------------------------------

def _oi_klasor() -> Path:
    k = ayarlar.FOTO_DEPO / "_openimages"
    k.mkdir(parents=True, exist_ok=True)
    return k


def _oi_indir(c: httpx.Client, ad: str) -> Path:
    yol = _oi_klasor() / f"{ad}.csv"
    if not yol.exists():
        gecici = yol.with_suffix(".tmp")
        with c.stream("GET", OI_DOSYALAR[ad]) as y, open(gecici, "wb") as f:
            y.raise_for_status()
            for parca in y.iter_bytes(1 << 16):
                f.write(parca)
        gecici.rename(yol)
    return yol


def _oi_dizin(c: httpx.Client) -> dict[str, Any]:
    """Sınıf adı → [görüntü kimliği, kutular]; kimlik → lisans satırı. Bir kez hesaplanır, sıkıştırılıp saklanır."""
    yol = _oi_klasor() / "dizin.json.gz"
    if yol.exists():
        return json.loads(gzip.decompress(yol.read_bytes()))
    siniflar = {r[0]: r[1] for r in csv.reader(open(_oi_indir(c, "siniflar"), encoding="utf-8"))}
    kutular: dict[str, dict[str, list[list[float]]]] = {}
    with open(_oi_indir(c, "kutular"), encoding="utf-8") as f:
        for r in csv.DictReader(f):
            # Kalabalık/grup ve kesik/örtülü kutular tek nesne örneği için uygun değil.
            if r["IsGroupOf"] == "1" or r["IsDepiction"] == "1":
                continue
            ad = siniflar.get(r["LabelName"])
            if not ad:
                continue
            x0, x1, y0, y1 = (float(r[k]) for k in ("XMin", "XMax", "YMin", "YMax"))
            kutular.setdefault(ad.lower(), {}).setdefault(r["ImageID"], []).append([round(x0, 4), round(y0, 4), round(x1 - x0, 4), round(y1 - y0, 4)])
    bilgi: dict[str, list[str]] = {}
    with open(_oi_indir(c, "bilgi"), encoding="utf-8") as f:
        for r in csv.DictReader(f):
            bilgi[r["ImageID"]] = [r["License"], r["Author"], r["AuthorProfileURL"], r["OriginalURL"], r["OriginalLandingURL"], r["Title"], r.get("Rotation") or ""]
    dizin = {"kutular": kutular, "bilgi": bilgi}
    yol.write_bytes(gzip.compress(json.dumps(dizin).encode()))
    return dizin


def openimages_ara(c: httpx.Client, terim: str, adet: int) -> Iterator[Aday]:
    d = _oi_dizin(c)
    goruntuler = d["kutular"].get(terim.lower(), {})
    # En büyük tek kutulu görüntüler önce: "kameraya göster" örneğine en yakın olanlar.
    sirali = sorted(goruntuler.items(), key=lambda kv: (len(kv[1]) != 1, -max(k[2] * k[3] for k in kv[1])))
    for gid, kts in sirali[:adet]:
        b = d["bilgi"].get(gid)
        if not b:
            continue
        lis, yazar, yazar_url, orj, orj_sayfa, baslik, rot = b
        if rot not in ("", "0", "0.0"):
            continue  # döndürülmesi gereken görüntülerde kutu koordinatları karışır
        en_buyuk = max(kts, key=lambda k: k[2] * k[3])
        yield Aday(
            kaynak="openimages",
            kaynak_id=gid,
            indirme_url=OI_GORUNTU.format(id=gid),
            kaynak_sayfa=orj_sayfa or OI_SAYFA.format(id=gid),
            baslik=baslik[:200] or None,
            yazar=yazar[:200] or None,
            lisans_ham=lis,
            lisans_surum=None,
            lisans_url=lis,
            kanit={"ImageID": gid, "License": lis, "Author": yazar, "AuthorProfileURL": yazar_url, "OriginalURL": orj,
                   "OriginalLandingURL": orj_sayfa, "Title": baslik, "not": "Open Images görüntü lisansını doğrulamaz; özgün sayfa kanıttır."},
            kutu=en_buyuk,
        )


ARAYICILAR = {"openverse": openverse_ara, "commons": commons_ara, "openimages": openimages_ara}
