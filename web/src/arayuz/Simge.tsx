import type { Sablon } from '../etkinlik/sema';

/**
 * Arayüz simgeleri ve etkinlik resimleri: hepsi bu projede çizilmiş SVG (emoji yok; her cihazda aynı görünür).
 * Simgeler 24×24 çizgi; resimler şablona göre renkli, 120×96.
 */

type SimgeAdi =
  | 'ev'
  | 'el'
  | 'vr'
  | 'ses'
  | 'oyna'
  | 'geri'
  | 'tekrar'
  | 'okul'
  | 'ogretmen'
  | 'tarama'
  | 'yildiz'
  | 'kamera'
  | 'bilgi';

const YOLLAR: Record<SimgeAdi, string> = {
  ev: 'M3 10.5 12 3l9 7.5M5.5 8.6V20h13V8.6M10 20v-5.5h4V20',
  el: 'M8 13V5.5a1.5 1.5 0 0 1 3 0V11m0-6.5v-1a1.5 1.5 0 0 1 3 0V11m0-6a1.5 1.5 0 0 1 3 0v7m0-3.5a1.5 1.5 0 0 1 3 0V15a7 7 0 0 1-7 7h-1.2a6 6 0 0 1-4.6-2.2L4.3 16a1.6 1.6 0 0 1 2.4-2.1L8 15.5',
  vr: 'M3 8.5A2.5 2.5 0 0 1 5.5 6h13A2.5 2.5 0 0 1 21 8.5v6a2.5 2.5 0 0 1-2.5 2.5h-3.2l-2-2.4a1.6 1.6 0 0 0-2.6 0l-2 2.4H5.5A2.5 2.5 0 0 1 3 14.5zM7.5 11.5h.01M16.5 11.5h.01',
  ses: 'M4 9.5h3.5L12 5.5v13l-4.5-4H4zM15.5 9a4 4 0 0 1 0 6M18.5 6.5a7.5 7.5 0 0 1 0 11',
  oyna: 'M8 5.5v13l10.5-6.5z',
  geri: 'M15 5l-7 7 7 7',
  tekrar: 'M4 12a8 8 0 0 1 13.7-5.6L20 8.5M20 4v4.5h-4.5M20 12a8 8 0 0 1-13.7 5.6L4 15.5M4 20v-4.5h4.5',
  okul: 'M3 9.5 12 5l9 4.5-9 4.5zM7 11.5V16c0 1.4 2.2 2.5 5 2.5s5-1.1 5-2.5v-4.5M21 9.5V15',
  ogretmen: 'M12 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM5 20.5a7 7 0 0 1 14 0',
  tarama: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8z',
  yildiz: 'm12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z',
  kamera: 'M4 8.5A1.5 1.5 0 0 1 5.5 7h2.3l1.5-2h5.4l1.5 2h2.3A1.5 1.5 0 0 1 20 8.5v9a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 17.5zM12 16.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z',
  bilgi: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 11v5.5M12 7.5h.01',
};

export function Simge({ ad, boyut = 28, dolu = false }: { ad: SimgeAdi; boyut?: number; dolu?: boolean }) {
  return (
    <svg
      className="simge"
      width={boyut}
      height={boyut}
      viewBox="0 0 24 24"
      fill={dolu ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d={YOLLAR[ad]} />
    </svg>
  );
}

/** Şablona göre kartın renk teması (arka plan, vurgu). */
export const SABLON_RENGI: Record<Sablon, { zemin: string; vurgu: string }> = {
  bul: { zemin: '#fff1e6', vurgu: '#e8590c' },
  tasi: { zemin: '#e7f5ff', vurgu: '#1c7ed6' },
  siniflandir: { zemin: '#fff0f3', vurgu: '#d6336c' },
  goster: { zemin: '#f3f0ff', vurgu: '#7048e8' },
  delik: { zemin: '#ebfbee', vurgu: '#2f9e44' },
  ust_uste: { zemin: '#fff9db', vurgu: '#e67700' },
  eslestir: { zemin: '#e6fcf5', vurgu: '#0c8599' },
};

const GOLGE = <ellipse cx="60" cy="86" rx="40" ry="5" fill="#000" opacity="0.07" />;

/** Etkinlik kartındaki resim: şablonu anlatan sade bir çizim. Rafa taşıma etkinliğinde raf çizilir. */
export function EtkinlikResmi({ sablon, raf = false }: { sablon: Sablon; raf?: boolean }) {
  const r = SABLON_RENGI[sablon] ?? SABLON_RENGI.tasi;
  return (
    <svg className="etkinlik-resmi" viewBox="0 0 120 96" aria-hidden="true" focusable="false">
      {GOLGE}
      {sablon === 'bul' && (
        <>
          <circle cx="30" cy="66" r="14" fill="#74c0fc" />
          <rect x="78" y="52" width="26" height="26" rx="4" fill="#ffd43b" />
          <path d="M60 30 78 62H42z" fill={r.vurgu} />
          <circle cx="72" cy="36" r="13" fill="none" stroke="#343a40" strokeWidth="5" />
          <path d="m81 46 10 11" stroke="#343a40" strokeWidth="6" strokeLinecap="round" />
        </>
      )}
      {sablon === 'tasi' && !raf && (
        <>
          <path d="M66 54h44l-6 30H72z" fill="#a9733f" />
          <path d="M66 54h44" stroke="#7a4f27" strokeWidth="4" strokeLinecap="round" />
          <path d="M72 64h32M74 74h28" stroke="#7a4f27" strokeWidth="2" opacity="0.6" />
          <circle cx="32" cy="58" r="20" fill="#fff" stroke="#ced4da" strokeWidth="2" />
          <path d="M20 50c6 4 6 12 0 16M44 50c-6 4-6 12 0 16" stroke="#e03131" strokeWidth="2" fill="none" />
          <path d="M46 30c10-10 26-10 34 4" stroke={r.vurgu} strokeWidth="4" fill="none" strokeDasharray="2 7" strokeLinecap="round" />
          <path d="m80 26 2 10-10-1" stroke={r.vurgu} strokeWidth="4" fill="none" strokeLinecap="round" strokeLinejoin="round" />
        </>
      )}
      {sablon === 'tasi' && raf && (
        <>
          <rect x="18" y="36" width="84" height="7" rx="2" fill="#a9733f" />
          <rect x="22" y="43" width="6" height="40" fill="#8b5e34" />
          <rect x="92" y="43" width="6" height="40" fill="#8b5e34" />
          <rect x="18" y="74" width="84" height="7" rx="2" fill="#a9733f" />
          <path d="M60 14c-9-5-20 2-17 13 2 7 9 9 17 7 8 2 15 0 17-7 3-11-8-18-17-13z" fill="#e03131" />
          <path d="M60 14c0-4 2-7 5-8" stroke="#5c3d1e" strokeWidth="3" strokeLinecap="round" />
          <path d="M64 10c4-3 9-2 10 1-4 2-8 2-10-1z" fill="#40c057" />
        </>
      )}
      {sablon === 'siniflandir' && (
        <>
          <path d="M60 52h50l-5 32H65z" fill={r.vurgu} opacity="0.85" />
          <path d="M60 52h50" stroke="#a61e4d" strokeWidth="4" strokeLinecap="round" />
          <rect x="12" y="50" width="22" height="22" rx="4" fill="#e03131" />
          <circle cx="44" cy="38" r="11" fill="#e03131" />
          <rect x="22" y="22" width="18" height="18" rx="4" fill="#4dabf7" />
          <path d="M80 24 92 44H68z" fill="#e03131" />
        </>
      )}
      {sablon === 'goster' && (
        <>
          <rect x="10" y="30" width="62" height="44" rx="10" fill={r.vurgu} />
          <rect x="26" y="22" width="20" height="10" rx="3" fill={r.vurgu} />
          <circle cx="41" cy="52" r="15" fill="#fff" />
          <circle cx="41" cy="52" r="9" fill="#343a40" />
          <path d="M92 38c-8-5-18 2-15 12 2 7 8 9 15 7 7 2 13 0 15-7 3-10-7-17-15-12z" fill="#e03131" />
          <path d="M92 38c0-4 2-6 5-7" stroke="#5c3d1e" strokeWidth="3" strokeLinecap="round" />
        </>
      )}
      {sablon === 'delik' && (
        <>
          <rect x="14" y="44" width="92" height="38" rx="8" fill="#8ce99a" />
          <rect x="14" y="44" width="92" height="10" rx="5" fill={r.vurgu} />
          <circle cx="36" cy="66" r="9" fill="#2b8a3e" />
          <path d="m60 57 10 17H50z" fill="#2b8a3e" />
          <rect x="78" y="58" width="16" height="16" rx="2" fill="#2b8a3e" />
          <path d="m60 14 12 20H48z" fill="#fab005" />
          <path d="M60 36v4" stroke="#495057" strokeWidth="3" strokeLinecap="round" strokeDasharray="1 5" />
        </>
      )}
      {sablon === 'ust_uste' && (
        <>
          <rect x="38" y="58" width="28" height="26" rx="4" fill="#4dabf7" />
          <rect x="64" y="58" width="28" height="26" rx="4" fill="#e03131" />
          <rect x="51" y="33" width="28" height="26" rx="4" fill="#fab005" />
          <rect x="56" y="8" width="26" height="24" rx="4" fill="#40c057" transform="rotate(8 69 20)" />
        </>
      )}
      {sablon === 'eslestir' && (
        <>
          <rect x="8" y="22" width="38" height="54" rx="8" fill="#fff" stroke={r.vurgu} strokeWidth="4" transform="rotate(-6 27 49)" />
          <rect x="74" y="22" width="38" height="54" rx="8" fill="#fff" stroke={r.vurgu} strokeWidth="4" transform="rotate(6 93 49)" />
          <path d="m27 37 3.6 7.3 8 1.2-5.8 5.6 1.4 8-7.2-3.8-7.2 3.8 1.4-8-5.8-5.6 8-1.2z" fill="#fab005" />
          <path d="m93 37 3.6 7.3 8 1.2-5.8 5.6 1.4 8-7.2-3.8-7.2 3.8 1.4-8-5.8-5.6 8-1.2z" fill="#fab005" />
          <path d="M53 44h14M53 54h14" stroke={r.vurgu} strokeWidth="5" strokeLinecap="round" />
        </>
      )}
    </svg>
  );
}
