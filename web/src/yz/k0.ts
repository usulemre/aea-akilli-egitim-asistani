/** K0 – Hazır nesne algılama (MediaPipe EfficientDet-Lite0, COCO). Eğitim yok, cihazda çalışır. */
import { FilesetResolver, ObjectDetector } from '@mediapipe/tasks-vision';
import { COCO_TR } from './coco';
import { yzAdresi } from './varlik';

export interface Algilama {
  sinif: string;
  ad: string;
  skor: number;
  kutu: { x: number; y: number; g: number; h: number };
}

let hazirlaniyor: Promise<ObjectDetector> | null = null;

export function k0Hazirla(): Promise<ObjectDetector> {
  hazirlaniyor ??= (async () => {
    const fileset = await FilesetResolver.forVisionTasks(yzAdresi('mediapipe'));
    const secenek = (delegate: 'GPU' | 'CPU') => ({
      baseOptions: { modelAssetPath: yzAdresi('efficientdet_lite0.tflite'), delegate },
      scoreThreshold: 0.3,
      maxResults: 6,
      runningMode: 'IMAGE' as const,
    });
    try {
      return await ObjectDetector.createFromOptions(fileset, secenek('GPU'));
    } catch {
      return await ObjectDetector.createFromOptions(fileset, secenek('CPU'));
    }
  })();
  hazirlaniyor.catch(() => (hazirlaniyor = null));
  return hazirlaniyor;
}

export async function algila(kaynak: HTMLCanvasElement | ImageBitmap | HTMLVideoElement): Promise<Algilama[]> {
  const d = await k0Hazirla();
  const s = d.detect(kaynak);
  return s.detections.flatMap((x) => {
    const c = x.categories[0];
    const b = x.boundingBox;
    if (!c || !b) return [];
    return [{
      sinif: c.categoryName,
      ad: COCO_TR[c.categoryName] ?? c.categoryName,
      skor: c.score,
      kutu: { x: b.originX, y: b.originY, g: b.width, h: b.height },
    }];
  });
}
