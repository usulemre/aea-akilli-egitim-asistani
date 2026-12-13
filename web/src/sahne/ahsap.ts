import * as THREE from 'three';

/** Masa üstü için geniş tahtalı ahşap dokusu (kodla; lisans gerekmez). Tahtalar x ekseni boyunca. */
export function ahsapDokusu() {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 640;
  const g = c.getContext('2d')!;
  let tohum = 11;
  const rast = () => ((tohum = (tohum * 16807) % 2147483647) / 2147483647);
  const tahta = 128;
  for (let y = 0; y < c.height; y += tahta) {
    const ton = 0.9 + rast() * 0.12;
    const r = Math.round(214 * ton), gg = Math.round(178 * ton), b = Math.round(132 * ton);
    const grad = g.createLinearGradient(0, y, 0, y + tahta);
    grad.addColorStop(0, `rgb(${r - 8}, ${gg - 8}, ${b - 8})`);
    grad.addColorStop(0.5, `rgb(${r}, ${gg}, ${b})`);
    grad.addColorStop(1, `rgb(${r - 10}, ${gg - 10}, ${b - 10})`);
    g.fillStyle = grad;
    g.fillRect(0, y, c.width, tahta);
    // Damarlar: uzun, hafif dalgalı çizgiler.
    for (let d = 0; d < 26; d++) {
      const dy = y + 4 + rast() * (tahta - 8);
      g.strokeStyle = `rgba(${120 + rast() * 30}, ${80 + rast() * 20}, 45, ${0.06 + rast() * 0.1})`;
      g.lineWidth = 0.6 + rast() * 1.6;
      g.beginPath();
      g.moveTo(0, dy);
      const dalga = 2 + rast() * 5;
      for (let x = 0; x <= c.width; x += 64) g.lineTo(x, dy + Math.sin(x / (90 + rast() * 40) + d) * dalga);
      g.stroke();
    }
    // Budak
    if (rast() < 0.5) {
      const bx = rast() * c.width, by = y + tahta * (0.3 + rast() * 0.4);
      const rg = g.createRadialGradient(bx, by, 1, bx, by, 14);
      rg.addColorStop(0, 'rgba(110, 70, 40, 0.45)');
      rg.addColorStop(1, 'rgba(110, 70, 40, 0)');
      g.fillStyle = rg;
      g.beginPath();
      g.ellipse(bx, by, 22, 9, 0, 0, Math.PI * 2);
      g.fill();
    }
    g.fillStyle = 'rgba(95, 62, 35, 0.45)';
    g.fillRect(0, y, c.width, 2);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
