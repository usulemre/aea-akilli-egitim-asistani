import { useFrame } from '@react-three/fiber';
import { BallCollider, RigidBody, type RapierRigidBody } from '@react-three/rapier';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useDurum, type Oyun } from '../oyun/oyun';
import { dinleyiciAyarla, ortamSesiBaslat, ortamSesiDurdur, uzamsalSes } from '../ses/ses';
import { titret, vrEller } from './vrEller';
import { MASA_YUKSEKLIGI, VR_OLCEK } from './vrDurum';

/** Sol duvardaki pencerelerin dışı (kuş sesleri buradan gelir): sahne birimi. */
const PENCERE: [number, number, number] = [-4 * VR_OLCEK, (1.5 - MASA_YUKSEKLIGI) * VR_OLCEK, -0.6 * VR_OLCEK];

/**
 * VR'da "oradayım" hissi için duyular (yalnız VR oturumunda kurulur):
 * - Uzamsal ses: dinleyici gözlüğün kendisi; öğretmenin sesi ağzından, nesne sesleri bulunduğu yerden gelir.
 * - Titreşim: doğru yerleştirmede son kullanılan kumanda titrer (alma/bırakma titreşimi tutma kodunda).
 * - Ortam: pencerenin dışından kısık kuş sesleri ve hafif oda uğultusu (öğretmen konuşurken kısılır).
 * - Giriş: VR açılınca görüntü siyahtan yumuşakça açılır (ani geçiş rahatsız eder).
 */
export function VrDuyular({ oyun }: { oyun: Oyun }) {
  useEffect(() => {
    uzamsalSes(true, VR_OLCEK);
    ortamSesiBaslat(PENCERE);
    return () => {
      ortamSesiDurdur();
      uzamsalSes(false);
    };
  }, []);

  const mesaj = useDurum(oyun, (d) => d.mesaj);
  useEffect(() => {
    if (mesaj?.tur === 'dogru') titret(null, 0.8, 140);
    else if (mesaj?.tur === 'ara_dogru') titret(null, 0.5, 70);
  }, [mesaj]);

  const perde = useRef<THREE.Mesh>(null);
  const malzeme = useMemo(
    () => new THREE.MeshBasicMaterial({ color: '#000', transparent: true, opacity: 1, side: THREE.BackSide, depthTest: false, depthWrite: false }),
    [],
  );
  const acilis = useRef(0);
  useFrame(({ camera }, dt) => {
    camera.updateMatrixWorld();
    dinleyiciAyarla(camera.matrixWorld.elements);
    const p = perde.current;
    if (!p || !p.visible) return;
    acilis.current += dt;
    // İlk kareler poz gelene kadar siyah; sonra ~0,8 sn'de açılır.
    malzeme.opacity = Math.max(0, Math.min(1, 1 - (acilis.current - 0.25) / 0.8));
    camera.getWorldPosition(p.position);
    if (malzeme.opacity <= 0) p.visible = false;
  });
  return (
    <mesh ref={perde} material={malzeme} renderOrder={9999} frustumCulled={false}>
      <sphereGeometry args={[0.3 * VR_OLCEK, 16, 12]} />
    </mesh>
  );
}

/** Avuç küresinin yarıçapı (m): tutarken nesneyi itmesin diye küçük, avucun ortasında. */
const AVUC_R = 0.022;
const KUMANDA_R = 0.035;

/**
 * Elle itme: iki avuca (kumandada kavrama noktasına) görünmez kinematik küreler. Masadaki nesnelere elle
 * dokununca itilirler, top yuvarlanır. Bir nesne tutulurken kapalı (tutma ile karışmasın).
 */
export function ElCarpistiricilari({ oyun }: { oyun: Oyun }) {
  return (
    <>
      <AvucGovdesi taraf="left" oyun={oyun} />
      <AvucGovdesi taraf="right" oyun={oyun} />
    </>
  );
}

const SAKLI = { x: 0, y: -60, z: 0 };

function AvucGovdesi({ taraf, oyun }: { taraf: 'left' | 'right'; oyun: Oyun }) {
  const rb = useRef<RapierRigidBody>(null);
  const gizli = useRef(true);
  const onceki = useMemo(() => new THREE.Vector3(), []);
  useFrame(() => {
    const g = rb.current;
    if (!g) return;
    const e = vrEller[taraf];
    const kapali = !e.var || oyun.al().tutulan !== null;
    if (kapali) {
      if (!gizli.current) g.setTranslation(SAKLI, true);
      gizli.current = true;
      return;
    }
    const p = e.avuc;
    // Gizliden gelirken ya da bir karede 6 cm'den fazla sıçrarsa (takip kopması, ~4 m/sn üstü) itmeden yer değiştir:
    // yoldaki nesneleri savurmasın. Normal el hızında nazikçe iter.
    if (gizli.current || onceki.distanceTo(p) > 0.06 * VR_OLCEK) g.setTranslation(p, true);
    else g.setNextKinematicTranslation(p);
    onceki.copy(p);
    gizli.current = false;
  });
  const r = (vrEller[taraf].kumanda ? KUMANDA_R : AVUC_R) * VR_OLCEK;
  return (
    <RigidBody ref={rb} type="kinematicPosition" colliders={false} position={[SAKLI.x, SAKLI.y, SAKLI.z]}>
      <BallCollider args={[r]} friction={0.8} />
    </RigidBody>
  );
}
