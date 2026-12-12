"""Etkinlik JSON şeması v0'ın sunucu karşılığı (web/src/etkinlik/sema.ts ile aynı kurallar)."""

from typing import Literal

from pydantic import BaseModel, Field, model_validator

Renk = Literal["kirmizi", "mavi", "sari", "yesil", "mor", "turuncu"]
NesneTuru = Literal["elma", "muz", "top", "kalem", "kup", "ucgen", "kare", "daire"]
KapTuru = Literal["sepet", "kutu", "raf", "delik", "taban", "eslesme"]
DelikSekli = Literal["ucgen", "kare", "daire"]
OZEL_KAPLAR = {"delik": "delik", "taban": "ust_uste", "eslesme": "eslestir"}  # kap türü → yalnız kullanılabildiği şablon
Kimlik = Field(pattern=r"^[a-z0-9][a-z0-9-]{0,59}$")


class Nesne(BaseModel, extra="forbid"):
    id: str = Kimlik
    tur: NesneTuru
    renk: Renk
    konum: tuple[float, float]


class Ornek(BaseModel, extra="forbid"):
    tur: NesneTuru
    renk: Renk


class Kap(BaseModel, extra="forbid"):
    id: str = Kimlik
    tur: KapTuru
    renk: Renk | None = None
    konum: tuple[float, float]
    sekil: DelikSekli | None = None
    ornek: Ornek | None = None

    @model_validator(mode="after")
    def _sekil(self) -> "Kap":
        if (self.tur == "delik") != (self.sekil is not None):
            raise ValueError(f"{self.id}: sekil yalnız delikte ve delikte zorunlu")
        if (self.tur == "eslesme") != (self.ornek is not None):
            raise ValueError(f"{self.id}: ornek yalnız eşleşme tabağında ve orada zorunlu")
        return self


class Kural(BaseModel, extra="forbid"):
    tur: NesneTuru | None = None
    renk: Renk | None = None


class Goster(BaseModel, extra="forbid"):
    nesne: str = Field(min_length=1, max_length=60)
    renk: Renk | None = None


class Hedef(BaseModel, extra="forbid"):
    nesne: str | None = None
    kural: Kural | None = None
    kap: str | None = None
    goster: Goster | None = None


class GeriBildirim(BaseModel, extra="forbid"):
    dogru: str = Field(min_length=1, max_length=200)
    yanlis: str = Field(min_length=1, max_length=200)
    ara_dogru: str | None = Field(default=None, max_length=200)


class Zorluk(BaseModel, extra="forbid"):
    miknatis: bool
    ipucu_sn: float = Field(ge=5, le=120)


class Etkinlik(BaseModel, extra="forbid"):
    surum: Literal[0]
    id: str = Kimlik
    baslik: str = Field(min_length=1, max_length=80)
    simge: str = Field(min_length=1, max_length=8)
    sablon: Literal["bul", "tasi", "siniflandir", "goster", "delik", "ust_uste", "eslestir"]
    yonerge: str = Field(min_length=1, max_length=200)
    nesneler: list[Nesne] = Field(max_length=12)
    kaplar: list[Kap] = Field(max_length=4)
    hedef: Hedef
    geri_bildirim: GeriBildirim
    zorluk: Zorluk

    @model_validator(mode="after")
    def _tutarlilik(self) -> "Etkinlik":
        idler = [n.id for n in self.nesneler] + [k.id for k in self.kaplar]
        if len(idler) != len(set(idler)):
            raise ValueError("Nesne ve kap kimlikleri benzersiz olmalı")
        for n in self.nesneler:
            if not (-3.6 <= n.konum[0] <= 3.6 and -2.1 <= n.konum[1] <= 2.1):
                raise ValueError(f"{n.id} masanın dışında")
        for k in self.kaplar:
            if not (-3.6 <= k.konum[0] <= 3.6 and -2.1 <= k.konum[1] <= 2.1):
                raise ValueError(f"{k.id} masanın dışında")
            if k.tur in OZEL_KAPLAR and OZEL_KAPLAR[k.tur] != self.sablon:
                raise ValueError(f"{k.tur} kabı yalnız {OZEL_KAPLAR[k.tur]} şablonunda kullanılır")
        h = self.hedef
        if self.sablon == "delik":
            if h.nesne or h.kural or h.kap or h.goster:
                raise ValueError("Delikten geçir şablonunda hedef boş olmalı")
            sekiller = {k.sekil for k in self.kaplar}
            if not self.nesneler or any(n.tur not in sekiller for n in self.nesneler):
                raise ValueError("Delikten geçir: her nesnenin biçimine uyan bir delik olmalı")
            return self
        if self.sablon == "eslestir":
            if h.nesne or h.kural or h.kap or h.goster:
                raise ValueError("Eşleştir şablonunda hedef boş olmalı")
            ornekler = {(k.ornek.tur, k.ornek.renk) for k in self.kaplar if k.ornek}
            if not self.nesneler or any((n.tur, n.renk) not in ornekler for n in self.nesneler):
                raise ValueError("Eşleştir: her nesnenin aynısının tabağı olmalı")
            return self
        if self.sablon == "goster":
            if h.goster is None or h.nesne or h.kural or h.kap:
                raise ValueError("Göster şablonunda yalnız hedef.goster olmalı")
            return self
        if not self.nesneler:
            raise ValueError("En az bir nesne gerekli")
        if (h.nesne is None) == (h.kural is None):
            raise ValueError("Hedef ya bir nesne ya da bir kural olmalı")
        if h.nesne is not None and h.nesne not in {n.id for n in self.nesneler}:
            raise ValueError(f"Hedef nesne yok: {h.nesne}")
        if h.kural is not None and h.kural.tur is None and h.kural.renk is None:
            raise ValueError("Kural boş olamaz")
        if self.sablon == "bul":
            if h.kap is not None:
                raise ValueError("Bul şablonunda kap olmaz")
        else:
            if h.kap is None or h.kap not in {k.id for k in self.kaplar}:
                raise ValueError("Taşı/sınıflandır şablonunda geçerli bir hedef kap gerekli")
        uyan = [n for n in self.nesneler if n.id == h.nesne or (h.kural is not None and h.kural.tur in (None, n.tur) and h.kural.renk in (None, n.renk))]
        if not uyan:
            raise ValueError("Kurala uyan hiç nesne yok")
        if self.sablon == "ust_uste":
            if next(k for k in self.kaplar if k.id == h.kap).tur != "taban":
                raise ValueError("Üst üste koy şablonunda hedef kap bir taban olmalı")
            if any(n.tur != "kup" for n in uyan):
                raise ValueError("Üst üste yalnız küpler konabilir")
        return self
