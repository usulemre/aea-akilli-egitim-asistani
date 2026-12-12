"""'Zaten biliniyor mu?' karar ağacı (K0 → K2 → yeni) ve öğretmenin yazdığı ifadeyi nesne + renk diye ayırma.

"mor kalem" = kalem (K0 ya da K2) + mor (K1 renk analizi). Renk varyantları için eğitim yapılmaz.
Bilinen nesnede eğitim tetiklenmez: K0'da (COCO) varsa ya da yayındaki K2 sürümünde sınıf iyi (🟢) ölçülmüşse.
"""

from typing import Any

from .sozluk import _sade, terimler

# web/src/yz/coco.ts → COCO_TR ile AYNI tutulmalı (test_model.py karşılaştırır).
COCO_TR = {
    "apple": "elma", "banana": "muz", "orange": "portakal", "broccoli": "brokoli", "carrot": "havuç",
    "sports ball": "top", "book": "kitap", "cup": "bardak", "bottle": "şişe", "spoon": "kaşık", "fork": "çatal", "bowl": "kase",
    "scissors": "makas", "clock": "saat", "vase": "vazo", "teddy bear": "oyuncak ayı", "chair": "sandalye", "backpack": "sırt çantası",
    "umbrella": "şemsiye", "cell phone": "telefon", "keyboard": "klavye", "mouse": "fare", "laptop": "dizüstü bilgisayar",
    "cat": "kedi", "dog": "köpek", "bird": "kuş", "horse": "at", "sheep": "koyun", "cow": "inek", "elephant": "fil", "bear": "ayı",
    "zebra": "zebra", "giraffe": "zürafa", "car": "araba", "bicycle": "bisiklet", "bus": "otobüs", "airplane": "uçak",
    "toothbrush": "diş fırçası", "sandwich": "sandviç", "pizza": "pizza", "cake": "pasta", "donut": "çörek",
}
K0_ADLARI = set(COCO_TR.values())
# K1'in kameradan ayırt edebildiği düz renkli şekiller (web/src/yz/sekil.ts).
SEKIL_ADLARI = {"üçgen": "ucgen", "kare": "kare", "daire": "daire", "yuvarlak": "daire"}

# K1'in ayırt edebildiği renkler (web/src/etkinlik/sema.ts RENKLER).
RENKLER = {"kırmızı": "kirmizi", "mavi": "mavi", "sarı": "sari", "yeşil": "yesil", "mor": "mor", "turuncu": "turuncu"}
TANINMAYAN_RENKLER = {"pembe", "lacivert", "kahverengi", "siyah", "beyaz", "gri", "bordo", "eflatun", "lila", "bej", "altın", "gümüş"}


def ayristir(metin: str) -> dict[str, Any]:
    kelimeler = _sade(metin).split()
    renk = uyari = None
    for i in (0, -1):
        if len(kelimeler) > 1 and kelimeler[i] in RENKLER:
            renk = RENKLER[kelimeler.pop(i)]
            break
        if len(kelimeler) > 1 and kelimeler[i] in TANINMAYAN_RENKLER:
            uyari = f"“{kelimeler[i]}” rengi henüz ayırt edilemiyor (tanınan renkler: {', '.join(RENKLER)}); yalnız nesne öğretilecek."
            kelimeler.pop(i)
            break
    return {"nesne": " ".join(kelimeler), "renk": renk, "uyari": uyari}


def sinif_iyi_mi(metrik: dict[str, Any] | None) -> bool:
    return bool(metrik) and metrik.get("durum") == "yesil"


def bilinen_mi(metin: str, yayindaki: dict[str, Any] | None) -> dict[str, Any]:
    """yayindaki: yayındaki K2 sürümünün {'siniflar': [...], 'metrikler': {...}} bilgisi (yoksa None)."""
    a = ayristir(metin)
    nesne = a["nesne"]
    sonuc: dict[str, Any] = {**a, "durum": "yeni", "yontem": None, "benzerler": []}
    if not nesne:
        return {**sonuc, "durum": "gecersiz", "aciklama": "Nesne adı bulunamadı."}
    if nesne in SEKIL_ADLARI:
        return {**sonuc, "durum": "biliniyor", "yontem": "k1", "aciklama": "Şekil analiziyle (K1) tanınıyor; eğitim gerekmez."}
    if nesne in K0_ADLARI:
        return {**sonuc, "durum": "biliniyor", "yontem": "k0", "aciklama": "Hazır modelde (K0) zaten tanınıyor; eğitim gerekmez."}
    k2_siniflar = (yayindaki or {}).get("siniflar") or []
    k2_metrik = ((yayindaki or {}).get("metrikler") or {}).get("siniflar", {})
    if nesne in k2_siniflar:
        if sinif_iyi_mi(k2_metrik.get(nesne)):
            return {**sonuc, "durum": "biliniyor", "yontem": "k2", "aciklama": "Yayındaki modelde iyi tanınıyor (🟢); eğitim gerekmez."}
        sonuc["aciklama"] = "Yayındaki modelde var ama zayıf; daha çok fotoğrafla güçlendirilecek."
    # Eş anlam/çeviri örtüşmesi: İngilizce karşılıklarının baş adı (son kelime) ortak olan bilinen nesneler
    # (ör. fincan → "coffee cup" ~ bardak → "cup"). Yalnız bilgi: öğretmen yine de yeni nesneyi öğretebilir.
    def bas_adlar(ad: str) -> set[str]:
        return {t.split()[-1] for t in terimler(ad) if t != ad}

    benim = bas_adlar(nesne)
    if benim:
        sonuc["benzerler"] = [k for k in sorted(K0_ADLARI | set(k2_siniflar)) if k != nesne and benim & bas_adlar(k)]
    sonuc.setdefault("aciklama", "Yeni nesne: fotoğraflar toplanacak, öğretmen onayından sonra model hazırlanacak.")
    return sonuc


# --- Türkçe belirtme hâli (etkinlik başlığı için: "Mor kalemi göster") -----------------------------

_INCE = set("eiöü")
_KALIN = set("aıou")
_YUMUSAMA = {"p": "b", "ç": "c", "t": "d", "k": "ğ"}
# Tek heceli kelimelerde yumuşama yok (top → topu); bazı alıntı kelimelerde de yok (saat → saati).
_YUMUSAMA_ISTISNA = {"saat", "hukuk", "devlet", "millet", "ahlak", "sepet", "hayat"}


# Ünlü uyumuna uymayan alıntı kelimeler.
_OZEL = {"saat": "saati", "kalp": "kalbi", "harf": "harfi", "rol": "rolü", "gol": "golü", "alkol": "alkolü"}


def belirtme(kelime: str) -> str:
    if kelime in _OZEL:
        return _OZEL[kelime]
    unluler = [h for h in kelime if h in _INCE | _KALIN]
    if not unluler:
        return kelime
    son = unluler[-1]
    ek = {"a": "ı", "ı": "ı", "o": "u", "u": "u", "e": "i", "i": "i", "ö": "ü", "ü": "ü"}[son]
    if kelime[-1] in _INCE | _KALIN:
        return kelime + "y" + ek
    if len(unluler) > 1 and kelime[-1] in _YUMUSAMA and kelime not in _YUMUSAMA_ISTISNA:
        kelime = kelime[:-1] + _YUMUSAMA[kelime[-1]]
    return kelime + ek


def ifade_belirtme(nesne: str) -> str:
    k = nesne.split()
    return " ".join([*k[:-1], belirtme(k[-1])]) if k else nesne
