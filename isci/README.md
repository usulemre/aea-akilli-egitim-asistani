# AEA Mac işçisi (Aşama 4)

Mac M2'de çalışan analiz işçisi. Sunucudaki `foto_analiz` işlerini **API üzerinden** çeker (veritabanına doğrudan bağlanmaz), fotoğrafları bu Mac'te analiz eder ve yalnız sayıları geri gönderir. Mac kapalıysa ya da uykudaysa işler kuyrukta bekler. Yarıda kalan iş 30 dakika sonra yeniden sıraya girer.

| Ölçüm | Araç | Lisans |
|---|---|---|
| Kopya | pHash: tam görüntü + %90 + %80 merkez kırpım (imagehash) | BSD |
| Bulanıklık | Laplace varyansı (OpenCV) | Apache-2.0 |
| İnsan yüzü | YuNet 2023mar (OpenCV Zoo, 230 KB, SHA-256 sabit) | MIT |
| Alaka | CLIP ViT-B/32 LAION-2B (`laion/CLIP-ViT-B-32-laion2B-s34B-b79K`, sabit sürüm) | MIT |
| Kutu | OWLv2 base (`google/owlv2-base-patch16-ensemble`, sabit sürüm) | Apache-2.0 |

Ağırlıklar yalnız **safetensors** biçiminde indirilir (pickle yok) ve `.modeller/` klasöründe tutulur (~1,2 GB). Silmek için `rm -rf .modeller .venv`.

Karar (ret ya da onay kuyruğu) **sunucuda** verilir (`api/aea/rotalar/fotograf.py` → `ESIK`). İşçi yalnız ölçer.

## Çalıştırma

```bash
# Sunucu tarafı: anahtarın yalnız SHA-256 özeti tutulur
export AEA_ISCI_ANAHTAR_OZETI=$(printf %s "$ANAHTAR" | shasum -a 256 | cut -d' ' -f1)

# Mac tarafı
cd isci
AEA_API=http://localhost:8000 AEA_ISCI_ANAHTARI="$ANAHTAR" uv run python isci.py       # sürekli
AEA_ISCI_ANAHTARI="$ANAHTAR" uv run python isci.py --bir-kez                           # kuyruğu bitir, çık
uv run python isci.py --kiyas klasor/ --terim apple                                     # hız ve bellek ölçümü
```

## Ölçümler (Mac M2 16 GB, MPS)

- **Hız:** fotoğraf başına ~780 ms (tüm analizler). 1.000 fotoğraf ≈ **13 dk** (hedef ≤50 dk). Tepe RAM **~620 MB**.
- **Kopya:** 210 foto × 7 değişiklik (küçültme, JPEG q40, %5 ve %10 kırpma, kaydırılmış kırpma, karma, parlaklık). Eşik 12'de **%98** yakalandı (hedef ≥%95). 21.945 farklı çiftte 2 yanlış eşleşme. Aynalanmış kopyalar kapsam dışı.
- **Yüz:** test setinde gerçek yüzler 0,89–0,91. Meyveyi yüz sanma hataları ≤0,80. **≥0,85 otomatik ret**, 0,60–0,85 arası öğretmene "olası yüz" uyarısıyla gösterilir.

## Aşama 5: aday model ve K3 karşılaştırması

- `k2_aday` işi: `k2.py` tarayıcıyla aynı DINOv2 ONNX dosyasını (aynı SHA-256) ve aynı ön işlemeyi kullanır. `k2_aday.py` sızıntısız ayrımı yapar, metrikleri ölçer ve prototip dosyasını yükler. 100 örnek ≈4 sn, tepe RAM ≈0,6 GB.
- `k3_kiyas.py` (yalnız ölçüm, `uv sync --extra k3`): onaylı kutulu fotoğraflarla kısa ince ayar yapar, adım süresini ve belleği ölçer.

| Model (M2 16 GB, MPS, toplu 8) | sn/adım | Bellek | 2.000 kutu × 50 tur tahmini | Lisans |
|---|---|---|---|---|
| SSDLite320-MobileNetV3 (torchvision, 320 px) | 0,23 | ~1,1 GB RAM + 1,2 GB MPS | ≈0,8 saat | BSD-3 |
| RT-DETR-r18vd (HF, 640 px) | 1,86 | ~6,7 GB MPS | ≈6,5 saat | Apache-2.0 |
| MediaPipe Model Maker | – | – | kurulamıyor (TF<2.16, Py≤3.10) | Apache-2.0 |

Öneri: K3 gerekirse önce SSDLite (hızlı, küçük, tarayıcıya uygun ~13 MB). Kalabalık sahnede doğruluk yetmezse RT-DETR-r18 gece işi olarak, ≤1.800 kutu ya da ≤45 turla çalıştırılmalı. K3'ün otomatik eğitim hattı, K2'nin yetmediği gerçek bir nesne çıkana kadar bekletiliyor.
