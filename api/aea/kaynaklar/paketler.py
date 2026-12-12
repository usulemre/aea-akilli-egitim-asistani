"""API'si olmayan CC0 paket kaynakları (Kenney, Quaternius): yerel, aranabilir indeks (plan §4).

Paket zip'i bir kez elle indirilir ve `python -m aea.paket kaydet` ile depo/paketler'e lisans kontrolüyle kaydedilir.
Arama zip'in içindeki GLB adlarına bakar (ör. "bookcaseOpenLow" → bookcase, open, low); zip açılmaz, yalnız istenen
üyeler okunur. Paketler depoya (git) girmez.
"""

import hashlib
import json
import re
import shutil
import struct
import zipfile
from functools import lru_cache
from pathlib import Path, PurePosixPath
from typing import Any
from urllib.parse import unquote

from .. import ayarlar, lisans
from ..sozluk import UYGUNSUZ, terimler

KAYNAKLAR = {"kenney": "Kenney", "quaternius": "Quaternius"}
KIMLIK = re.compile(r"^[a-z0-9][a-z0-9-]{0,40}$")
AYRAC = "--"  # kaynak_id = "<paket kimliği>--<model adı>", ör. "food-kit--banana"
UYE_SINIRI = 20 * 1024 * 1024


class PaketHatasi(Exception):
    pass


def klasor() -> Path:
    return ayarlar.DEPO_KLASORU / "paketler"


def _lisans_metni(z: zipfile.ZipFile) -> str:
    ad = next((n for n in z.namelist() if PurePosixPath(n).name.lower() in ("license.txt", "licence.txt")), None)
    if not ad:
        raise PaketHatasi("Pakette License.txt yok")
    return z.read(ad).decode("utf-8", "replace")


def lisans_kimligi(metin: str) -> str:
    """Paket lisans metninden lisans kimliği; CC0 değilse hata (paketler yalnız CC0 kabul edilir)."""
    m = metin.lower()
    ham = "CC0" if "creative commons zero" in m or "cc0" in m or "publicdomain/zero" in m else None
    kimlik = lisans.normallestir(ham)
    if lisans.karar(kimlik) != "uygun":
        raise PaketHatasi("Paket lisansı CC0 değil ya da okunamadı")
    return kimlik  # type: ignore[return-value]


def kaydet(zip_yolu: Path, *, kaynak: str, kimlik: str, ad: str, sayfa: str) -> dict[str, Any]:
    """Elle indirilmiş paketi lisansını denetleyip depo/paketler'e alır."""
    if kaynak not in KAYNAKLAR:
        raise PaketHatasi(f"Bilinmeyen paket kaynağı: {kaynak}")
    if not KIMLIK.match(kimlik) or AYRAC in kimlik:
        raise PaketHatasi("Paket kimliği küçük harf, rakam ve tek tire olmalı (ör. food-kit)")
    if not sayfa.startswith("https://"):
        raise PaketHatasi("Paket sayfası https adresi olmalı")
    with zipfile.ZipFile(zip_yolu) as z:
        metin = _lisans_metni(z)
        lisans_id = lisans_kimligi(metin)
        if not _glb_uyeleri(z):
            raise PaketHatasi("Pakette GLB model yok (FBX/OBJ dönüştürülmez)")
    klasor().mkdir(parents=True, exist_ok=True)
    hedef = klasor() / f"{kimlik}.zip"
    shutil.copyfile(zip_yolu, hedef)
    bilgi = {
        "kaynak": kaynak, "kimlik": kimlik, "ad": ad, "sayfa": sayfa, "lisans": lisans_id,
        "lisans_metni": metin[:2000], "sha256": hashlib.sha256(hedef.read_bytes()).hexdigest(),
    }
    (klasor() / f"{kimlik}.json").write_text(json.dumps(bilgi, ensure_ascii=False, indent=2))
    _indeks.cache_clear()
    return {"kimlik": kimlik, "model_sayisi": len(_indeks_al().get(kimlik, {}).get("modeller", {}))}


def _glb_uyeleri(z: zipfile.ZipFile) -> list[str]:
    return [n for n in z.namelist() if n.lower().endswith(".glb") and not n.startswith("__MACOSX")]


def _kelimeler(ad: str) -> set[str]:
    """"bookcaseOpenLow" / "apple-half" / "Chair_01" → {bookcase, open, low} vb."""
    ayrik = re.sub(r"([a-z])([A-Z])", r"\1 \2", ad)
    return {k for k in re.split(r"[^a-z0-9]+", ayrik.lower()) if k and not k.isdigit()}


def _indeks_al() -> dict[str, dict[str, Any]]:
    imza = tuple(sorted((p.name, p.stat().st_mtime_ns) for p in klasor().glob("*.json"))) if klasor().exists() else ()
    return _indeks(imza)


@lru_cache(maxsize=4)
def _indeks(_imza: tuple) -> dict[str, dict[str, Any]]:
    """paket kimliği → {bilgi, modeller: {model adı: {uye, onizleme}}}"""
    sonuc: dict[str, dict[str, Any]] = {}
    for js in sorted(klasor().glob("*.json")):
        bilgi = json.loads(js.read_text())
        zp = js.with_suffix(".zip")
        if not zp.exists():
            continue
        with zipfile.ZipFile(zp) as z:
            adlar = z.namelist()
            pngler: dict[str, list[str]] = {}
            for n in adlar:
                if n.lower().endswith(".png") and "isometric" not in n.lower() and "texture" not in n.lower():
                    pngler.setdefault(PurePosixPath(n).stem, []).append(n)
            modeller: dict[str, dict[str, Any]] = {}
            for uye in _glb_uyeleri(z):
                ad = PurePosixPath(uye).stem
                if ad in modeller or not re.match(r"^[A-Za-z0-9_\-]{1,40}$", ad):
                    continue
                aday = sorted(pngler.get(ad, []), key=lambda n: (0 if "preview" in n.lower() else 1 if "side" in n.lower() else 2, n))
                modeller[ad] = {"uye": uye, "onizleme": aday[0] if aday else None}
        sonuc[bilgi["kimlik"]] = {"bilgi": bilgi, "modeller": modeller}
    return sonuc


def ara(sorgu: str, adet: int = 12) -> list[dict[str, Any]]:
    aranan = [t for t in terimler(sorgu) if " " not in t]
    sonuc: list[tuple[int, dict[str, Any]]] = []
    for kimlik, p in _indeks_al().items():
        b = p["bilgi"]
        for ad, m in p["modeller"].items():
            kel = _kelimeler(ad)
            if kel & UYGUNSUZ:
                continue
            # Kelime başı eşleşme (çoğul: bananas); "top" "laptop"u bulmaz. İlk kelime ana nesnedir.
            ilk = re.split(r"[^a-z0-9]+", re.sub(r"([a-z])([A-Z])", r"\1 \2", ad).lower())[0]
            puan = sum((3 if ilk.startswith(t) else 1) for t in aranan if any(k == t or (k.startswith(t) and len(k) - len(t) <= 2) for k in kel))
            if puan:
                kaynak_id = f"{kimlik}{AYRAC}{ad}"
                sonuc.append((puan, {
                    "kaynak": b["kaynak"], "kaynak_id": kaynak_id, "ad": f"{ad} ({b['ad']})",
                    "onizleme": f"/api/katalog/paket-onizleme/{kaynak_id}" if m["onizleme"] else None,
                    "sayfa": b["sayfa"], "lisans": b["lisans"], "yazar": KAYNAKLAR[b["kaynak"]], "ucgen": None,
                }))
    sonuc.sort(key=lambda x: (-x[0], len(x[1]["kaynak_id"]), x[1]["kaynak_id"]))
    return [s for _, s in sonuc[:adet]]


def _bul(kaynak_id: str) -> tuple[dict[str, Any], dict[str, Any]]:
    kimlik, _, ad = kaynak_id.partition(AYRAC)
    p = _indeks_al().get(kimlik)
    if not p or ad not in p["modeller"]:
        raise PaketHatasi(f"Pakette böyle bir model yok: {kaynak_id}")
    return p["bilgi"], p["modeller"][ad]


def onizleme(kaynak_id: str) -> bytes | None:
    bilgi, m = _bul(kaynak_id)
    if not m["onizleme"]:
        return None
    with zipfile.ZipFile(klasor() / f"{bilgi['kimlik']}.zip") as z:
        return z.read(m["onizleme"])


def _uye_yaz(z: zipfile.ZipFile, ad: str, hedef: Path, goreli: str) -> Path:
    for yol in (PurePosixPath(ad), PurePosixPath(goreli)):
        if yol.is_absolute() or ".." in yol.parts:
            raise PaketHatasi(f"Güvensiz yol: {ad}")
    bilgi = z.getinfo(ad)
    if bilgi.file_size > UYE_SINIRI:
        raise PaketHatasi(f"Dosya çok büyük: {ad}")
    cikti = hedef / goreli
    cikti.parent.mkdir(parents=True, exist_ok=True)
    cikti.write_bytes(z.read(bilgi))
    return cikti


def dis_kaynaklar(glb: Path) -> list[str]:
    """GLB'nin JSON bölümündeki göreli dosya adresleri (ör. Textures/colormap.png). data: ve http(s) dışarıda."""
    veri = glb.read_bytes()
    if veri[:4] != b"glTF":
        return []
    uzunluk = struct.unpack_from("<I", veri, 12)[0]
    js = json.loads(veri[20 : 20 + uzunluk])
    adresler = [x.get("uri") for k in ("images", "buffers") for x in js.get(k, [])]
    return [unquote(u) for u in adresler if u and not u.startswith(("data:", "http:", "https:"))]


def cikar(kaynak_id: str, hedef: Path) -> tuple[Path, Path | None, dict[str, Any]]:
    """Modeli (ve istediği doku dosyalarını, aynı göreli yolla) geçici klasöre çıkarır."""
    bilgi, m = _bul(kaynak_id)
    with zipfile.ZipFile(klasor() / f"{bilgi['kimlik']}.zip") as z:
        glb = _uye_yaz(z, m["uye"], hedef, PurePosixPath(m["uye"]).name)
        for adres in dis_kaynaklar(glb):
            _uye_yaz(z, str(PurePosixPath(m["uye"]).parent / adres), hedef, adres)
        on = _uye_yaz(z, m["onizleme"], hedef / "_onizleme", "onizleme.png") if m["onizleme"] else None
    return glb, on, bilgi
