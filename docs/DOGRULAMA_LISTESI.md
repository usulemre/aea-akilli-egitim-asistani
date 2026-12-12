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
