/**
 * Model sürümü imzası (Ed25519, WebCrypto).
 *
 * Yönetici: özel anahtar tarayıcıda üretilir, DIŞA AKTARILAMAZ (extractable: false) ve IndexedDB'de durur.
 * Sunucu yalnız açık anahtarı bilir. Sunucu ele geçirilse bile sahte model imzalanamaz.
 *
 * Öğrenci cihazı: imzayı, derlemeye gömülü açık anahtarla (VITE_AEA_IMZA_ANAHTARI) doğrular. Gömülü anahtar
 * yoksa (yerel geliştirme) ilk görülen anahtar cihaza sabitlenir (TOFU): sonradan değişen anahtar reddedilir.
 */

const VT = 'aea-imza';
const DEPO = 'anahtar';
const ALG = { name: 'Ed25519' } as const;

const b64 = (b: ArrayBuffer) => btoa(String.fromCharCode(...new Uint8Array(b)));
const b64Coz = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

export const imzaDestekleniyor = () => typeof crypto !== 'undefined' && !!crypto.subtle;

function vt(): Promise<IDBDatabase> {
  return new Promise((coz, red) => {
    const r = indexedDB.open(VT, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(DEPO);
    r.onsuccess = () => coz(r.result);
    r.onerror = () => red(r.error);
  });
}

async function depo<T>(kip: IDBTransactionMode, is: (s: IDBObjectStore) => IDBRequest): Promise<T> {
  const d = await vt();
  return new Promise((coz, red) => {
    const r = is(d.transaction(DEPO, kip).objectStore(DEPO));
    r.onsuccess = () => coz(r.result as T);
    r.onerror = () => red(r.error);
  });
}

/** Bu tarayıcıdaki yönetici anahtarı (yoksa null). */
export async function yerelAnahtar(): Promise<{ ozel: CryptoKey; acik: string } | null> {
  return (await depo<{ ozel: CryptoKey; acik: string } | undefined>('readonly', (s) => s.get('yonetici'))) ?? null;
}

/** Yeni anahtar çifti üretir, özel anahtarı bu tarayıcıda saklar; açık anahtarı (base64, 32 bayt) döndürür. */
export async function anahtarUret(): Promise<string> {
  const cift = (await crypto.subtle.generateKey(ALG, false, ['sign', 'verify'])) as CryptoKeyPair;
  const acik = b64(await crypto.subtle.exportKey('raw', cift.publicKey));
  await depo('readwrite', (s) => s.put({ ozel: cift.privateKey, acik }, 'yonetici'));
  return acik;
}

export async function imzala(metin: string): Promise<string> {
  const a = await yerelAnahtar();
  if (!a) throw new Error('Bu tarayıcıda imza anahtarı yok');
  return b64(await crypto.subtle.sign(ALG, a.ozel, new TextEncoder().encode(metin)));
}

export async function dogrula(acikB64: string, metin: string, imzaB64: string): Promise<boolean> {
  try {
    const k = await crypto.subtle.importKey('raw', b64Coz(acikB64), ALG, false, ['verify']);
    return await crypto.subtle.verify(ALG, k, b64Coz(imzaB64), new TextEncoder().encode(metin));
  } catch {
    return false;
  }
}

const SABIT = 'aea.imzaAnahtari';

/** Öğrenci cihazının güvendiği açık anahtar: derlemeye gömülü olan; yoksa cihaza sabitlenmiş olan. */
export function guvenilenAnahtar(sunucudaki: string | null): string | null {
  const gomulu = import.meta.env.VITE_AEA_IMZA_ANAHTARI as string | undefined;
  if (gomulu) return gomulu;
  const sabit = localStorage.getItem(SABIT);
  if (sabit) return sabit;
  if (sunucudaki) {
    console.warn('[AEA] Gömülü imza anahtarı yok; sunucudaki anahtar bu cihaza sabitlendi (yalnız geliştirme için).');
    localStorage.setItem(SABIT, sunucudaki);
  }
  return sunucudaki;
}

/** Yarım duyarlıklı (float16, küçük uçlu) diziyi Float32'ye çevirir. */
export function f16Coz(b: Uint8Array): Float32Array {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const o = new Float32Array(b.byteLength / 2);
  for (let i = 0; i < o.length; i++) {
    const h = v.getUint16(i * 2, true);
    const s = h & 0x8000 ? -1 : 1;
    const e = (h >> 10) & 0x1f;
    const m = h & 0x3ff;
    o[i] = e === 0 ? s * 2 ** -14 * (m / 1024) : e === 31 ? (m ? NaN : s * Infinity) : s * 2 ** (e - 15) * (1 + m / 1024);
  }
  return o;
}

export async function sha256(b: ArrayBuffer): Promise<string> {
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', b)), (x) => x.toString(16).padStart(2, '0')).join('');
}

export { b64Coz };
