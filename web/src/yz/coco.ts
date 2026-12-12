/** EfficientDet-Lite0 (COCO) sınıflarının Türkçe adları. Yalnız sınıfta işe yarayacak olanlar; diğerleri yok sayılır. */
export const COCO_TR: Record<string, string> = {
  apple: 'elma', banana: 'muz', orange: 'portakal', broccoli: 'brokoli', carrot: 'havuç',
  'sports ball': 'top', book: 'kitap', cup: 'bardak', bottle: 'şişe', spoon: 'kaşık', fork: 'çatal', bowl: 'kase',
  scissors: 'makas', clock: 'saat', vase: 'vazo', 'teddy bear': 'oyuncak ayı', chair: 'sandalye', backpack: 'sırt çantası',
  umbrella: 'şemsiye', 'cell phone': 'telefon', keyboard: 'klavye', mouse: 'fare', laptop: 'dizüstü bilgisayar',
  cat: 'kedi', dog: 'köpek', bird: 'kuş', horse: 'at', sheep: 'koyun', cow: 'inek', elephant: 'fil', bear: 'ayı',
  zebra: 'zebra', giraffe: 'zürafa', car: 'araba', bicycle: 'bisiklet', bus: 'otobüs', airplane: 'uçak',
  toothbrush: 'diş fırçası', sandwich: 'sandviç', pizza: 'pizza', cake: 'pasta', donut: 'çörek',
};

/** Türkçe ad → COCO sınıfı (K0 ile tanınabiliyor mu?). */
export function cocoSinifi(adTr: string): string | undefined {
  const a = adTr.toLocaleLowerCase('tr');
  return Object.keys(COCO_TR).find((k) => COCO_TR[k] === a);
}
