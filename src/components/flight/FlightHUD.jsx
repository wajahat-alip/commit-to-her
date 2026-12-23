import React, { useMemo } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { STORY_CONFIG } from '../../config/storyConfig';

const REFERENCE_DURATION_SEC = 17.0;

const FLIGHT_CAPTIONS = [
  { id: 'c1', start: 0.5, end: 4.2, text: 'leaving Karachi\u2026' },
  { id: 'c2', start: 4.6, end: 8.6, text: 'crossing 1,135 km of night lights & distance\u2026' },
  { id: 'c3', start: 9.2, end: 13.5, text: 'rushing through the streets of Faisalabad\u2026' },
  { id: 'c4', start: 14.0, end: 16.3, text: 'just to bring one honest thing to you.' },
];

function easeInOutCubic(x) {
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

/**
 * Minimal Cinema HUD synced dynamically to video.currentTime / video.duration:
 * - Top: KHI ——— LYP route bar + tabular 1,135 -> 0 KM TO GO (reaches 0 at ~88% progress)
 * - Bottom: Italic Cormorant Garamond captions scaled proportionally from 17s reference timings
 */
export default function FlightHUD({ progress = 0 }) {
  const { fromCode, toCode, distanceKm } = STORY_CONFIG;

  const clampedProgress = Math.max(0, Math.min(1, progress));
  // Distance countdown reaches 0 around 88% of video progress
  const travelProgress = Math.max(0, Math.min(1, clampedProgress / 0.88));
  const easedProgress = easeInOutCubic(travelProgress);
  const remainingKm = Math.max(0, Math.round(distanceKm * (1 - easedProgress)));
  const formattedKm = remainingKm.toLocaleString('en-US');

  // Fade HUD in gracefully at start and out smoothly before crossfade handoff
  const hudOpacity =
    clampedProgress < 0.025
      ? clampedProgress / 0.025
      : clampedProgress > 0.94
        ? Math.max(0, 1 - (clampedProgress - 0.94) / 0.06)
        : 1;

  // Scale caption timestamps proportionally against 17s reference duration
  const activeCaption = useMemo(() => {
    const scaledTime = clampedProgress * REFERENCE_DURATION_SEC;
    return FLIGHT_CAPTIONS.find((c) => scaledTime >= c.start && scaledTime <= c.end) || null;
  }, [clampedProgress]);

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
                  'linear-gradient(90deg, rgba(242, 116, 144, 0.55), rgba(255, 213, 158, 0.95))',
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
              transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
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
