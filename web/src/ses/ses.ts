/**
 * Sesli yönerge ve geri bildirim.
 * Öncelik: önceden kaydedilmiş ses dosyası (public/ses/index.json: { "metin": "dosya.ogg" }).
 * Kayıt yoksa tarayıcının Türkçe sesiyle (Web Speech API) okunur.
 */

const kayitlar: Record<string, string> = {};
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
  return turkceSes !== null || Object.keys(kayitlar).length > 0;
}

export function sustur() {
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
  // Chrome'da cancel() ardından hemen speak() bazen yutuluyor; kısa gecikme.
  window.setTimeout(() => window.speechSynthesis.speak(s), 60);
}

export function konus(metin: string) {
  sustur();
  const kayit = kayitlar[metin];
  if (kayit) {
    calan = new Audio(kayit);
    calan.play().catch(() => sentezle(metin));
    return;
  }
  sentezle(metin);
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
  if (speechVar) {
    // Boş bir konuşma iOS Safari'de sentezi etkinleştirir.
    const s = new SpeechSynthesisUtterance('');
    window.speechSynthesis.speak(s);
  }
}

export function efekt(tur: 'dogru' | 'tamam' | 'tik') {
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
