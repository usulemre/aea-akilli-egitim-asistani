"""K2 aday modeli: onaylı fotoğraflar + öğretmen örnekleri → sızıntısız eğitim/test ayrımı → metrikler → prototip dosyası.

Ayrım kuralı: aynı gruptaki örnekler (aynı yazar/çekim serisi ya da aynı öğretmenin aynı günkü çekimi) hep aynı
tarafta kalır; böylece test, modelin hiç görmediği çekimlerden oluşur. Test oranı örnek bazında ≈%30'dur.
Öğretmenin gerçek sınıf fotoğrafı (birden çok grup varsa) testte mutlaka bulunur.
Yayınlanan dosya tüm örnekleri (eğitim + test) içerir; metrikler yalnız eğitim kısmıyla ölçülür (temkinli tahmin).
"""

import base64
import io
import logging
import random
import struct
import time
from collections import Counter, defaultdict
from typing import Any

import numpy as np
from PIL import Image

from k2 import ESIK, EN_AZ_FARK, K2_MODEL, K2

log = logging.getLogger("aea.k2_aday")
TEST_ORANI = 0.3
TOHUM = 20261212
SINIF_BASINA_EN_COK = 40
YESIL, SARI = 0.8, 0.6  # sınıf bazlı duyarlılık ve kesinlik eşikleri
K3_EN_AZ_KUTU = 150


def ayir(ogeler: list[dict], tohum: int = TOHUM) -> tuple[list[dict], list[dict]]:
    """Grupları karıştırıp teste, örnek sayısı ≈%30'a ulaşana dek ekler. Eğitimde en az bir grup kalır."""
    gruplar: dict[str, list[dict]] = defaultdict(list)
    for o in ogeler:
        gruplar[o["grup"]].append(o)
    if len(gruplar) < 2:
        return ogeler, []
    adlar = sorted(gruplar)
    rnd = random.Random(f"{tohum}:{ogeler[0]['sinif']}")
    rnd.shuffle(adlar)
    # Öğretmen grubu varsa ve en az iki öğretmen grubu bulunuyorsa biri teste önce girer.
    ogretmen = [g for g in adlar if g.startswith("ogretmen:")]
    if len(ogretmen) >= 2:
        adlar.remove(ogretmen[0])
        adlar.insert(0, ogretmen[0])
    hedef = max(1, round(len(ogeler) * TEST_ORANI))
    test: list[dict] = []
    for g in adlar[:-1]:  # sonuncu daima eğitimde
        if len(test) >= hedef:
            break
        test += gruplar[g]
    test_gruplari = {o["grup"] for o in test}
    return [o for o in ogeler if o["grup"] not in test_gruplari], test


def siniflandir(g: np.ndarray, egitim: dict[str, np.ndarray]) -> tuple[str | None, float]:
    sira = sorted(((float((m @ g).max()), ad) for ad, m in egitim.items()), reverse=True)
    bir = sira[0]
    fark = bir[0] - (sira[1][0] if len(sira) > 1 else 0.0)
    return (bir[1] if bir[0] >= ESIK and (len(sira) < 2 or fark >= EN_AZ_FARK) else None), bir[0]


def degerlendir(egitim: dict[str, list[dict]], test: dict[str, list[dict]]) -> dict[str, Any]:
    """Açık küme 1-NN (tarayıcıyla aynı kural). 'bilinmiyor' yanıtı yanlış sayılır (çocuğa 'doğru' denmez ama bekletir)."""
    matris = {ad: Counter() for ad in egitim}
    hatalar = []
    tahmin_sayisi: Counter = Counter()
    m = {ad: np.stack([o["g"] for o in os_]) for ad, os_ in egitim.items()}
    for gercek, os_ in test.items():
        for o in os_:
            t, b = siniflandir(o["g"], m)
            matris[gercek][t or "bilinmiyor"] += 1
            tahmin_sayisi[t] += 1
            if t != gercek:
                hatalar.append({"kaynak": o["kaynak"], "id": o["id"], "gercek": gercek, "tahmin": t, "benzerlik": round(b, 3)})
    siniflar = {}
    for ad in egitim:
        n = sum(matris[ad].values())
        dogru = matris[ad][ad]
        tahmin = tahmin_sayisi[ad]
        duy = dogru / n if n else None
        kes = dogru / tahmin if tahmin else (1.0 if n else None)
        if not n:
            durum = "sari"  # ölçülemedi: test için ayrı çekim yok
        elif n >= 5 and duy >= YESIL and kes >= YESIL:
            durum = "yesil"
        elif duy >= SARI and kes >= SARI:
            durum = "sari"
        else:
            durum = "kirmizi"
        siniflar[ad] = {
            "egitim": len(egitim[ad]), "test": n, "dogru": dogru,
            "duyarlilik": duy and round(duy, 3), "kesinlik": kes and round(kes, 3), "durum": durum,
            "ogretmen_testte": any(o["grup"].startswith("ogretmen:") for o in test.get(ad, [])),
        }
    toplam = sum(sum(c.values()) for c in matris.values())
    dogru = sum(matris[a][a] for a in matris)
    return {
        "siniflar": siniflar,
        "karisiklik": {a: dict(c) for a, c in matris.items()},
        "hatalar": sorted(hatalar, key=lambda h: -h["benzerlik"])[:12],
        "genel": {"dogruluk": round(dogru / toplam, 3) if toplam else None, "test": toplam,
                  "bilinmiyor": sum(c["bilinmiyor"] for c in matris.values())},
    }


def secilmis(ogeler: list[dict], en_cok: int = SINIF_BASINA_EN_COK) -> list[dict]:
    """Çok örnek varsa en çeşitli olanları seç (uzak nokta örneklemesi): dosya küçük, kapsam geniş kalır."""
    if len(ogeler) <= en_cok:
        return ogeler
    g = np.stack([o["g"] for o in ogeler])
    secim = [0]
    uzak = 1 - g @ g[0]
    while len(secim) < en_cok:
        i = int(uzak.argmax())
        secim.append(i)
        uzak = np.minimum(uzak, 1 - g @ g[i])
    return [ogeler[i] for i in secim]


def f16(gommeler: list[np.ndarray]) -> str:
    v = np.stack(gommeler).astype("<f2").ravel()
    return base64.b64encode(struct.pack(f"<{len(v)}e", *v.tolist())).decode()


def calistir(api, k2: K2) -> dict[str, Any]:
    t0 = time.time()
    veri = api.k2_veri(K2_MODEL)
    en_az = veri["en_az"]
    ogeler: dict[str, list[dict]] = defaultdict(list)
    kutulu = 0
    for ad, s in veri["siniflar"].items():
        for f in s["fotograflar"]:
            r = Image.open(io.BytesIO(api.foto(f["id"])))
            ogeler[ad].append({"sinif": ad, "kaynak": "foto", "id": f["id"], "grup": f["grup"], "g": k2.gomme(r, f["kutu"])})
            kutulu += bool(f["kutu"])
        for o in s["ornekler"]:
            g = np.asarray(o["gomme"], dtype=np.float32)
            ogeler[ad].append({"sinif": ad, "kaynak": "ornek", "id": o["id"], "grup": o["grup"], "g": g / (np.linalg.norm(g) or 1)})
    yetersiz = {ad: len(os_) for ad, os_ in ogeler.items() if len(os_) < en_az}
    siniflar = {ad: os_ for ad, os_ in ogeler.items() if len(os_) >= en_az}
    if not siniflar:
        raise ValueError(f"Hiçbir nesnede en az {en_az} örnek yok")
    egitim, test = {}, {}
    for ad, os_ in siniflar.items():
        egitim[ad], test[ad] = ayir(os_)
    metrik = degerlendir(egitim, test)
    metrik["yetersiz"] = yetersiz
    metrik["ayrim"] = {"test_orani": TEST_ORANI, "tohum": TOHUM, "kural": "grup (yazar/çekim serisi, öğretmen+gün) bölünmez"}
    durumlar = Counter(s["durum"] for s in metrik["siniflar"].values())
    metrik["genel"]["durum"] = "kirmizi" if durumlar["kirmizi"] else ("sari" if durumlar["sari"] else "yesil")
    # K3 (ince ayarlı detektör) ancak K2 yetersizse ve yeterli kutulu örnek varsa önerilir.
    metrik["k3_onerisi"] = bool(durumlar["kirmizi"]) and kutulu >= K3_EN_AZ_KUTU
    metrik["olcum"] = {"sure_sn": round(time.time() - t0, 1), "ornek": sum(map(len, siniflar.values())), "kutulu_foto": kutulu}
    prototipler = {"siniflar": [
        {"ad": ad, "n": len(s := secilmis(os_)), "f16": f16([o["g"] for o in s])} for ad, os_ in sorted(siniflar.items())
    ], "esik": ESIK, "en_az_fark": EN_AZ_FARK}
    return {"model": K2_MODEL, "prototipler": prototipler, "metrikler": metrik}
