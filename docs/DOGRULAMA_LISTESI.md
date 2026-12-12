# Doğrulama Listesi

Planlama sırasında ikincil kaynaklardan gelen veya gerçek cihaz gerektiren maddeler. Her biri GitHub'da `doğrulama` etiketli bir issue olarak izlenir. Sonuç bulunduğunda PLAN.md güncellenir.

| # | Konu | Neden doğrulanmalı | İlgili aşama | Kaynak |
|---|---|---|---|---|
| D1 | Poly Haven API kullanım koşulları ve limitleri | Otomatik arama/indirme izni | 2 | https://polyhaven.com |
| D2 | Poly Pizza API anahtarı ve koşulları | Otomatik arama/indirme izni | 2 | https://poly.pizza |
| D3 | Sketchfab API sözleşmesi tam metni | Son kullanıcı girişi, atıf, ND/NC yorumu | 2 | https://sketchfab.com/developers/terms |
| D4 | Quaternius paket bazında CC0 | Bazı paketler farklı olabilir | 1 | https://quaternius.com |
| D5 | Openverse API limitleri ve kayıt | Anonim limit çok düşük | 4 | https://openverse.org |
| D6 | Open Images V7 görüntü lisansları | Görüntü bazında farklılık | 4 | https://storage.googleapis.com/openimages/web/index.html |
| D7 | RF-DETR model bazında lisans; MediaPipe Model Maker arm64 macOS kurulumu | K3 aday seçimi | 5 | https://roboflow.com/model-licenses/rf-detr |
| D8 | Türkçe TTS (FreyaTTS / EMA / Pocket-TTS-tr) model kartları ve taban model lisansı | Ticari kullanım | 8 | ikincil kaynak |
| D9 | Hetzner güncel fiyat (CX23) ve Cloudflare Pages dosya boyutu sınırı | Maliyet tablosu | 2 | https://www.hetzner.com/cloud/ |
| D10 | 🥽 Quest Browser: çimdikle DOM tıklama/sürükleme, Türkçe `speechSynthesis`, WebGPU, HTML-in-Canvas, WebXR silindir katmanı | VR mimarisi (1A/1B/1C) | 6 | https://developers.meta.com/horizon/documentation/web/browser-specs/ |
| D11 | KVKK yurt dışı aktarım (md. 9) ve VERBİS — hukuki görüş | Sunucu konumu kararı | 2 (yayın öncesi) | https://www.kvkk.gov.tr |
| D12 | Meta Quest yaş politikasının Türkiye'de geçerli hali | VR kullanım kapsamı | 6 | https://www.meta.com/help/quest/734738691458324/ |

## Sonuçlar (12.12.2026)

- **D5 Openverse:** Anonim erişime izin var ("anonim istekler çoğu kullanıcı için yeterli"). Kayıt için e-posta gerekiyor; hesap açılmadı. Sayısal anonim limitler herkese açık belgelenmemiş. Kullanım koşulları kazımayı ve limitleri aşmayı yasaklıyor; arama ucu "toplu indirme için değil". AEA bu yüzden küçük sayfalar (20), en çok 3 sayfa ve istekler arasında bekleme kullanıyor. Kaynak: api.openverse.org/v1/schema, docs.openverse.org/terms_of_service.html
- **D6 Open Images V7:** Etiketler CC BY 4.0. Görüntüler kaynakta CC BY 2.0 olarak listelenmiş, ancak Google görüntü lisanslarını doğrulamıyor ("her görüntünün lisansını kendiniz doğrulayın"). Görüntü üst veri CSV'sinde `License`, `Author` ve `OriginalLandingURL` var. AEA bunları her fotoğrafın lisans kanıtı olarak saklıyor; son karar insan onayında. Kaynak: storage.googleapis.com/openimages/web/factsfigures_v7.html
- **Wikimedia Commons:** Tanıtıcı User-Agent zorunlu (ad/sürüm + iletişim). `extmetadata`'da `LicenseShortName`, `LicenseUrl`, `Artist`, `AttributionRequired` ve `Restrictions` var; çok lisanslı dosyalarda bu alanlar güvenilir değil. Kaynak: foundation.wikimedia.org/wiki/Policy:User-Agent_policy, mediawiki.org/wiki/Extension:CommonsMetadata
- **Not:** Flickr CDN, User-Agent'ında `python-httpx` geçen istekleri 502 ile reddediyor. AEA yalnız kendi uygulama adını gönderiyor.
- **D7 RF-DETR ve MediaPipe Model Maker:** RF-DETR algılama modellerinde Nano, Small, Medium ve Large Apache-2.0; Atto/Femto/Pico/XL/2XL ise ayrı `rfdetr[plus]` paketinde Roboflow Platform Model License 1.0 altında (kendi sunucuda ticari kullanım için kurumsal ek gerekiyor). AEA yalnız Apache-2.0 boyutları değerlendirebilir. MediaPipe Model Maker'ın son sürümü 0.2.1.4 (22.04.2024); sınıflandırıcıları yalnız Python 3.8–3.10, bağımlılıkları `tensorflow<2.16`, `tensorflow-addons`, `tensorflow-text`, `tf-models-official<2.16`. Bu sürümlerin Python 3.13/macOS arm64 için güncel paketi yok → **elendi**. RT-DETR-r18 (PekingU/rtdetr_r18vd) Apache-2.0, `model.safetensors`; torchvision SSDLite320 COCO_V1 ağırlığı `weights_only=True` ile yüklenir (box mAP 21,3). M2 ölçümü: `isci/k3_kiyas.py`. Kaynak: roboflow.com/model-licenses/rf-detr, github.com/roboflow/rf-detr, pypi.org/pypi/mediapipe-model-maker/json, huggingface.co/PekingU/rtdetr_r18vd
- **D8 Türkçe TTS (12.12.2026):** Ticari kullanıma ve ses dosyası dağıtımına **açıkça uygun bir Türkçe TTS modeli bulunamadı.**
  - Kullanılamaz: Piper tr_TR-dfki (veri seti CC BY-NC-SA 4.0; Piper'ın ticari kullanım listesinde Türkçe ses yok) · Coqui XTTS-v2 (Coqui Public Model License, ticari değil) · Meta MMS-TTS tur (CC BY-NC 4.0) · Kokoro-82M (Apache-2.0 ama Türkçe sesi yok).
  - Belirsiz: **EMA Lightning** (huggingface.co/canberkkkkkk/ema-lightning; kart Apache-2.0 ve "ticari kullanım dahil" diyor; eğitim verisi VoxCPM2 ile üretilmiş ~1.000 saat sentetik Türkçe, bu derlemin lisansı yazılmamış; kart yayımlanan sesin yapay olarak etiketlenmesini istiyor) · **FreyaTTS-small** (huggingface.co/freyavoice/freya-tts; Apache-2.0, sıfırdan eğitilmiş, eğitim verisi belirtilmemiş) · Trendyol-TTS (MIT etiketi, özel veri) · openbmb/VoxCPM2 (Apache-2.0, eğitim verisi belgelenmemiş).
  - Pocket-TTS-tr ikincil kaynakta yer almıyor; doğrulanmadı.
  - **Karar:** Dağıtılan sesin ana kaynağı öğretmen/gönüllü kaydı (panelde "cümleyi kaydet"), yedek Web Speech API. Bir TTS modeli ancak geliştiricisinden eğitim verisinin lisansı yazılı alınırsa kullanılır (öncelik EMA Lightning, sonra FreyaTTS). Model indirilmedi, ses üretilmedi.
  - Kaynak: model kartları (huggingface.co/rhasspy/piper-voices tr_TR/dfki/medium MODEL_CARD, coqui/XTTS-v2, facebook/mms-tts-tur, hexgrad/Kokoro-82M VOICES.md), github.com/OHF-Voice/piper1-gpl docs/LICENSING.md ve COMMERCIAL_USE.md, ssdnodes.com karşılaştırması (ikincil)
