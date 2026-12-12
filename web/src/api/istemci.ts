/** AEA API istemcisi. Aynı kökenden (/api) çalışır; geliştirmede Vite, yayında ters vekil yönlendirir. */

export class ApiHatasi extends Error {
  constructor(
    readonly durum: number,
    mesaj: string,
  ) {
    super(mesaj);
  }
}

export async function api<T>(yol: string, secenek: { method?: string; govde?: unknown } = {}): Promise<T> {
  const method = secenek.method ?? (secenek.govde === undefined ? 'GET' : 'POST');
  let y: Response;
  try {
    y = await fetch(yol, {
      method,
      credentials: 'same-origin',
      headers: {
        ...(secenek.govde !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...(method !== 'GET' ? { 'X-AEA': '1' } : {}),
      },
      body: secenek.govde !== undefined ? JSON.stringify(secenek.govde) : undefined,
    });
  } catch {
    throw new ApiHatasi(0, 'Sunucuya ulaşılamıyor. İnternet bağlantısını kontrol edin.');
  }
  const veri = y.headers.get('content-type')?.includes('json') ? await y.json() : null;
  if (!y.ok) {
    const d = veri?.detail;
    const mesaj = typeof d === 'string' ? d : Array.isArray(d) ? d.map((x: { msg: string }) => x.msg).join('; ') : y.statusText;
    throw new ApiHatasi(y.status, mesaj);
  }
  return veri as T;
}

export type Rol = 'ogrenci' | 'ogretmen' | 'yonetici';
export interface Ben {
  tur: Rol;
  id: number;
  ad: string;
  /** Yalnız öğrenci: öğretmenin ayarladığı tercih profili. */
  tercihler?: import('../arayuz/profil').Profil;
}

/** Oturum bilgisi. null: giriş yok. 'ulasilamadi': sunucuya erişilemedi (çevrimdışı olabilir). */
export async function beniAl(): Promise<Ben | null | 'ulasilamadi'> {
  try {
    return await api<Ben>('/api/hesap/ben');
  } catch (e) {
    if (e instanceof ApiHatasi && e.durum === 401) return null;
    if (e instanceof ApiHatasi && (e.durum === 0 || e.durum >= 500)) return 'ulasilamadi';
    throw e;
  }
}

export const cikisYap = () => api('/api/hesap/cikis', { govde: {} });
