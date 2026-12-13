# Rehber öğretmen modelini üretme

`web/public/karakter/ogretmen.glb` bu klasördeki betiklerle üretildi. Kaynak paketler depoda yok (büyük); hepsi CC0.

## Gerekenler

- Blender (5.x) ve Blender içinden **MPFB** eklentisi (extensions.blender.org).
- MakeHuman **system assets** (`makehuman_system_assets_cc0.zip`) ve **Faceunits 01** (`faceunits01.zip`):
  http://static.makehumancommunity.org/assets/assetpacks.html — MPFB'nin kullanıcı veri klasörüne açılır
  (`~/Library/Application Support/Blender/<sürüm>/extensions/.user/blender_org/mpfb/data`).
- Quaternius **Universal Animation Library (Standard)**: https://quaternius.itch.io/universal-animation-library —
  içindeki `Unreal-Godot/UAL1_Standard.glb` bu klasörde `indir/` altına konur.

## Adımlar

```sh
B=/Applications/Blender.app/Contents/MacOS/Blender
$B -b --python karakter.py -- /tmp/ogretmen.glb ogretmen.json      # insan + kıyafet + iskelet + yüz şekilleri + hareketler
cd ../ && node karakter/malzeme.mjs /tmp/ogretmen.glb /tmp/ogretmen_m.glb   # saydamlık: gövde opak, saç/kaş kesik
npx gltf-transform optimize /tmp/ogretmen_m.glb ../web/public/karakter/ogretmen.glb \
  --compress meshopt --texture-compress webp --texture-size 1024 --simplify false
```

(`malzeme.mjs` `araclar` klasöründeki `node_modules`'ı kullanır; oradan çalıştırın.)

## Notlar

- `ogretmen.json`: vücut ayarları (MakeHuman makroları), deri, göz rengi, saç/kıyafet listesi, aktarılacak hareketler
  ve tutulacak yüz şekilleri.
- `aktar.py`: Quaternius iskeletinden MPFB `game_engine` iskeletine hareket aktarımı. Kollar ve bacaklarda kemik
  yönleri eşlenir (T/A duruşu farkı kapanır); gövdede (leğen, omurga, boyun, baş) yalnız dinlenmeden fark aktarılır,
  yoksa kaynak mankenin omurga eğriliği karnı öne çıkarıyor.
- MakeHuman çıktısında bütün malzemeler `BLEND` gelir; tarayıcıda yüzün üstünde diş/kaş görünür. `malzeme.mjs` bunu düzeltir.
