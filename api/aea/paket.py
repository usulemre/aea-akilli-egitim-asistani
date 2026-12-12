"""Elle indirilmiş CC0 paketi (Kenney, Quaternius) yerel indekse kaydeder; modeller sonra panel aramasında çıkar.

    uv run python -m aea.paket kaydet --zip kenney_food-kit.zip --kaynak kenney --kimlik food-kit \\
        --ad "Food Kit" --sayfa https://kenney.nl/assets/food-kit
    uv run python -m aea.paket liste

Lisans paketin içindeki License.txt'den okunur; CC0 değilse ya da pakette GLB yoksa kaydedilmez.
"""

import argparse
import json
from pathlib import Path

from .kaynaklar import paketler


def main() -> None:
    a = argparse.ArgumentParser(prog="aea.paket")
    alt = a.add_subparsers(dest="komut", required=True)
    k = alt.add_parser("kaydet")
    for ad in ("--zip", "--kaynak", "--kimlik", "--ad", "--sayfa"):
        k.add_argument(ad, required=True)
    alt.add_parser("liste")
    g = a.parse_args()
    if g.komut == "kaydet":
        try:
            sonuc = paketler.kaydet(Path(g.zip), kaynak=g.kaynak, kimlik=g.kimlik, ad=g.ad, sayfa=g.sayfa)
        except paketler.PaketHatasi as h:
            raise SystemExit(f"Kaydedilmedi: {h}") from h
        print(json.dumps(sonuc, ensure_ascii=False))
    else:
        for kimlik, p in paketler._indeks_al().items():
            print(f"{kimlik}: {p['bilgi']['ad']} ({p['bilgi']['kaynak']}, {p['bilgi']['lisans']}) – {len(p['modeller'])} model")


if __name__ == "__main__":
    main()
