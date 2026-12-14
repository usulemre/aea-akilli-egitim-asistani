/**
 * Sesli yönerge ve geri bildirim.
 * Öncelik: önceden kaydedilmiş ses dosyası (public/ses/index.json: { "metin": "dosya.ogg" }).
 * Kayıt yoksa tarayıcının Türkçe sesiyle (Web Speech API) okunur.
 */

const kayitlar: Record<string, string> = {};
/** Öğrencinin öğretmeninin kendi sesiyle kaydettiği cümleler (manifestten; hazır kayıtların önüne geçer). */
const ogretmenSesleri: Record<string, string> = {};
let calan: HTMLAudioElement | null = null;
let turkceSes: SpeechSynthesisVoice | null = null;
let konusmaHizi = 0.9;

const speechVar = typeof window !== 'undefined' && 'speechSynthesis' in window;

function sesSec() {
  if (!speechVar) return;
  const sesler = window.speechSynthesis.getVoices();
  turkceSes = sesler.find((v) => v.lang.toLowerCase().replace('_', '-').startsWith('tr')) ?? null;
}

if (speechVar) {
  sesSec();
  window.speechSynthesis.addEventListener?.('voiceschanged', sesSec);
}

const sadelestir = (m: string) => m.replace(/\s+/g, ' ').trim();

/** Metni cümlelere ayırır: kayıtlar cümle cümle yapılır, uzun mesaj kayıtlı cümlelerden kurulabilir. */
export function cumlelereAyir(metin: string): string[] {
  return sadelestir(metin)
    .split(/(?<=[.!?…])\s+/)
    .filter(Boolean);
}

function kayitBul(metin: string): string | undefined {
  const m = sadelestir(metin);
  return ogretmenSesleri[m] ?? kayitlar[m];
}

export function kayitVarMi(metin: string): boolean {
  return kayitBul(metin) !== undefined;
}

/** Manifestteki öğretmen seslerini kurar ve çevrimdışı için önceden indirir (Service Worker önbelleğe alır). */
export function ogretmenSesleriniAyarla(sesler: Record<string, { url: string }>) {
  for (const k of Object.keys(ogretmenSesleri)) delete ogretmenSesleri[k];
  for (const [metin, s] of Object.entries(sesler)) {
    ogretmenSesleri[sadelestir(metin)] = s.url;
    void fetch(s.url).catch(() => undefined);
  }
}

export async function kayitlariYukle(): Promise<void> {
  try {
    const yanit = await fetch(`${import.meta.env.BASE_URL}ses/index.json`);
    if (!yanit.ok) return;
    const liste = (await yanit.json()) as Record<string, string>;
    for (const [metin, dosya] of Object.entries(liste)) {
      kayitlar[metin] = `${import.meta.env.BASE_URL}ses/${dosya}`;
    }
  } catch {
    /* kayıt yoksa sentezle devam */
  }
}

export function konusmaHiziAyarla(hiz: number) {
  konusmaHizi = Math.min(1.3, Math.max(0.6, hiz));
}

/** Türkçe konuşan bir kaynak (kayıt veya sistem sesi) var mı? */
export function turkceSesVarMi(): boolean {
  return turkceSes !== null || Object.keys(kayitlar).length > 0 || Object.keys(ogretmenSesleri).length > 0;
}

// --- Konuşuyor mu? (rehber karakter konuşurken hareket eder) ---------------------------------
let konusuyor = false;
let konusmaNo = 0;
let guvenlikZamani: number | undefined;
const konusmaDinleyicileri = new Set<() => void>();

function konusmaAyarla(d: boolean) {
  window.clearTimeout(guvenlikZamani);
  if (konusuyor === d) return;
  konusuyor = d;
  for (const f of konusmaDinleyicileri) f();
}

/** Şu an yönerge/geri bildirim okunuyor mu? */
export function konusuyorMu() {
  return konusuyor;
}

export function konusmaDinle(f: () => void): () => void {
  konusmaDinleyicileri.add(f);
  return () => konusmaDinleyicileri.delete(f);
}

export function sustur() {
  konusmaAyarla(false);
  if (calan) {
    calan.pause();
    calan = null;
  }
  if (speechVar) window.speechSynthesis.cancel();
}

function sentezle(metin: string) {
  if (!speechVar) return;
  const s = new SpeechSynthesisUtterance(metin);
  s.lang = 'tr-TR';
  if (turkceSes) s.voice = turkceSes;
  s.rate = konusmaHizi;
  s.pitch = 1.05;
  const no = konusmaNo;
  const bitti = () => no === konusmaNo && konusmaAyarla(false);
  s.onend = bitti;
  s.onerror = bitti;
  // Bazı tarayıcılar onend'i yutar: metnin uzunluğuna göre bir üst sınır.
  window.clearTimeout(guvenlikZamani);
  guvenlikZamani = window.setTimeout(bitti, 1500 + (metin.length * 85) / konusmaHizi);
  // Chrome'da cancel() ardından hemen speak() bazen yutuluyor; kısa gecikme.
  window.setTimeout(() => window.speechSynthesis.speak(s), 60);
}

/**
 * Önce kayıt: metnin tamamı ya da (hepsi kayıtlıysa) cümleleri sırayla çalınır. Kayıt sesi ile sentez
 * karışmasın diye cümlelerden biri eksikse metnin tamamı sentezle okunur.
 */
export function konus(metin: string) {
  sustur();
  konusmaNo++;
  if (speechVar || kayitBul(metin) || cumlelereAyir(metin).every((c) => kayitBul(c))) konusmaAyarla(true);
  const tam = kayitBul(metin);
  const parcalar = cumlelereAyir(metin).map(kayitBul);
  const liste = tam ? [tam] : parcalar.length > 0 && parcalar.every(Boolean) ? (parcalar as string[]) : null;
  if (liste) cal(liste, 0, metin);
  else sentezle(metin);
}

function cal(liste: string[], i: number, metin: string) {
  const a = new Audio(liste[i]);
  // Öğretmenin ayarladığı konuşma hızı kayıtlara da uygulanır (perde korunur).
  a.playbackRate = Math.min(1.3, Math.max(0.7, konusmaHizi / 0.95));
  calan = a;
  a.onended = () => {
    if (calan !== a) return;
    if (i + 1 < liste.length) cal(liste, i + 1, metin);
    else konusmaAyarla(false);
  };
  a.play().catch(() => {
    if (calan === a) sentezle(metin);
  });
}

// ---------------------------------------------------------------------------
// Kısa, yumuşak efekt sesleri (dosya gerektirmez). Olumsuz/uyarı sesi bilinçli olarak yok.

let baglam: AudioContext | null = null;

function baglamAl(): AudioContext | null {
  if (baglam) return baglam;
  const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  baglam = new Ctor();
  return baglam;
}

/** Kullanıcı hareketiyle çağrılmalı (iOS ses kilidini açar). */
export function sesiEtkinlestir() {
  const b = baglamAl();
  if (b && b.state === 'suspended') void b.resume();
  if (b) efektleriYukle(b);
  if (speechVar) {
    // Boş bir konuşma iOS Safari'de sentezi etkinleştirir.
    const s = new SpeechSynthesisUtterance('');
    window.speechSynthesis.speak(s);
  }
}

export type EfektTuru = 'dogru' | 'tamam' | 'tik' | 'al' | 'birak';

// Kayıtlı efektler: Kenney "Interface Sounds" (CC0), AAC'ye çevrildi (public/ses/efekt). İlk kullanımda bir kez
// indirilip çözülür; hazır değilse aşağıdaki sentez sesi çalar.
const EFEKT_DOSYA: Record<EfektTuru, string> = {
  al: 'al',
  birak: 'birak',
  dogru: 'dogru',
  tamam: 'tamam',
  tik: 'tik',
};
const EFEKT_SES: Record<EfektTuru, number> = { al: 0.5, birak: 0.45, dogru: 0.6, tamam: 0.7, tik: 0.35 };
const tamponlar = new Map<EfektTuru, AudioBuffer>();
let efektlerYukleniyor = false;

function efektleriYukle(b: AudioContext) {
  if (efektlerYukleniyor) return;
  efektlerYukleniyor = true;
  for (const [tur, ad] of Object.entries(EFEKT_DOSYA) as [EfektTuru, string][]) {
    fetch(`${import.meta.env.BASE_URL}ses/efekt/${ad}.m4a`)
      .then((y) => (y.ok ? y.arrayBuffer() : Promise.reject(new Error(String(y.status)))))
      .then((veri) => b.decodeAudioData(veri))
      .then((t) => void tamponlar.set(tur, t))
      .catch(() => {});
  }
}

export function efekt(tur: EfektTuru) {
  const b = baglamAl();
  if (!b) return;
  efektleriYukle(b);
  const tampon = tamponlar.get(tur);
  if (tampon) {
    const kaynak = b.createBufferSource();
    const kazanc = b.createGain();
    kaynak.buffer = tampon;
    kazanc.gain.value = EFEKT_SES[tur];
    kaynak.connect(kazanc).connect(b.destination);
    kaynak.start();
    return;
  }
  sentezEfekt(tur === 'al' || tur === 'birak' ? 'tik' : tur);
}

function sentezEfekt(tur: 'dogru' | 'tamam' | 'tik') {
  const b = baglamAl();
  if (!b) return;
  const notalar = tur === 'tamam' ? [523.25, 659.25, 783.99, 1046.5] : tur === 'dogru' ? [659.25, 880] : [740];
  notalar.forEach((frekans, i) => {
    const osc = b.createOscillator();
    const kazanc = b.createGain();
    osc.type = 'sine';
    osc.frequency.value = frekans;
    const t = b.currentTime + i * 0.11;
    kazanc.gain.setValueAtTime(0, t);
    kazanc.gain.linearRampToValueAtTime(tur === 'tik' ? 0.06 : 0.14, t + 0.02);
    kazanc.gain.exponentialRampToValueAtTime(0.0001, t + 0.4);
    osc.connect(kazanc).connect(b.destination);
    osc.start(t);
    osc.stop(t + 0.45);
  });
}
