"""K2 tanıma örnekleri (gömme vektörleri). Fotoğraf yok: yalnız cihazda hesaplanmış sayılar."""

import math
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field, field_validator

from .. import guvenlik as g
from ..db import baglanti, denetle

r = APIRouter(prefix="/api/tanima", tags=["tanıma"])
Ogretmen = Annotated[g.Kimlik, Depends(g.ogretmen_gerekli)]

BOYUT = 768
AD_BASINA_EN_COK = 40


class Ornekler(BaseModel):
    ad: str = Field(min_length=1, max_length=60)
    model: str = Field(pattern=r"^[a-z0-9\-]+@[a-z0-9]+$", max_length=60)
    gommeler: list[list[float]] = Field(min_length=1, max_length=30)

    @field_validator("gommeler")
    @classmethod
    def _gecerli(cls, v: list[list[float]]) -> list[list[float]]:
        for x in v:
            if len(x) != BOYUT or not all(math.isfinite(a) for a in x):
                raise ValueError(f"Her gömme {BOYUT} sonlu sayı olmalı")
            n = math.sqrt(sum(a * a for a in x))
            if not 0.95 < n < 1.05:
                raise ValueError("Gömme birim uzunlukta olmalı")
        return v


@r.get("")
def liste(k: Ogretmen) -> list[dict]:
    with baglanti() as b:
        return b.execute(
            """SELECT ad_tr AS ad, model, count(*)::int AS sayi, max(olusturma) AS son
               FROM tanima_ornekleri GROUP BY ad_tr, model ORDER BY ad_tr"""
        ).fetchall()


@r.post("", status_code=201)
def ekle(v: Ornekler, k: Ogretmen) -> dict:
    ad = v.ad.strip().lower()
    with baglanti() as b:
        mevcut = b.execute("SELECT count(*)::int AS n FROM tanima_ornekleri WHERE ad_tr = %s AND model = %s", (ad, v.model)).fetchone()["n"]
        if mevcut + len(v.gommeler) > AD_BASINA_EN_COK:
            raise HTTPException(409, f"Bir nesne için en çok {AD_BASINA_EN_COK} fotoğraf (şu an {mevcut})")
        for x in v.gommeler:
            b.execute(
                "INSERT INTO tanima_ornekleri (ad_tr, model, gomme, olusturan) VALUES (%s, %s, %s, %s)",
                (ad, v.model, [round(a, 5) for a in x], k.id),
            )
        denetle(b, k.id, "tanima_ekle", f"tanima:{ad}", {"adet": len(v.gommeler), "model": v.model})
        b.commit()
    return {"ad": ad, "sayi": mevcut + len(v.gommeler)}


@r.delete("/{ad}")
def sil(ad: str, k: Ogretmen) -> dict:
    with baglanti() as b:
        n = b.execute("DELETE FROM tanima_ornekleri WHERE ad_tr = %s", (ad.strip().lower(),)).rowcount
        denetle(b, k.id, "tanima_sil", f"tanima:{ad}", {"adet": n})
        b.commit()
    return {"silinen": n}


def manifest_tanima() -> list[dict]:
    with baglanti() as b:
        satirlar = b.execute("SELECT ad_tr, model, gomme FROM tanima_ornekleri ORDER BY ad_tr, id").fetchall()
    gruplar: dict[tuple[str, str], list] = {}
    for s in satirlar:
        gruplar.setdefault((s["ad_tr"], s["model"]), []).append([round(a, 4) for a in s["gomme"]])
    return [{"ad": a, "model": m, "gommeler": gs} for (a, m), gs in gruplar.items()]
