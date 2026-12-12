"""Etkinlik denemesi kaydı. Cihaz çevrimdışıyken biriktirir, toplu gönderir; istemci_id ile tekrar gönderim zararsızdır."""

from datetime import datetime, timedelta, timezone
from typing import Annotated, Literal
from uuid import UUID

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field

from .. import guvenlik as g
from ..db import baglanti

r = APIRouter(prefix="/api/denemeler", tags=["ilerleme"])


class Deneme(BaseModel):
    istemci_id: UUID
    etkinlik_id: str = Field(min_length=1, max_length=80)
    sonuc: Literal["tamamlandi", "yarim"]
    sure_ms: int = Field(ge=0, le=3 * 3600 * 1000)
    yanlis_sayisi: int = Field(ge=0, le=1000)
    ipucu_sayisi: int = Field(ge=0, le=1000)
    girdi: Literal["fare", "dokunma", "klavye", "tarama", "kamera", "kamera_el", "vr_el", "vr_kol"]
    cihaz: Literal["masaustu", "tablet", "telefon", "vr"]
    zaman: datetime


class Paket(BaseModel):
    denemeler: list[Deneme] = Field(max_length=200)


@r.post("")
def kaydet(p: Paket, k: Annotated[g.Kimlik, Depends(g.ogrenci_gerekli)]) -> dict:
    simdi = datetime.now(timezone.utc)
    eklenen = 0
    with baglanti() as b:
        for d in p.denemeler:
            # Saat hatalı cihazlara karşı gelecek tarih sunucu zamanına çekilir.
            zaman = min(d.zaman if d.zaman.tzinfo else d.zaman.replace(tzinfo=timezone.utc), simdi + timedelta(minutes=5))
            eklenen += b.execute(
                """INSERT INTO denemeler (istemci_id, ogrenci_id, etkinlik_id, sonuc, sure_ms, yanlis_sayisi,
                                          ipucu_sayisi, girdi, cihaz, zaman)
                   VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s) ON CONFLICT (istemci_id) DO NOTHING""",
                (d.istemci_id, k.id, d.etkinlik_id, d.sonuc, d.sure_ms, d.yanlis_sayisi, d.ipucu_sayisi, d.girdi, d.cihaz, zaman),
            ).rowcount
        b.commit()
    return {"alinan": len(p.denemeler), "yeni": eklenen}
