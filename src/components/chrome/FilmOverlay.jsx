import React, { useEffect, useRef, useState } from 'react';

/**
 * Museum-grade cinema film polish:
 * - Fine native-pixel 2.5% animated 35mm film grain (256x256 seamless tile shifted at 10fps, zero blocky scaling)
 * - Cinematic 2.35:1 soft radial vignette settling into #070913 deep sky ink
 */
export default function FilmOverlay() {
  const [grainUrl, setGrainUrl] = useState('');
  const layerRef = useRef(null);

  useEffect(() => {
    const size = 256;
    const offscreen = document.createElement('canvas');
    offscreen.width = size;
    offscreen.height = size;
    const ctx = offscreen.getContext('2d');
    if (!ctx) return undefined;

    const img = ctx.createImageData(size, size);
    const data = img.data;
    for (let i = 0; i < data.length; i += 4) {
      const v = (Math.random() * 255) | 0;
      data[i] = v;
      data[i + 1] = v;
      data[i + 2] = v;
      data[i + 3] = 28;
    }
    ctx.putImageData(img, 0, 0);
    setGrainUrl(offscreen.toDataURL('image/png'));

    let rafId = 0;
    let lastTick = 0;
    const animateGrain = (now) => {
      rafId = window.requestAnimationFrame(animateGrain);
      if (now - lastTick < 96) return; // ~10.4fps authentic 35mm celluloid cadence
      lastTick = now;
      if (layerRef.current) {
        const ox = Math.floor(Math.random() * 128);
        const oy = Math.floor(Math.random() * 128);
        layerRef.current.style.backgroundPosition = `${ox}px ${oy}px`;
      }
    };

    rafId = window.requestAnimationFrame(animateGrain);
    return () => window.cancelAnimationFrame(rafId);
  }, []);

  return (
    <div className="pointer-events-none fixed inset-0 z-40 overflow-hidden" aria-hidden="true">
      {/* Fine 2.5% native-pixel animated 35mm film grain */}
      {grainUrl && (
        <div
          ref={layerRef}
          className="absolute inset-0 opacity-[0.26] mix-blend-overlay"
          style={{
            backgroundImage: `url(${grainUrl})`,
            backgroundRepeat: 'repeat',
            backgroundSize: '256px 256px',
          }}
        />
      )}

      {/* Cinematic 2.35:1 soft radial vignette */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 88% 68% at 50% 48%, rgba(7, 9, 19, 0) 56%, rgba(7, 9, 19, 0.34) 84%, rgba(7, 9, 19, 0.70) 100%)',
        }}
      />
    </div>
  );
}
