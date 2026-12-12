"""Türkçe arama terimlerini kaynakların (İngilizce) etiketlerine çevirmek için küçük sözlük.
Öğretmenin yazdığı kelime burada yoksa olduğu gibi aranır. Yönetici panelinden genişletilecek."""

import unicodedata

TR_EN: dict[str, list[str]] = {
    "elma": ["apple"], "muz": ["banana", "bananas"], "armut": ["pear"], "portakal": ["orange"],
    "çilek": ["strawberry"], "üzüm": ["grape"], "karpuz": ["watermelon"], "limon": ["lemon"],
    "domates": ["tomato"], "havuç": ["carrot"], "ekmek": ["bread"], "peynir": ["cheese"],
    "top": ["ball", "football", "basketball"], "futbol topu": ["football", "soccer"],
    "kalem": ["pencil", "pen"], "silgi": ["eraser"], "kitap": ["book"], "defter": ["notebook"],
    "makas": ["scissors"], "çanta": ["bag", "backpack"], "saat": ["clock", "watch"],
    "bardak": ["cup", "glass", "mug"], "fincan": ["teacup", "coffee cup"], "tabak": ["plate"], "kaşık": ["spoon"], "çatal": ["fork"],
    "sandalye": ["chair"], "masa": ["table", "desk"], "dolap": ["cabinet", "wardrobe"], "lamba": ["lamp"],
    "sepet": ["basket"], "kutu": ["box", "crate"], "raf": ["shelf", "bookcase"], "kitaplık": ["bookcase"], "şişe": ["bottle"], "kova": ["bucket"],
    "araba": ["car"], "otobüs": ["bus"], "bisiklet": ["bicycle", "bike"], "uçak": ["airplane", "plane"],
    "kedi": ["cat"], "köpek": ["dog"], "kuş": ["bird"], "balık": ["fish"], "at": ["horse"],
    "inek": ["cow"], "tavuk": ["chicken"], "koyun": ["sheep"], "tavşan": ["rabbit"], "ayı": ["bear"],
    "ağaç": ["tree"], "çiçek": ["flower"], "taş": ["rock", "stone"], "yaprak": ["leaf"],
    "ayakkabı": ["shoe", "boot"], "şapka": ["hat"], "oyuncak": ["toy"], "küp": ["cube"],
    "bebek": ["doll"], "davul": ["drum"], "gitar": ["guitar"], "telefon": ["phone"],
}


def _sade(s: str) -> str:
    return unicodedata.normalize("NFC", s.strip().lower().replace("I", "ı").replace("İ", "i"))


def terimler(sorgu: str) -> list[str]:
    s = _sade(sorgu)
    return list(dict.fromkeys([s, *TR_EN.get(s, [])]))


# Çocuklara uygun olmayan içerik: bu kelimeleri adında/etiketinde taşıyan dış kaynak sonuçları gösterilmez.
# Son karar yine yöneticinin onayıdır; bu liste ilk elemedir.
UYGUNSUZ = {
    "cigarette", "cigarettes", "cigar", "tobacco", "smoking", "ashtray", "vape",
    "beer", "wine", "whiskey", "vodka", "alcohol", "liquor", "cocktail",
    "gun", "pistol", "rifle", "revolver", "weapon", "ammo", "ammunition", "bullet", "grenade", "sword", "knife", "dagger", "axe",
    "syringe", "drug", "drugs", "pill", "pills", "skull", "skeleton", "blood", "corpse", "coffin", "grave", "tombstone",
}
