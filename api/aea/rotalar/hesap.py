"""Giriş/çıkış: öğretmen-yönetici (e-posta + parola), öğrenci (sınıf kodu + takma ad + resimli şifre)."""

from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pydantic import BaseModel, Field

from .. import guvenlik as g
from ..db import baglanti
from ..tercihler import tercihleri_coz

r = APIRouter(prefix="/api/hesap", tags=["hesap"])


class YetiskinGiris(BaseModel):
    eposta: str = Field(min_length=3, max_length=200)
    parola: str = Field(min_length=1, max_length=200)


class OgrenciGiris(BaseModel):
    sinif_kodu: str = Field(min_length=4, max_length=12)
    takma_ad: str = Field(min_length=1, max_length=40)
    resimler: list[str] = Field(min_length=3, max_length=3)


@r.post("/giris")
def yetiskin_giris(v: YetiskinGiris, request: Request, response: Response) -> dict:
    g.giris_siniri.kontrol("y:" + g.istemci_ip(request))
    with baglanti() as b:
        k = b.execute("SELECT id, rol, ad, parola_ozet FROM kullanicilar WHERE eposta = %s", (v.eposta.strip(),)).fetchone()
    # Kullanıcı yoksa da aynı hata (hesap varlığı sızmasın).
    if not k or not g.parola_dogrula(k["parola_ozet"], v.parola):
        raise HTTPException(401, "E-posta veya parola hatalı")
    g.oturum_ac(response, kullanici_id=k["id"])
    return {"tur": k["rol"], "id": k["id"], "ad": k["ad"]}


@r.get("/sinif/{kod}")
def sinif_ogrencileri(kod: str, request: Request) -> dict:
    """Öğrenci giriş ekranı: sınıftaki takma adlar ve simgeler (şifre bilgisi yok)."""
    g.giris_siniri.kontrol("k:" + g.istemci_ip(request))
    with baglanti() as b:
        s = b.execute("SELECT id, ad FROM siniflar WHERE kod = %s", (kod.upper().strip(),)).fetchone()
        if not s:
            raise HTTPException(404, "Sınıf kodu bulunamadı")
        ogr = b.execute("SELECT takma_ad, simge FROM ogrenciler WHERE sinif_id = %s ORDER BY takma_ad", (s["id"],)).fetchall()
    return {"sinif": s["ad"], "ogrenciler": ogr, "resimler": g.RESIMLER}


@r.post("/ogrenci-giris")
def ogrenci_giris(v: OgrenciGiris, request: Request, response: Response) -> dict:
    g.giris_siniri.kontrol("o:" + g.istemci_ip(request))
    with baglanti() as b:
        o = b.execute(
            """SELECT og.id, og.takma_ad, og.resim_sifre_ozet FROM ogrenciler og
               JOIN siniflar s ON s.id = og.sinif_id WHERE s.kod = %s AND og.takma_ad = %s""",
            (v.sinif_kodu.upper().strip(), v.takma_ad.strip()),
        ).fetchone()
    if not o or not g.parola_dogrula(o["resim_sifre_ozet"], g.resim_sifre_metni(v.resimler)):
        raise HTTPException(401, "Resimler doğru değil. Bir kez daha deneyelim.")
    g.oturum_ac(response, ogrenci_id=o["id"])
    return {"tur": "ogrenci", "id": o["id"], "ad": o["takma_ad"], "tercihler": _ogrenci_tercihleri(o["id"])}


@r.post("/cikis")
def cikis(request: Request, response: Response) -> dict:
    g.oturum_kapat(request, response)
    return {"tamam": True}


@r.get("/ben")
def ben(k: Annotated[g.Kimlik, Depends(g.giris_gerekli)]) -> dict:
    if k.tur == "ogrenci":
        return {"tur": k.tur, "id": k.id, "ad": k.ad, "tercihler": _ogrenci_tercihleri(k.id)}
    return {"tur": k.tur, "id": k.id, "ad": k.ad}


def _ogrenci_tercihleri(ogrenci_id: int) -> dict:
    with baglanti() as b:
        s = b.execute("SELECT tercihler FROM ogrenciler WHERE id = %s", (ogrenci_id,)).fetchone()
    return tercihleri_coz(s["tercihler"] if s else None)
