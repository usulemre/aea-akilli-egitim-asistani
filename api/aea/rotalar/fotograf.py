"""Fotoğraf toplama, otomatik eleme ve öğretmen onay ızgarası + Mac işçisi uçları.

Fotoğraflar yalnız öğretmen/yönetici oturumuyla ya da işçi anahtarıyla okunur; herkese açık depoda değildir.
"""

import hashlib
import hmac
from pathlib import Path
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, Header, HTTPException
from fastapi.responses import FileResponse
from psycopg.types.json import Jsonb
from pydantic import BaseModel, Field, field_validator

from .. import ayarlar
from .. import guvenlik as g
from ..db import baglanti, denetle

r = APIRouter(prefix="/api", tags=["fotoğraf"])
Ogretmen = Annotated[g.Kimlik, Depends(g.ogretmen_gerekli)]

# Otomatik eleme eşikleri (işçi ham sayıları döndürür; karar burada, tek yerde verilir).
ESIK = {
    # YuNet yüz güveni. Test setinde gerçek yüzler 0,89–0,91; meyveye "yüz" deme hataları ≤0,80 çıktı.
    # ≥0,85 → otomatik ret (KVKK). 0,60–0,85 arası öğretmene "olası yüz" uyarısıyla gösterilir, son karar onundur.
    "yuz_skor": 0.85,
    # Laplace varyansı (512 px'te). Ölçüm: 210 keskin fotoğrafın en düşüğü 22,8; σ=3 bulanıklaştırılmışların %95'i ≤11.
    # Sade arka planlı stüdyo fotoğrafı (30) ile hafif bulanık fotoğraf (42) ayrılamıyor → yalnız belirgin bulanık elenir.
    "bulaniklik": 15.0,
    "alaka": 0.5,           # CLIP: hedef sınıfın olasılığı
    "kutu": 0.15,           # OWLv2 en iyi kutu skoru: altında nesne bulunamadı
    "kutu_alani": 0.02,     # kutu görüntünün %2'sinden küçükse nesne tanıma örneği için fazla küçük
    # pHash (64 bit) Hamming uzaklığı, tam + %90 + %80 kırpımların en yakın çifti üzerinden.
    # Ölçüm: eşik 12'de değiştirilmiş kopyaların %98'i yakalandı, farklı çiftlerde yanlış eşleşme %0,01.
    "kopya_hamming": 12,
}
ISCI_ZAMAN_ASIMI_DK = 30
ISCI_TURLERI = ["foto_analiz", "k2_aday"]  # Mac işçisinin API üzerinden aldığı işler


def _dosya_yolu(goreli: str) -> Path:
    kok = ayarlar.FOTO_DEPO.resolve()
    yol = (kok / goreli).resolve()
    if not yol.is_relative_to(kok) or not yol.is_file():
        raise HTTPException(404, "Dosya yok")
    return yol


def _gorsel(yol: Path) -> FileResponse:
    return FileResponse(yol, media_type="image/jpeg", headers={"Cache-Control": "private, max-age=3600", "X-Content-Type-Options": "nosniff"})


# --- Öğretmen ------------------------------------------------------------------------------------

class Topla(BaseModel):
    ad: str = Field(min_length=1, max_length=60)
    kaynaklar: list[Literal["openverse", "commons", "openimages"]] = Field(min_length=1, max_length=3)
    adet: int = Field(default=30, ge=3, le=90)


@r.post("/fotograflar/topla", status_code=202)
def topla(v: Topla, k: Ogretmen) -> dict:
    ad = v.ad.strip().lower()
    with baglanti() as b:
        if b.execute("SELECT 1 FROM isler WHERE tur = 'foto_topla' AND durum IN ('bekliyor','calisiyor') AND veri->>'ad_tr' = %s", (ad,)).fetchone():
            raise HTTPException(409, "Bu nesne için toplama zaten sürüyor")
        i = b.execute(
            "INSERT INTO isler (tur, veri, olusturan) VALUES ('foto_topla', %s, %s) RETURNING id",
            (Jsonb({"ad_tr": ad, "kaynaklar": list(dict.fromkeys(v.kaynaklar)), "adet": v.adet}), k.id),
        ).fetchone()
        denetle(b, k.id, "foto_topla_baslat", f"fotograf:{ad}", v.model_dump())
        b.commit()
    return {"is_id": i["id"]}


@r.get("/fotograflar/ozet")
def ozet(k: Ogretmen) -> list[dict]:
    with baglanti() as b:
        satirlar = b.execute(
            """SELECT ad_tr AS ad, jsonb_object_agg(durum, n) AS sayilar FROM
               (SELECT ad_tr, durum, count(*)::int AS n FROM fotograflar GROUP BY ad_tr, durum) t
               GROUP BY ad_tr ORDER BY ad_tr"""
        ).fetchall()
        isler = b.execute(
            """SELECT DISTINCT ON (veri->>'ad_tr', tur) id, tur, durum, veri->>'ad_tr' AS ad, sonuc, hata, guncelleme
               FROM isler WHERE tur IN ('foto_topla', 'foto_analiz') ORDER BY veri->>'ad_tr', tur, id DESC"""
        ).fetchall()
    for s in satirlar:
        s["isler"] = [i for i in isler if i["ad"] == s["ad"]]
    adlar = {s["ad"] for s in satirlar}
    for i in isler:  # henüz fotoğrafı olmayan (toplama sürüyor) nesneler
        if i["ad"] not in adlar:
            adlar.add(i["ad"])
            satirlar.append({"ad": i["ad"], "sayilar": {}, "isler": [j for j in isler if j["ad"] == i["ad"]]})
    return satirlar


@r.get("/fotograflar")
def liste(k: Ogretmen, ad: str, durum: str | None = None) -> list[dict]:
    with baglanti() as b:
        return b.execute(
            """SELECT id, ad_tr, genislik, yukseklik, kaynak, kaynak_sayfa, baslik, yazar, lisans, lisans_url,
                      durum, red_nedeni, analiz, kutu, kutu_kaynagi, olusturma
               FROM fotograflar WHERE ad_tr = %s AND (%s::text IS NULL OR durum = %s) ORDER BY id LIMIT 500""",
            (ad.strip().lower(), durum, durum),
        ).fetchall()


@r.get("/fotograflar/{foto_id}/dosya")
def dosya(foto_id: int, k: Ogretmen) -> FileResponse:
    with baglanti() as b:
        f = b.execute("SELECT dosya FROM fotograflar WHERE id = %s", (foto_id,)).fetchone()
    if not f:
        raise HTTPException(404, "Fotoğraf yok")
    return _gorsel(_dosya_yolu(f["dosya"]))


def _kutu_gecerli(v: list[float] | None) -> list[float] | None:
    if v is None:
        return None
    if len(v) != 4 or not all(0 <= x <= 1 for x in v) or v[2] < 0.02 or v[3] < 0.02 or v[0] + v[2] > 1.001 or v[1] + v[3] > 1.001:
        raise ValueError("Kutu [x, y, genişlik, yükseklik] ve 0–1 arasında olmalı")
    return [round(x, 4) for x in v]


class FotoKarar(BaseModel):
    durum: Literal["onaylandi", "reddedildi", "onay_bekliyor"]
    kutu: list[float] | None = None

    @field_validator("kutu")
    @classmethod
    def _k(cls, v: list[float] | None) -> list[float] | None:
        return _kutu_gecerli(v)


@r.post("/fotograflar/{foto_id}/karar")
def karar(foto_id: int, v: FotoKarar, k: Ogretmen) -> dict:
    with baglanti() as b:
        f = b.execute(
            """UPDATE fotograflar SET durum = %s, karar_veren = %s, karar_zamani = now(),
                   kutu = COALESCE(%s, kutu), kutu_kaynagi = CASE WHEN %s::real[] IS NULL THEN kutu_kaynagi ELSE 'ogretmen' END
               WHERE id = %s AND durum <> 'analiz_bekliyor' RETURNING id, ad_tr""",
            (v.durum, k.id, v.kutu, v.kutu, foto_id),
        ).fetchone()
        if not f:
            raise HTTPException(404, "Fotoğraf yok ya da analiz bekliyor")
        denetle(b, k.id, f"foto_{v.durum}", f"fotograf:{foto_id}", {"ad": f["ad_tr"], "kutu": v.kutu})
        b.commit()
    return {"id": foto_id, "durum": v.durum}


class TopluKarar(BaseModel):
    idler: list[int] = Field(min_length=1, max_length=500)
    durum: Literal["onaylandi", "reddedildi"]


@r.post("/fotograflar/toplu-karar")
def toplu_karar(v: TopluKarar, k: Ogretmen) -> dict:
    with baglanti() as b:
        n = b.execute(
            """UPDATE fotograflar SET durum = %s, karar_veren = %s, karar_zamani = now()
               WHERE id = ANY(%s) AND durum <> 'analiz_bekliyor'""",
            (v.durum, k.id, v.idler),
        ).rowcount
        denetle(b, k.id, f"foto_toplu_{v.durum}", "fotograf", {"idler": v.idler})
        b.commit()
    return {"guncellenen": n}


# --- Mac işçisi ----------------------------------------------------------------------------------

def isci_gerekli(authorization: str = Header(default="")) -> None:
    if not ayarlar.ISCI_ANAHTAR_OZETI:
        raise HTTPException(503, "İşçi anahtarı tanımlı değil")
    anahtar = authorization.removeprefix("Bearer ").strip()
    if not anahtar or not hmac.compare_digest(hashlib.sha256(anahtar.encode()).hexdigest(), ayarlar.ISCI_ANAHTAR_OZETI):
        raise HTTPException(401, "Geçersiz işçi anahtarı")


Isci = Annotated[None, Depends(isci_gerekli)]


@r.post("/isci/is-al")
def is_al(_: Isci) -> dict | None:
    with baglanti() as b:
        # Mac uykuya geçip yarıda kalan işler zaman aşımından sonra yeniden sıraya girer.
        b.execute(
            "UPDATE isler SET durum = 'bekliyor' WHERE tur = ANY(%s) AND durum = 'calisiyor' AND guncelleme < now() - make_interval(mins => %s)",
            (ISCI_TURLERI, ISCI_ZAMAN_ASIMI_DK),
        )
        i = b.execute(
            """UPDATE isler SET durum = 'calisiyor', deneme = deneme + 1, guncelleme = now()
               WHERE id = (SELECT id FROM isler WHERE durum = 'bekliyor' AND tur = ANY(%s) ORDER BY olusturma
                           FOR UPDATE SKIP LOCKED LIMIT 1)
               RETURNING id, tur, veri""",
            (ISCI_TURLERI,),
        ).fetchone()
        b.commit()
        if not i:
            return None
        if i["tur"] == "k2_aday":
            return {"is_id": i["id"], "tur": "k2_aday"}
        fotolar = b.execute(
            "SELECT id, kutu IS NOT NULL AS kutulu FROM fotograflar WHERE id = ANY(%s) AND durum = 'analiz_bekliyor' ORDER BY id",
            (i["veri"]["fotograflar"],),
        ).fetchall()
    return {"is_id": i["id"], "tur": "foto_analiz", "ad_tr": i["veri"]["ad_tr"], "terimler": i["veri"]["terimler"], "fotograflar": fotolar}


@r.get("/isci/fotograflar/{foto_id}")
def isci_dosya(foto_id: int, _: Isci) -> FileResponse:
    with baglanti() as b:
        # İşçi yalnız analiz bekleyen (analiz için) ve onaylı (aday model için) fotoğrafları okuyabilir.
        f = b.execute("SELECT dosya FROM fotograflar WHERE id = %s AND durum IN ('analiz_bekliyor', 'onaylandi')", (foto_id,)).fetchone()
    if not f:
        raise HTTPException(404, "Fotoğraf yok")
    return _gorsel(_dosya_yolu(f["dosya"]))


class Yuz(BaseModel):
    skor: float
    kutu: list[float]


class Owl(BaseModel):
    skor: float = Field(ge=0, le=1)
    kutu: list[float]
    sayi: int = 0

    @field_validator("kutu")
    @classmethod
    def _k(cls, v: list[float]) -> list[float]:
        return _kutu_gecerli(v)  # type: ignore[return-value]


class FotoAnaliz(BaseModel):
    id: int
    phashler: list[Annotated[str, Field(pattern=r"^[0-9a-f]{16}$")]] = Field(min_length=1, max_length=5)
    bulaniklik: float = Field(ge=0)
    yuzler: list[Yuz] = Field(max_length=50)
    alaka: float = Field(ge=0, le=1)
    owl: Owl | None = None
    sure_ms: float | None = None


class AnalizSonucu(BaseModel):
    sonuclar: list[FotoAnaliz] = Field(max_length=500)
    olcum: dict = Field(default_factory=dict)


def hamming(a: list[str], b: list[str]) -> int:
    return min((int(x, 16) ^ int(y, 16)).bit_count() for x in a for y in b)


def otomatik_karar(a: FotoAnaliz, kutulu: bool, diger_phashler: list[tuple[int, list[str]]]) -> tuple[str, str | None, int | None]:
    """(durum, neden, kopyasi_olan_id). Sıra önemli: önce kişisel veri, sonra kalite, sonra alaka, en son kopya."""
    if any(y.skor >= ESIK["yuz_skor"] for y in a.yuzler):
        return "otomatik_red", "yuz", None
    if a.bulaniklik < ESIK["bulaniklik"]:
        return "otomatik_red", "bulanik", None
    if a.alaka < ESIK["alaka"]:
        return "otomatik_red", "alakasiz", None
    if not kutulu and (a.owl is None or a.owl.skor < ESIK["kutu"]):
        return "otomatik_red", "nesne_bulunamadi", None
    if not kutulu and a.owl and a.owl.kutu[2] * a.owl.kutu[3] < ESIK["kutu_alani"]:
        return "otomatik_red", "nesne_kucuk", None
    for fid, p in diger_phashler:
        if hamming(a.phashler, p) <= ESIK["kopya_hamming"]:
            return "otomatik_red", "kopya", fid
    return "onay_bekliyor", None, None


@r.post("/isci/isler/{is_id}/sonuc")
def is_sonucu(is_id: int, v: AnalizSonucu, _: Isci) -> dict:
    with baglanti() as b:
        i = b.execute("SELECT veri FROM isler WHERE id = %s AND tur = 'foto_analiz' AND durum = 'calisiyor'", (is_id,)).fetchone()
        if not i:
            raise HTTPException(404, "Çalışan iş yok")
        izinli = set(i["veri"]["fotograflar"])
        ad = i["veri"]["ad_tr"]
        # Kopya karşılaştırması: aynı nesnenin daha önce analiz edilmiş (kopya diye elenmemiş) fotoğrafları.
        onceki = [
            (s["id"], s["analiz"]["phashler"])
            for s in b.execute(
                """SELECT id, analiz FROM fotograflar WHERE ad_tr = %s AND analiz ? 'phashler'
                   AND NOT (durum = 'otomatik_red' AND red_nedeni = 'kopya') ORDER BY id""",
                (ad,),
            ).fetchall()
        ]
        sayac: dict[str, int] = {}
        for a in sorted(v.sonuclar, key=lambda s: s.id):
            if a.id not in izinli:
                continue
            f = b.execute("SELECT kutu IS NOT NULL AS kutulu FROM fotograflar WHERE id = %s AND durum = 'analiz_bekliyor'", (a.id,)).fetchone()
            if not f:
                continue
            durum, neden, kopyasi = otomatik_karar(a, f["kutulu"], onceki)
            analiz = a.model_dump(exclude={"id"}) | ({"kopyasi": kopyasi} if kopyasi else {})
            owl_kutu = a.owl.kutu if a.owl and a.owl.skor >= ESIK["kutu"] and not f["kutulu"] else None
            b.execute(
                """UPDATE fotograflar SET durum = %s, red_nedeni = %s, analiz = %s,
                       kutu = COALESCE(kutu, %s), kutu_kaynagi = COALESCE(kutu_kaynagi, CASE WHEN %s::real[] IS NULL THEN NULL ELSE 'owlv2' END)
                   WHERE id = %s""",
                (durum, neden, Jsonb(analiz), owl_kutu, owl_kutu, a.id),
            )
            if neden != "kopya":
                onceki.append((a.id, a.phashler))
            sayac[neden or "onay_bekliyor"] = sayac.get(neden or "onay_bekliyor", 0) + 1
        b.execute(
            "UPDATE isler SET durum = 'bitti', sonuc = %s, guncelleme = now() WHERE id = %s",
            (Jsonb({"sayilar": sayac, "olcum": v.olcum}), is_id),
        )
        b.commit()
    return {"sayilar": sayac}


class IsHatasi(BaseModel):
    mesaj: str = Field(max_length=2000)


@r.post("/isci/isler/{is_id}/hata")
def is_hatasi(is_id: int, v: IsHatasi, _: Isci) -> dict:
    with baglanti() as b:
        i = b.execute(
            """UPDATE isler SET durum = CASE WHEN deneme >= 3 THEN 'hata' ELSE 'bekliyor' END, hata = %s, guncelleme = now()
               WHERE id = %s AND tur = ANY(%s) AND durum = 'calisiyor' RETURNING durum""",
            (v.mesaj, is_id, ISCI_TURLERI),
        ).fetchone()
        b.commit()
    if not i:
        raise HTTPException(404, "Çalışan iş yok")
    return {"durum": i["durum"]}


def kararlari_yenile() -> dict[str, int]:
    """Eşikler değişince analiz edilmiş fotoğrafların otomatik kararlarını yeniden hesapla (işçiyi yeniden çalıştırmadan).
    Öğretmenin karar verdiği fotoğraflara dokunulmaz; yalnız kopya karşılaştırmasında kullanılır."""
    sayac: dict[str, int] = {}
    with baglanti() as b:
        satirlar = b.execute(
            """SELECT id, ad_tr, durum, analiz, kutu_kaynagi, karar_veren FROM fotograflar
               WHERE analiz ? 'phashler' ORDER BY ad_tr, id"""
        ).fetchall()
        onceki: dict[str, list[tuple[int, list[str]]]] = {}
        for s in satirlar:
            liste = onceki.setdefault(s["ad_tr"], [])
            if s["karar_veren"] is not None or s["durum"] not in ("onay_bekliyor", "otomatik_red"):
                liste.append((s["id"], s["analiz"]["phashler"]))
                continue
            a = FotoAnaliz.model_validate({**s["analiz"], "id": s["id"]})
            durum, neden, kopyasi = otomatik_karar(a, s["kutu_kaynagi"] == "openimages", liste)
            analiz = {k: v for k, v in s["analiz"].items() if k != "kopyasi"} | ({"kopyasi": kopyasi} if kopyasi else {})
            b.execute("UPDATE fotograflar SET durum = %s, red_nedeni = %s, analiz = %s WHERE id = %s", (durum, neden, Jsonb(analiz), s["id"]))
            if neden != "kopya":
                liste.append((s["id"], a.phashler))
            sayac[neden or "onay_bekliyor"] = sayac.get(neden or "onay_bekliyor", 0) + 1
        denetle(b, None, "foto_kararlari_yenile", "fotograf", {"esik": ESIK, "sayilar": sayac})
        b.commit()
    return sayac
