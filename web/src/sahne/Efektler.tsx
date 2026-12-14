import { Bloom, EffectComposer, N8AO, SMAA, ToneMapping, Vignette } from '@react-three/postprocessing';
import { ToneMappingMode } from 'postprocessing';
import { useMemo } from 'react';

/**
 * Ekran için görsel efektler (VR'da kapalı: WebXR'de çalışmaz, Quest'te kare hızını düşürür):
 * - N8AO: köşelerde, masa ile nesnelerin birleştiği yerlerde yumuşak ortam gölgesi (derinlik hissi).
 * - Bloom: yalnız çok parlak yerlerde hafif parıltı (pencere ışığı, parlak yüzeyler).
 * - Vinyet: kenarları çok hafif koyulaştırır, göz masaya toplanır.
 * - SMAA kenar yumuşatma ve ACES ton eşleme (renderer'ın kendi ton eşlemesinin yerine).
 * Dokunmatik / az çekirdekli cihazlarda AO kapalı ve yarım çözünürlükte (telefon ve tablette akıcılık önce).
 */
export function Efektler() {
  const zayif = useMemo(
    () => window.matchMedia?.('(pointer: coarse)').matches || (navigator.hardwareConcurrency ?? 8) <= 4,
    [],
  );
  const ortak = [
    <Bloom key="b" luminanceThreshold={0.92} luminanceSmoothing={0.2} intensity={0.25} mipmapBlur />,
    <Vignette key="v" offset={0.32} darkness={0.38} />,
    <ToneMapping key="t" mode={ToneMappingMode.ACES_FILMIC} />,
    <SMAA key="s" />,
  ];
  // EffectComposer çocukları düz liste ister (koşullu parça/fragment desteklemez): iki ayrı kurulum.
  return zayif ? (
    <EffectComposer multisampling={0}>{ortak}</EffectComposer>
  ) : (
    <EffectComposer multisampling={0}>
      {[<N8AO key="ao" aoRadius={0.9} intensity={1.6} distanceFalloff={0.6} quality="medium" halfRes />, ...ortak]}
    </EffectComposer>
  );
}
