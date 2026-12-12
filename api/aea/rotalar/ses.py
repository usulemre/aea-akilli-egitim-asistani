"""Öğretmen ses kaydı: "cümleyi kaydet" (Aşama 8).

Tarayıcı MediaRecorder ile Opus kaydeder (WebM ya da Ogg kabı). Sunucu dosyanın gerçekten Opus olduğunu
içerikten denetler (uzantıya/başlığa güvenmez), içerik özetiyle adlandırır ve /depo/sesler altına yazar.
Öğrenci manifestinde yalnız kendi öğretmeninin kayıtları bulunur.
"""

import base64
import binascii
import hashlib
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from .. import ayarlar
from .. import guvenlik as g
from ..db import baglanti, denetle

r = APIRouter(prefix="/api/sesler", tags=["ses"])
Ogretmen = Annotated[g.Kimlik, Depends(g.ogretmen_gerekli)]

EN_BUYUK = 400_000  # ~25 sn Opus; bir cümle 5–15 KB
KLASOR = "sesler"


class SesYukle(BaseModel):
    metin: str = Field(min_length=1, max_length=300)
    ses_b64: str = Field(max_length=EN_BUYUK * 4 // 3 + 8)


def opus_turu(veri: bytes) -> str | None:
    """Kabı ve kodeki içerikten tanır: Ogg/Opus → 'ogg', WebM/Matroska + A_OPUS → 'webm'; diğerleri None."""
    if veri[:4] == b"OggS" and b"OpusHead" in veri[:512]:
        return "ogg"
    if veri[:4] == b"\x1a\x45\xdf\xa3" and b"A_OPUS" in veri[:4096]:
        return "webm"
    return None


def _metin(m: str) -> str:
    return " ".join(m.split())


@r.get("")
def seslerim(k: Ogretmen) -> list[dict]:
    with baglanti() as b:
        satirlar = b.execute(
            "SELECT id, metin, dosya, boyut, olusturma FROM ses_kayitlari WHERE ogretmen_id = %s ORDER BY metin", (k.id,)
        ).fetchall()
    return [{**s, "url": f"{ayarlar.DEPO_URL_ONEKI}/{s.pop('dosya')}"} for s in satirlar]


@r.post("", status_code=201)
def ses_kaydet(v: SesYukle, k: Ogretmen) -> dict:
    try:
        veri = base64.b64decode(v.ses_b64, validate=True)
    except binascii.Error as e:
        raise HTTPException(422, "Ses verisi base64 değil") from e
    if not 0 < len(veri) <= EN_BUYUK:
        raise HTTPException(413, "Ses kaydı çok büyük (en çok ~25 saniye)")
    tur = opus_turu(veri)
    if tur is None:
        raise HTTPException(415, "Yalnız Opus ses kabul edilir (WebM veya Ogg)")
    ozet = hashlib.sha256(veri).hexdigest()
    dosya = f"{KLASOR}/{ozet[:16]}.{tur}"
    yol = ayarlar.DEPO_KLASORU / dosya
    yol.parent.mkdir(parents=True, exist_ok=True)
    if not yol.exists():
        yol.write_bytes(veri)
    metin = _metin(v.metin)
    with baglanti() as b:
        eski = b.execute("SELECT dosya FROM ses_kayitlari WHERE ogretmen_id = %s AND metin = %s", (k.id, metin)).fetchone()
        s = b.execute(
            """INSERT INTO ses_kayitlari (ogretmen_id, metin, dosya, sha256, boyut) VALUES (%s, %s, %s, %s, %s)
               ON CONFLICT (ogretmen_id, metin) DO UPDATE SET dosya = EXCLUDED.dosya, sha256 = EXCLUDED.sha256,
                 boyut = EXCLUDED.boyut, olusturma = now()
               RETURNING id, metin, boyut""",
            (k.id, metin, dosya, ozet, len(veri)),
        ).fetchone()
        denetle(b, k.id, "ses_kaydet", f"ses:{s['id']}")
        b.commit()
        if eski and eski["dosya"] != dosya:
            _sahipsizse_sil(b, eski["dosya"])
    return {**s, "url": f"{ayarlar.DEPO_URL_ONEKI}/{dosya}"}


@r.delete("/{ses_id}")
def ses_sil(ses_id: int, k: Ogretmen) -> dict:
    with baglanti() as b:
        s = b.execute("DELETE FROM ses_kayitlari WHERE id = %s AND ogretmen_id = %s RETURNING dosya", (ses_id, k.id)).fetchone()
        if not s:
            raise HTTPException(404, "Kayıt bulunamadı")
        denetle(b, k.id, "ses_sil", f"ses:{ses_id}")
        b.commit()
        _sahipsizse_sil(b, s["dosya"])
    return {"silindi": True}


def _sahipsizse_sil(b, dosya: str) -> None:
    """Aynı dosyayı kullanan başka kayıt yoksa diskten sil (ses kişisel veri: kalıntı bırakma)."""
    if not b.execute("SELECT 1 FROM ses_kayitlari WHERE dosya = %s", (dosya,)).fetchone():
        (ayarlar.DEPO_KLASORU / dosya).unlink(missing_ok=True)


def manifest_sesleri(b, k: g.Kimlik) -> dict[str, dict]:
    """Öğrencinin öğretmeninin kayıtları: {metin: {url, sha256}}. Öğretmen/yönetici önizlemesinde kendi kayıtları."""
    if k.tur == "ogrenci":
        satirlar = b.execute(
            """SELECT s.metin, s.dosya, s.sha256 FROM ses_kayitlari s
               JOIN siniflar c ON c.ogretmen_id = s.ogretmen_id WHERE c.id = %s""",
            (k.sinif_id,),
        ).fetchall()
    else:
        satirlar = b.execute("SELECT metin, dosya, sha256 FROM ses_kayitlari WHERE ogretmen_id = %s", (k.id,)).fetchall()
    return {s["metin"]: {"url": f"{ayarlar.DEPO_URL_ONEKI}/{s['dosya']}", "sha256": s["sha256"]} for s in satirlar}
