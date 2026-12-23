import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowLeft, Search, Sparkles, ZoomOut } from 'lucide-react';
import RoseCanvas from './RoseCanvas';

const DIVE_HANDOFF_MS = 1350;
const AUTO_ZOOM_SHOWCASE_SEC = 8.8;

export default function RoseScene({
  onStepInside,
  onBackToHeart,
  lockedTime = null,
  initialZoom = false,
}) {
  const [isZoomed, setIsZoomed] = useState(initialZoom);
  const [isDiving, setIsDiving] = useState(false);
  const [bloomReady, setBloomReady] = useState(
    initialZoom || (lockedTime !== null && lockedTime >= 5.2)
  );
  const [simTime, setSimTime] = useState(lockedTime ?? 0);

  const userInteractedRef = useRef(initialZoom || lockedTime !== null);
  const autoZoomTriggeredRef = useRef(initialZoom || lockedTime !== null);

  const handleBloomComplete = useCallback(() => {
    setBloomReady(true);
  }, []);

  const handleUserInteract = useCallback(() => {
    userInteractedRef.current = true;
  }, []);

  const handleTimeTick = useCallback(
    (t) => {
      setSimTime(t);
      if (
        lockedTime === null &&
        !userInteractedRef.current &&
        !autoZoomTriggeredRef.current &&
        t >= AUTO_ZOOM_SHOWCASE_SEC
      ) {
        autoZoomTriggeredRef.current = true;
        setIsZoomed(true);
      }
    },
    [lockedTime]
  );

  const handleToggleZoom = useCallback(() => {
    if (isDiving) return;
    userInteractedRef.current = true;
    autoZoomTriggeredRef.current = true;
    setIsZoomed((prev) => !prev);
  }, [isDiving]);

  const handleStepInsideClick = useCallback(() => {
    if (isDiving) return;
    userInteractedRef.current = true;
    setIsDiving(true);
  }, [isDiving]);

  useEffect(() => {
    if (!isDiving) return undefined;
    const timer = window.setTimeout(() => {
      onStepInside();
    }, DIVE_HANDOFF_MS);
    return () => window.clearTimeout(timer);
  }, [isDiving, onStepInside]);

  // Opening 3-line POV title fades gracefully as the rose begins blooming
  const showOpeningTitle = !isDiving && !isZoomed && simTime < 3.6;

  return (
    <motion.section
      key="stage-rose"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
      className="fixed inset-0 z-20 h-full w-full overflow-hidden bg-[#060718]"
      aria-label="143-language glowing typography rose"
    >
      {/* Full-bleed 3D Typography-Petal Rose + Atmospheric Twilight Sky & Dense Foliage Particles */}
      <RoseCanvas
        isZoomed={isZoomed}
        isDiving={isDiving}
        lockedTime={lockedTime}
        onBloomComplete={handleBloomComplete}
        onTimeTick={handleTimeTick}
        onUserInteract={handleUserInteract}
      />

      {/* Opening 3-Line Editorial Title (0.0s -> 3.4s) */}
      <AnimatePresence>
        {showOpeningTitle && (
          <motion.div
            key="rose-opening-pov"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.75, ease: [0.22, 1, 0.36, 1] }}
            className="pointer-events-none fixed inset-x-0 top-0 z-30 flex flex-col items-center px-6 pt-12 text-center sm:pt-6"
          >
            <p className="mb-1.5 font-mono text-[10.5px] tracking-[0.34em] text-gold-champagne/85">
              {'\u2726'} P O V {'\u2726'}
            </p>
            <h1
              className="flex flex-col items-center font-serif font-normal text-ivory-warm/95"
              style={{ textShadow: '0 2px 24px rgba(6, 7, 24, 0.94)' }}
            >
              <span className="text-xl leading-snug sm:text-2xl">
                I coded you a rose that says
              </span>
              <span className="my-0.5 text-3xl italic leading-tight text-rose-blush sm:text-4xl">
                {'\u201C'}I love you{'\u201D'}
              </span>
              <span className="text-lg leading-snug text-ivory-warm/90 sm:text-xl">
                in 143 languages.
              </span>
            </h1>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Clean Dark Frosted Glass Bottom Controls (100% legible over bright zoomed-in petals) */}
      <motion.div
        animate={{ opacity: isDiving ? 0 : 1, y: isDiving ? 12 : 0 }}
        transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
        className="pointer-events-none fixed inset-x-0 bottom-7 z-30 flex flex-col items-center px-4 text-center"
      >
        <AnimatePresence>
          {bloomReady && (
            <motion.div
              key="rose-action-bar"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 8 }}
              transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
              className="pointer-events-auto mb-2.5 flex flex-wrap items-center justify-center gap-3"
            >
              <button
                type="button"
                onClick={handleToggleZoom}
                className="inline-flex items-center gap-2 rounded-full border border-[#F2CFA0]/30 bg-[#070510]/70 px-5 py-2.5 text-xs font-medium tracking-[0.05em] text-ivory-warm/95 shadow-[0_8px_28px_rgba(0,0,0,0.55)] backdrop-blur-md transition-all duration-300 hover:border-[#F2CFA0]/55 hover:bg-[#0E0A1D]/85 hover:text-ivory-warm focus-visible:outline focus-visible:outline-2 focus-visible:outline-gold-champagne sm:text-sm"
              >
                {isZoomed ? (
                  <>
                    <ZoomOut
                      className="h-4 w-4 text-gold-champagne"
                      strokeWidth={1.5}
                      aria-hidden="true"
                    />
                    <span>Pull Back</span>
                  </>
                ) : (
                  <>
                    <Search
                      className="h-4 w-4 text-rose-blush"
                      strokeWidth={1.5}
                      aria-hidden="true"
                    />
                    <span>Zoom Into Petals</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={handleStepInsideClick}
                className="inline-flex items-center gap-2 rounded-full border border-[#F2CFA0]/45 bg-[#070510]/75 px-6 py-2.5 text-xs font-medium tracking-[0.06em] text-ivory-warm shadow-[0_8px_28px_rgba(0,0,0,0.58),inset_0_0_20px_rgba(242,207,160,0.12)] backdrop-blur-md transition-all duration-300 hover:border-[#F2CFA0]/75 hover:bg-[#160A1E]/85 focus-visible:outline focus-visible:outline-2 focus-visible:outline-gold-champagne sm:px-7 sm:text-sm"
              >
                <span>Step Inside</span>
                <Sparkles
                  className="h-4 w-4 text-gold-champagne"
                  strokeWidth={1.5}
                  aria-hidden="true"
                />
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        <p
          className="max-w-[calc(100vw-8rem)] rounded-full bg-[#070510]/65 px-3.5 py-1 font-sans text-[11px] tracking-[0.04em] text-ivory-warm/80 backdrop-blur-sm sm:max-w-none"
        >
          <span className="sm:hidden">Drag to orbit {'\u00B7'} Pinch to zoom</span>
          <span className="hidden sm:inline">
            Drag to orbit {'\u00B7'} Scroll or pinch to zoom into 143 languages
          </span>
        </p>
      </motion.div>

      {/* Discreet Bottom-Left Back to Heart Button (dark frosted glass for macro contrast) */}
      <motion.div
        animate={{ opacity: isDiving ? 0 : 1 }}
        transition={{ duration: 0.35 }}
        className="fixed bottom-6 left-5 z-40"
      >
        <button
          type="button"
          onClick={onBackToHeart}
          aria-label="Back to interactive heart"
          className="inline-flex items-center gap-2 rounded-full border border-[#F2CFA0]/30 bg-[#070510]/70 px-3.5 py-2 text-xs font-medium text-ivory-warm/90 shadow-[0_8px_24px_rgba(0,0,0,0.5)] backdrop-blur-md transition-all duration-300 hover:border-[#F2CFA0]/55 hover:bg-[#0E0A1D]/85 hover:text-ivory-warm focus-visible:outline focus-visible:outline-2 focus-visible:outline-gold-champagne"
        >
          <ArrowLeft className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
          <span className="hidden sm:inline">Back to Heart</span>
        </button>
      </motion.div>

      {/* Deep Rose-Plum-to-Champagne Dark Vignette Fade (ZERO harsh beige/white flash!) */}
      <AnimatePresence>
        {isDiving && (
          <motion.div
            key="rose-dive-vignette"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 1.25, ease: [0.42, 0, 0.58, 1] }}
            className="pointer-events-none fixed inset-0 z-50"
            style={{
              background:
                'radial-gradient(circle at 50% 48%, rgba(74, 18, 38, 0.88) 0%, rgba(28, 10, 24, 0.96) 46%, rgba(7, 9, 19, 1) 100%)',
            }}
            aria-hidden="true"
          />
        )}
      </AnimatePresence>
    </motion.section>
  );
}
