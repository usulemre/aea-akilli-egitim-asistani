# AEA web uygulaması

React + Vite + Three.js (react-three-fiber) + Rapier fizik. Tüm işlemler tarayıcıda çalışır; sunucu gerekmez.

## Çalıştırma

```bash
cd web
npm install
npm run dev        # http://localhost:5173 (aynı ağdaki tablet/telefon için ekrandaki "Network" adresi)
npm run build      # dist/ klasörüne statik site
```

Gereksinim: Node.js 20.19+. Hesaplı kullanım (sınıf girişi, öğretmen paneli, katalog modelleri) için API'yi de çalıştırın: [api/README.md](../api/README.md). Vite `/api` ve `/depo` isteklerini `http://localhost:8000`'e yönlendirir (`AEA_API` ile değiştirilebilir). API yoksa uygulama misafir modunda yerleşik etkinliklerle çalışır.

- Çocuk ekranı: `/` · Öğretmen/yönetici paneli: `/#/panel`
- Çevrimdışı: Service Worker yalnız derlenmiş sürümde (`npm run build && npx vite preview`) etkindir.

## Yapı

| Klasör | İçerik |
|---|---|
| `src/etkinlik/sema.ts` | Etkinlik JSON şeması v0 + çalışma zamanı doğrulaması |
| `src/etkinlik/veri/*.json` | Etkinlikler (kod yazmadan yeni etkinlik eklenir) |
| `src/oyun/oyun.ts` | Etkinlik motoru: `işaret / tut / bırak / seç` olaylarını kurallara göre değerlendirir |
| `src/oyun/fizik.ts` | Nesne hareketi (tutma, taşıma, mıknatıslı bırakma, geri gönderme) |
| `src/sahne/` | 3D sahne, masa, kaplar, kodla üretilen modeller |
| `src/ses/ses.ts` | Sesli yönerge: kayıtlı dosya → yoksa tarayıcının Türkçe sesi; yumuşak efekt sesleri |
| `src/arayuz/` | Etkinlik ekranı, klavye denetimi, ipucu zamanlayıcısı, başarı kartı |
| `public/ses/index.json` | Kayıtlı sesler: `{ "Topu al ve sepete koy.": "topu-al.ogg" }` |

## Denetimler

- **Fare / dokunma:** nesneye bas, sürükle, kabın üstünde bırak (mıknatıs yakın bırakılanı içine oturtur).
- **Klavye / tek tuş:** ← → (veya Tab) nesne seç → Boşluk/Enter al → ← → kap seç → Boşluk/Enter bırak · Esc vazgeç · R yönergeyi tekrar dinle.
- 15–20 sn etkileşim olmazsa yönerge tekrarlanır ve hedef nesne turuncu halkayla parlar.

## Yeni etkinlik ekleme

`src/etkinlik/veri/` içine yeni bir JSON dosyası koyun. Şablonlar: `bul`, `tasi`, `siniflandir`. Alanlar için mevcut üç dosyaya ve `sema.ts`'e bakın; hatalı dosya uygulama açılırken açıklayıcı bir hatayla reddedilir.
