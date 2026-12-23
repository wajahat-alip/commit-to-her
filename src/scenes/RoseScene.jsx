import React, { useCallback, useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowLeft, Pause, Play, Sparkles } from 'lucide-react';
import { FEATURED_LOVE_LANGUAGES } from '../data/loveLanguages';
import RoseCanvas from './RoseCanvas';

const DIVE_HANDOFF_MS = 1350;

export default function RoseScene({ onStepInside, onBackToHeart, instantBloom = false }) {
  const [isPaused, setIsPaused] = useState(false);
  const [bloomReady, setBloomReady] = useState(instantBloom);
  const [isDiving, setIsDiving] = useState(false);
  const [spotlightIdx, setSpotlightIdx] = useState(0);

  const handleTogglePause = useCallback(() => {
    setIsPaused((prev) => !prev);
  }, []);

  const handleBloomReady = useCallback(() => {
    setBloomReady(true);
  }, []);

  // Cycle softly through the 7 featured translations (Urdu & Japanese lead!)
  useEffect(() => {
    if (isPaused || isDiving) return undefined;
    const id = window.setInterval(() => {
      setSpotlightIdx((idx) => (idx + 1) % FEATURED_LOVE_LANGUAGES.length);
    }, 3400);
    return () => window.clearInterval(id);
  }, [isPaused, isDiving]);

  // "Step Inside" 1.35s dolly-zoom into the glowing rose heart -> seamless letter handoff
  const handleStepInsideClick = useCallback(() => {
    if (isDiving) return;
    setIsPaused(false);
    setIsDiving(true);
  }, [isDiving]);

  useEffect(() => {
    if (!isDiving) return undefined;
    const timer = window.setTimeout(() => {
      onStepInside();
    }, DIVE_HANDOFF_MS);
    return () => window.clearTimeout(timer);
  }, [isDiving, onStepInside]);

  const currentSpotlight = FEATURED_LOVE_LANGUAGES[spotlightIdx] || FEATURED_LOVE_LANGUAGES[0];

  const getSpotlightFontClass = (entry) => {
    if (entry.script === 'urdu') return 'font-urdu text-lg sm:text-xl leading-loose';
    if (entry.script === 'jp') return 'font-jp text-lg sm:text-xl';
    return 'font-serif italic text-lg sm:text-xl';
  };

  return (
    <motion.section
      key="stage-rose"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
      className="fixed inset-0 z-20 h-full w-full overflow-hidden bg-ink-deep"
      aria-label="143-language blooming 3D rose"
    >
      {/* Full-bleed sculpted 3D velvet blooming rose + 143-language calligraphy ribbons */}
      <RoseCanvas
        isPaused={isPaused}
        isDiving={isDiving}
        instantBloom={instantBloom}
        onTogglePause={handleTogglePause}
        onBloomReady={handleBloomReady}
      />

      {/* Top Editorial Header + Featured Translation Spotlight Whisper */}
      <motion.div
        animate={{ opacity: isDiving ? 0 : 1, y: isDiving ? -10 : 0 }}
        transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
        className="pointer-events-none fixed inset-x-0 top-0 z-30 flex flex-col items-center px-6 pt-7 text-center sm:pt-8"
      >
        <p className="font-mono text-[10.5px] tracking-[0.26em] text-gold-champagne/80">
          143 WAYS TO SAY ONE THING
        </p>

        <div className="mt-2 flex min-h-[2.6rem] items-center justify-center">
          <AnimatePresence mode="wait">
            <motion.div
              key={currentSpotlight.code}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -5 }}
              transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
              className="flex items-center gap-3"
            >
              <span className="font-mono text-[10px] tracking-[0.18em] text-ivory-warm/50">
                {currentSpotlight.language.toUpperCase()}
              </span>
              <span className="text-gold-champagne/45" aria-hidden="true">
                {'\u00B7'}
              </span>
              <span
                lang={currentSpotlight.code}
                dir={currentSpotlight.script === 'urdu' || currentSpotlight.script === 'arabic' ? 'rtl' : 'ltr'}
                className={`${getSpotlightFontClass(currentSpotlight)} text-ivory-warm/95`}
              >
                {currentSpotlight.phrase}
              </span>
            </motion.div>
          </AnimatePresence>
        </div>
      </motion.div>

      {/* Bottom Controls & Centerpiece "Step Inside" CTA */}
      <motion.div
        animate={{ opacity: isDiving ? 0 : 1, y: isDiving ? 12 : 0 }}
        transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
        className="pointer-events-none fixed inset-x-0 bottom-0 z-30 flex flex-col items-center px-6 pb-8 text-center sm:pb-10"
      >
        <AnimatePresence>
          {bloomReady && (
            <motion.div
              initial={instantBloom ? { opacity: 1, y: 0 } : { opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 8 }}
              transition={{ duration: 0.75, ease: [0.22, 1, 0.36, 1] }}
              className="mb-3.5"
            >
              <button
                type="button"
                onClick={handleStepInsideClick}
                className="stationery-cta pointer-events-auto inline-flex items-center gap-2.5 rounded-full px-8 py-3 text-sm font-medium tracking-[0.06em] text-ivory-warm"
              >
                <span>Step Inside</span>
                <Sparkles className="h-4 w-4 text-gold-champagne" strokeWidth={1.5} aria-hidden="true" />
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        <p className="font-sans text-[11px] tracking-[0.04em] text-ivory-warm/50">
          Drag to explore {'\u00B7'} Tap to pause {'\u00B7'} Find Urdu &amp;{' '}
          <span className="font-jp text-gold-champagne/80">{'\u611B\u3057\u3066\u308B'}</span>
        </p>
      </motion.div>

      {/* Discreet Bottom-Left Back to Heart & Bottom-Right Orbit Pause Pill */}
      <motion.div
        animate={{ opacity: isDiving ? 0 : 1 }}
        transition={{ duration: 0.35 }}
        className="fixed bottom-6 left-6 z-40"
      >
        <button
          type="button"
          onClick={onBackToHeart}
          aria-label="Back to interactive heart"
          className="quiet-glass inline-flex items-center gap-2 rounded-full border-ivory-warm/15 px-3.5 py-2 text-xs font-medium text-ivory-warm/78 hover:text-ivory-warm"
        >
          <ArrowLeft className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
          <span className="hidden sm:inline">Back to Heart</span>
        </button>
      </motion.div>

      <motion.div
        animate={{ opacity: isDiving ? 0 : 1 }}
        transition={{ duration: 0.35 }}
        className="fixed bottom-6 right-6 z-40"
      >
        <button
          type="button"
          onClick={handleTogglePause}
          aria-pressed={isPaused}
          aria-label={isPaused ? 'Resume orbit' : 'Pause orbit'}
          className="quiet-glass inline-flex items-center gap-2 rounded-full border-ivory-warm/15 px-3.5 py-2 text-xs font-medium text-ivory-warm/78 hover:text-ivory-warm"
        >
          {isPaused ? (
            <Play className="h-3.5 w-3.5 text-gold-champagne" strokeWidth={1.6} aria-hidden="true" />
          ) : (
            <Pause className="h-3.5 w-3.5 text-ivory-warm/65" strokeWidth={1.6} aria-hidden="true" />
          )}
          <span className="hidden sm:inline">{isPaused ? 'Paused' : 'Pause'}</span>
        </button>
      </motion.div>

      {/* Soft Champagne-Ivory Iris Wash during "Step Inside" camera dive */}
      <AnimatePresence>
        {isDiving && (
          <motion.div
            key="rose-dive-wash"
            initial={{ opacity: 0, scale: 0.35 }}
            animate={{ opacity: [0, 0.2, 0.96], scale: [0.35, 1.0, 2.2] }}
            transition={{ duration: 1.32, times: [0, 0.48, 1], ease: [0.45, 0, 0.55, 1] }}
            className="pointer-events-none fixed inset-0 z-50"
            style={{
              background:
                'radial-gradient(circle at 50% 48%, rgba(250, 242, 230, 0.98) 0%, rgba(242, 207, 160, 0.88) 38%, rgba(230, 138, 153, 0.45) 72%, rgba(7, 9, 19, 0.92) 100%)',
            }}
            aria-hidden="true"
          />
        )}
      </AnimatePresence>
    </motion.section>
  );
}
