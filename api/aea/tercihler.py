"""Öğrenci tercih profili (KVKK md. 6: tanı/engel değil, yalnız nasıl oynadığı).

Öğretmen panelinden ayarlanır; öğrenci girişinde cihaza iner ve çevrimdışı da uygulanır.
"""

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field


class ElTercihi(BaseModel):
    model_config = ConfigDict(extra="forbid")
    taraf: Literal["herhangi", "sag", "sol"] = "herhangi"
    bekleyerek: bool = False  # çimdik yapamayan çocuk: imleci tutarak seçer


class Tercihler(BaseModel):
    model_config = ConfigDict(extra="forbid")
    # standart: fare/dokunma/klavye serbest · tarama: tek tuşla otomatik tarama · el: kamerayla el
    girdi: Literal["standart", "tarama", "el"] = "standart"
    tarama_ms: int = Field(2000, ge=800, le=6000)
    # destekli: mıknatıs açık, ipucu erken · standart: etkinliğin ayarı · bagimsiz: mıknatıs kapalı, ipucu geç
    zorluk: Literal["destekli", "standart", "bagimsiz"] = "standart"
    ses_hizi: float = Field(0.95, ge=0.6, le=1.3)
    el: ElTercihi = Field(default_factory=ElTercihi)
    # Yönergeyi söyleyen rehber karakter; bazı çocukları dağıtabilir/ürkütebilir: öğretmen kapatabilir.
    rehber: bool = True


def tercihleri_coz(ham: dict | None) -> dict:
    """Veritabanındaki (eski/eksik olabilir) tercihleri geçerli tam profile çevirir."""
    try:
        return Tercihler.model_validate(ham or {}).model_dump()
    except ValueError:
        return Tercihler().model_dump()
