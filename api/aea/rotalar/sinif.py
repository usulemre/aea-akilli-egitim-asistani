"""Öğretmenin sınıf ve öğrenci yönetimi + ilerleme özeti."""

from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException
from psycopg.errors import UniqueViolation
from psycopg.types.json import Jsonb
from pydantic import BaseModel, Field

from .. import guvenlik as g
from ..db import baglanti, denetle
from ..tercihler import Tercihler, tercihleri_coz

r = APIRouter(prefix="/api/siniflar", tags=["sınıf"])
Ogretmen = Annotated[g.Kimlik, Depends(g.ogretmen_gerekli)]


class SinifYeni(BaseModel):
    ad: str = Field(min_length=1, max_length=60)


class OgrenciYeni(BaseModel):
    takma_ad: str = Field(min_length=1, max_length=40)
    simge: str | None = None
    tercihler: Tercihler = Field(default_factory=Tercihler)


def _sinif_sahibi(b, sinif_id: int, k: g.Kimlik) -> dict:
    s = b.execute("SELECT * FROM siniflar WHERE id = %s", (sinif_id,)).fetchone()
    # Başkasının sınıfı da "bulunamadı" görünür (varlık sızmasın); yönetici hepsini görür.
    if not s or (k.tur != "yonetici" and s["ogretmen_id"] != k.id):
        raise HTTPException(404, "Sınıf bulunamadı")
    return s


@r.get("")
def siniflarim(k: Ogretmen) -> list[dict]:
    with baglanti() as b:
        return b.execute(
            """SELECT s.id, s.ad, s.kod, count(o.id)::int AS ogrenci_sayisi
               FROM siniflar s LEFT JOIN ogrenciler o ON o.sinif_id = s.id
               WHERE s.ogretmen_id = %s GROUP BY s.id ORDER BY s.ad""",
            (k.id,),
        ).fetchall()


@r.post("", status_code=201)
def sinif_olustur(v: SinifYeni, k: Ogretmen) -> dict:
    with baglanti() as b:
        for _ in range(5):
            try:
                s = b.execute(
                    "INSERT INTO siniflar (ogretmen_id, ad, kod) VALUES (%s, %s, %s) RETURNING id, ad, kod",
                    (k.id, v.ad.strip(), g.sinif_kodu_uret()),
                ).fetchone()
                b.commit()
                return s
            except UniqueViolation:
                b.rollback()
    raise HTTPException(500, "Sınıf kodu üretilemedi")


@r.get("/{sinif_id}/ogrenciler")
def ogrenciler(sinif_id: int, k: Ogretmen) -> list[dict]:
    with baglanti() as b:
        _sinif_sahibi(b, sinif_id, k)
        satirlar = b.execute(
            "SELECT id, takma_ad, simge, tercihler FROM ogrenciler WHERE sinif_id = %s ORDER BY takma_ad", (sinif_id,)
        ).fetchall()
    return [{**s, "tercihler": tercihleri_coz(s["tercihler"])} for s in satirlar]


@r.post("/{sinif_id}/ogrenciler", status_code=201)
def ogrenci_ekle(sinif_id: int, v: OgrenciYeni, k: Ogretmen) -> dict:
    """Resimli şifre sunucuda üretilir ve YALNIZ bu yanıtta bir kez gösterilir (öğretmen karta yazar)."""
    if v.simge is not None and v.simge not in g.SIMGELER:
        raise HTTPException(422, "Geçersiz simge")
    resimler = g.rastgele_resim_sifre()
    with baglanti() as b:
        _sinif_sahibi(b, sinif_id, k)
        simge = v.simge or g.SIMGELER[(b.execute("SELECT count(*) AS n FROM ogrenciler WHERE sinif_id=%s", (sinif_id,)).fetchone()["n"]) % len(g.SIMGELER)]
        try:
            o = b.execute(
                """INSERT INTO ogrenciler (sinif_id, takma_ad, simge, resim_sifre_ozet, tercihler)
                   VALUES (%s, %s, %s, %s, %s) RETURNING id, takma_ad, simge""",
                (sinif_id, v.takma_ad.strip(), simge, g.parola_ozetle(g.resim_sifre_metni(resimler)), Jsonb(v.tercihler.model_dump())),
            ).fetchone()
        except UniqueViolation:
            raise HTTPException(409, "Bu takma ad sınıfta zaten var")
        denetle(b, k.id, "ogrenci_ekle", f"ogrenci:{o['id']}")
        b.commit()
    return {**o, "resimler": resimler}


@r.put("/{sinif_id}/ogrenciler/{ogrenci_id}/tercihler")
def tercih_kaydet(sinif_id: int, ogrenci_id: int, v: Tercihler, k: Ogretmen) -> dict:
    with baglanti() as b:
        _sinif_sahibi(b, sinif_id, k)
        n = b.execute(
            "UPDATE ogrenciler SET tercihler = %s WHERE id = %s AND sinif_id = %s",
            (Jsonb(v.model_dump()), ogrenci_id, sinif_id),
        ).rowcount
        if not n:
            raise HTTPException(404, "Öğrenci bulunamadı")
        denetle(b, k.id, "ogrenci_tercih", f"ogrenci:{ogrenci_id}")
        b.commit()
    return v.model_dump()


@r.post("/{sinif_id}/ogrenciler/{ogrenci_id}/yeni-sifre")
def sifre_yenile(sinif_id: int, ogrenci_id: int, k: Ogretmen) -> dict:
    resimler = g.rastgele_resim_sifre()
    with baglanti() as b:
        _sinif_sahibi(b, sinif_id, k)
        n = b.execute(
            "UPDATE ogrenciler SET resim_sifre_ozet = %s WHERE id = %s AND sinif_id = %s",
            (g.parola_ozetle(g.resim_sifre_metni(resimler)), ogrenci_id, sinif_id),
        ).rowcount
        if not n:
            raise HTTPException(404, "Öğrenci bulunamadı")
        b.execute("DELETE FROM oturumlar WHERE ogrenci_id = %s", (ogrenci_id,))
        denetle(b, k.id, "ogrenci_sifre_yenile", f"ogrenci:{ogrenci_id}")
        b.commit()
    return {"resimler": resimler}


@r.delete("/{sinif_id}/ogrenciler/{ogrenci_id}")
def ogrenci_sil(sinif_id: int, ogrenci_id: int, k: Ogretmen) -> dict:
    """KVKK silme talebi: öğrenci ve tüm denemeleri silinir (ON DELETE CASCADE)."""
    with baglanti() as b:
        _sinif_sahibi(b, sinif_id, k)
        n = b.execute("DELETE FROM ogrenciler WHERE id = %s AND sinif_id = %s", (ogrenci_id, sinif_id)).rowcount
        if not n:
            raise HTTPException(404, "Öğrenci bulunamadı")
        denetle(b, k.id, "ogrenci_sil", f"ogrenci:{ogrenci_id}")
        b.commit()
    return {"silindi": True}


@r.get("/{sinif_id}/ilerleme")
def ilerleme(sinif_id: int, k: Ogretmen) -> list[dict]:
    """Öğrenci × etkinlik özeti: deneme, tamamlama, ortalama süre/yanlış/ipucu, son deneme."""
    with baglanti() as b:
        _sinif_sahibi(b, sinif_id, k)
        return b.execute(
            """SELECT o.id AS ogrenci_id, o.takma_ad, o.simge, d.etkinlik_id,
                      count(*)::int AS deneme,
                      count(*) FILTER (WHERE d.sonuc = 'tamamlandi')::int AS tamamlanan,
                      round(avg(d.sure_ms) FILTER (WHERE d.sonuc = 'tamamlandi') / 1000.0, 1)::float AS ort_sure_sn,
                      round(avg(d.yanlis_sayisi), 1)::float AS ort_yanlis,
                      round(avg(d.ipucu_sayisi), 1)::float AS ort_ipucu,
                      max(d.zaman) AS son
               FROM ogrenciler o JOIN denemeler d ON d.ogrenci_id = o.id
               WHERE o.sinif_id = %s
               GROUP BY o.id, d.etkinlik_id ORDER BY o.takma_ad, d.etkinlik_id""",
            (sinif_id,),
        ).fetchall()
