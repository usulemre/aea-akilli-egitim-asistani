"""Etkinlik JSON şeması v0'ın sunucu karşılığı (web/src/etkinlik/sema.ts ile aynı kurallar)."""

from typing import Literal

from pydantic import BaseModel, Field, model_validator

Renk = Literal["kirmizi", "mavi", "sari", "yesil", "mor", "turuncu"]
NesneTuru = Literal["elma", "muz", "top", "kalem", "kup", "ucgen", "kare", "daire"]
KapTuru = Literal["sepet", "kutu"]
Kimlik = Field(pattern=r"^[a-z0-9][a-z0-9-]{0,59}$")


class Nesne(BaseModel, extra="forbid"):
    id: str = Kimlik
    tur: NesneTuru
    renk: Renk
    konum: tuple[float, float]


class Kap(BaseModel, extra="forbid"):
    id: str = Kimlik
    tur: KapTuru
    renk: Renk | None = None
    konum: tuple[float, float]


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
    sablon: Literal["bul", "tasi", "siniflandir", "goster"]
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
        h = self.hedef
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
        if h.kural is not None:
            uyan = [n for n in self.nesneler if (h.kural.tur in (None, n.tur)) and (h.kural.renk in (None, n.renk))]
            if not uyan:
                raise ValueError("Kurala uyan hiç nesne yok")
        return self
