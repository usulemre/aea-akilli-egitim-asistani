/**
 * Öğrenci tercih profili (öğretmen panelinden ayarlanır; tanı/engel bilgisi değil, yalnız nasıl oynadığı).
 * Girişte sunucudan gelir, cihazda saklanır: çevrimdışı da aynı ayarlarla oynar. Giriş yoksa cihazdaki yerel seçim geçerli.
 */
import type { Etkinlik } from '../etkinlik/sema';
import { konusmaHiziAyarla } from '../ses/ses';
import { elTercihiKaydet } from './elTercihi';

export interface Profil {
  girdi: 'standart' | 'tarama' | 'el';
  tarama_ms: number;
  zorluk: 'destekli' | 'standart' | 'bagimsiz';
  ses_hizi: number;
  el: { taraf: 'herhangi' | 'sag' | 'sol'; bekleyerek: boolean };
  /** Yönergeyi söyleyen rehber karakter görünsün mü. */
  rehber: boolean;
}

export const VARSAYILAN_PROFIL: Profil = {
  girdi: 'standart',
  tarama_ms: 2000,
  zorluk: 'standart',
  ses_hizi: 0.95,
  el: { taraf: 'herhangi', bekleyerek: false },
  rehber: true,
};

const ANAHTAR = 'aea.profil';
type Dinleyici = (p: Profil) => void;
const dinleyiciler = new Set<Dinleyici>();

export function profilAl(): Profil {
  try {
    const p = JSON.parse(localStorage.getItem(ANAHTAR) ?? '{}');
    return { ...VARSAYILAN_PROFIL, ...p, el: { ...VARSAYILAN_PROFIL.el, ...p.el } };
  } catch {
    return VARSAYILAN_PROFIL;
  }
}

/** Profili kaydeder ve hemen uygular. null: profili sil (çıkış). */
export function profilUygula(p: Partial<Profil> | null) {
  if (p === null) localStorage.removeItem(ANAHTAR);
  else localStorage.setItem(ANAHTAR, JSON.stringify({ ...profilAl(), ...p }));
  const s = profilAl();
  konusmaHiziAyarla(s.ses_hizi);
  elTercihiKaydet({ el: s.el.taraf, bekleyerek: s.el.bekleyerek });
  if (s.girdi === 'el') localStorage.setItem('aea.elModu', '1');
  for (const d of dinleyiciler) d(s);
}

export function profilDinle(d: Dinleyici): () => void {
  dinleyiciler.add(d);
  return () => dinleyiciler.delete(d);
}

/**
 * Zorluk profilini etkinliğe uygular (etkinliğin kendisi değişmez).
 * destekli: mıknatıs açık, ipucu yarı sürede · bagimsiz: mıknatıs kapalı, ipucu iki kat geç.
 */
export function zorlukUygula(e: Etkinlik, p: Profil = profilAl()): Etkinlik {
  if (p.zorluk === 'standart') return e;
  const z = e.zorluk;
  const zorluk =
    p.zorluk === 'destekli'
      ? { miknatis: true, ipucu_sn: Math.max(6, Math.round(z.ipucu_sn / 2)) }
      : { miknatis: false, ipucu_sn: z.ipucu_sn * 2 };
  return { ...e, zorluk };
}
