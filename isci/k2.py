"""K2 (DINOv2-small q8) gömmesi ve prototip sınıflandırması — tarayıcıdaki web/src/yz/k2.ts ile BİREBİR aynı.

Aynı ONNX dosyası (aynı SHA-256), aynı ön işleme (224 px, ImageNet normalleştirme), aynı vektör (CLS + yama ortalaması,
birim uzunluk), aynı karar kuralı (eşik 0,50, en az fark 0,02). Böylece Mac'te ölçülen doğruluk, çocuğun cihazındakiyle aynıdır.
"""

import hashlib
from dataclasses import dataclass
from pathlib import Path

import httpx
import numpy as np
import onnxruntime as ort
from PIL import Image

K2_MODEL = "dinov2-small-q8@8b1f705"
URL = "https://huggingface.co/onnx-community/dinov2-small/resolve/8b1f705a3a7f6f062f6bdd21986c1583d3ef105d/onnx/model_quantized.onnx"
SHA256 = "c179f8f7f592449c4c1bca4cd124a7538021428c5ffb89afde9503935b197efb"
BOY = 224
ORT = np.array([0.485, 0.456, 0.406], dtype=np.float32)
SS = np.array([0.229, 0.224, 0.225], dtype=np.float32)
ESIK, EN_AZ_FARK = 0.5, 0.02


class K2:
    def __init__(self, klasor: Path) -> None:
        yol = klasor / "dinov2_small_q8.onnx"
        if not yol.exists() or hashlib.sha256(yol.read_bytes()).hexdigest() != SHA256:
            veri = httpx.get(URL, follow_redirects=True, timeout=300).content
            if hashlib.sha256(veri).hexdigest() != SHA256:
                raise RuntimeError("DINOv2 özeti uyuşmuyor")
            yol.write_bytes(veri)
        self.oturum = ort.InferenceSession(str(yol), providers=["CPUExecutionProvider"])

    def gomme(self, resim: Image.Image, kutu: list[float] | None = None, pay: float = 0.1) -> np.ndarray:
        """kutu: [x, y, g, h] (0–1). Tarayıcıdaki gibi kutu çevresinde %10 pay; kutu yoksa ortadaki kare (%70)."""
        g, h = resim.size
        if kutu:
            x0 = max(0.0, (kutu[0] - kutu[2] * pay) * g)
            y0 = max(0.0, (kutu[1] - kutu[3] * pay) * h)
            x1 = min(float(g), x0 + kutu[2] * (1 + 2 * pay) * g)
            y1 = min(float(h), y0 + kutu[3] * (1 + 2 * pay) * h)
        else:
            s = min(g, h) * 0.7
            x0, y0 = (g - s) / 2, (h - s) / 2
            x1, y1 = x0 + s, y0 + s
        parca = resim.convert("RGB").resize((BOY, BOY), Image.Resampling.BILINEAR, box=(x0, y0, x1, y1))
        x = (np.asarray(parca, dtype=np.float32) / 255 - ORT) / SS
        x = x.transpose(2, 0, 1)[None]
        h_ = self.oturum.run(["last_hidden_state"], {"pixel_values": x})[0][0]  # [257, 384]
        v = np.concatenate([h_[0], h_[1:].mean(axis=0)])
        return (v / (np.linalg.norm(v) or 1)).astype(np.float32)


@dataclass
class Sonuc:
    ad: str | None
    benzerlik: float
    gercek: str


def siniflandir(g: np.ndarray, sinif_gommeleri: dict[str, np.ndarray]) -> tuple[str | None, float]:
    """1-NN açık küme: en iyi sınıfın en yakın örneği eşik altındaysa ya da ikinci sınıfa çok yakınsa 'bilinmiyor'."""
    sira = sorted(((float((m @ g).max()), ad) for ad, m in sinif_gommeleri.items() if len(m)), reverse=True)
    if not sira:
        return None, 0.0
    bir = sira[0]
    fark = bir[0] - (sira[1][0] if len(sira) > 1 else 0.0)
    return (bir[1] if bir[0] >= ESIK and (len(sira) < 2 or fark >= EN_AZ_FARK) else None), bir[0]
