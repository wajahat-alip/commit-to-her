import React, { useCallback, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowLeft, Mail, RotateCcw, ZoomOut } from 'lucide-react';
import PortraitCanvas from '../components/portrait/PortraitCanvas';

/**
 * Scene 2.5 — Golden 143-Language Typography Portrait (stage: 'portrait')
 * Seamless cinema bridge between Scene 2 ('rose') and Scene 3 ('letter'):
 * 8.5x macro close-up on glowing "I love you" phrases smoothly pulling back to reveal her portrait,
 * with interactive rose-gold spotlight, clamped floating language pill, and scroll/hold zoom peek.
 */
export default function PortraitScene({
  onOpenLetter,
  onBackToRose,
  lockedTime = null,
}) {
  const [phase, setPhase] = useState(
    lockedTime !== null && lockedTime >= 5.0
      ? 'ready'
      : lockedTime !== null && lockedTime >= 1.4
        ? 'pullout'
        : 'opening'
  );
  const [replayKey, setReplayKey] = useState(0);
  const [resetZoomKey, setResetZoomKey] = useState(0);
  const [currentZoom, setCurrentZoom] = useState(1.0);
  const [hoverWord, setHoverWord] = useState({
    active: false,
    language: '',
    phrase: '',
  });

  // GPU-driven cursor reticle & clamped floating pill refs (zero 60fps React layout thrash)
  const reticleRef = useRef(null);
  const pillRef = useRef(null);
  const lastWordKeyRef = useRef('');

  const handleHoverChange = useCallback((info) => {
    const reticle = reticleRef.current;
    const pill = pillRef.current;

    if (info.active) {
      if (reticle) {
        reticle.style.opacity = '1';
        reticle.style.transform = `translate3d(${info.clientX - 17}px, ${info.clientY - 17}px, 0)`;
      }
      if (pill) {
        const vw = window.innerWidth;
        const vh = window.innerHeight;
        const estW = Math.min(280, Math.max(170, pill.offsetWidth || 220));
        const px = Math.max(16, Math.min(vw - estW - 16, info.clientX + 22));
        const py = Math.max(76, Math.min(vh - 116, info.clientY - 22));
        pill.style.opacity = '1';
        pill.style.transform = `translate3d(${px}px, ${py}px, 0)`;
      }
    } else {
      if (reticle) reticle.style.opacity = '0';
      if (pill) pill.style.opacity = '0';
    }

    const nextKey = info.active ? `${info.language}|${info.phrase}` : '';
    if (nextKey !== lastWordKeyRef.current) {
      lastWordKeyRef.current = nextKey;
      setHoverWord({
        active: info.active,
        language: info.language,
        phrase: info.phrase,
      });
    }
  }, []);

  const handlePhaseChange = useCallback((nextPhase) => {
    setPhase(nextPhase);
  }, []);

  const handleZoomChange = useCallback((z) => {
    setCurrentZoom(z);
  }, []);

  const handleReplay = useCallback(() => {
    setPhase('opening');
    setCurrentZoom(1.0);
    setReplayKey((k) => k + 1);
  }, []);

  const handleResetZoom = useCallback(() => {
    setCurrentZoom(1.0);
    setResetZoomKey((k) => k + 1);
  }, []);

  const isRevealReady = phase === 'ready';
  const isZoomedIn = isRevealReady && currentZoom > 1.15;

  return (
    <motion.section
      key="stage-portrait"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
      className="fixed inset-0 z-20 h-full w-full overflow-hidden bg-[#05030B]"
      aria-label="143-language golden typography portrait"
    >
      {/* Full-Bleed WebGL/GLSL Golden 143-Language Portrait Canvas */}
      <PortraitCanvas
        lockedTime={lockedTime}
        replayKey={replayKey}
        resetZoomKey={resetZoomKey}
        onPhaseChange={handlePhaseChange}
        onHoverChange={handleHoverChange}
        onZoomChange={handleZoomChange}
      />

      {/* Minimal Circular Cursor Reticle Ring (Desktop Hover) */}
      <div
        ref={reticleRef}
        aria-hidden="true"
        className="pointer-events-none fixed left-0 top-0 z-30 hidden h-[34px] w-[34px] rounded-full border border-[#FFD5DF]/45 shadow-[0_0_18px_rgba(255,213,223,0.22)] transition-opacity duration-150 sm:block"
        style={{ opacity: 0, willChange: 'transform, opacity' }}
      />

      {/* Clamped Floating Dark-Frosted Language Pill anchored cleanly near cursor */}
      <div
        ref={pillRef}
        aria-hidden="true"
        className="pointer-events-none fixed left-0 top-0 z-30 hidden max-w-[280px] items-center gap-1.5 rounded-full border border-[#F2CFA0]/35 bg-[#080510]/85 px-3 py-1 text-[11.5px] shadow-[0_10px_28px_rgba(0,0,0,0.65)] backdrop-blur-md transition-opacity duration-150 sm:inline-flex"
        style={{ opacity: 0, willChange: 'transform, opacity' }}
      >
        <span className="text-gold-champagne">{'\u2726'}</span>
        <span className="font-mono text-[10px] tracking-[0.08em] text-gold-champagne/90">
          {hoverWord.language}
        </span>
        <span className="text-ivory-warm/45">{'\u00B7'}</span>
        <span className="truncate font-serif text-[13.5px] italic text-ivory-warm">
          {hoverWord.phrase}
        </span>
      </div>

      {/* Top Center Eyebrow + Live Language Readout Pill (Zero Overlap With Portrait) */}
      <header className="pointer-events-none fixed inset-x-0 top-3 z-30 flex flex-col items-center px-4 text-center">
        <p className="rounded-full bg-[#05030B]/70 px-3 py-0.5 font-mono text-[10px] tracking-[0.28em] text-gold-champagne/90 backdrop-blur-sm">
          {'\u2726'} 143 LANGUAGES {'\u00B7'} ONE FACE {'\u2726'}
        </p>

        <div className="mt-1.5 flex items-center gap-2">
          <div className="inline-flex max-w-[calc(100vw-8.5rem)] items-center gap-2 rounded-full border border-[#F2CFA0]/25 bg-[#080510]/80 px-4 py-1 shadow-[0_8px_24px_rgba(0,0,0,0.5)] backdrop-blur-md">
            <AnimatePresence mode="wait">
              {phase === 'opening' ? (
                <motion.span
                  key="whisper-opening"
                  initial={{ opacity: 0, y: 2 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -2 }}
                  transition={{ duration: 0.45 }}
                  className="font-serif text-[13.5px] italic tracking-[0.02em] text-ivory-warm/90 sm:text-[14.5px]"
                >
                  143 languages on a rose...
                </motion.span>
              ) : hoverWord.active ? (
                <motion.span
                  key={`word-${hoverWord.language}-${hoverWord.phrase}`}
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.16 }}
                  className="inline-flex items-center gap-1.5 truncate text-[12px] text-ivory-warm"
                >
                  <span className="text-gold-champagne">{'\u2726'}</span>
                  <span className="font-mono text-[10.5px] tracking-[0.08em] text-gold-champagne">
                    {hoverWord.language}
                  </span>
                  <span className="text-ivory-warm/50">{'\u2014'}</span>
                  <span className="truncate font-serif text-[14px] italic text-ivory-warm">
                    {hoverWord.phrase}
                  </span>
                </motion.span>
              ) : (
                <motion.span
                  key="hint-idle"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.35 }}
                  className="truncate font-sans text-[11px] tracking-[0.03em] text-ivory-warm/75 sm:text-[11.5px]"
                >
                  Move cursor over the words {'\u00B7'} scroll or hold to peek closer
                </motion.span>
              )}
            </AnimatePresence>
          </div>

          {isZoomedIn && (
            <button
              type="button"
              data-ui-interactive="true"
              onClick={handleResetZoom}
              className="pointer-events-auto inline-flex items-center gap-1 rounded-full border border-[#F2CFA0]/35 bg-[#080510]/85 px-2.5 py-1 font-mono text-[10px] tracking-[0.06em] text-gold-champagne shadow-md backdrop-blur-md transition-colors hover:border-[#F2CFA0]/70 hover:text-ivory-warm focus-visible:outline focus-visible:outline-2 focus-visible:outline-gold-champagne"
              aria-label="Reset portrait zoom to 1x"
            >
              <ZoomOut className="h-3 w-3" strokeWidth={1.6} aria-hidden="true" />
              <span>{currentZoom.toFixed(1)}{'\u00D7'}</span>
            </button>
          )}
        </div>
      </header>

      {/* Bottom Center Editorial Caption & Radiant Champagne-Gold CTA (Fades in cleanly around 5.0s) */}
      <div className="pointer-events-none fixed inset-x-0 bottom-4 z-30 flex flex-col items-center px-4 text-center sm:bottom-5">
        <AnimatePresence>
          {isRevealReady && (
            <motion.div
              key="portrait-bottom-cta"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 8 }}
              transition={{ duration: 0.75, ease: [0.22, 1, 0.36, 1] }}
              className="flex flex-col items-center"
            >
              <p
                className="max-w-xl font-serif text-[16px] italic leading-snug text-ivory-warm/90 sm:text-[18.5px]"
                style={{ textShadow: '0 2px 18px rgba(5, 3, 11, 0.95)' }}
              >
                {'\u201C'}143 languages on a rose wasn{'\u2019'}t enough... every word led me to
                you.{'\u201D'}
              </p>

              <button
                type="button"
                data-ui-interactive="true"
                onClick={onOpenLetter}
                className="pointer-events-auto mt-2.5 inline-flex items-center justify-center gap-2 rounded-full border border-[#FFF3D6]/70 bg-gradient-to-r from-[#E2B97C] via-[#F5DBA8] to-[#E2B97C] px-6 py-2 text-xs font-semibold tracking-[0.07em] text-[#140812] shadow-[0_0_24px_rgba(242,207,160,0.34)] transition-all duration-300 hover:brightness-105 hover:shadow-[0_0_30px_rgba(242,207,160,0.48)] active:scale-[0.985] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-champagne sm:px-7 sm:py-2.5 sm:text-[13px]"
              >
                <span>Open My Letter</span>
                <Mail className="h-3.5 w-3.5 text-[#140812]" strokeWidth={1.8} aria-hidden="true" />
              </button>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Bottom Left Discreet Frosted Glass Navigation & Replay Pills */}
      <div className="pointer-events-auto fixed bottom-5 left-5 z-40 flex items-center gap-2">
        <button
          type="button"
          data-ui-interactive="true"
          onClick={onBackToRose}
          aria-label="Back to 3D blooming rose"
          className="inline-flex items-center gap-1.5 rounded-full border border-[#F2CFA0]/30 bg-[#070510]/85 px-3.5 py-2 text-xs font-medium text-ivory-warm/90 shadow-[0_8px_24px_rgba(0,0,0,0.5)] backdrop-blur-md transition-colors hover:border-[#F2CFA0]/60 hover:text-ivory-warm focus-visible:outline focus-visible:outline-2 focus-visible:outline-gold-champagne"
        >
          <ArrowLeft className="h-3.5 w-3.5" strokeWidth={1.6} aria-hidden="true" />
          <span className="hidden sm:inline">Back to Rose</span>
        </button>

        <button
          type="button"
          data-ui-interactive="true"
          onClick={handleReplay}
          aria-label="Replay macro-to-portrait reveal"
          className="inline-flex items-center gap-1.5 rounded-full border border-[#F2CFA0]/25 bg-[#070510]/85 px-3 py-2 text-xs font-medium text-ivory-warm/85 shadow-[0_8px_24px_rgba(0,0,0,0.5)] backdrop-blur-md transition-colors hover:border-[#F2CFA0]/55 hover:text-ivory-warm focus-visible:outline focus-visible:outline-2 focus-visible:outline-gold-champagne"
        >
          <RotateCcw className="h-3.5 w-3.5 text-gold-champagne" strokeWidth={1.6} aria-hidden="true" />
          <span className="hidden md:inline">Replay Reveal</span>
        </button>
      </div>
    </motion.section>
  );
}
