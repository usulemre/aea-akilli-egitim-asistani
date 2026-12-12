"""Lisans denetim listesi: rastgele N fotoğrafın kaynak sayfası + kayıtlı lisansı (elle kontrol için CSV).

Çalıştırma: uv run python -m aea.lisans_denetim 200 > denetim.csv
Denetçi her satırda kaynak sayfayı açar ve 'dogru' sütununu E/H doldurur. Hedef: 200 fotoğrafta 0 hata.
"""

import csv
import sys

from .db import baglanti


def main() -> None:
    n = int(sys.argv[1]) if len(sys.argv) > 1 else 200
    with baglanti() as b:
        satirlar = b.execute(
            """SELECT id, ad_tr, kaynak, kaynak_sayfa, yazar, lisans, lisans_url, lisans_kaniti->>'alinma' AS alinma
               FROM fotograflar WHERE durum IN ('onay_bekliyor', 'onaylandi') ORDER BY random() LIMIT %s""",
            (n,),
        ).fetchall()
    w = csv.writer(sys.stdout)
    w.writerow(["id", "nesne", "kaynak", "kaynak_sayfa", "yazar", "kayitli_lisans", "lisans_url", "alinma", "dogru (E/H)", "not"])
    for s in satirlar:
        w.writerow([s["id"], s["ad_tr"], s["kaynak"], s["kaynak_sayfa"], s["yazar"], s["lisans"], s["lisans_url"], s["alinma"], "", ""])


if __name__ == "__main__":
    main()
