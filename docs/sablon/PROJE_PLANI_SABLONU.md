# [PROJE ADI] · Teknik Araştırma, Mimari ve Aşamalı Yol Haritası

> **Bu bir şablondur.** AEA projesinin planından ([../PLAN.md](../PLAN.md)) türetilmiştir; aynı bölüm yapısı başka projeler için kullanılabilir.
> Köşeli parantez içindekileri `[...]` doldurun. `> Yönerge:` satırlarını doldurduktan sonra silin.
> İşaretler: ⚠ = resmî kaynakta yeniden doğrulanacak · 🧪 = gerçek cihaz/ortam testi şart.

Durum: [taslak / onaylı] · Tarih: [GG.AA.YYYY] · Sürüm: [v1]

---

## 0. Context

> Yönerge: Projenin neden yapıldığını, kimin için olduğunu, hangi sorunu çözdüğünü ve beklenen sonucu 3–5 cümleyle yazın. Pazarlık edilemez kısıtları (bütçe, donanım, gizlilik, lisans) ayrı satırda listeleyin.

[Proje açıklaması]

**Kısıtlar:** [ör. ücretsiz/açık kaynak · geliştirme donanımı · kullanıcı başına API maliyeti yok · veri cihazda kalır]

**Lisans politikası:** [Kabul edilen lisanslar · otomatik reddedilen lisanslar · gerekçe]

---

## 1. Kritik sorulara net cevaplar

> Yönerge: Paydaşın sorduğu her soruya bir satır. Cevap "Evet / Hayır / Sınırlı" ile başlasın, ardından tek cümlelik gerekçe ve ayrıntının olduğu bölüm numarası gelsin.

| # | Soru | Cevap |
|---|---|---|
| 1 | [Soru] | **[Evet/Hayır/Sınırlı].** [Gerekçe] (§[n]) |
| 2 | | |

**Kritik sınırlamalar (ilk baştan bilinmeli):**
- [Yaş, yasal, donanım veya platform sınırı]

---

## 2. Genel mimari (en az bileşen)

> Yönerge: Kutulu ASCII diyagram çizin (istemci, sunucu, depolama, arka plan işçileri). Ardından "elenen teknolojiler" tablosuyla neyi neden kullanmadığınızı belgeleyin; bu tablo gelecekteki "neden X'i kullanmadık?" tartışmalarını kısaltır.

```
[diyagram]
```

| Teknoloji | Karar (❌ / 🔶 ertelendi) | Neden |
|---|---|---|
| | | |

---

## 3. Kesin teknoloji listesi (kartlar)

> Yönerge: Her teknoloji için tek satırlık kart. Lisansı resmî kaynaktan (LICENSE dosyası, model kartı) doğrulayın; doğrulanmadıysa ⚠ koyun.

Biçim: **Ne işe yarar · Neden · Alternatif · Lisans · Ücretsiz sınır · Donanım uyumu · Zorluk · Boyut · Performans · Risk**

### 3.1 İstemci
| Teknoloji | Kart |
|---|---|
| **[Ad]** ([bağlantı]) | [Ne] · [Neden] · [Alternatif] · [Lisans] · [Sınır] · [Donanım] · [Zorluk] · [Boyut] · [Performans] · [Risk] |

### 3.2 Sunucu
| Teknoloji | Kart |
|---|---|
| | |

### 3.3 Arka plan / eğitim / işleme
[Liste]

---

## 4. Dış kaynak karşılaştırması

> Yönerge: Kullanılacak her dış içerik veya veri kaynağı için lisans, ticari kullanım, yeniden dağıtım, atıf, biçim ve otomasyon (API var mı, şartlar izin veriyor mu) sütunlarını doldurun. Kazıma (scraping) varsayılan olarak yasaktır.

| Kaynak | Lisans | Ticari | Saklama/dağıtma | Atıf | Biçim | Otomasyon | Not |
|---|---|---|---|---|---|---|---|
| | | | | | | | |

**Arama → içe aktarma akışı:** [adım 1 → adım 2 → … → insan onayı → yayın]

---

## 5. Veri modeli ve içerik dağıtımı

> Yönerge: Ana tabloları ve önemli alanları listeleyin. İstemciye nasıl dağıtıldığını (manifest, hash'li adlar, önbellek, güncelleme) anlatın.

**Tablolar:** [`tablo` (alanlar) · …]
**Dağıtım:** [manifest · önbellek stratejisi · kalıcılık sınırları]

---

## 6. Otomatik veri toplama hattı

> Yönerge: Bulma, indirme, lisans kontrolü ve kalite/etiketleme adımlarını AYRI satırlarda tasarlayın. "Bulunabilir" ile "kullanılabilir" aynı şey değildir.

| İşlem | Yöntem |
|---|---|
| 1. Bulma | |
| 2. İndirme | |
| 3. Lisans kontrolü | |
| 4. Kalite ve etiketleme | |

---

## 7. Yapay zekâ yaklaşımı (kademeli)

> Yönerge: "En ucuz yeterli yöntem" ilkesiyle kademeler tanımlayın: hazır model → basit özellik analizi → eğitimsiz benzerlik → ince ayar. Her kademede eğitim gerekip gerekmediğini ve dağıtılan dosya boyutunu yazın. Gerçekçi olmayan doğruluk vaatlerinden kaçının; tahminleri hangi aşamada ölçeceğinizi belirtin.

| Kademe | Ne zaman | Yöntem | Eğitim | Dağıtılan |
|---|---|---|---|---|
| K0 | | | | |

**Ne zaman yeterli / yetersiz:** ✅ [ ] · ⚠ [ ] · ❌ [ ]

---

## 8. Otomasyon mimarisi ve araç görevleri

> Yönerge: Araçların görevlerini ayırın (etiketleme / eğitim / model seçimi / barındırma / dağıtım). Seçilen ve elenenleri gerekçeleriyle yazın. Uçtan uca akışı numaralı adımlarla anlatın; insan onay noktalarını kalın yazın.

| Görev | Seçilen | Değerlendirilen ve elenen |
|---|---|---|
| | | |

**Uçtan uca akış:** (1) … → (n) **onay** → yayın

---

## 9. Sürümleme, imza ve dağıtım

- **Sürümleme:** [durumlar, geri alma]
- **Bütünlük:** [hash, imza]
- **Güvenli biçimler:** [kod çalıştırmayan biçimler]
- **İstemci güncellemesi:** [ne zaman ve nasıl]

---

## 10. Donanım gerçekçilik tablosu

> Yönerge: Geliştirme donanımında hangi işlerin rahat (✅), yavaş ama mümkün (🔶) veya gerçekçi olmadığını (❌) süre ve bellek tahminleriyle yazın.

| İş | Durum | Tahmini süre/bellek |
|---|---|---|
| | | |

---

## 11. Platforma özel mimari (ör. VR, mobil)

> Yönerge: Platformun temel teknik gerçeklerini en başta yazın (ör. "WebXR oturumunda DOM görünmez"). Birden çok çözüm katmanı varsa (hazır / özel / gelecek) her birinin kontrol sınırlarını ve durumunu tabloyla verin.

| Katman | Ne | Kontrol | Durum |
|---|---|---|---|
| | | | |

---

## 12. Etkileşim mimarisi

> Yönerge: Girdi yöntemlerini ve tek bir ortak olay modelini tanımlayın. Hareket/kontrol sözlüğü ve gerçek cihaz test listesi ekleyin.

**Ortak olay modeli:** [ör. işaret / tut / bırak]

| Girdi / Hareket | Algılama | Eylem |
|---|---|---|
| | | |

**🧪 Gerçek cihaz test listesi:** [madde · madde · …]

---

## 13. Hesaplar ve paneller

- **Roller:** [ ]
- **Giriş yöntemleri:** [ ]
- **Panel işlevleri:** [rol başına liste]
- **Toplanan veri:** [asgari alanlar; toplanmayacaklar açıkça]

---

## 14. Kodsuz içerik/etkinlik oluşturma

| Şablon | Yuvalar | Örnek |
|---|---|---|
| | | |

**Şema:** `{…}` · **Tek tanım → çok oluşturucu:** [platformlar]

---

## 15. Ses / medya

| Seçenek | Dil desteği | Çevrimdışı | Kalite | Boyut | Lisans | Karar |
|---|---|---|---|---|---|---|
| | | | | | | |

---

## 16. Maliyet ve ücretsiz kullanım analizi

> Yönerge: Varsayımları (dosya boyutu, ziyaret başına indirme, kullanıcı sayıları) önce yazın. Ücretsiz deneme sürümlerini ücretsiz çözüm gibi göstermeyin. Pahalı alternatifle bir karşılaştırma satırı ekleyin.

Varsayımlar: [ ]

| Kalem | Pilot | Orta ölçek | Büyük ölçek | Not |
|---|---|---|---|---|
| Yazılım lisansları | | | | |
| İçerik kaynakları | | | | |
| AI modelleri / eğitim | | | | |
| Sunucu | | | | |
| Depolama | | | | |
| İndirme trafiği | | | | |
| Alan adı | | | | |
| Kullanıcı başına | | | | |
| **Toplam** | | | | |

**Ücretsiz kullanımın gerçek sınırları:** [ ]

---

## 17. Güvenlik ve gizlilik (KVKK / GDPR)

| Konu | Önlem |
|---|---|
| Veri asgariliği | |
| Rıza ve aydınlatma | |
| Kamera / hassas sensör verisi | |
| Yurt dışına aktarım | |
| Saklama ve silme | |
| Kimlik ve yetki | |
| Güvenli dosya yükleme | |
| Model/içerik bütünlüğü | |
| Web güvenliği | |

---

## 18. Aşamalı takvim ve başarı kriterleri

> Yönerge: Her aşama bağımsız gösterilebilir bir sonuç üretmeli. Başarı kriterleri ölçülebilir olmalı (fps, doğruluk %, süre, adım sayısı). Para veya dış servis gerektiren adımları "ayrı onayla" diye işaretleyin.

| Aşama | Süre | Kapsam | Test ve başarı kriterleri |
|---|---|---|---|
| 1 – [ ] | | | |

**Toplam:** [ ]

---

## 19. Gerçekçi olmayan veya yanıltıcı beklentiler

1. [Beklenti]: [neden olmaz / sınırı]

---

## 20. Uygulama öncesi doğrulama listesi (⚠)

[madde · madde · …]

## 21. Kaynaklar

- [Konu]: [bağlantı] · [bağlantı]
