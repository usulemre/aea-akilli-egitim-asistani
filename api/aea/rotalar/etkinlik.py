"""Etkinlikler: öğretmen taslak oluşturur, yayınlar; öğrenciler yalnız yayındakileri görür."""

from typing import Annotated, Literal

from fastapi import APIRouter, Depends, HTTPException
from psycopg.types.json import Jsonb
from pydantic import BaseModel

from .. import guvenlik as g
from ..db import baglanti, denetle
from ..etkinlik_sema import Etkinlik

r = APIRouter(prefix="/api/etkinlikler", tags=["etkinlik"])
Ogretmen = Annotated[g.Kimlik, Depends(g.ogretmen_gerekli)]


@r.get("")
def liste(k: Annotated[g.Kimlik, Depends(g.giris_gerekli)]) -> list[dict]:
    with baglanti() as b:
        if k.yetiskin:
            return b.execute("SELECT id, durum, veri, guncelleme FROM etkinlikler ORDER BY id").fetchall()
        return b.execute("SELECT id, durum, veri FROM etkinlikler WHERE durum = 'yayinda' ORDER BY id").fetchall()


@r.put("/{etkinlik_id}")
def kaydet(etkinlik_id: str, e: Etkinlik, k: Ogretmen) -> dict:
    if e.id != etkinlik_id:
        raise HTTPException(422, "Adres ve içerik kimliği farklı")
    with baglanti() as b:
        mevcut = b.execute("SELECT olusturan FROM etkinlikler WHERE id = %s", (e.id,)).fetchone()
        if mevcut and k.tur != "yonetici" and mevcut["olusturan"] not in (None, k.id):
            raise HTTPException(403, "Bu etkinliği yalnız oluşturan öğretmen veya yönetici değiştirebilir")
        b.execute(
            """INSERT INTO etkinlikler (id, veri, olusturan) VALUES (%s, %s, %s)
               ON CONFLICT (id) DO UPDATE SET veri = EXCLUDED.veri, guncelleme = now()""",
            (e.id, Jsonb(e.model_dump(exclude_none=True)), k.id),
        )
        denetle(b, k.id, "etkinlik_kaydet", f"etkinlik:{e.id}")
        b.commit()
    return {"id": e.id}


class DurumDegis(BaseModel):
    durum: Literal["taslak", "yayinda", "arsiv"]


@r.post("/{etkinlik_id}/durum")
def durum(etkinlik_id: str, v: DurumDegis, k: Ogretmen) -> dict:
    with baglanti() as b:
        mevcut = b.execute("SELECT olusturan FROM etkinlikler WHERE id = %s", (etkinlik_id,)).fetchone()
        if not mevcut:
            raise HTTPException(404, "Etkinlik bulunamadı")
        if k.tur != "yonetici" and mevcut["olusturan"] not in (None, k.id):
            raise HTTPException(403, "Bu etkinliği yalnız oluşturan öğretmen veya yönetici yayınlayabilir")
        b.execute("UPDATE etkinlikler SET durum = %s, guncelleme = now() WHERE id = %s", (v.durum, etkinlik_id))
        denetle(b, k.id, f"etkinlik_{v.durum}", f"etkinlik:{etkinlik_id}")
        b.commit()
    return {"id": etkinlik_id, "durum": v.durum}
