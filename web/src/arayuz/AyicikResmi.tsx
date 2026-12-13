/**
 * Ana sayfadaki ayıcık öğretmen: 3B rehberle aynı karakterin düz çizimi (beyaz önlük, kırmızı papyon, cepte kalemler).
 * El sallar ve göz kırpar (CSS; hareket azaltma tercihinde durur).
 */
export function AyicikResmi() {
  const tuy = '#c98d5a';
  const tuyKoyu = '#b27747';
  const tuyAcik = '#f2d6b0';
  return (
    <svg className="ayicik-resmi" viewBox="0 0 400 440" role="img" aria-label="Ayıcık öğretmen">
      <defs>
        <radialGradient id="ay-bas" cx="45%" cy="38%" r="65%">
          <stop offset="0%" stopColor="#ddaa78" />
          <stop offset="100%" stopColor={tuy} />
        </radialGradient>
        <linearGradient id="ay-onluk" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="100%" stopColor="#e9eef2" />
        </linearGradient>
      </defs>

      {/* Sol kol (aşağıda) */}
      <g>
        <path d="M112 300 C 92 330, 88 370, 100 396" stroke="url(#ay-onluk)" strokeWidth="44" strokeLinecap="round" fill="none" />
        <circle cx="102" cy="402" r="24" fill={tuy} />
      </g>

      {/* Gövde ve önlük */}
      <path d="M110 280 Q 200 250 290 280 L 312 440 L 88 440 Z" fill="url(#ay-onluk)" />
      <path d="M176 270 L 200 330 L 224 270 Q 240 300 236 440 L 164 440 Q 160 300 176 270 Z" fill={tuyAcik} />
      <path d="M164 272 L 200 336 L 236 272" fill="none" stroke="#dfe5ea" strokeWidth="10" strokeLinejoin="round" />
      {[350, 386, 422].map((y) => (
        <circle key={y} cx="150" cy={y} r="6" fill="#9aa7b4" />
      ))}
      {/* Cep ve kalemler */}
      <rect x="238" y="320" width="44" height="40" rx="8" fill="#eef2f5" stroke="#dfe5ea" strokeWidth="3" />
      <rect x="246" y="296" width="8" height="34" rx="4" fill="#3b82f6" />
      <rect x="262" y="302" width="8" height="28" rx="4" fill="#f5b301" />
      {/* Papyon */}
      <path d="M200 280 L 168 264 Q 160 280 168 296 Z M200 280 L 232 264 Q 240 280 232 296 Z" fill="#e5484d" />
      <circle cx="200" cy="280" r="9" fill="#c93a3f" />

      {/* Sağ kol: el sallar */}
      <g className="ayicik-el">
        <path d="M288 296 C 336 284, 364 250, 368 214" stroke="url(#ay-onluk)" strokeWidth="42" strokeLinecap="round" fill="none" />
        <circle cx="368" cy="200" r="25" fill={tuy} />
        <circle cx="368" cy="204" r="10" fill={tuyAcik} />
      </g>

      {/* Baş */}
      <circle cx="108" cy="78" r="40" fill={tuy} />
      <circle cx="108" cy="80" r="22" fill="#f3b9a5" />
      <circle cx="292" cy="78" r="40" fill={tuy} />
      <circle cx="292" cy="80" r="22" fill="#f3b9a5" />
      <ellipse cx="200" cy="160" rx="128" ry="116" fill="url(#ay-bas)" />
      <ellipse cx="200" cy="200" rx="56" ry="42" fill={tuyAcik} />
      <ellipse cx="200" cy="180" rx="20" ry="14" fill="#3b2a22" />
      <ellipse cx="194" cy="176" rx="6" ry="3.5" fill="#fff" opacity="0.8" />
      <path d="M176 206 Q 200 226 224 206" stroke="#3b2a22" strokeWidth="6" strokeLinecap="round" fill="none" />
      <path d="M200 194 L 200 210" stroke="#3b2a22" strokeWidth="5" strokeLinecap="round" />
      {/* Gözler */}
      <g className="ayicik-goz">
        <ellipse cx="152" cy="146" rx="15" ry="18" fill="#1f1612" />
        <ellipse cx="248" cy="146" rx="15" ry="18" fill="#1f1612" />
        <circle cx="157" cy="139" r="5" fill="#fff" />
        <circle cx="253" cy="139" r="5" fill="#fff" />
      </g>
      <path d="M138 116 Q 152 110 166 116" stroke={tuyKoyu} strokeWidth="6" strokeLinecap="round" fill="none" />
      <path d="M234 116 Q 248 110 262 116" stroke={tuyKoyu} strokeWidth="6" strokeLinecap="round" fill="none" />
      <ellipse cx="122" cy="196" rx="20" ry="12" fill="#ff9e9e" opacity="0.6" />
      <ellipse cx="278" cy="196" rx="20" ry="12" fill="#ff9e9e" opacity="0.6" />
    </svg>
  );
}
