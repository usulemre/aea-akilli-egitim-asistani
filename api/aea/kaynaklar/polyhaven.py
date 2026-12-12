"""Poly Haven bağlayıcısı (CC0). Koşullar: benzersiz User-Agent + arayüzde 'Powered by Poly Haven' (bkz. issue #52)."""

import re
import time
from typing import Any

import httpx

from .. import ayarlar
from ..sozluk import UYGUNSUZ, terimler

API = "https://api.polyhaven.com"
ONIZLEME = "https://cdn.polyhaven.com/asset_img/thumbs/{id}.png?height=256"
SAYFA = "https://polyhaven.com/a/{id}"
_ONBELLEK: dict[str, tuple[float, Any]] = {}
_SURE = 6 * 3600  # model listesi seyrek değişir


def _istemci() -> httpx.Client:
    return httpx.Client(headers={"User-Agent": ayarlar.KULLANICI_AJANI}, timeout=20, follow_redirects=True)


def _modeller() -> dict[str, Any]:
    kayit = _ONBELLEK.get("modeller")
    if kayit and time.time() - kayit[0] < _SURE:
        return kayit[1]
    with _istemci() as c:
        veri = c.get(f"{API}/assets", params={"type": "models"}).raise_for_status().json()
    _ONBELLEK["modeller"] = (time.time(), veri)
    return veri


def ara(sorgu: str, adet: int = 12) -> list[dict[str, Any]]:
    aranan = terimler(sorgu)
    sonuc: list[tuple[int, dict[str, Any]]] = []
    for mid, m in _modeller().items():
        # Kelime bazlı eşleşme: "top" "laptop"u bulmasın; çoğul ekleri (bananas) için kelime başı yeterli.
        kelimeler = set(re.split(r"[^a-z0-9]+", " ".join([mid, m.get("name", ""), *m.get("tags", []), *m.get("categories", [])]).lower()))
        ad_kelimeleri = set(re.split(r"[^a-z0-9]+", f"{mid} {m.get('name', '')}".lower()))
        if kelimeler & UYGUNSUZ:
            continue
        puan = 0
        for t in aranan:
            if any(k == t or (k.startswith(t) and len(k) - len(t) <= 2) for k in kelimeler):
                puan += 3 if any(k == t or k.startswith(t) for k in ad_kelimeleri) else 1
        if puan:
            sonuc.append((puan, {
                "kaynak": "polyhaven",
                "kaynak_id": mid,
                "ad": m.get("name", mid),
                "onizleme": ONIZLEME.format(id=mid),
                "sayfa": SAYFA.format(id=mid),
                "lisans": "CC0-1.0",
                "yazar": ", ".join(m.get("authors", {}).keys()) or None,
                "ucgen": m.get("polycount"),
                "atif": "Powered by Poly Haven",
            }))
    sonuc.sort(key=lambda x: (-x[0], x[1]["ucgen"] or 10**9))
    return [s for _, s in sonuc[:adet]]


def dosyalar(kaynak_id: str, cozunurluk: str = "1k") -> dict[str, Any]:
    """glTF dosyası + bağlı dosyalar (bin, dokular): {'gltf': {url,size,md5}, 'include': {yol: {...}}}"""
    with _istemci() as c:
        d = c.get(f"{API}/files/{kaynak_id}").raise_for_status().json()
    secenekler = d.get("gltf", {})
    for coz in (cozunurluk, "1k", "2k"):
        if coz in secenekler:
            g = secenekler[coz]["gltf"]
            return {"gltf": {k: g[k] for k in ("url", "size", "md5")}, "include": g.get("include", {}), "cozunurluk": coz}
    raise ValueError("Bu modelin glTF dosyası yok")


def bilgi(kaynak_id: str) -> dict[str, Any]:
    with _istemci() as c:
        m = c.get(f"{API}/info/{kaynak_id}").raise_for_status().json()
    return {
        "ad": m.get("name", kaynak_id),
        "yazar": ", ".join(m.get("authors", {}).keys()) or None,
        "lisans": "CC0-1.0",
        "sayfa": SAYFA.format(id=kaynak_id),
        "ucgen": m.get("polycount"),
    }
