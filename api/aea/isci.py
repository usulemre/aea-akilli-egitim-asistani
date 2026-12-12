"""İş kuyruğu işçisi (PostgreSQL, FOR UPDATE SKIP LOCKED). Çalıştırma: uv run python -m aea.isci"""

import logging
import time
import traceback

from psycopg.types.json import Jsonb

from .db import baglanti, havuz_kapat
from .fotograf_topla import topla
from .iceaktar import IceAktarmaHatasi, paket_ice_aktar, polyhaven_ice_aktar
from .kaynaklar import paketler

log = logging.getLogger("aea.isci")
MAKS_DENEME = 3
# Bu işçinin aldığı iş türleri. 'foto_analiz' Mac işçisinindir (API üzerinden alır).
TURLER = ["nesne_ice_aktar", "foto_topla"]


def _calistir(tur: str, veri: dict, olusturan: int | None) -> dict:
    if tur == "nesne_ice_aktar" and veri.get("kaynak") == "polyhaven":
        return polyhaven_ice_aktar(veri["kaynak_id"], veri["ad_tr"], veri["kategori"], olusturan)
    if tur == "nesne_ice_aktar" and veri.get("kaynak") in paketler.KAYNAKLAR:
        return paket_ice_aktar(veri["kaynak_id"], veri["ad_tr"], veri["kategori"], olusturan)
    if tur == "foto_topla":
        return topla(veri["ad_tr"], veri["kaynaklar"], veri["adet"], olusturan)
    raise IceAktarmaHatasi(f"Bilinmeyen iş türü: {tur}/{veri.get('kaynak')}")


def bir_is_isle() -> bool:
    with baglanti() as b:
        i = b.execute(
            """UPDATE isler SET durum = 'calisiyor', deneme = deneme + 1, guncelleme = now()
               WHERE id = (SELECT id FROM isler WHERE durum = 'bekliyor' AND tur = ANY(%s) ORDER BY olusturma
                           FOR UPDATE SKIP LOCKED LIMIT 1)
               RETURNING id, tur, veri, deneme, olusturan""",
            (TURLER,),
        ).fetchone()
        b.commit()
    if not i:
        return False
    log.info("iş %s (%s) başladı", i["id"], i["tur"])
    try:
        sonuc = _calistir(i["tur"], i["veri"], i["olusturan"])
        durum, hata = "bitti", None
    except IceAktarmaHatasi as e:  # kalıcı hata: tekrar denemenin anlamı yok
        sonuc, durum, hata = None, "hata", str(e)
    except Exception as e:  # ağ vb. geçici hata
        log.warning("iş %s hata: %s", i["id"], traceback.format_exc(limit=3))
        sonuc, hata = None, f"{type(e).__name__}: {e}"
        durum = "bekliyor" if i["deneme"] < MAKS_DENEME else "hata"
    with baglanti() as b:
        b.execute(
            "UPDATE isler SET durum = %s, sonuc = %s, hata = %s, guncelleme = now() WHERE id = %s",
            (durum, Jsonb(sonuc) if sonuc is not None else None, hata, i["id"]),
        )
        b.commit()
    log.info("iş %s → %s %s", i["id"], durum, hata or "")
    return True


def main() -> None:
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    log.info("işçi başladı")
    try:
        while True:
            if not bir_is_isle():
                time.sleep(2)
    except KeyboardInterrupt:
        pass
    finally:
        havuz_kapat()


if __name__ == "__main__":
    main()
