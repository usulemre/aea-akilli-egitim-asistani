/**
 * Kamerayla el kontrolü (MediaPipe Hand Landmarker, 21 eklem). Görüntü yalnız bu cihazda işlenir.
 *
 * Hareket sözlüğü Quest el takibiyle aynıdır (PLAN §12):
 *   el hareketi = imleç · çimdik (başparmak + işaret) = tut / seç · eli açmak = bırak.
 * Çimdik yapamayan çocuklar için ayrıca "bekleyerek seç" (dwell) vardır; bkz. arayuz/ElKontrol.tsx.
 *
 * Hareket yorumu (ElYorumlayici) kameradan bağımsızdır: elYorum.ts.
 */
import { FilesetResolver, HandLandmarker } from '@mediapipe/tasks-vision';
import { yzAdresi } from './varlik';

export * from './elYorum';
import type { ElAyari, Nokta } from './elYorum';

// --- Kamera + model -------------------------------------------------------------------------------

let hazirlaniyor: Promise<HandLandmarker> | null = null;

export function elHazirla(): Promise<HandLandmarker> {
  hazirlaniyor ??= (async () => {
    const fileset = await FilesetResolver.forVisionTasks(yzAdresi('mediapipe'));
    const secenek = (delegate: 'GPU' | 'CPU') => ({
      baseOptions: { modelAssetPath: yzAdresi('hand_landmarker.task'), delegate },
      runningMode: 'VIDEO' as const,
      numHands: 2,
      minHandDetectionConfidence: 0.5,
      minHandPresenceConfidence: 0.5,
      minTrackingConfidence: 0.5,
    });
    try {
      return await HandLandmarker.createFromOptions(fileset, secenek('GPU'));
    } catch {
      return await HandLandmarker.createFromOptions(fileset, secenek('CPU'));
    }
  })();
  hazirlaniyor.catch(() => (hazirlaniyor = null));
  return hazirlaniyor;
}

/** Bir karedeki eli seçer. MediaPipe'in "Left/Right" etiketi ayna çevrilmemiş görüntüye göredir. */
export function elSec(
  sonuc: { landmarks: Nokta[][]; handedness: { categoryName: string }[][] },
  tercih: ElAyari['el'],
): Nokta[] | null {
  if (!sonuc.landmarks.length) return null;
  if (tercih === 'herhangi') return sonuc.landmarks[0];
  // Ön kamerada kullanıcının sağ eli görüntüde "Left" olarak etiketlenir.
  const istenen = tercih === 'sag' ? 'Left' : 'Right';
  const i = sonuc.handedness.findIndex((h) => h[0]?.categoryName === istenen);
  return i >= 0 ? sonuc.landmarks[i] : null;
}
