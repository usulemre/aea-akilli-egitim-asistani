"""Nesne kataloğu: arama (katalog + dış kaynaklar), içe aktarma işi, yönetici onayı, manifest, emeği geçenler."""

import hashlib
import json
from typing import Annotated, Literal

import httpx
from fastapi import APIRouter, Depends, HTTPException, Query, Response
from psycopg.types.json import Jsonb
from pydantic import BaseModel, Field

from .. import ayarlar
from .. import guvenlik as g
from ..db import baglanti, denetle
from ..kaynaklar import paketler, polyhaven
from ..sozluk import terimler
from .model import manifest_tanima
from .ses import manifest_sesleri

r = APIRouter(prefix="/api", tags=["katalog"])
Ogretmen = Annotated[g.Kimlik, Depends(g.ogretmen_gerekli)]
Yonetici = Annotated[g.Kimlik, Depends(g.yonetici_gerekli)]

_NESNE_SQL = """
SELECT n.id, n.ad_tr, n.es_anlamlilar, n.kategori, n.ozellikler, n.durum, n.olusturma,
       v.glb_yolu, v.onizleme_yolu, v.boyut_bayt, v.ucgen_sayisi, v.sha256, v.kaynak, v.kaynak_id,
       v.kaynak_url, v.lisans, v.yazar, v.atif_metni, v.lisans_kaniti
FROM nesneler n
LEFT JOIN LATERAL (SELECT * FROM nesne_varliklari WHERE nesne_id = n.id ORDER BY surum DESC LIMIT 1) v ON true
"""


def _url(yol: str | None) -> str | None:
    return f"{ayarlar.DEPO_URL_ONEKI}/{yol}" if yol else None


def _nesne(r: dict) -> dict:
    return {**r, "glb_url": _url(r.pop("glb_yolu"))}


@r.get("/katalog/nesneler")
def nesneler(
    k: Annotated[g.Kimlik, Depends(g.giris_gerekli)],
    durum: Literal["onayli", "onay_bekliyor", "reddedildi", "hepsi"] = "onayli",
) -> list[dict]:
    if durum != "onayli" and not k.yetiskin:
        raise HTTPException(403, "Yetki yok")
    with baglanti() as b:
        kosul, p = ("", ()) if durum == "hepsi" else (" WHERE n.durum = %s", (durum,))
        return [_nesne(x) for x in b.execute(_NESNE_SQL + kosul + " ORDER BY n.ad_tr", p).fetchall()]


@r.get("/katalog/ara")
def ara(k: Ogretmen, q: str = Query(min_length=1, max_length=60)) -> dict:
    """Önce kendi kataloğumuz, sonra dış kaynaklar. Dış kaynak hatası aramayı bozmaz."""
    aranan = terimler(q)
    with baglanti() as b:
        katalog = b.execute(
            _NESNE_SQL + """ WHERE n.durum IN ('onayli', 'onay_bekliyor')
              AND (lower(n.ad_tr) = ANY(%s) OR n.es_anlamlilar && %s) ORDER BY n.ad_tr""",
            (aranan, aranan),
        ).fetchall()
    uyarilar: list[str] = []
    # Önce indirilmiş CC0 paketler (çevrimdışı, low-poly), sonra Poly Haven.
    dis: list[dict] = paketler.ara(q)
    try:
        dis += polyhaven.ara(q)
    except httpx.HTTPError:
        uyarilar.append("Poly Haven şu an yanıt vermiyor")
    zaten = {(x["kaynak"], x["kaynak_id"]) for x in katalog}
    for d in dis:
        d["katalogda"] = (d["kaynak"], d["kaynak_id"]) in zaten
    atif = sorted({paketler.KAYNAKLAR[d["kaynak"]] for d in dis if d["kaynak"] in paketler.KAYNAKLAR}) + ["Powered by Poly Haven"]
    return {"katalog": [_nesne(x) for x in katalog], "dis": dis, "uyarilar": uyarilar, "atif": atif}


@r.get("/katalog/paket-onizleme/{kaynak_id}")
def paket_onizleme(kaynak_id: str, k: Ogretmen) -> Response:
    try:
        veri = paketler.onizleme(kaynak_id)
    except paketler.PaketHatasi:
        veri = None
    if veri is None or not veri.startswith(b"\x89PNG"):
        raise HTTPException(404, "Önizleme yok")
    return Response(veri, media_type="image/png", headers={"Cache-Control": "private, max-age=86400"})


class IceAktar(BaseModel):
    kaynak: Literal["polyhaven", "kenney", "quaternius"]
    kaynak_id: str = Field(pattern=r"^[A-Za-z0-9_\-]{1,80}$")
    ad_tr: str = Field(min_length=1, max_length=60)
    kategori: str = Field(min_length=1, max_length=40)


@r.post("/katalog/ice-aktar", status_code=202)
def ice_aktar(v: IceAktar, k: Ogretmen) -> dict:
    with baglanti() as b:
        var = b.execute(
            "SELECT nesne_id FROM nesne_varliklari WHERE kaynak = %s AND kaynak_id = %s LIMIT 1", (v.kaynak, v.kaynak_id)
        ).fetchone()
        if var:
            raise HTTPException(409, f"Bu model zaten katalogda (nesne {var['nesne_id']})")
        bekleyen = b.execute(
            "SELECT id FROM isler WHERE tur = 'nesne_ice_aktar' AND durum IN ('bekliyor','calisiyor') AND veri->>'kaynak_id' = %s",
            (v.kaynak_id,),
        ).fetchone()
        if bekleyen:
            return {"is_id": bekleyen["id"]}
        i = b.execute(
            "INSERT INTO isler (tur, veri, olusturan) VALUES ('nesne_ice_aktar', %s, %s) RETURNING id",
            (Jsonb(v.model_dump()), k.id),
        ).fetchone()
        b.commit()
    return {"is_id": i["id"]}


@r.get("/isler/{is_id}")
def is_durumu(is_id: int, k: Ogretmen) -> dict:
    with baglanti() as b:
        i = b.execute("SELECT id, tur, durum, sonuc, hata, deneme, olusturma, guncelleme, olusturan FROM isler WHERE id = %s", (is_id,)).fetchone()
    if not i or (k.tur != "yonetici" and i["olusturan"] != k.id):
        raise HTTPException(404, "İş bulunamadı")
    return i


@r.get("/isler")
def isler(k: Yonetici, durum: str | None = None) -> list[dict]:
    with baglanti() as b:
        if durum:
            return b.execute("SELECT * FROM isler WHERE durum = %s ORDER BY id DESC LIMIT 100", (durum,)).fetchall()
        return b.execute("SELECT * FROM isler ORDER BY id DESC LIMIT 100").fetchall()


class Karar(BaseModel):
    karar: Literal["onayli", "reddedildi", "arsiv"]
    ad_tr: str | None = Field(default=None, max_length=60)
    es_anlamlilar: list[str] | None = None
    ozellikler: dict | None = None
    not_: str | None = Field(default=None, alias="not", max_length=500)


@r.post("/katalog/nesneler/{nesne_id}/karar")
def karar(nesne_id: int, v: Karar, k: Yonetici) -> dict:
    with baglanti() as b:
        n = b.execute(
            """UPDATE nesneler SET durum = %s, ad_tr = coalesce(%s, ad_tr),
                   es_anlamlilar = coalesce(%s, es_anlamlilar), ozellikler = coalesce(%s, ozellikler)
               WHERE id = %s RETURNING id, durum""",
            (v.karar, v.ad_tr, v.es_anlamlilar, Jsonb(v.ozellikler) if v.ozellikler is not None else None, nesne_id),
        ).fetchone()
        if not n:
            raise HTTPException(404, "Nesne bulunamadı")
        denetle(b, k.id, f"nesne_{v.karar}", f"nesne:{nesne_id}", {"not": v.not_})
        b.commit()
    return n


def _manifest_nesneleri(ns: list[dict]) -> list[dict]:
    return [
        {"id": n["id"], "ad": n["ad_tr"], "kategori": n["kategori"], "ozellikler": n.get("ozellikler"),
         "url": _url(n["glb_yolu"]), "sha256": n["sha256"], "boyut": n["boyut_bayt"]}
        for n in ns if n["glb_yolu"]
    ]


@r.get("/katalog/onayli")
def onayli_modeller() -> list[dict]:
    """Herkese açık: onaylı 3D modeller (kişisel veri yok). Girişsiz cihazda da gerçekçi modeller görünsün."""
    with baglanti() as b:
        return _manifest_nesneleri(b.execute(_NESNE_SQL + " WHERE n.durum = 'onayli' ORDER BY n.id").fetchall())


@r.get("/manifest")
def manifest(k: Annotated[g.Kimlik, Depends(g.giris_gerekli)]) -> dict:
    """Cihazın indireceği içerik listesi. Dosya adları içerik özeti taşır → sonsuz önbellek, yeni sürüm = yeni URL."""
    with baglanti() as b:
        ns = b.execute(_NESNE_SQL + " WHERE n.durum = 'onayli' ORDER BY n.id").fetchall()
        es = b.execute("SELECT id, veri, guncelleme FROM etkinlikler WHERE durum = 'yayinda' ORDER BY id").fetchall()
        tanima = manifest_tanima(b)
        sesler = manifest_sesleri(b, k)
    ses_ozeti = hashlib.sha256(json.dumps(sesler, sort_keys=True).encode()).hexdigest()[:8] if sesler else ""
    return {
        "surum": max([str(e["guncelleme"]) for e in es] + [str(n["olusturma"]) for n in ns] + [""]) + (f"/k2:{hashlib.sha256(tanima['imza'].encode()).hexdigest()[:8]}" if tanima else "")
        + (f"/ses:{ses_ozeti}" if ses_ozeti else ""),
        "nesneler": _manifest_nesneleri(ns),
        "etkinlikler": [e["veri"] for e in es],
        "tanima": tanima,
        "sesler": sesler,
    }


@r.get("/emegi-gecenler")
def emegi_gecenler() -> list[dict]:
    """Herkese açık: yayındaki her modelin kaynağı, yazarı ve lisansı."""
    with baglanti() as b:
        return b.execute(
            """SELECT n.ad_tr, v.kaynak, v.kaynak_url, v.lisans, v.yazar, v.atif_metni
               FROM nesneler n JOIN nesne_varliklari v ON v.nesne_id = n.id
               WHERE n.durum = 'onayli' ORDER BY n.ad_tr"""
        ).fetchall()
