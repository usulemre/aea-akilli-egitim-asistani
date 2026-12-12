"""Aşama 5: otomatik model geliştirme.

Akış: öğretmen "mor kalem" yazar → biliniyor mu? → değilse fotoğraf toplama (Aşama 4) → öğretmen onayı →
Mac işçisi K2 adayı hazırlar (sızıntısız eğitim/test ayrımı + metrikler) → yönetici metriklere bakar ve tarayıcısında
imzalayarak yayınlar → öğrenci cihazları imzayı ve SHA-256'yı doğrulayıp yeni prototipleri kullanır. Geri alma tek tık.
"""

import base64
import hashlib
from datetime import timezone
from typing import Annotated, Any

from fastapi import APIRouter, Depends, HTTPException
from psycopg.types.json import Jsonb
from pydantic import BaseModel, Field

from .. import ayarlar, imza
from .. import guvenlik as g
from ..bilinen import RENKLER, bilinen_mi, ifade_belirtme
from ..db import baglanti, denetle
from ..etkinlik_sema import Etkinlik
from .fotograf import Isci

r = APIRouter(prefix="/api", tags=["model"])
Ogretmen = Annotated[g.Kimlik, Depends(g.ogretmen_gerekli)]
Yonetici = Annotated[g.Kimlik, Depends(g.yonetici_gerekli)]

MAKS_DOSYA = 5_000_000
EN_AZ_ORNEK = 3  # bir sınıfın aday modele girmesi için en az fotoğraf/örnek


def yayindaki(b, tur: str = "k2_prototip") -> dict | None:
    return b.execute(
        "SELECT id, surum, siniflar, metrikler, tanimlayici, imza FROM model_surumleri WHERE tur = %s AND durum = 'yayinda'", (tur,)
    ).fetchone()


def manifest_tanima(b) -> dict | None:
    """Manifestteki tanıma kaydı: imzalı tanımlayıcı metni + imza. İstemci önce imzayı, sonra dosyanın SHA-256'sını doğrular."""
    y = b.execute(
        """SELECT m.tanimlayici, m.imza, a.acik_anahtar FROM model_surumleri m JOIN imza_anahtarlari a ON a.id = m.imza_anahtari
           WHERE m.tur = 'k2_prototip' AND m.durum = 'yayinda'"""
    ).fetchone()
    # acik_anahtar yalnız bilgi amaçlı: istemci derlemeye gömülü (ya da cihaza sabitlenmiş) anahtarla doğrular.
    return {"metin": y["tanimlayici"], "imza": y["imza"], "acik_anahtar": y["acik_anahtar"]} if y else None


# --- İmza anahtarı (yönetici) ---------------------------------------------------------------------

class AcikAnahtar(BaseModel):
    acik_anahtar: str = Field(max_length=64)


@r.get("/imza/anahtar")
def anahtar_al(k: Yonetici) -> dict | None:
    with baglanti() as b:
        return b.execute("SELECT id, acik_anahtar, olusturma FROM imza_anahtarlari WHERE aktif").fetchone()


@r.post("/imza/anahtar", status_code=201)
def anahtar_kaydet(v: AcikAnahtar, k: Yonetici) -> dict:
    if not imza.acik_anahtar_gecerli(v.acik_anahtar):
        raise HTTPException(422, "Geçersiz Ed25519 açık anahtarı")
    with baglanti() as b:
        b.execute("UPDATE imza_anahtarlari SET aktif = false WHERE aktif")
        a = b.execute(
            "INSERT INTO imza_anahtarlari (acik_anahtar, olusturan) VALUES (%s, %s) RETURNING id", (v.acik_anahtar, k.id)
        ).fetchone()
        denetle(b, k.id, "imza_anahtari_degisti", f"imza:{a['id']}", {"acik_anahtar": v.acik_anahtar})
        b.commit()
    return {"id": a["id"]}


# --- Model sürümleri (yönetici) -------------------------------------------------------------------

_LISTE = """SELECT m.id, m.tur, m.surum, m.model, m.dosya, m.sha256, m.boyut, m.siniflar, m.metrikler, m.durum,
                   m.imza IS NOT NULL AS imzali, m.olusturma, m.karar_zamani, m.karar_notu, u.ad AS karar_veren
            FROM model_surumleri m LEFT JOIN kullanicilar u ON u.id = m.karar_veren"""


@r.get("/modeller")
def modeller(k: Yonetici) -> list[dict]:
    with baglanti() as b:
        return b.execute(_LISTE + " ORDER BY m.id DESC LIMIT 50").fetchall()


@r.post("/modeller/aday", status_code=202)
def aday_hazirla(k: Yonetici) -> dict:
    return {"is_id": _aday_isi(k.id)}


def _aday_isi(kullanici_id: int | None) -> int:
    with baglanti() as b:
        i = b.execute("SELECT id FROM isler WHERE tur = 'k2_aday' AND durum IN ('bekliyor', 'calisiyor')").fetchone()
        if not i:
            i = b.execute("INSERT INTO isler (tur, veri, olusturan) VALUES ('k2_aday', '{}', %s) RETURNING id", (kullanici_id,)).fetchone()
            b.commit()
    return i["id"]


def _tanimlayici(m: dict) -> str:
    return imza.kanonik({
        "tur": m["tur"], "surum": m["surum"], "model": m["model"],
        "url": f"{ayarlar.DEPO_URL_ONEKI}/{m['dosya']}", "sha256": m["sha256"], "boyut": m["boyut"],
        "siniflar": sorted(m["siniflar"]), "olusturma": m["olusturma"].astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
    })


@r.get("/modeller/{mid}/imzalanacak")
def imzalanacak(mid: int, k: Yonetici) -> dict:
    with baglanti() as b:
        m = b.execute("SELECT * FROM model_surumleri WHERE id = %s", (mid,)).fetchone()
    if not m:
        raise HTTPException(404, "Sürüm yok")
    return {"metin": _tanimlayici(m)}


class Yayinla(BaseModel):
    imza: str = Field(max_length=200)


@r.post("/modeller/{mid}/yayinla")
def yayinla(mid: int, v: Yayinla, k: Yonetici) -> dict:
    """Aday sürümü yayınlar ya da eski bir sürüme geri döner. Her durumda geçerli yönetici imzası şarttır."""
    with baglanti() as b:
        m = b.execute("SELECT * FROM model_surumleri WHERE id = %s FOR UPDATE", (mid,)).fetchone()
        if not m or m["durum"] not in ("aday", "eski"):
            raise HTTPException(409, "Yalnız aday ya da eski sürüm yayınlanabilir")
        a = b.execute("SELECT id, acik_anahtar FROM imza_anahtarlari WHERE aktif").fetchone()
        if not a:
            raise HTTPException(409, "Önce imza anahtarı oluşturun")
        metin = _tanimlayici(m)
        if not imza.dogrula(a["acik_anahtar"], metin, v.imza):
            raise HTTPException(422, "İmza doğrulanamadı")
        onceki = b.execute("UPDATE model_surumleri SET durum = 'eski' WHERE tur = %s AND durum = 'yayinda' RETURNING id", (m["tur"],)).fetchone()
        b.execute(
            """UPDATE model_surumleri SET durum = 'yayinda', tanimlayici = %s, imza = %s, imza_anahtari = %s,
                   karar_veren = %s, karar_zamani = now() WHERE id = %s""",
            (metin, v.imza, a["id"], k.id, mid),
        )
        eylem = "model_geri_alindi" if m["durum"] == "eski" else "model_yayinlandi"
        denetle(b, k.id, eylem, f"model:{mid}", {"surum": m["surum"], "onceki": onceki and onceki["id"], "sha256": m["sha256"]})
        b.commit()
    return {"id": mid, "durum": "yayinda", "onceki": onceki and onceki["id"]}


class Reddet(BaseModel):
    not_: str = Field(default="", alias="not", max_length=500)


@r.post("/modeller/{mid}/reddet")
def reddet(mid: int, v: Reddet, k: Yonetici) -> dict:
    with baglanti() as b:
        m = b.execute(
            "UPDATE model_surumleri SET durum = 'reddedildi', karar_veren = %s, karar_zamani = now(), karar_notu = %s WHERE id = %s AND durum = 'aday' RETURNING surum",
            (k.id, v.not_, mid),
        ).fetchone()
        if not m:
            raise HTTPException(409, "Yalnız aday sürüm reddedilebilir")
        denetle(b, k.id, "model_reddedildi", f"model:{mid}", {"not": v.not_})
        b.commit()
    return {"id": mid, "durum": "reddedildi"}


@r.post("/modeller/yayindan-kaldir")
def yayindan_kaldir(k: Yonetici) -> dict:
    """Acil durum: yayındaki K2 modelini kaldır (cihazlar yalnız K0/K1 ile devam eder)."""
    with baglanti() as b:
        m = b.execute("UPDATE model_surumleri SET durum = 'eski' WHERE tur = 'k2_prototip' AND durum = 'yayinda' RETURNING id").fetchone()
        denetle(b, k.id, "model_yayindan_kaldirildi", f"model:{m and m['id']}", {})
        b.commit()
    return {"kaldirilan": m and m["id"]}


# --- Mac işçisi: K2 adayı ------------------------------------------------------------------------

@r.get("/isci/k2-veri")
def k2_veri(_: Isci, model: str) -> dict:
    """Aday için veri: onaylı fotoğraflar (kutu + grup) ve öğretmenin cihazda çıkardığı gömmeler (grup)."""
    with baglanti() as b:
        fotolar = b.execute(
            "SELECT id, ad_tr, kutu, kaynak, coalesce(yazar, '') AS yazar, kaynak_id FROM fotograflar WHERE durum = 'onaylandi' ORDER BY id"
        ).fetchall()
        ornekler = b.execute(
            "SELECT id, ad_tr, gomme, olusturan, olusturma::date AS gun FROM tanima_ornekleri WHERE model = %s ORDER BY id", (model,)
        ).fetchall()
    siniflar: dict[str, dict[str, list]] = {}
    for f in fotolar:
        # Aynı yazarın fotoğrafları (çoğu zaman aynı çekim serisi) eğitim ve testte bölünmez.
        siniflar.setdefault(str(f["ad_tr"]), {"fotograflar": [], "ornekler": []})["fotograflar"].append(
            {"id": f["id"], "kutu": f["kutu"], "grup": f"{f['kaynak']}:{f['yazar'] or f['kaynak_id']}"}
        )
    for o in ornekler:
        siniflar.setdefault(str(o["ad_tr"]), {"fotograflar": [], "ornekler": []})["ornekler"].append(
            {"id": o["id"], "gomme": o["gomme"], "grup": f"ogretmen:{o['olusturan']}:{o['gun']}"}
        )
    return {"model": model, "en_az": EN_AZ_ORNEK, "siniflar": siniflar}


class K2Aday(BaseModel):
    model: str = Field(pattern=r"^[a-z0-9\-]+@[a-z0-9]+$", max_length=60)
    prototipler: dict[str, Any]
    metrikler: dict[str, Any]


@r.post("/isci/isler/{is_id}/k2-aday")
def k2_aday_yukle(is_id: int, v: K2Aday, _: Isci) -> dict:
    siniflar = v.prototipler.get("siniflar")
    if not isinstance(siniflar, list) or not siniflar or not all(isinstance(s, dict) and isinstance(s.get("ad"), str) and isinstance(s.get("f16"), str) for s in siniflar):
        raise HTTPException(422, "Prototip dosyası biçimi geçersiz")
    for s in siniflar:
        try:
            ham = base64.b64decode(s["f16"], validate=True)
        except ValueError as e:
            raise HTTPException(422, "Gömme verisi base64 değil") from e
        if len(ham) != s.get("n", -1) * 768 * 2 or s["n"] < 1:
            raise HTTPException(422, f"“{s['ad']}” gömme boyutu tutarsız")
    veri = imza.kanonik({**v.prototipler, "model": v.model}).encode()
    if len(veri) > MAKS_DOSYA:
        raise HTTPException(413, "Prototip dosyası çok büyük")
    ozet = hashlib.sha256(veri).hexdigest()
    goreli = f"modeller/k2/k2-{ozet[:16]}.json"
    with baglanti() as b:
        if not b.execute("SELECT 1 FROM isler WHERE id = %s AND tur = 'k2_aday' AND durum = 'calisiyor'", (is_id,)).fetchone():
            raise HTTPException(404, "Çalışan iş yok")
        yol = ayarlar.DEPO_KLASORU / goreli
        yol.parent.mkdir(parents=True, exist_ok=True)
        yol.write_bytes(veri)
        surum = b.execute("SELECT coalesce(max(surum), 0) + 1 AS s FROM model_surumleri WHERE tur = 'k2_prototip'").fetchone()["s"]
        m = b.execute(
            """INSERT INTO model_surumleri (tur, surum, model, dosya, sha256, boyut, siniflar, metrikler, is_id)
               VALUES ('k2_prototip', %s, %s, %s, %s, %s, %s, %s, %s) RETURNING id""",
            (surum, v.model, goreli, ozet, len(veri), [s["ad"] for s in siniflar], Jsonb(v.metrikler), is_id),
        ).fetchone()
        b.execute(
            "UPDATE isler SET durum = 'bitti', sonuc = %s, guncelleme = now() WHERE id = %s",
            (Jsonb({"model_surumu": m["id"], "surum": surum, "genel": v.metrikler.get("genel")}), is_id),
        )
        denetle(b, None, "model_adayi_olustu", f"model:{m['id']}", {"surum": surum, "sha256": ozet})
        b.commit()
    return {"id": m["id"], "surum": surum}


# --- Öğretmen: "nesne öğret" ----------------------------------------------------------------------

class Istek(BaseModel):
    metin: str = Field(min_length=1, max_length=60)


def _istek_durumu(b, i: dict) -> dict:
    """İsteğin durumu ilişkili işlerden ve sürümlerden türetilir (ayrı durum makinesi tutmaya gerek yok)."""
    k = i["karar"]
    nesne = str(i["nesne"])
    sayilar = b.execute(
        "SELECT durum, count(*)::int AS n FROM fotograflar WHERE ad_tr = %s GROUP BY durum", (nesne,)
    ).fetchall()
    sayi = {s["durum"]: s["n"] for s in sayilar}
    y = yayindaki(b)
    sonuc = {**i, "fotograflar": sayi}
    if k["durum"] == "biliniyor":
        return {**sonuc, "durum": "biliniyor"}
    if i["aday_is_id"]:
        isd = b.execute("SELECT durum, sonuc FROM isler WHERE id = %s", (i["aday_is_id"],)).fetchone()
        if isd and isd["durum"] in ("bekliyor", "calisiyor"):
            return {**sonuc, "durum": "model_hazirlaniyor"}
        if isd and isd["durum"] == "hata":
            return {**sonuc, "durum": "basarisiz"}
        m = isd and isd["sonuc"] and b.execute(
            "SELECT id, durum, surum, siniflar, metrikler FROM model_surumleri WHERE id = %s", (isd["sonuc"].get("model_surumu"),)
        ).fetchone()
        if m and nesne not in m["siniflar"]:
            return {**sonuc, "durum": "yetersiz_ornek", "model": m["surum"]}
        metrik = (m and m["metrikler"].get("siniflar", {}).get(nesne)) or None
        if y and nesne in y["siniflar"] and (not m or m["durum"] in ("yayinda", "eski")):
            return {**sonuc, "durum": "yayinda", "metrik": (y["metrikler"].get("siniflar") or {}).get(nesne)}
        if m and m["durum"] == "aday":
            return {**sonuc, "durum": "yonetici_onayi", "metrik": metrik, "model": m["surum"]}
        if m and m["durum"] == "reddedildi":
            return {**sonuc, "durum": "reddedildi", "metrik": metrik, "model": m["surum"]}
    bekleyen = b.execute(
        """SELECT 1 FROM isler WHERE tur IN ('foto_topla', 'foto_analiz') AND durum IN ('bekliyor', 'calisiyor') AND veri->>'ad_tr' = %s""",
        (nesne,),
    ).fetchone()
    if bekleyen:
        return {**sonuc, "durum": "fotograf_toplaniyor"}
    return {**sonuc, "durum": "ogretmen_onayi"}


def _istek(b, iid: int) -> dict:
    i = b.execute("SELECT * FROM ogretim_istekleri WHERE id = %s", (iid,)).fetchone()
    if not i:
        raise HTTPException(404, "İstek yok")
    return _istek_durumu(b, i)


@r.post("/ogretim", status_code=201)
def ogret(v: Istek, k: Ogretmen) -> dict:
    with baglanti() as b:
        y = yayindaki(b)
        karar = bilinen_mi(v.metin, y)
        if karar["durum"] == "gecersiz":
            raise HTTPException(422, karar["aciklama"])
        foto_is = None
        if karar["durum"] == "yeni":
            # Bilinmeyen nesne: fotoğraf toplama otomatik başlar (Aşama 4 hattı).
            foto_is = b.execute(
                "SELECT id FROM isler WHERE tur = 'foto_topla' AND durum IN ('bekliyor','calisiyor') AND veri->>'ad_tr' = %s", (karar["nesne"],)
            ).fetchone() or b.execute(
                "INSERT INTO isler (tur, veri, olusturan) VALUES ('foto_topla', %s, %s) RETURNING id",
                (Jsonb({"ad_tr": karar["nesne"], "kaynaklar": ["openverse", "commons", "openimages"], "adet": 45}), k.id),
            ).fetchone()
        i = b.execute(
            """INSERT INTO ogretim_istekleri (metin, nesne, renk, karar, foto_is_id, olusturan)
               VALUES (%s, %s, %s, %s, %s, %s) RETURNING id""",
            (v.metin.strip(), karar["nesne"], karar["renk"], Jsonb(karar), foto_is and foto_is["id"], k.id),
        ).fetchone()
        denetle(b, k.id, "ogretim_istegi", f"ogretim:{i['id']}", karar)
        b.commit()
        return _istek(b, i["id"])


@r.get("/ogretim")
def istekler(k: Ogretmen) -> list[dict]:
    with baglanti() as b:
        rows = b.execute("SELECT * FROM ogretim_istekleri ORDER BY id DESC LIMIT 50").fetchall()
        return [_istek_durumu(b, i) for i in rows]


@r.post("/ogretim/{iid}/bitti", status_code=202)
def ogretmen_bitti(iid: int, k: Ogretmen) -> dict:
    """Öğretmen fotoğraf onayını bitirdi → Mac işçisi aday model hazırlar (tüm sınıflarla birlikte)."""
    with baglanti() as b:
        i = b.execute("SELECT nesne FROM ogretim_istekleri WHERE id = %s", (iid,)).fetchone()
        if not i:
            raise HTTPException(404, "İstek yok")
        n = b.execute("SELECT count(*)::int AS n FROM fotograflar WHERE ad_tr = %s AND durum = 'onaylandi'", (i["nesne"],)).fetchone()["n"]
        if n < EN_AZ_ORNEK:
            raise HTTPException(409, f"En az {EN_AZ_ORNEK} fotoğraf onaylayın (şu an {n})")
    is_id = _aday_isi(k.id)
    with baglanti() as b:
        b.execute("UPDATE ogretim_istekleri SET ogretmen_bitti = true, aday_is_id = %s WHERE id = %s", (is_id, iid))
        denetle(b, k.id, "ogretim_fotograf_onayi_bitti", f"ogretim:{iid}", {"is_id": is_id})
        b.commit()
        return _istek(b, iid)


@r.post("/ogretim/{iid}/etkinlik", status_code=201)
def etkinlik_olustur(iid: int, k: Ogretmen) -> dict:
    """Öğretilen nesne için 'Kameraya göster' etkinliği (taslak değil, yayında; öğretmen sonradan düzenleyebilir)."""
    with baglanti() as b:
        i = _istek(b, iid)
        if i["durum"] not in ("biliniyor", "yayinda"):
            raise HTTPException(409, "Nesne henüz tanınmıyor")
        renk_ad = next((t for t, kod in RENKLER.items() if kod == i["renk"]), None)
        ifade = " ".join(filter(None, [renk_ad, ifade_belirtme(str(i["nesne"]))]))
        baslik = f"{ifade[0].upper()}{ifade[1:]} göster"
        eid = f"goster-{iid}"
        veri = {
            "surum": 0, "id": eid, "baslik": baslik, "simge": "📷", "sablon": "goster",
            "yonerge": f"{ifade[0].upper()}{ifade[1:]} kameraya göster.",
            "nesneler": [], "kaplar": [],
            "hedef": {"goster": {"nesne": str(i["nesne"]), **({"renk": i["renk"]} if i["renk"] else {})}},
            "geri_bildirim": {"dogru": f"Harika! {ifade[0].upper()}{ifade[1:]} gösterdin.", "yanlis": f"Bu değil. {ifade[0].upper()}{ifade[1:]} gösterelim."},
            "zorluk": {"miknatis": False, "ipucu_sn": 20},
        }
        et = Etkinlik.model_validate(veri)
        b.execute(
            """INSERT INTO etkinlikler (id, veri, durum) VALUES (%s, %s, 'yayinda')
               ON CONFLICT (id) DO UPDATE SET veri = EXCLUDED.veri, durum = 'yayinda', guncelleme = now()""",
            (eid, Jsonb(et.model_dump(exclude_none=True))),
        )
        denetle(b, k.id, "etkinlik_olusturuldu", f"etkinlik:{eid}", {"ogretim": iid})
        b.commit()
    return {"id": eid, "baslik": baslik}

