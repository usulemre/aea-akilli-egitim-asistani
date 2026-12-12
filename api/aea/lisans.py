"""Lisans politikası: yalnız ticari kullanıma VE değiştirmeye izin veren lisanslar kabul edilir.

NC (ticari değil) ve ND (türetme yok: optimizasyon bile değişiklik sayılır) reddedilir.
Tanınmayan her şey 'belirsiz' sayılır ve otomatik kabul edilmez.
"""

import re
from typing import Literal

Karar = Literal["uygun", "atif_gerekli", "uygun_degil", "belirsiz"]

_NORMAL = {
    "cc0": "CC0-1.0",
    "cc0-1.0": "CC0-1.0",
    "public domain": "CC0-1.0",
    "pdm": "PDM",
    "cc-by": "CC-BY-4.0",
    "cc-by-4.0": "CC-BY-4.0",
    "cc-by-3.0": "CC-BY-3.0",
    "cc-by-2.0": "CC-BY-2.0",
    "cc-by-sa": "CC-BY-SA-4.0",
    "cc-by-sa-4.0": "CC-BY-SA-4.0",
    "cc-by-sa-3.0": "CC-BY-SA-3.0",
    "mit": "MIT",
    "apache-2.0": "Apache-2.0",
    "bsd-3-clause": "BSD-3-Clause",
}


def normallestir(ham: str | None) -> str | None:
    if not ham:
        return None
    s = re.sub(r"[\s_]+", "-", ham.strip().lower()).replace("cc-0", "cc0")
    s = s.replace("creative-commons-", "cc-").replace("attribution", "by").replace("sharealike", "sa")
    s = s.replace("-international", "").replace("-generic", "").replace("-unported", "")
    if s in _NORMAL:
        return _NORMAL[s]
    if s in ("public-domain", "publicdomain"):
        return "CC0-1.0"
    if re.search(r"(^|-)nc(-|$)|noncommercial|(^|-)nd(-|$)|noderiv", s):
        return ham.strip()  # tanınır ama reddedilecek; özgün yazımı sakla
    return None


def karar(ham: str | None) -> Karar:
    if not ham:
        return "belirsiz"
    s = ham.strip().lower()
    if re.search(r"(^|[\s_-])nc([\s_-]|$)|noncommercial|non-commercial|(^|[\s_-])nd([\s_-]|$)|noderiv|no-deriv", s):
        return "uygun_degil"
    n = normallestir(ham)
    if n in ("CC0-1.0", "PDM"):
        return "uygun"
    if n and (n.startswith("CC-BY") or n in ("MIT", "Apache-2.0", "BSD-3-Clause")):
        return "atif_gerekli"
    return "belirsiz"


def atif_metni(baslik: str, yazar: str | None, lisans: str, kaynak_url: str, kaynak_adi: str) -> str | None:
    """CC-BY ailesi için standart atıf (TASL: Title, Author, Source, License)."""
    if karar(lisans) != "atif_gerekli":
        return None
    return f"“{baslik}” – {yazar or 'bilinmeyen yazar'} ({kaynak_adi}: {kaynak_url}), {normallestir(lisans) or lisans}"


# --- Fotoğraf lisansları (Aşama 4) ---------------------------------------------------------------
# Fotoğraf kaynakları lisansı farklı biçimlerde verir: Openverse kısa kod + sürüm ("by", "2.0"),
# Commons kısa ad ("CC BY-SA 4.0", "Public domain"), Open Images URL (".../licenses/by/2.0/").
# Hepsi tek biçime çevrilir; izin listesi: CC0, PDM, CC-BY, CC-BY-SA. Geri kalan her şey reddedilir.

_CC_URL = re.compile(r"creativecommons\.org/(?:licenses/(by(?:-sa)?|by-nc[a-z-]*|by-nd[a-z-]*)/(\d\.\d)|publicdomain/(zero|mark)/(\d\.\d))", re.I)
_CC_AD = re.compile(r"^cc[\s-]?(by(?:-sa)?|0|zero)(?:[\s-](\d\.\d))?(?:[\s-][a-z]{2,3})?$", re.I)


def foto_lisansi(ham: str | None, surum: str | None = None) -> tuple[str | None, Karar]:
    """(normal ad, karar). Tanınmayan, NC/ND ya da GFDL gibi lisanslar kabul edilmez."""
    if not ham:
        return None, "belirsiz"
    s = ham.strip()
    if karar(s) == "uygun_degil":
        return s, "uygun_degil"
    m = _CC_URL.search(s)
    if m:
        if m.group(3) == "zero":
            return "CC0-1.0", "uygun"
        if m.group(3) == "mark":
            return "PDM", "uygun"
        tur, ver = m.group(1).lower(), m.group(2)
        if tur not in ("by", "by-sa"):
            return s, "uygun_degil"
        return f"CC-{tur.upper()}-{ver}", "atif_gerekli"
    k = s.lower()
    if k in ("cc0", "cc0-1.0", "cc-zero"):
        return "CC0-1.0", "uygun"
    if k in ("pdm", "public domain", "public-domain", "publicdomain", "public domain mark"):
        return "PDM", "uygun"
    if k in ("by", "by-sa") and surum and re.fullmatch(r"\d\.\d", surum):
        return f"CC-{k.upper()}-{surum}", "atif_gerekli"
    m = _CC_AD.match(k.replace("_", " "))
    if m:
        tur = m.group(1).lower()
        if tur in ("0", "zero"):
            return "CC0-1.0", "uygun"
        ver = m.group(2) or surum
        if not ver:
            return s, "belirsiz"
        return f"CC-{tur.upper()}-{ver}", "atif_gerekli"
    return s, "belirsiz"
