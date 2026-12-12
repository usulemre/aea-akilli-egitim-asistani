"""Parola, oturum ve yetki işlemleri."""

import hashlib
import secrets
import time
from collections import defaultdict, deque
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from typing import Any

from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerificationError
from fastapi import Depends, HTTPException, Request, Response

from . import ayarlar
from .db import baglanti

_ph = PasswordHasher()  # Argon2id, varsayılan güvenli parametreler

CEREZ_ADI = "aea_oturum"

# Öğrenci resimli şifresi için 9 resim; çocuk 3 tanesini sırayla seçer (9×8×7 = 504 olasılık + hız sınırı).
RESIMLER = ["🐶", "🐱", "🐰", "🐻", "🐸", "🐵", "🦁", "🐧", "🐢"]
SIMGELER = ["🦊", "🐼", "🐨", "🐯", "🐮", "🐷", "🐔", "🦄", "🐳", "🦋", "🐞", "🌻", "⭐", "🌈", "🍎", "🚗"]
# Karışması kolay karakterler (0/O, 1/I) çıkarıldı.
_KOD_HARFLERI = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"


def parola_ozetle(parola: str) -> str:
    return _ph.hash(parola)


def parola_dogrula(ozet: str, parola: str) -> bool:
    try:
        return _ph.verify(ozet, parola)
    except (VerificationError, InvalidHashError):
        return False


def resim_sifre_metni(resimler: list[str]) -> str:
    return "|".join(resimler)


def rastgele_resim_sifre() -> list[str]:
    secilen = list(RESIMLER)
    secrets.SystemRandom().shuffle(secilen)
    return secilen[:3]


def sinif_kodu_uret() -> str:
    return "".join(secrets.choice(_KOD_HARFLERI) for _ in range(6))


def _belirtec_ozeti(belirtec: str) -> str:
    return hashlib.sha256(belirtec.encode()).hexdigest()


def oturum_ac(response: Response, *, kullanici_id: int | None = None, ogrenci_id: int | None = None) -> None:
    belirtec = secrets.token_urlsafe(32)
    son = datetime.now(timezone.utc) + timedelta(days=ayarlar.OTURUM_GUN)
    with baglanti() as b:
        b.execute(
            "INSERT INTO oturumlar (belirtec_ozet, kullanici_id, ogrenci_id, son_kullanma) VALUES (%s, %s, %s, %s)",
            (_belirtec_ozeti(belirtec), kullanici_id, ogrenci_id, son),
        )
        b.commit()
    response.set_cookie(
        CEREZ_ADI,
        belirtec,
        max_age=ayarlar.OTURUM_GUN * 86400,
        httponly=True,
        secure=ayarlar.GUVENLI_CEREZ,
        samesite="lax",
        path="/",
    )


def oturum_kapat(request: Request, response: Response) -> None:
    belirtec = request.cookies.get(CEREZ_ADI)
    if belirtec:
        with baglanti() as b:
            b.execute("DELETE FROM oturumlar WHERE belirtec_ozet = %s", (_belirtec_ozeti(belirtec),))
            b.commit()
    response.delete_cookie(CEREZ_ADI, path="/")


@dataclass
class Kimlik:
    tur: str  # 'ogretmen' | 'yonetici' | 'ogrenci'
    id: int
    ad: str
    sinif_id: int | None = None

    @property
    def yetiskin(self) -> bool:
        return self.tur in ("ogretmen", "yonetici")


def kimlik_al(request: Request) -> Kimlik | None:
    belirtec = request.cookies.get(CEREZ_ADI)
    if not belirtec:
        return None
    with baglanti() as b:
        r = b.execute(
            """
            SELECT o.kullanici_id, o.ogrenci_id, k.rol, k.ad AS k_ad, og.takma_ad, og.sinif_id
            FROM oturumlar o
            LEFT JOIN kullanicilar k ON k.id = o.kullanici_id
            LEFT JOIN ogrenciler og ON og.id = o.ogrenci_id
            WHERE o.belirtec_ozet = %s AND o.son_kullanma > now()
            """,
            (_belirtec_ozeti(belirtec),),
        ).fetchone()
    if not r:
        return None
    if r["kullanici_id"] is not None:
        return Kimlik(tur=r["rol"], id=r["kullanici_id"], ad=r["k_ad"])
    return Kimlik(tur="ogrenci", id=r["ogrenci_id"], ad=r["takma_ad"], sinif_id=r["sinif_id"])


def giris_gerekli(request: Request) -> Kimlik:
    k = kimlik_al(request)
    if k is None:
        raise HTTPException(401, "Giriş gerekli")
    return k


def ogretmen_gerekli(k: Kimlik = Depends(giris_gerekli)) -> Kimlik:
    if not k.yetiskin:
        raise HTTPException(403, "Bu işlem için öğretmen hesabı gerekli")
    return k


def yonetici_gerekli(k: Kimlik = Depends(giris_gerekli)) -> Kimlik:
    if k.tur != "yonetici":
        raise HTTPException(403, "Bu işlem için yönetici hesabı gerekli")
    return k


def ogrenci_gerekli(k: Kimlik = Depends(giris_gerekli)) -> Kimlik:
    if k.tur != "ogrenci":
        raise HTTPException(403, "Bu işlem öğrenci oturumu gerektirir")
    return k


# ---------------------------------------------------------------------------
# Basit hız sınırı (tek sunucu için yeterli; bellek içi).

class HizSiniri:
    def __init__(self, adet: int, saniye: int) -> None:
        self.adet = adet
        self.saniye = saniye
        self._kayit: dict[str, deque[float]] = defaultdict(deque)

    def kontrol(self, anahtar: str) -> None:
        simdi = time.monotonic()
        q = self._kayit[anahtar]
        while q and simdi - q[0] > self.saniye:
            q.popleft()
        if len(q) >= self.adet:
            raise HTTPException(429, "Çok fazla deneme. Biraz bekleyip tekrar deneyin.")
        q.append(simdi)

    def sifirla(self) -> None:
        self._kayit.clear()


giris_siniri = HizSiniri(adet=8, saniye=60)


def istemci_ip(request: Request) -> str:
    return request.client.host if request.client else "?"


def satir(r: dict[str, Any] | None) -> dict[str, Any]:
    if r is None:
        raise HTTPException(404, "Bulunamadı")
    return r
