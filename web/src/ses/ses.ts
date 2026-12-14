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
  sesiKonumla(a, liste[i]);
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
// Uzamsal ses (VR): öğretmenin sesi ağzından, nesne sesleri düştüğü yerden gelir; baş dönünce ses de döner (HRTF).
// Sistem sesiyle (speechSynthesis) okunan cümleler Web Audio'ya bağlanamaz, onlar düz duyulur.

let uzamsal: { olcek: number } | null = null;
let konusmaPanner: PannerNode | null = null;
let konusmaYeri: [number, number, number] | null = null;
let sonEfektYeri: { p: [number, number, number]; t: number } | null = null;

/** VR oturumunda açılır. olcek: sahne birimi / metre (uzaklık zayıflaması gerçek metreye göre). */
export function uzamsalSes(acik: boolean, olcek = 1) {
  uzamsal = acik ? { olcek } : null;
  konusmaPanner = null;
}

function pannerYap(b: AudioContext, [x, y, z]: [number, number, number]): PannerNode {
  const p = b.createPanner();
  p.panningModel = 'HRTF';
  p.distanceModel = 'inverse';
  p.refDistance = 0.8 * (uzamsal?.olcek ?? 1);
  p.rolloffFactor = 1;
  if (p.positionX) {
    p.positionX.value = x;
    p.positionY.value = y;
    p.positionZ.value = z;
  } else p.setPosition(x, y, z);
  p.connect(b.destination);
  return p;
}

/** Dinleyici = gözlük: kameranın dünya matrisi (her karede). */
export function dinleyiciAyarla(m: ArrayLike<number>) {
  const b = baglam;
  if (!b || !uzamsal) return;
  const l = b.listener;
  const [x, y, z] = [m[12], m[13], m[14]];
  // İleri = -Z sütunu, yukarı = Y sütunu (ölçek normalize).
  const iu = Math.hypot(m[8], m[9], m[10]) || 1;
  const yu = Math.hypot(m[4], m[5], m[6]) || 1;
  const ileri = [-m[8] / iu, -m[9] / iu, -m[10] / iu];
  const yukari = [m[4] / yu, m[5] / yu, m[6] / yu];
  if (l.positionX) {
    const t = b.currentTime;
    l.positionX.setValueAtTime(x, t);
    l.positionY.setValueAtTime(y, t);
    l.positionZ.setValueAtTime(z, t);
    l.forwardX.setValueAtTime(ileri[0], t);
    l.forwardY.setValueAtTime(ileri[1], t);
    l.forwardZ.setValueAtTime(ileri[2], t);
    l.upX.setValueAtTime(yukari[0], t);
    l.upY.setValueAtTime(yukari[1], t);
    l.upZ.setValueAtTime(yukari[2], t);
  } else {
    l.setPosition(x, y, z);
    l.setOrientation(ileri[0], ileri[1], ileri[2], yukari[0], yukari[1], yukari[2]);
  }
}

/** Öğretmenin ağzının yeri (her karede); null = öğretmen yok, ses düz. */
export function konusmaKonumu(p: [number, number, number] | null) {
  konusmaYeri = p;
  const k = konusmaPanner;
  if (!k || !p) return;
  if (k.positionX) {
    k.positionX.value = p[0];
    k.positionY.value = p[1];
    k.positionZ.value = p[2];
  } else k.setPosition(...p);
}

function sesiKonumla(a: HTMLAudioElement, url: string) {
  const b = baglamAl();
  if (!b || !uzamsal || !konusmaYeri) return;
  // Başka kökenden (CORS izni olmayan) kayıt Web Audio'ya bağlanırsa sessiz çalar: onlar düz kalır.
  if (new URL(url, location.href).origin !== location.origin) return;
  try {
    konusmaPanner ??= pannerYap(b, konusmaYeri);
    b.createMediaElementSource(a).connect(konusmaPanner);
  } catch {
    /* bağlanamazsa düz çalar */
  }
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

/** yer: sahnedeki konum (VR'da ses oradan gelir). Doğru/bitiş sesi verilmezse son alma/bırakma yerinden çalar. */
export function efekt(tur: EfektTuru, yer?: { x: number; y: number; z: number } | null) {
  const b = baglamAl();
  if (!b) return;
  efektleriYukle(b);
  let konum: [number, number, number] | null = yer ? [yer.x, yer.y, yer.z] : null;
  if (konum) sonEfektYeri = { p: konum, t: performance.now() };
  else if (sonEfektYeri && performance.now() - sonEfektYeri.t < 3000) konum = sonEfektYeri.p;
  const cikis: AudioNode = uzamsal && konum ? pannerYap(b, konum) : b.destination;
  const tampon = tamponlar.get(tur);
  if (tampon) {
    const kaynak = b.createBufferSource();
    const kazanc = b.createGain();
    kaynak.buffer = tampon;
    kazanc.gain.value = EFEKT_SES[tur];
    kaynak.connect(kazanc).connect(cikis);
    kaynak.onended = () => cikis !== b.destination && cikis.disconnect();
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

// ---------------------------------------------------------------------------
// Ortam sesi (yalnız VR): pencerenin dışından kısık kuş sesleri (Wikimedia Commons, ezwa, kamu malı) ve çok hafif
// oda uğultusu (kodla, kahverengi gürültü). Öğretmen konuşurken kısılır. Duyusal hassasiyet için bilerek kısık.

/** Kuş sesi kazancı (kayıt -23 LUFS'a eşitlendi) ve oda uğultusu kazancı (~-48 dBFS). */
const ORTAM_KUS = 0.35;
const ORTAM_ODA = 0.012;
let ortam: { kazanc: GainNode; kaynaklar: AudioScheduledSourceNode[]; birak: () => void } | null = null;

export function ortamSesiBaslat(pencere: [number, number, number]) {
  const b = baglamAl();
  if (!b || ortam) return;
  const kazanc = b.createGain();
  kazanc.gain.value = 0;
  kazanc.connect(b.destination);
  const kaynaklar: AudioScheduledSourceNode[] = [];

  // Oda uğultusu: kahverengi gürültü, alçak geçiren süzgeçle (2 sn'lik döngü).
  const n = b.sampleRate * 2;
  const tampon = b.createBuffer(1, n, b.sampleRate);
  const v = tampon.getChannelData(0);
  let son = 0;
  for (let i = 0; i < n; i++) {
    son = (son + 0.02 * (Math.random() * 2 - 1)) / 1.02;
    v[i] = son * 3.5;
  }
  const gurultu = b.createBufferSource();
  gurultu.buffer = tampon;
  gurultu.loop = true;
  const suzgec = b.createBiquadFilter();
  suzgec.type = 'lowpass';
  suzgec.frequency.value = 400;
  const odaK = b.createGain();
  odaK.gain.value = ORTAM_ODA;
  gurultu.connect(suzgec).connect(odaK).connect(kazanc);
  gurultu.start();
  kaynaklar.push(gurultu);

  let iptal = false;
  fetch(`${import.meta.env.BASE_URL}ses/ortam/kuslar.m4a`)
    .then((y) => (y.ok ? y.arrayBuffer() : Promise.reject(new Error(String(y.status)))))
    .then((veri) => b.decodeAudioData(veri))
    .then((t) => {
      if (iptal) return;
      const kus = b.createBufferSource();
      kus.buffer = t;
      kus.loop = true;
      const kusK = b.createGain();
      kusK.gain.value = ORTAM_KUS;
      const panner = uzamsal ? pannerYap(b, pencere) : null;
      if (panner) {
        panner.disconnect();
        panner.refDistance = 2.5 * (uzamsal?.olcek ?? 1);
        kus.connect(kusK).connect(panner).connect(kazanc);
      } else kus.connect(kusK).connect(kazanc);
      kus.start();
      kaynaklar.push(kus);
    })
    .catch(() => {});

  // Yavaşça açılır; konuşma sırasında kısılır.
  const ayarla = () => {
    const hedef = konusuyor ? 0.35 : 1;
    kazanc.gain.setTargetAtTime(hedef, b.currentTime, konusuyor ? 0.15 : 0.8);
  };
  kazanc.gain.setTargetAtTime(1, b.currentTime, 1.2);
  const cik = konusmaDinle(ayarla);
  ortam = {
    kazanc,
    kaynaklar,
    birak: () => {
      iptal = true;
      cik();
    },
  };
}

export function ortamSesiDurdur() {
  const o = ortam;
  const b = baglam;
  if (!o || !b) return;
  ortam = null;
  o.birak();
  o.kazanc.gain.setTargetAtTime(0, b.currentTime, 0.2);
  window.setTimeout(() => {
    for (const k of o.kaynaklar) {
      try {
        k.stop();
      } catch {
        /* zaten durdu */
      }
    }
    o.kazanc.disconnect();
  }, 1200);
}
