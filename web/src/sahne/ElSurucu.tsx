import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import * as fizik from '../oyun/fizik';
import { BEKLEME_MS, BEKLEME_PX, elDurumu } from '../oyun/elDurumu';
import type { Oyun } from '../oyun/oyun';

const MIKNATIS_YARICAP = 1.5;
const NORMAL_YARICAP = 0.75;

/**
 * Kamera elini 3D sahneye bağlar (Canvas içinde). Fare ile aynı motor metotlarını çağırır:
 * imlecin yakınındaki nesne vurgulanır, çimdik = tut/seç, el açılınca = bırak (en yakın kaba).
 * Nesne seçimi ışın değil ekran mesafesiyle yapılır: el titrese de küçük nesneler kolay yakalanır.
 */
export function ElSurucu({ oyun }: { oyun: Oyun }) {
  const { camera, gl } = useThree();
  const duzlem = useMemo(() => new THREE.Plane(new THREE.Vector3(0, 1, 0), -fizik.TUTMA_Y), []);
  const isin = useMemo(() => new THREE.Raycaster(), []);
  const ndc = useMemo(() => new THREE.Vector2(), []);
  const nokta = useMemo(() => new THREE.Vector3(), []);
  const v = useMemo(() => new THREE.Vector3(), []);
  const bekleme = useRef<{ x: number; y: number; t: number; hedef: string | null }>({ x: 0, y: 0, t: 0, hedef: null });

  useFrame(() => {
    if (!elDurumu.aktif) return;
    const d = oyun.al();
    const im = elDurumu.imlec;
    const r = gl.domElement.getBoundingClientRect();
    const yaricap = oyun.etkinlik.zorluk.miknatis ? MIKNATIS_YARICAP : NORMAL_YARICAP;

    let hover: string | null = null;
    if (im && !d.tutulan) {
      // Ekranda imlece en yakın (ve yeterince yakın) nesne.
      const sinir = Math.max(70, Math.min(r.width, r.height) * 0.09);
      let enIyi = sinir;
      for (const n of oyun.etkinlik.nesneler) {
        if (n.id in d.yerlesen) continue;
        const p = fizik.konumAl(n.id);
        if (!p) continue;
        v.set(p.x, p.y, p.z).project(camera);
        const sx = r.left + ((v.x + 1) / 2) * r.width;
        const sy = r.top + ((1 - v.y) / 2) * r.height;
        const m = Math.hypot(sx - im.x, sy - im.y);
        if (m < enIyi) {
          enIyi = m;
          hover = n.id;
        }
      }
      oyun.isaret(hover);
    }
    elDurumu.hover = hover;

    // Tutulan nesne imleci izler; altındaki kap vurgulanır.
    if (im && d.tutulan) {
      ndc.set(((im.x - r.left) / r.width) * 2 - 1, -((im.y - r.top) / r.height) * 2 + 1);
      isin.setFromCamera(ndc, camera);
      if (isin.ray.intersectPlane(duzlem, nokta)) fizik.tasi(d.tutulan, nokta.x, nokta.z);
      oyun.kapIsaret(fizik.enYakinKap(d.tutulan, yaricap));
    }

    // Bekleyerek seçim: imleç bir nesnenin (ya da tutarken bir kabın) üstünde yeterince durursa tut/bırak.
    let olaylar = elDurumu.olaylar.splice(0);
    if (elDurumu.beklemeAcik && im) {
      const hedef = d.tutulan ? (fizik.enYakinKap(d.tutulan, yaricap) ? `kap:${oyun.al().kapOdak}` : null) : hover;
      const b = bekleme.current;
      const now = performance.now();
      if (hedef !== b.hedef || Math.hypot(im.x - b.x, im.y - b.y) > BEKLEME_PX) {
        bekleme.current = { x: im.x, y: im.y, t: now, hedef };
      }
      const oran = hedef ? Math.min(1, (now - bekleme.current.t) / BEKLEME_MS) : 0;
      elDurumu.bekleme = oran;
      if (oran >= 1) {
        olaylar = [...olaylar, d.tutulan ? 'birak' : 'tut'];
        bekleme.current = { x: im.x, y: im.y, t: now + 600, hedef }; // art arda tetiklenmesin
      }
    } else {
      elDurumu.bekleme = 0;
    }

    for (const o of olaylar) {
      const s = oyun.al();
      if (o === 'tut' && !s.tutulan && hover) {
        oyun.girdiBildir('kamera_el');
        if (oyun.etkinlik.sablon === 'bul') oyun.sec(hover);
        else oyun.tut(hover);
      } else if (o === 'birak' && s.tutulan) {
        oyun.girdiBildir('kamera_el');
        oyun.birak(fizik.enYakinKap(s.tutulan, yaricap));
      }
    }
  });

  return null;
}
