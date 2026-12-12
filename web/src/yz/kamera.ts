/**
 * Kamera yönetimi. Görüntü yalnız bu cihazda işlenir: hiçbir kare ağa gönderilmez
 * (kodda yükleme yolu yok; yayında CSP connect-src 'self' ile ayrıca kısıtlanır).
 */
export async function kameraAc(video: HTMLVideoElement, arka = true): Promise<MediaStream> {
  if (!navigator.mediaDevices?.getUserMedia) throw new Error('Bu tarayıcı kamerayı desteklemiyor.');
  const akis = await navigator.mediaDevices.getUserMedia({
    audio: false,
    video: { facingMode: arka ? 'environment' : 'user', width: { ideal: 1280 }, height: { ideal: 720 } },
  });
  video.srcObject = akis;
  video.muted = true;
  video.playsInline = true;
  await video.play();
  return akis;
}

export function kameraKapat(akis: MediaStream | null, video?: HTMLVideoElement | null) {
  akis?.getTracks().forEach((t) => t.stop());
  if (video) video.srcObject = null;
}

export function kameraHataMetni(e: unknown): string {
  const ad = (e as { name?: string })?.name;
  if (ad === 'NotAllowedError') return 'Kamera izni verilmedi. Tarayıcı ayarlarından izin verebilir ya da fotoğraf seçebilirsiniz.';
  if (ad === 'NotFoundError' || ad === 'OverconstrainedError') return 'Bu cihazda kamera bulunamadı. Fotoğraf seçebilirsiniz.';
  return 'Kamera açılamadı. Fotoğraf seçebilirsiniz.';
}

/** Dosyadan (fotoğraf) görüntü: kamerası olmayan cihazlar ve öğretmen yüklemesi için. */
export async function dosyadanGoruntu(dosya: File): Promise<ImageBitmap> {
  return createImageBitmap(dosya, { imageOrientation: 'from-image' });
}
