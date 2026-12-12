import { useCallback, useEffect, useState } from 'react';
import { api, ApiHatasi } from '../api/istemci';

/** Panel sekmelerinin ortak yardımcıları. */

export function useIstek<T>(yol: string | null) {
  const [veri, setVeri] = useState<T | null>(null);
  const [hata, setHata] = useState<string | null>(null);
  const yenile = useCallback(() => {
    if (!yol) return;
    api<T>(yol).then(
      (v) => {
        setVeri(v);
        setHata(null);
      },
      (e) => setHata(e instanceof ApiHatasi ? e.message : String(e)),
    );
  }, [yol]);
  useEffect(yenile, [yenile]);
  return { veri, hata, yenile };
}

export function Hata({ mesaj }: { mesaj: string | null }) {
  return mesaj ? <p className="p-hata" role="alert">{mesaj}</p> : null;
}
