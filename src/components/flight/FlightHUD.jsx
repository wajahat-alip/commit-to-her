import React, { useMemo } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { STORY_CONFIG } from '../../config/storyConfig';

function easeInOutCubic(x) {
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

export default function FlightHUD({ currentTime }) {
  const {
    fromCode,
    toCode,
    distanceKm,
    distanceCountdownEndSec,
    captions,
  } = STORY_CONFIG;

  const progress = Math.max(0, Math.min(1, currentTime / distanceCountdownEndSec));
  const easedProgress = easeInOutCubic(progress);
  const remainingKm = Math.max(0, Math.round(distanceKm * (1 - easedProgress)));
  const formattedKm = remainingKm.toLocaleString('en-US');

  // Fade top HUD softly as the stardust climax centers at 8.7s -> 9.2s
  const hudOpacity =
    currentTime < 0.25
      ? currentTime / 0.25
      : currentTime > 8.75
        ? Math.max(0, 1 - (currentTime - 8.75) / 0.45)
        : 1;

  const activeCaption = useMemo(() => {
    return captions.find((c) => currentTime >= c.start && currentTime <= c.end) || null;
  }, [captions, currentTime]);

  return (
    <div className="pointer-events-none fixed inset-0 z-30 flex flex-col items-center justify-between px-6 py-8 sm:py-10">
      {/* Top-Center Route & Distance Telemetry */}
      <div
        className="flex flex-col items-center gap-3 transition-opacity duration-300"
        style={{ opacity: hudOpacity }}
      >
        {/* KHI ——— LYP delicate hairline route track */}
        <div className="flex items-center gap-4">
          <span className="font-mono text-[11px] tracking-[0.22em] text-ivory-warm/75">
            {fromCode}
          </span>

          <div className="relative h-px w-28 overflow-hidden bg-ivory-warm/15 sm:w-40">
            <div
              className="absolute inset-y-0 left-0"
              style={{
                width: `${(easedProgress * 100).toFixed(2)}%`,
                background:
                  'linear-gradient(90deg, rgba(230, 138, 153, 0.45), rgba(242, 207, 160, 0.92))',
              }}
            />
            <div
              className="absolute top-1/2 h-1.5 w-1.5 -translate-y-1/2 rounded-full bg-gold-champagne"
              style={{
                left: `calc(${(easedProgress * 100).toFixed(2)}% - 3px)`,
              }}
            />
          </div>

          <span className="font-mono text-[11px] tracking-[0.22em] text-gold-champagne/90">
            {toCode}
          </span>
        </div>

        {/* Tabular Monospace Distance Countdown */}
        <div className="flex items-baseline gap-2.5">
          <span className="tabular-nums-strict font-mono text-lg font-normal tracking-[0.06em] text-ivory-warm/95 sm:text-xl">
            {formattedKm}
          </span>
          <span className="font-mono text-[10px] tracking-[0.24em] text-ivory-warm/50">
            KM TO GO
          </span>
        </div>
      </div>

      {/* Bottom Cinematic Subtitle Captions */}
      <div className="mb-4 flex min-h-[3.25rem] max-w-2xl items-center justify-center text-center sm:mb-6">
        <AnimatePresence mode="wait">
          {activeCaption && (
            <motion.p
              key={activeCaption.id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
              className="font-serif text-xl font-normal italic tracking-[0.015em] text-ivory-warm/92 sm:text-2xl md:text-[26px]"
              style={{ textShadow: '0 2px 18px rgba(7, 9, 19, 0.85)' }}
            >
              {activeCaption.text}
            </motion.p>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
