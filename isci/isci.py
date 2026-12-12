"""AEA Mac M2 işçisi: 'foto_analiz' işlerini API'den çeker, fotoğrafları cihazda analiz eder, yalnız sayıları geri yollar.

Her fotoğraf için: pHash (kopya), Laplace varyansı (bulanıklık), YuNet (yüz), CLIP (alaka), OWLv2 (kutu).
Karar (ret/onay kuyruğu) sunucuda verilir; burada yalnız ölçülür. Mac kapalıysa işler kuyrukta bekler.

Çalıştırma:
  AEA_API=http://localhost:8000 AEA_ISCI_ANAHTARI=... uv run python isci.py           # sürekli
  uv run python isci.py --kiyas klasor/                                                # hız/bellek ölçümü
"""

import argparse
import hashlib
import io
import logging
import os
import platform
import resource
import sys
import time
from pathlib import Path

import cv2
import httpx
import imagehash
import numpy as np
import psutil
import torch
from huggingface_hub import snapshot_download
from PIL import Image
from transformers import CLIPModel, CLIPProcessor, Owlv2ForObjectDetection, Owlv2Processor

log = logging.getLogger("aea.isci")
KOK = Path(__file__).resolve().parent
MODELLER = KOK / ".modeller"

# Sürüm ve özetler sabit: aynı ağırlık her seferinde, değişirse çalışmaz. Yalnız safetensors (kod çalıştırmayan biçim).
CLIP = ("laion/CLIP-ViT-B-32-laion2B-s34B-b79K", "1a25a446712ba5ee05982a381eed697ef9b435cf")  # MIT
OWL = ("google/owlv2-base-patch16-ensemble", "cfd3195ba4ea9592eec887ded089f4c08eff231d")  # Apache-2.0
YUNET = (
    "https://media.githubusercontent.com/media/opencv/opencv_zoo/main/models/face_detection_yunet/face_detection_yunet_2023mar.onnx",
    "8f2383e4dd3cfbb4553ea8718107fc0423210dc964f9f4280604804ed2552fa4",
)  # MIT
DESENLER = ["*.json", "*.txt", "model.safetensors"]

# Alaka için zıt sınıflar: "bu gerçekten X'in fotoğrafı mı, yoksa şunlardan biri mi?"
ZITLAR = [
    "a photo of a person", "a photo of a crowd of people", "a photo of a landscape", "a photo of a building",
    "a photo of a street", "a photo of a room interior", "a drawing or illustration", "a diagram or chart",
    "a screenshot of text", "a photo of a tree", "a photo of an animal", "a photo of a vehicle",
    "a photo of a plate of food", "a photo of a shop shelf", "a photo of a logo",
]


def _vektor(c) -> torch.Tensor:
    """transformers 5: get_*_features çıktı nesnesi döndürür (yansıtılmış vektör pooler_output'ta)."""
    return c if isinstance(c, torch.Tensor) else c.pooler_output


def cihaz() -> str:
    return "mps" if torch.backends.mps.is_available() else "cpu"


def tepe_ram_mb() -> float:
    r = resource.getrusage(resource.RUSAGE_SELF).ru_maxrss
    return r / (1024 * 1024) if sys.platform == "darwin" else r / 1024  # macOS bayt, Linux KB verir


# Kopya tespiti: tam görüntü + %90 ve %80 merkez kırpımlarının pHash'leri. Kırpılmış kopya, aslının iç kırpımıyla eşleşir.
# Ölçüm (210 foto × 7 değişiklik): eşik 12'de %98 yakalama, 21.945 farklı çiftte 2 yanlış eşleşme.
KIRPIM_ORANLARI = (1.0, 0.9, 0.8)


def phashler(resim: Image.Image) -> list[str]:
    g, y = resim.size
    sonuc = []
    for o in KIRPIM_ORANLARI:
        p = (1 - o) / 2
        sonuc.append(str(imagehash.phash(resim.crop((int(g * p), int(y * p), int(g * (1 - p)), int(y * (1 - p)))))))
    return sonuc


class Analizci:
    def __init__(self) -> None:
        MODELLER.mkdir(exist_ok=True)
        self.cihaz = cihaz()
        t = time.time()
        clip_yol = snapshot_download(CLIP[0], revision=CLIP[1], allow_patterns=DESENLER, cache_dir=MODELLER)
        owl_yol = snapshot_download(OWL[0], revision=OWL[1], allow_patterns=DESENLER, cache_dir=MODELLER)
        self.clip = CLIPModel.from_pretrained(clip_yol, use_safetensors=True).to(self.cihaz).eval()
        self.clip_isle = CLIPProcessor.from_pretrained(clip_yol)
        self.owl = Owlv2ForObjectDetection.from_pretrained(owl_yol, use_safetensors=True).to(self.cihaz).eval()
        self.owl_isle = Owlv2Processor.from_pretrained(owl_yol)
        self.yuz = cv2.FaceDetectorYN.create(str(self._yunet()), "", (320, 320), score_threshold=0.6)
        self._metin_onbellek: dict[tuple[str, ...], torch.Tensor] = {}
        log.info("modeller hazır (%s, %.1f sn, tepe RAM %.0f MB)", self.cihaz, time.time() - t, tepe_ram_mb())

    def _yunet(self) -> Path:
        yol = MODELLER / "face_detection_yunet_2023mar.onnx"
        if not yol.exists():
            veri = httpx.get(YUNET[0], follow_redirects=True, timeout=60).content
            if hashlib.sha256(veri).hexdigest() != YUNET[1]:
                raise RuntimeError("YuNet özeti uyuşmuyor")
            yol.write_bytes(veri)
        return yol

    @torch.inference_mode()
    def _metinler(self, istemler: tuple[str, ...]) -> torch.Tensor:
        if istemler not in self._metin_onbellek:
            g = self.clip_isle(text=list(istemler), return_tensors="pt", padding=True).to(self.cihaz)
            e = _vektor(self.clip.get_text_features(**g))
            self._metin_onbellek[istemler] = e / e.norm(dim=-1, keepdim=True)
        return self._metin_onbellek[istemler]

    @torch.inference_mode()
    def alaka(self, resim: Image.Image, terimler: list[str]) -> float:
        olumlu = tuple(f"a photo of a {t}" for t in terimler)
        # Hedefin kendisini içeren zıt sınıflar çıkarılır (ör. hedef 'cat' ise 'animal' cezası verilmez değil; yalnız birebir).
        zit = tuple(z for z in ZITLAR if not any(t in z for t in terimler))
        metin = self._metinler(olumlu + zit)
        g = self.clip_isle(images=resim, return_tensors="pt").to(self.cihaz)
        e = _vektor(self.clip.get_image_features(**g))
        e = e / e.norm(dim=-1, keepdim=True)
        olas = (100.0 * e @ metin.T).softmax(dim=-1)[0]
        return float(olas[: len(olumlu)].sum())

    @torch.inference_mode()
    def kutu(self, resim: Image.Image, terimler: list[str]) -> dict | None:
        sorgu = [[f"a photo of a {t}" for t in terimler]]
        g = self.owl_isle(text=sorgu, images=resim, return_tensors="pt").to(self.cihaz)
        c = self.owl(**g)
        # OWLv2 görüntüyü kareye doldurur: kutular uzun kenara göre ölçeklenir.
        uzun = max(resim.size)
        s = self.owl_isle.post_process_grounded_object_detection(c, threshold=0.05, target_sizes=[(uzun, uzun)])[0]
        if len(s["scores"]) == 0:
            return None
        en = int(s["scores"].argmax())
        x0, y0, x1, y1 = (float(v) for v in s["boxes"][en])
        g_, y_ = resim.size
        x0, y0, x1, y1 = max(0, x0), max(0, y0), min(g_, x1), min(y_, y1)
        if x1 - x0 < 2 or y1 - y0 < 2:
            return None
        kutu = [round(x0 / g_, 4), round(y0 / y_, 4), round((x1 - x0) / g_, 4), round((y1 - y0) / y_, 4)]
        kutu[2] = max(0.02, min(kutu[2], 1 - kutu[0]))
        kutu[3] = max(0.02, min(kutu[3], 1 - kutu[1]))
        return {"skor": round(float(s["scores"][en]), 4), "kutu": kutu, "sayi": int((s["scores"] >= 0.15).sum())}

    def yuzler(self, bgr: np.ndarray) -> list[dict]:
        y, g = bgr.shape[:2]
        self.yuz.setInputSize((g, y))
        _, bulunan = self.yuz.detect(bgr)
        if bulunan is None:
            return []
        # Çok küçük (tanınamayacak) yüzler sayılmaz: kısa kenarın %3'ünden küçük.
        esik = 0.03 * min(g, y)
        return [{"skor": round(float(f[-1]), 3), "kutu": [round(float(v), 1) for v in f[:4]]} for f in bulunan if min(f[2], f[3]) >= esik]

    def analiz(self, veri: bytes, terimler: list[str], kutulu: bool) -> dict:
        t = time.time()
        resim = Image.open(io.BytesIO(veri)).convert("RGB")
        bgr = cv2.cvtColor(np.asarray(resim), cv2.COLOR_RGB2BGR)
        gri = cv2.cvtColor(bgr, cv2.COLOR_BGR2GRAY)
        olcek = 512 / max(gri.shape)
        if olcek < 1:
            gri = cv2.resize(gri, None, fx=olcek, fy=olcek, interpolation=cv2.INTER_AREA)
        return {
            "phashler": phashler(resim),
            "bulaniklik": round(float(cv2.Laplacian(gri, cv2.CV_64F).var()), 2),
            "yuzler": self.yuzler(bgr),
            "alaka": round(self.alaka(resim, terimler), 4),
            "owl": None if kutulu else self.kutu(resim, terimler),
            "sure_ms": round((time.time() - t) * 1000, 1),
        }


class Api:
    def __init__(self, adres: str, anahtar: str) -> None:
        self.c = httpx.Client(base_url=adres, headers={"Authorization": f"Bearer {anahtar}", "X-AEA": "1"}, timeout=60)

    def is_al(self) -> dict | None:
        y = self.c.post("/api/isci/is-al")
        y.raise_for_status()
        return y.json()

    def foto(self, fid: int) -> bytes:
        y = self.c.get(f"/api/isci/fotograflar/{fid}")
        y.raise_for_status()
        return y.content

    def sonuc(self, is_id: int, govde: dict) -> dict:
        y = self.c.post(f"/api/isci/isler/{is_id}/sonuc", json=govde)
        y.raise_for_status()
        return y.json()

    def k2_veri(self, model: str) -> dict:
        y = self.c.get("/api/isci/k2-veri", params={"model": model})
        y.raise_for_status()
        return y.json()

    def k2_aday(self, is_id: int, govde: dict) -> dict:
        y = self.c.post(f"/api/isci/isler/{is_id}/k2-aday", json=govde)
        y.raise_for_status()
        return y.json()

    def hata(self, is_id: int, mesaj: str) -> None:
        self.c.post(f"/api/isci/isler/{is_id}/hata", json={"mesaj": mesaj[:2000]})


def calis(api: Api, a: Analizci, bir_kez: bool = False) -> None:
    while True:
        try:
            i = api.is_al()
        except httpx.HTTPError as e:
            log.warning("API'ye ulaşılamadı: %s", e)
            if bir_kez:
                return
            time.sleep(30)
            continue
        if not i:
            if bir_kez:
                return
            time.sleep(10)
            continue
        t = time.time()
        if i.get("tur") == "k2_aday":
            k2_isi(api, i["is_id"])
            continue
        log.info("iş %s: %s, %d fotoğraf", i["is_id"], i["ad_tr"], len(i["fotograflar"]))
        try:
            sonuclar = [{"id": f["id"], **a.analiz(api.foto(f["id"]), i["terimler"], f["kutulu"])} for f in i["fotograflar"]]
            olcum = {"sure_sn": round(time.time() - t, 1), "tepe_ram_mb": round(tepe_ram_mb()), "cihaz": a.cihaz,
                     "makine": platform.machine(), "foto_sayisi": len(sonuclar)}
            log.info("iş %s bitti: %s", i["is_id"], api.sonuc(i["is_id"], {"sonuclar": sonuclar, "olcum": olcum}))
        except Exception as e:  # iş yeniden sıraya döner (3 denemeye kadar)
            log.exception("iş %s hata", i["is_id"])
            api.hata(i["is_id"], f"{type(e).__name__}: {e}")


_k2 = None


def k2_isi(api: Api, is_id: int) -> None:
    """Aday K2 modeli: sızıntısız ayrım + metrikler + prototip dosyası (k2_aday.py)."""
    global _k2
    from k2 import K2
    from k2_aday import calistir

    log.info("iş %s: K2 aday modeli", is_id)
    try:
        _k2 = _k2 or K2(MODELLER)
        govde = calistir(api, _k2)
        govde["metrikler"]["olcum"] |= {"tepe_ram_mb": round(tepe_ram_mb()), "makine": platform.machine()}
        log.info("iş %s bitti: %s · %s", is_id, api.k2_aday(is_id, govde), govde["metrikler"]["genel"])
    except Exception as e:
        log.exception("iş %s hata", is_id)
        api.hata(is_id, f"{type(e).__name__}: {e}")


def kiyas(klasor: Path, terim: str) -> None:
    a = Analizci()
    dosyalar = sorted(p for p in klasor.rglob("*") if p.suffix.lower() in (".jpg", ".jpeg", ".png"))
    sureler = []
    for p in dosyalar:
        s = a.analiz(p.read_bytes(), [terim], kutulu=False)
        sureler.append(s["sure_ms"])
        print(f"{p.name}: alaka={s['alaka']:.2f} bulanik={s['bulaniklik']:.0f} yuz={len(s['yuzler'])} owl={s['owl'] and s['owl']['skor']} {s['sure_ms']:.0f} ms")
    ort = sum(sureler[1:]) / max(1, len(sureler) - 1)
    print(f"\n{len(dosyalar)} fotoğraf · ilk {sureler[0]:.0f} ms, sonra ortalama {ort:.0f} ms · 1.000 fotoğraf ≈ {ort * 1000 / 60000:.1f} dk · tepe RAM {tepe_ram_mb():.0f} MB · {a.cihaz}")


def main() -> None:
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    logging.getLogger("httpx").setLevel(logging.WARNING)
    os.environ.setdefault("HF_HUB_DISABLE_PROGRESS_BARS", "1")
    p = argparse.ArgumentParser()
    p.add_argument("--kiyas", type=Path)
    p.add_argument("--terim", default="apple")
    p.add_argument("--bir-kez", action="store_true", help="kuyruktaki işleri bitir ve çık")
    s = p.parse_args()
    if s.kiyas:
        return kiyas(s.kiyas, s.terim)
    anahtar = os.environ.get("AEA_ISCI_ANAHTARI")
    if not anahtar:
        sys.exit("AEA_ISCI_ANAHTARI ortam değişkeni gerekli")
    log.info("bellek: %.1f GB toplam", psutil.virtual_memory().total / 2**30)
    calis(Api(os.environ.get("AEA_API", "http://localhost:8000"), anahtar), Analizci(), s.bir_kez)


if __name__ == "__main__":
    main()
