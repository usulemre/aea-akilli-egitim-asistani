"""Fotoğraf toplama işi (API işçisinde çalışır, hafif): ara → lisans süz → indir → güvenle yeniden kodla → karantina.

Ağır analiz (kopya, bulanıklık, yüz, alaka, kutu) Mac işçisine 'foto_analiz' işi olarak bırakılır.
Sonuç ne olursa olsun fotoğraflar kullanıcılara dağıtılmaz.
"""

import hashlib
import io
import logging
import re
import time
from typing import Any
from urllib.parse import urlparse

import httpx
from PIL import Image, ImageOps
from psycopg.types.json import Jsonb

from . import ayarlar, lisans
from .db import baglanti, denetle
from .kaynaklar.fotograf import ARAYICILAR, Aday, istemci
from .sozluk import UYGUNSUZ, terimler

log = logging.getLogger("aea.foto")
Image.MAX_IMAGE_PIXELS = 60_000_000  # sıkıştırma bombasına karşı


class FotoHatasi(Exception):
    pass


def adres_izinli(url: str) -> bool:
    u = urlparse(url)
    if u.scheme != "https" or u.hostname not in ayarlar.IZINLI_FOTO_SUNUCULARI or u.username or u.port not in (None, 443):
        return False
    if u.hostname == "s3.amazonaws.com" and not u.path.startswith("/open-images-dataset/"):
        return False
    if u.hostname == "api.openverse.org" and not re.fullmatch(r"/v1/images/[0-9a-f-]{36}/thumb/", u.path):
        return False
    return True


def indir(c: httpx.Client, url: str) -> bytes:
    if not adres_izinli(url):
        raise FotoHatasi("izinsiz_sunucu")
    parcalar, toplam = [], 0
    with c.stream("GET", url) as y:
        if y.status_code != 200:
            raise FotoHatasi(f"http_{y.status_code}")
        for p in y.iter_bytes(1 << 16):
            toplam += len(p)
            if toplam > ayarlar.MAKS_FOTO_BAYT:
                raise FotoHatasi("cok_buyuk")
            parcalar.append(p)
    return b"".join(parcalar)


def yeniden_kodla(ham: bytes) -> tuple[bytes, int, int]:
    """Uzantıya değil içeriğe bak; EXIF/GPS dahil tüm üst veriyi at, en çok 1024 px JPEG üret."""
    try:
        with Image.open(io.BytesIO(ham)) as g:
            if g.format not in ("JPEG", "PNG", "WEBP"):
                raise FotoHatasi("bicim")
            g = ImageOps.exif_transpose(g).convert("RGB")
    except FotoHatasi:
        raise
    except Exception as e:  # bozuk ya da desteklenmeyen dosya
        raise FotoHatasi("bozuk") from e
    if min(g.size) < ayarlar.FOTO_EN_KISA_KENAR:
        raise FotoHatasi("kucuk")
    g.thumbnail((ayarlar.FOTO_UZUN_KENAR, ayarlar.FOTO_UZUN_KENAR), Image.Resampling.LANCZOS)
    cikti = io.BytesIO()
    g.save(cikti, "JPEG", quality=88, optimize=True)  # exif verilmez → üst veri yok
    return cikti.getvalue(), g.width, g.height


def _dosya_adi(ad: str) -> str:
    return re.sub(r"[^a-z0-9ğüşöçı]+", "-", ad.lower()).strip("-")[:40] or "nesne"


def _uygunsuz(a: Aday) -> bool:
    metin = " ".join(filter(None, [a.baslik, *a.etiketler])).lower()
    return bool(set(re.findall(r"[a-z]+", metin)) & UYGUNSUZ)


def topla(ad_tr: str, kaynaklar: list[str], adet: int, kullanici_id: int | None) -> dict[str, Any]:
    ad = ad_tr.strip().lower()
    ingilizce = [t for t in terimler(ad) if t != ad] or [ad]
    sayac: dict[str, int] = {}
    eklenen: list[int] = []
    klasor = ayarlar.FOTO_DEPO / _dosya_adi(ad)
    klasor.mkdir(parents=True, exist_ok=True)

    def say(neden: str) -> None:
        sayac[neden] = sayac.get(neden, 0) + 1

    with istemci() as c:
        for kaynak in kaynaklar:
            hedef = adet // len(kaynaklar) or 1
            alinan = 0
            for terim in ingilizce[:2]:
                if alinan >= hedef:
                    break
                try:
                    adaylar = list(ARAYICILAR[kaynak](c, terim, hedef * 3))
                except httpx.HTTPError as e:
                    log.warning("%s araması başarısız: %s", kaynak, e)
                    say(f"{kaynak}_erisilemedi")
                    continue
                for a in adaylar:
                    if alinan >= hedef:
                        break
                    normal, k = lisans.foto_lisansi(a.lisans_ham, a.lisans_surum)
                    if k not in ("uygun", "atif_gerekli"):
                        say(f"lisans_{k}")
                        continue
                    if a.kaynak == "commons" and "personality" in str(a.kanit.get("Restrictions", "")).lower():
                        say("kisilik_hakki")
                        continue
                    if _uygunsuz(a):
                        say("uygunsuz")
                        continue
                    with baglanti() as b:
                        if b.execute("SELECT 1 FROM fotograflar WHERE ad_tr = %s AND kaynak = %s AND kaynak_id = %s",
                                     (ad, a.kaynak, a.kaynak_id)).fetchone():
                            say("zaten_var")
                            continue
                    try:
                        veri, gen, yuk = yeniden_kodla(indir(c, a.indirme_url))
                    except FotoHatasi as e:
                        say(str(e))
                        continue
                    except httpx.HTTPError:
                        say("indirme_hatasi")
                        continue
                    finally:
                        time.sleep(0.5)
                    ozet = hashlib.sha256(veri).hexdigest()
                    yol = klasor / f"{ozet[:16]}.jpg"
                    with baglanti() as b:
                        r = b.execute(
                            """INSERT INTO fotograflar (ad_tr, dosya, sha256, genislik, yukseklik, kaynak, kaynak_id, kaynak_sayfa,
                                   baslik, yazar, lisans, lisans_url, lisans_kaniti, kutu, kutu_kaynagi, olusturan)
                               VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s)
                               ON CONFLICT DO NOTHING RETURNING id""",
                            (ad, str(yol.relative_to(ayarlar.FOTO_DEPO)), ozet, gen, yuk, a.kaynak, a.kaynak_id, a.kaynak_sayfa,
                             a.baslik, a.yazar, normal, a.lisans_url,
                             Jsonb({**a.kanit, "indirme_url": a.indirme_url, "alinma": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()), "karar": k}),
                             a.kutu, "openimages" if a.kutu else None, kullanici_id),
                        ).fetchone()
                        b.commit()
                    if not r:
                        say("kopya_ayni_dosya")
                        continue
                    yol.write_bytes(veri)
                    eklenen.append(r["id"])
                    alinan += 1
                time.sleep(1)

    with baglanti() as b:
        if eklenen:
            b.execute("INSERT INTO isler (tur, veri, olusturan) VALUES ('foto_analiz', %s, %s)",
                      (Jsonb({"ad_tr": ad, "terimler": ingilizce, "fotograflar": eklenen}), kullanici_id))
        denetle(b, kullanici_id, "foto_topla", f"fotograf:{ad}", {"eklenen": len(eklenen), "elenen": sayac})
        b.commit()
    return {"ad": ad, "eklenen": len(eklenen), "elenen": sayac}
