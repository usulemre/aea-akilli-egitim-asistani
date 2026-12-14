# AEA – Akıllı Eğitim Asistanı

Özel eğitim ihtiyacı olan çocuklar için **web tabanlı, 3D etkileşimli, Türkçe sesli yönergeli ve VR destekli** açık kaynak bir eğitim platformu.

Çocuklar nesneleri, renkleri, şekilleri ve hayvanları tanır; "Topu al ve sepete koy" gibi yönergeleri dinleyip 3D nesnelerle (fare, dokunma, klavye, kamera ile el takibi veya VR'da gerçek ellerle; VR'da nesneyi parmaklarıyla kavrar ve aşağı bakınca kendi bedenini görür) uygular. Öğretmenler kod yazmadan etkinlik hazırlar, ücretsiz 3D modeller bulur, fotoğraflarla sisteme yeni nesneler öğretir.

> **Durum:** Aşama 1 tamam (öğretmen denemesi bekleniyor), Aşama 2 yerelde çalışıyor (hesaplar, katalog, panel, çevrimdışı), Aşama 3 yerelde çalışıyor (cihazda nesne tanıma, “Kameraya göster”, öğretmen fotoğrafla tanıma; telefon/Quest ölçümleri bekleniyor), Aşama 4 yerelde çalışıyor (açık lisanslı fotoğraf toplama, otomatik eleme, Mac işçisi, öğretmen onay ızgarası), Aşama 5 yerelde çalışıyor (“Nesne öğret”: biliniyor mu? → fotoğraf → sızıntısız ölçüm → yönetici imzası → yayın, tek tıkla geri alma). Çalıştırmak için: [web/README.md](web/README.md) · [api/README.md](api/README.md)

## İlkeler

1. **Ücretsiz ve açık kaynak** teknolojiler; NC/ND lisanslı içerik kullanılmaz.
2. **Kullanıcı başına yapay zekâ API maliyeti yok:** tüm tanıma işlemleri kullanıcının cihazında, tarayıcıda çalışır.
3. **Kamera görüntüsü cihazdan çıkmaz.** Çocuk verisi asgari düzeyde tutulur (KVKK).
4. **Tek web platformu:** bilgisayar, tablet, telefon ve Meta Quest (WebXR); ayrı uygulama gerekmez.
5. **Erişilebilirlik temel tasarım kriteridir:** büyük hedefler, sesli yönerge, tek tuşla kullanım, ayarlanabilir zorluk.
6. Model eğitimi tek bir **Mac M2 (16 GB)** üzerinde yapılabilir olmalı; ücretli bulut GPU'ya bağımlılık yok.

## Mimari özeti

```
Tarayıcı (React + Three.js + WebXR + MediaPipe/ONNX)  ──►  Cloudflare Pages + R2 (statik içerik, modeller)
        │                                                        ▲
        └──► FastAPI + PostgreSQL (hesaplar, katalog, ilerleme) ◄─┴── Mac M2 eğitim işçisi (PyTorch MPS)
```

Ayrıntılar: [docs/PLAN.md](docs/PLAN.md)

## Belgeler

| Belge | İçerik |
|---|---|
| [docs/PLAN.md](docs/PLAN.md) | Tam teknik araştırma, mimari, teknoloji kartları, maliyet, güvenlik/KVKK |
| [docs/YOL_HARITASI.md](docs/YOL_HARITASI.md) | 8 aşama: tarih, kapsam, başarı kriterleri |
| [docs/DOGRULAMA_LISTESI.md](docs/DOGRULAMA_LISTESI.md) | Resmî kaynakta veya gerçek cihazda doğrulanması gereken maddeler |
| [docs/sablon/PROJE_PLANI_SABLONU.md](docs/sablon/PROJE_PLANI_SABLONU.md) | Bu planın başka projeler için yeniden kullanılabilir şablonu |

## Yol haritası

| Aşama | Konu | Hedef bitiş |
|---|---|---|
| 1 | Temel web prototipi | 28.12.2026 |
| 2 | 3D nesne kütüphanesi + hesaplar | 18.01.2027 |
| 3 | Yapay zekâ (cihazda nesne tanıma) | 08.02.2027 |
| 4 | Otomatik fotoğraf toplama | 22.02.2027 |
| 5 | Otomatik model geliştirme | 15.03.2027 |
| 6 | VR sanal ekran | 05.04.2027 |
| 7 | VR eğitim ortamı (sanal sınıf) | 26.04.2027 |
| 8 | Ses ve erişilebilirlik | 10.05.2027 |

İşler GitHub **Issues** ve **Milestones** üzerinden, takvim görünümü GitHub **Projects** panosunda izlenir:

- 📋 Proje panosu: [AEA Yol Haritası](https://github.com/users/usulemre/projects/1)
- 🎯 Aşama hedefleri: [Milestones](https://github.com/usulemre/aea-akilli-egitim-asistani/milestones)
- ✅ Doğrulama işleri: [doğrulama etiketi](https://github.com/usulemre/aea-akilli-egitim-asistani/issues?q=is%3Aissue+label%3Ado%C4%9Frulama)

### Proje panosunda takvim (Roadmap) görünümünü açma

GitHub, pano görünümlerinin komut satırından oluşturulmasına izin vermediği için bir kez elle eklenir:

1. [AEA Yol Haritası](https://github.com/users/usulemre/projects/1) panosunu açın.
2. Görünüm sekmelerinin yanındaki **+ New view** → **Roadmap** seçin.
3. Görünüm ayarlarında **Date fields** olarak *Başlangıç* ve *Bitiş* alanlarını seçin; gruplamayı *Aşama* yapın.

## Katkı

Görev, doğrulama ve hata bildirimleri için hazır formlar vardır (**Issues → New issue**). Çocuklara ait kişisel veri, fotoğraf veya kamera görüntüsü hiçbir koşulda depoya eklenmez.

## Lisans

Kod: [MIT](LICENSE) · Belgeler (`docs/`): [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/deed.tr). Kullanılan 3D modellerin ve diğer içeriklerin lisansları, ilgili içeriğin kaynak kaydında ayrıca belirtilir.
