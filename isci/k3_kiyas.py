"""K3 aday detektörlerinin M2 karşılaştırması (yalnız ölçüm; üretim hattında kullanılmaz).

Onaylı ve kutulu fotoğraflarla kısa ince ayar çalıştırır; adım süresi, tepe RAM ve MPS belleği ölçülür, tam ince ayar
süresi (ör. 2.000 kutu × 50 tur) bu ölçümden tahmin edilir.

  uv sync --extra k3
  AEA_API=http://localhost:8000 AEA_ISCI_ANAHTARI=... uv run python k3_kiyas.py --adim 40

Ağırlıklar: torchvision SSDLite320 (COCO_V1, weights_only=True ile yüklenir, BSD-3) ·
PekingU/rtdetr_r18vd (Apache-2.0, safetensors, sabit revizyon).
"""

import argparse
import io
import os
import time

import numpy as np
import psutil
import torch
from PIL import Image

from isci import Api
from k2 import K2_MODEL

RTDETR = "PekingU/rtdetr_r18vd"
RTDETR_REV = "ac77a11ff0170a41b771c03264987f8ce2b0d753"  # apache-2.0, model.safetensors


def tepe() -> float:
    return psutil.Process().memory_info().rss / 2**20


def veri(api: Api) -> tuple[list[tuple[Image.Image, int, list[float]]], list[str]]:
    v = api.k2_veri(K2_MODEL)
    siniflar = sorted(a for a, s in v["siniflar"].items() if sum(1 for f in s["fotograflar"] if f["kutu"]) >= 5)
    ornek = []
    for i, a in enumerate(siniflar):
        for f in v["siniflar"][a]["fotograflar"]:
            if f["kutu"]:
                ornek.append((Image.open(io.BytesIO(api.foto(f["id"]))).convert("RGB"), i, f["kutu"]))
    return ornek, siniflar


def olc(ad: str, adim_fn, adim: int, toplu: int) -> dict:
    cihaz = "mps" if torch.backends.mps.is_available() else "cpu"
    for _ in range(3):  # ısınma
        adim_fn()
    if cihaz == "mps":
        torch.mps.synchronize()
    t = time.time()
    kayip = []
    for _ in range(adim):
        kayip.append(adim_fn())
    if cihaz == "mps":
        torch.mps.synchronize()
    sn = (time.time() - t) / adim
    mps = torch.mps.driver_allocated_memory() / 2**20 if cihaz == "mps" else 0
    # Tam ince ayar tahmini: 2.000 kutulu fotoğraf × 50 tur.
    tahmin_sa = 2000 * 50 / toplu * sn / 3600
    return {"model": ad, "cihaz": cihaz, "toplu": toplu, "sn_adim": round(sn, 3), "tepe_ram_mb": round(tepe()),
            "mps_mb": round(mps), "kayip_ilk_son": (round(kayip[0], 3), round(kayip[-1], 3)), "tahmin_2000x50_saat": round(tahmin_sa, 2)}


def ssdlite(ornek, siniflar, adim, toplu, cihaz):
    from torchvision.models.detection import SSDLite320_MobileNet_V3_Large_Weights, ssdlite320_mobilenet_v3_large
    from torchvision.models.detection.ssdlite import SSDLiteClassificationHead
    from torchvision.transforms.functional import to_tensor

    m = ssdlite320_mobilenet_v3_large(weights=SSDLite320_MobileNet_V3_Large_Weights.COCO_V1)
    # Sınıf başlığı yeni sınıflar (+arka plan) için yeniden kurulur; omurga ve kutu başlığı COCO'dan.
    kanallar = [m.head.classification_head.module_list[i][1].in_channels for i in range(6)]
    m.head.classification_head = SSDLiteClassificationHead(kanallar, m.anchor_generator.num_anchors_per_location(), len(siniflar) + 1, torch.nn.BatchNorm2d)
    m.to(cihaz).train()
    opt = torch.optim.AdamW(m.parameters(), lr=1e-4)
    i = 0

    def adim_fn():
        nonlocal i
        res, hed = [], []
        for _ in range(toplu):
            r, s, k = ornek[i % len(ornek)]
            i += 1
            g, h = r.size
            res.append(to_tensor(r.resize((320, 320))).to(cihaz))
            hed.append({"boxes": torch.tensor([[k[0] * 320, k[1] * 320, (k[0] + k[2]) * 320, (k[1] + k[3]) * 320]], device=cihaz),
                        "labels": torch.tensor([s + 1], device=cihaz)})
        k = m(res, hed)
        top = sum(k.values())
        opt.zero_grad()
        top.backward()
        opt.step()
        return float(top)

    return olc("SSDLite320-MobileNetV3", adim_fn, adim, toplu)


def rtdetr(ornek, siniflar, adim, toplu, cihaz):
    from transformers import RTDetrForObjectDetection

    m = RTDetrForObjectDetection.from_pretrained(
        RTDETR, revision=RTDETR_REV, use_safetensors=True, num_labels=len(siniflar), ignore_mismatched_sizes=True
    ).to(cihaz).train()
    opt = torch.optim.AdamW(m.parameters(), lr=1e-4)
    i = 0

    def adim_fn():
        nonlocal i
        res, hed = [], []
        for _ in range(toplu):
            r, s, k = ornek[i % len(ornek)]
            i += 1
            # RT-DETR (HF) 0–1 ölçekli girdi bekler; ImageNet normalleştirmesi yok.
            x = torch.from_numpy(np.asarray(r.resize((640, 640)), dtype="float32") / 255).permute(2, 0, 1)
            res.append(x)
            hed.append({"class_labels": torch.tensor([s], device=cihaz),
                        "boxes": torch.tensor([[k[0] + k[2] / 2, k[1] + k[3] / 2, k[2], k[3]]], device=cihaz)})
        y = m(pixel_values=torch.stack(res).to(cihaz), labels=hed)
        opt.zero_grad()
        y.loss.backward()
        opt.step()
        return float(y.loss)

    return olc("RT-DETR-r18vd", adim_fn, adim, toplu)


def main() -> None:
    p = argparse.ArgumentParser()
    p.add_argument("--adim", type=int, default=40)
    p.add_argument("--toplu", type=int, default=8)
    p.add_argument("--model", choices=["ssdlite", "rtdetr", "hepsi"], default="hepsi")
    a = p.parse_args()
    os.environ.setdefault("PYTORCH_ENABLE_MPS_FALLBACK", "1")
    api = Api(os.environ.get("AEA_API", "http://localhost:8000"), os.environ["AEA_ISCI_ANAHTARI"])
    ornek, siniflar = veri(api)
    print(f"{len(ornek)} kutulu fotoğraf, sınıflar: {siniflar}")
    cihaz = "mps" if torch.backends.mps.is_available() else "cpu"
    if a.model in ("ssdlite", "hepsi"):
        print(ssdlite(ornek, siniflar, a.adim, a.toplu, cihaz))
    if a.model in ("rtdetr", "hepsi"):
        print(rtdetr(ornek, siniflar, a.adim, a.toplu, cihaz))


if __name__ == "__main__":
    main()
