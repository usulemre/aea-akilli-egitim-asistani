"""Komut satırı yönetimi.

  uv run python -m aea.yonet goc
  uv run python -m aea.yonet kullanici-ekle --rol yonetici --eposta a@b.c --ad "Ad"   (parola sorulur)
  uv run python -m aea.yonet etkinlikleri-yukle ../web/src/etkinlik/veri
  AEA_GELISTIRME=1 uv run python -m aea.yonet gelistirme-tohumu   (yalnız yerel: örnek hesaplar, bkz. README)
  uv run python -m aea.yonet modelleri-kucult [nesne_id ...]      (300 KB hedefini aşan modellerin dokularını küçült)
"""

import os

import argparse
import getpass
import json
import sys
from pathlib import Path

from psycopg.types.json import Jsonb

from .db import baglanti, goclari_uygula, havuz_kapat
from .etkinlik_sema import Etkinlik
from .guvenlik import parola_ozetle


# Yalnız yerel geliştirme içindir; üretimde bu komut çalışmaz (AEA_GELISTIRME kontrolü).
GELISTIRME_HESAPLARI = [("ogretmen", "ogretmen@aea.test"), ("yonetici", "yonetici@aea.test")]
GELISTIRME_PAROLASI = "gelistirme-parolasi"


def main() -> None:
    p = argparse.ArgumentParser(prog="aea.yonet")
    alt = p.add_subparsers(dest="komut", required=True)
    alt.add_parser("goc")
    k = alt.add_parser("kullanici-ekle")
    k.add_argument("--rol", choices=["ogretmen", "yonetici"], required=True)
    k.add_argument("--eposta", required=True)
    k.add_argument("--ad", required=True)
    e = alt.add_parser("etkinlikleri-yukle")
    e.add_argument("klasor", type=Path)
    alt.add_parser("gelistirme-tohumu")
    alt.add_parser("foto-kararlari-yenile", help="eşik değişince otomatik fotoğraf kararlarını yeniden hesapla")
    kc = alt.add_parser("modelleri-kucult", help="hedef boyutu (300 KB) aşan katalog modellerinin dokularını küçült")
    kc.add_argument("nesne_id", type=int, nargs="*", help="boşsa hedefi aşan bütün onaylı/bekleyen modeller")
    a = p.parse_args()
    try:
        with baglanti() as b:
            yeni = goclari_uygula(b)
            if a.komut == "goc":
                print("Uygulanan:", yeni or "yok (güncel)")
            elif a.komut == "kullanici-ekle":
                parola = getpass.getpass("Parola (en az 10 karakter): ")
                if len(parola) < 10 or parola != getpass.getpass("Tekrar: "):
                    sys.exit("Parola kısa ya da eşleşmiyor")
                b.execute(
                    "INSERT INTO kullanicilar (rol, eposta, ad, parola_ozet) VALUES (%s, %s, %s, %s)",
                    (a.rol, a.eposta, a.ad, parola_ozetle(parola)),
                )
                b.commit()
                print("Eklendi:", a.eposta, a.rol)
            elif a.komut == "etkinlikleri-yukle":
                for f in sorted(a.klasor.glob("*.json")):
                    et = Etkinlik.model_validate(json.loads(f.read_text(encoding="utf-8")))
                    b.execute(
                        """INSERT INTO etkinlikler (id, veri, durum) VALUES (%s, %s, 'yayinda')
                           ON CONFLICT (id) DO UPDATE SET veri = EXCLUDED.veri, guncelleme = now()""",
                        (et.id, Jsonb(et.model_dump(exclude_none=True))),
                    )
                    print("Yüklendi:", et.id)
                b.commit()
            elif a.komut == "foto-kararlari-yenile":
                from .rotalar.fotograf import kararlari_yenile

                print("Yeni kararlar:", kararlari_yenile())
            elif a.komut == "modelleri-kucult":
                from . import ayarlar
                from .iceaktar import kucult

                idler = a.nesne_id or [
                    r["nesne_id"]
                    for r in b.execute(
                        """SELECT v.nesne_id FROM nesne_varliklari v JOIN nesneler n ON n.id = v.nesne_id
                           WHERE n.durum IN ('onayli', 'onay_bekliyor') AND v.boyut_bayt > %s ORDER BY v.nesne_id""",
                        (ayarlar.HEDEF_GLB_BAYT,),
                    ).fetchall()
                ]
                for i in idler:
                    print(json.dumps(kucult(i), ensure_ascii=False))
            elif a.komut == "gelistirme-tohumu":
                if os.environ.get("AEA_GELISTIRME") != "1":
                    sys.exit("Yalnız yerel geliştirmede (AEA_GELISTIRME=1) çalışır")
                for rol, eposta in GELISTIRME_HESAPLARI:
                    b.execute(
                        "INSERT INTO kullanicilar (rol, eposta, ad, parola_ozet) VALUES (%s,%s,%s,%s) ON CONFLICT (eposta) DO NOTHING",
                        (rol, eposta, rol.capitalize(), parola_ozetle(GELISTIRME_PAROLASI)),
                    )
                b.commit()
                print("Geliştirme hesapları hazır:", ", ".join(e for _, e in GELISTIRME_HESAPLARI))
    finally:
        havuz_kapat()


if __name__ == "__main__":
    main()
