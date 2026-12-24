import React from 'react';
import { useVisualSettings } from '../hooks/useVisualSettings.ts';

const CrtOverlay: React.FC = () => {
  const { crtEnabled, crtIntensity, crtAnimated } = useVisualSettings();

  if (!crtEnabled || crtIntensity <= 0) return null;

  const k = crtIntensity / 100;
  const still: React.CSSProperties | undefined = crtAnimated ? undefined : { animation: 'none' };

  return (
    <div className="crt-overlay-container" aria-hidden="true">
      {/* Scanlines' own stylesheet opacity is 0.4 */}
      <div className="crt-scanlines" style={{ ...still, opacity: 0.4 * k }}></div>
      <div className="crt-vignette" style={{ opacity: k }}></div>
      {crtAnimated && <div className="crt-flicker" style={{ filter: `opacity(${k})` }}></div>}
    </div>
  );
};

export default CrtOverlay;
