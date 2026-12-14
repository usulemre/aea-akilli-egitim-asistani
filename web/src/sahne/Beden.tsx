import { useGLTF } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { clone as iskeletKopyala } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { MASA_YUKSEKLIGI, VR_OLCEK } from './vrDurum';
import * as fizik from '../oyun/fizik';
import { avatarEline, avucCercevesi, eklemleriOku, elBaglamasi, JOINTS, parmakKemikleri, parmaklariSar, tuslariUygula, type Tuslar } from './avatarEli';
import { tutusDurusu } from './tutus';
import { nesneBicimi } from './modeller';
import { avuclar, eldeki, vrEller } from './vrEller';

/**
 * VR'da çocuğun kendi bedeni: aşağı bakınca gövdesini, bacaklarını ve ayaklarını görür.
 * Model: Quaternius "Universal Base Characters" (CC0) erkek tabanı; kıyafet köşe rengiyle boyandı (sweatshirt, kot,
 * spor ayakkabı), dokular kaldırıldı (120 KB). Gözlük bacakları görmez: Meta'nın avatarlarındaki gibi tahmin edilir.
 * - Gövde başın altında (baş gizli; içinden görünmesin diye beden biraz geride).
 * - Kollar iki kemikli IK ile takip edilen bileklere uzanır; erişim yetmezse üst kol (sweatshirt kolu) uzar.
 * - Eller avatarın kendi elleri: çocuğun gerçek parmakları (ya da kumanda tuşları) avatarın parmak kemiklerine
 *   aktarılır, tutulan nesneye sarılır (avatarEli.ts).
 * - Ayaklar yere basar; beden 15 cm'den fazla kayınca ya da dönünce adım atılır. Baş alçaksa (oturuyor) dizler bükülür,
 *   ayaklar öne (masanın altına) gider.
 */
const MODEL = `${import.meta.env.BASE_URL}karakter/beden.glb`;
useGLTF.preload(MODEL);

/** Çocuğun boyu (m); model 1,81 m. */
const BOY = 1.4;
const OLCEK = BOY / 1.81;
const ZEMIN = -MASA_YUKSEKLIGI * VR_OLCEK;
/** Gözden Head kemiğine (model metresi): aşağı ve geri. */
const GOZ_ASAGI = 0.12;
const GOZ_GERI = 0.13;
const ADIM_ESIK = 0.15; // m
const ADIM_SURE = 0.32; // sn
/** Parmakların gerçek elden tutuş duruşuna (ve geri) geçiş süresi (sn). */
const GECIS = 0.14;

type Taraf = 'l' | 'r';

function yonelt(kemik: THREE.Object3D, hedefDunya: THREE.Vector3) {
  // Kemiğin +Y ekseni dünyada hedef yöne baksın (en kısa dönüşle).
  kemik.updateWorldMatrix(true, false);
  const p = new THREE.Vector3().setFromMatrixPosition(kemik.matrixWorld);
  const simdi = new THREE.Vector3(0, 1, 0).transformDirection(kemik.matrixWorld);
  const istenen = hedefDunya.clone().sub(p).normalize();
  if (istenen.lengthSq() < 1e-8) return;
  const ek = new THREE.Quaternion().setFromUnitVectors(simdi, istenen);
  const dq = kemik.getWorldQuaternion(new THREE.Quaternion());
  const ebeveyn = kemik.parent!.getWorldQuaternion(new THREE.Quaternion());
  kemik.quaternion.copy(ebeveyn.invert().multiply(ek.multiply(dq)));
  kemik.updateWorldMatrix(false, true);
}

/** İki kemikli IK: kök A, hedef T, uzunluklar; dirsek/diz kutup yönü P tarafına bükülür. Orta eklemi döndürür. */
function ikiKemik(a: THREE.Vector3, t: THREE.Vector3, l1: number, l2: number, p: THREE.Vector3) {
  const d0 = a.distanceTo(t);
  const d = THREE.MathUtils.clamp(d0, Math.abs(l1 - l2) + 1e-4, l1 + l2 - 1e-4);
  const yon = t.clone().sub(a).normalize();
  const x = (l1 * l1 - l2 * l2 + d * d) / (2 * d);
  const h = Math.sqrt(Math.max(0, l1 * l1 - x * x));
  const kutup = p.clone().sub(yon.clone().multiplyScalar(p.dot(yon))).normalize();
  return { orta: a.clone().addScaledVector(yon, x).addScaledVector(kutup, h), uzaklik: d0 };
}

interface Ayak {
  yer: THREE.Vector3;
  bas: THREE.Vector3;
  hedef: THREE.Vector3;
  t: number; // 1 = durağan
}

export function Beden() {
  const { scene } = useGLTF(MODEL);
  const camera = useThree((s) => s.camera);
  const m = useMemo(() => {
    const kok = iskeletKopyala(scene);
    const k: Record<string, THREE.Bone> = {};
    kok.traverse((o) => {
      if ((o as THREE.Bone).isBone) k[o.name] = o as THREE.Bone;
      if ((o as THREE.Mesh).isMesh) {
        const mesh = o as THREE.SkinnedMesh;
        mesh.frustumCulled = false;
        mesh.castShadow = true;
        (mesh.material as THREE.MeshStandardMaterial).vertexColors = true;
      }
    });
    kok.updateMatrixWorld(true);
    const baglama = { l: elBaglamasi(k, 'l', OLCEK), r: elBaglamasi(k, 'r', OLCEK) };
    const dirsekYeri = { l: k.lowerarm_l.position.clone(), r: k.lowerarm_r.position.clone() };
    const temel = new Map<THREE.Bone, THREE.Quaternion>();
    for (const b of Object.values(k)) temel.set(b, b.quaternion.clone());
    const uz = (cocuk: string) => k[cocuk].position.length(); // çocuk kemiğin yerel uzaklığı = ebeveynin uzunluğu
    return {
      kok,
      k,
      temel,
      baglama,
      dirsekYeri,
      parmak: { l: parmakKemikleri(k, 'l'), r: parmakKemikleri(k, 'r') },
      kol: { l1: uz('lowerarm_l'), l2: uz('hand_l') },
      bacak: { l1: uz('calf_l'), l2: uz('foot_l') },
    };
  }, [scene]);

  const grup = useRef<THREE.Group>(null);
  const durum = useMemo(
    () => ({
      yaw: null as number | null,
      ayak: { l: null, r: null } as Record<Taraf, Ayak | null>,
      sira: 'l' as Taraf,
      eklem: { l: JOINTS.map(() => new THREE.Matrix4()), r: JOINTS.map(() => new THREE.Matrix4()) },
      tuslar: { l: { kavrama: 0, tetik: 0, basparmak: 0 }, r: { kavrama: 0, tetik: 0, basparmak: 0 } } as Record<Taraf, Tuslar>,
      /** Tutuş duruşunun ağırlığı (0 gerçek el, 1 tutuş) ve son tutuşun parmak dönüşleri (bırakınca geri geçiş için). */
      agirlik: { l: 0, r: 0 } as Record<Taraf, number>,
      tutus: { l: null, r: null } as Record<Taraf, THREE.Quaternion[] | null>,
      /** Parmak başına serbest mi (nesneye değmeyen parmak gerçek parmağı izler). */
      serbest: { l: [false, false, false, false, false], r: [false, false, false, false, false] } as Record<Taraf, boolean[]>,
    }),
    [],
  );

  useFrame(({ gl }, dt, kare?: XRFrame) => {
    const g = grup.current;
    if (!g) return;
    const s = OLCEK * VR_OLCEK; // model metresi → sahne birimi
    const { k } = m;
    for (const [b, q] of m.temel) {
      b.quaternion.copy(q);
      b.scale.set(1, 1, 1);
    }

    // Baş: gözlüğün konumu ve yatay bakış yönü. Gövde bakışı 35°'den fazla dönünce yavaşça takip eder.
    camera.updateMatrixWorld();
    const goz = new THREE.Vector3().setFromMatrixPosition(camera.matrixWorld);
    const ileri = new THREE.Vector3(0, 0, -1).transformDirection(camera.matrixWorld).setY(0);
    if (ileri.lengthSq() < 1e-6) ileri.set(0, 0, -1);
    ileri.normalize();
    const basYaw = Math.atan2(-ileri.x, -ileri.z);
    if (durum.yaw === null) durum.yaw = basYaw;
    const fark = Math.atan2(Math.sin(basYaw - durum.yaw), Math.cos(basYaw - durum.yaw));
    const olu = 0.6;
    if (Math.abs(fark) > olu) durum.yaw += (fark - Math.sign(fark) * olu) * Math.min(1, 6 * dt);
    const govdeQ = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), durum.yaw);
    const govdeIleri = new THREE.Vector3(0, 0, -1).applyQuaternion(govdeQ);

    // Kök: Head kemiği gözün biraz altında ve gerisinde olacak biçimde. Model +z'ye bakar: 180° çevrilir.
    const headBind = new THREE.Vector3(0, 1.6, -0.017);
    const basHedef = goz.clone().addScaledVector(govdeIleri, -GOZ_GERI * s).add(new THREE.Vector3(0, -GOZ_ASAGI * s, 0));
    g.quaternion.copy(govdeQ).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI));
    g.scale.setScalar(s);
    g.position.copy(basHedef).sub(headBind.clone().multiplyScalar(s).applyQuaternion(g.quaternion));
    // Kalça yerden ne kadar alçak: ayakta 0,95 m (model); oturunca/çömelince azalır.
    const kalcaY = (g.position.y - ZEMIN) / s + 0.949;
    const cokme = THREE.MathUtils.clamp(0.95 - kalcaY, 0, 0.6);
    g.updateMatrixWorld(true);

    // Baş gizli (içinden görünmesin).
    k.Head.scale.setScalar(0.001);

    // --- Bacaklar ---
    const sag = new THREE.Vector3(1, 0, 0).applyQuaternion(govdeQ);
    for (const t of ['l', 'r'] as const) {
      const uyluk = k[`thigh_${t}`];
      const kalca = new THREE.Vector3().setFromMatrixPosition(uyluk.matrixWorld);
      const yan = t === 'l' ? -1 : 1; // model 180° döndü: sol bacak çocuğun solunda
      const istenen = new THREE.Vector3(kalca.x, ZEMIN, kalca.z)
        .addScaledVector(sag, yan * 0.03 * s)
        .addScaledVector(govdeIleri, (cokme * 0.75 + 0.02) * s);
      let a = durum.ayak[t];
      if (!a) a = durum.ayak[t] = { yer: istenen.clone(), bas: istenen.clone(), hedef: istenen.clone(), t: 1 };
      const diger = durum.ayak[t === 'l' ? 'r' : 'l'];
      if (a.t >= 1 && (!diger || diger.t >= 1) && a.yer.distanceTo(istenen) > ADIM_ESIK * s && durum.sira === t) {
        a.bas.copy(a.yer);
        a.hedef.copy(istenen);
        a.t = 0;
        durum.sira = t === 'l' ? 'r' : 'l';
      } else if (a.t >= 1 && a.yer.distanceTo(istenen) > ADIM_ESIK * s && (!diger || diger.t >= 1)) {
        durum.sira = t;
      }
      if (a.t < 1) {
        a.t = Math.min(1, a.t + dt / ADIM_SURE);
        const e = a.t * a.t * (3 - 2 * a.t);
        a.yer.lerpVectors(a.bas, a.hedef, e);
        a.yer.y = ZEMIN + Math.sin(a.t * Math.PI) * 0.07 * s;
      }
      const ayakBileği = a.yer.clone().add(new THREE.Vector3(0, 0.085 * s, 0));
      const l1 = m.bacak.l1 * s;
      const l2 = m.bacak.l2 * s;
      const { orta } = ikiKemik(kalca, ayakBileği, l1, l2, govdeIleri.clone().add(new THREE.Vector3(0, 0.2, 0)));
      yonelt(uyluk, orta);
      yonelt(k[`calf_${t}`], ayakBileği);
      // Ayak öne ve hafif aşağı baksın.
      yonelt(k[`foot_${t}`], ayakBileği.clone().addScaledVector(govdeIleri, 0.15 * s).add(new THREE.Vector3(0, -0.06 * s, 0)));
    }

    // --- Kollar ---
    for (const t of ['l', 'r'] as const) {
      const ust = k[`upperarm_${t}`];
      const omuz = new THREE.Vector3().setFromMatrixPosition(ust.matrixWorld);
      const el = vrEller[t === 'l' ? 'left' : 'right'];
      const l1 = m.kol.l1 * s;
      const l2 = m.kol.l2 * s;
      const yan = t === 'l' ? -1 : 1;
      const hedef = el.var
        ? el.bilek.clone()
        : omuz.clone().add(new THREE.Vector3(0, -(l1 + l2) * 0.97, 0)).addScaledVector(govdeIleri, 0.05 * s).addScaledVector(sag, yan * 0.04 * s);
      const kutup = new THREE.Vector3(0, -1, 0).addScaledVector(sag, yan * 0.6).addScaledVector(govdeIleri, -0.4);
      const { orta, uzaklik } = ikiKemik(omuz, hedef, l1, l2, kutup);
      yonelt(ust, orta);
      const alt = k[`lowerarm_${t}`];
      // Erişim yetmezse üst kol uzar: dirsek kol ekseninde kayar, esneyen yer sweatshirt kolu olur (bilek ve el
      // biçimi bozulmaz).
      alt.position.copy(m.dirsekYeri[t]);
      const fazla = uzaklik - (l1 + l2);
      if (fazla > 0) alt.position.y += fazla / s;
      alt.updateWorldMatrix(false, false);
      yonelt(alt, hedef);
      // Parmaklar: gerçek eklemlerden ya da kumanda tuşlarından.
      const uzay = gl.xr.getReferenceSpace();
      const koken = camera.parent?.matrixWorld;
      if (el.var && el.kaynak && kare && uzay && koken) {
        const ms = durum.eklem[t];
        const kumanda = !el.kaynak.hand;
        if (eklemleriOku(el.kaynak, kare, uzay, koken, m.baglama[t], durum.tuslar[t], dt, ms)) {
          if (kumanda) tuslariUygula(ms, durum.tuslar[t]);
          avatarEline(k, t, ms, m.baglama[t]);
          // Avuç (tutulan nesne buraya oturur) ve tutulan nesneye sarılan parmaklar.
          const taraf = t === 'l' ? 'left' : 'right';
          avucCercevesi(k, t, s, avuclar[taraf]);
          avuclar[taraf].zaman = performance.now();
          // Tutuş: parmaklar gerçek elden tutuş duruşuna GECIS saniyede yumuşakça geçer, bırakınca geri döner.
          const kemikler = m.parmak[t];
          const izlenen = kemikler.map((b) => b.quaternion.clone());
          const tut = eldeki[taraf];
          const p = tut && fizik.konumAl(tut.id);
          const q = tut && fizik.donusAl(tut.id);
          const tutuyor = !!(tut && p && q);
          if (tut && p && q) {
            const bicim = nesneBicimi(tut.tur);
            const n3 = { bicim, konum: new THREE.Vector3(p.x, p.y, p.z), donus: new THREE.Quaternion(q.x, q.y, q.z, q.w) };
            durum.serbest[t] = parmaklariSar(k, t, m.temel, n3, avuclar[taraf], s, tutusDurusu(bicim), izlenen);
            durum.tutus[t] = kemikler.map((b) => b.quaternion.clone());
          }
          durum.agirlik[t] = THREE.MathUtils.clamp(durum.agirlik[t] + (tutuyor ? dt : -dt) / GECIS, 0, 1);
          const w = THREE.MathUtils.smoothstep(durum.agirlik[t], 0, 1);
          const hedef = durum.tutus[t];
          // Kilitli parmak tutuşa geçer; serbest/sınırlı parmak tutarken hesaplandığı gibi (gerçek parmak) kalır, bırakınca
          // zaten gerçek parmaktadır.
          kemikler.forEach((b, i) => {
            const serbestParmak = durum.serbest[t][Math.floor(i / 3)];
            if (serbestParmak && tutuyor) return;
            b.quaternion.copy(izlenen[i]).slerp(hedef && !serbestParmak ? hedef[i] : izlenen[i], hedef ? w : 0);
          });
        }
      }
    }
  });

  return (
    <group ref={grup}>
      <primitive object={m.kok} />
    </group>
  );
}
