import React from 'react';
import { motion } from 'framer-motion';
import { ArrowRight, RotateCcw } from 'lucide-react';
import { STORY_CONFIG } from '../config/storyConfig';
import HeartCanvas from '../components/heart/HeartCanvas';

export default function HeartScene({ onOpenNext, onReplayFlight, initialRotDeg = null }) {
  const { fromCity, toCity, distanceKm, receiverName } = STORY_CONFIG;
  const instantReveal = initialRotDeg !== null;

  return (
    <motion.section
      key="stage-heart"
      initial={{ opacity: instantReveal ? 1 : 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
      className="fixed inset-0 z-20 h-full w-full overflow-hidden bg-ink-deep"
      aria-label={`Interactive heart crafted for ${receiverName}`}
    >
      {/* Full-bleed sculpted 3D implicit GLSL Particle Heart */}
      <HeartCanvas initialRotDeg={initialRotDeg} />

      {/* Crisp single-line editorial typography in calm lower optical space */}
      <div className="pointer-events-none fixed inset-x-0 bottom-0 z-30 flex flex-col items-center px-6 pb-9 text-center sm:pb-11">
        <motion.div
          initial={instantReveal ? { opacity: 1, y: 0 } : { opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: instantReveal ? 0 : 0.75, duration: 0.85, ease: [0.22, 1, 0.36, 1] }}
          className="flex flex-col items-center"
        >
          {/* Single-line monospace journey coordinate micro-tag */}
          <p
            className="tabular-nums-strict mb-3 whitespace-nowrap font-mono tracking-[0.2em] text-gold-champagne/80"
            style={{ fontSize: 'clamp(9.5px, 1vw, 11.5px)' }}
          >
            {fromCity.toUpperCase()} {'\u2192'} {toCity.toUpperCase()} {'\u00B7'}{' '}
            {distanceKm.toLocaleString('en-US')} KM {'\u2192'} 0
          </p>

          {/* Single-line fluid editorial serif reveal (never wraps onto cramped 2 lines) */}
          <h1
            className="mb-6 whitespace-nowrap font-serif font-normal leading-tight tracking-[0.01em] text-ivory-warm"
            style={{ fontSize: 'clamp(1.15rem, 3.05vw, 2.35rem)' }}
          >
            For {receiverName} {'\u2014'}{' '}
            <span className="italic text-rose-blush/95">something made just for you</span>
          </h1>

          {/* Tactile champagne-rose glass Primary CTA */}
          <button
            type="button"
            onClick={onOpenNext}
            className="stationery-cta pointer-events-auto inline-flex items-center gap-3 rounded-full px-7 py-3 text-sm font-medium tracking-[0.06em] text-ivory-warm"
          >
            <span>Tap to Open</span>
            <ArrowRight className="h-4 w-4 text-gold-champagne" strokeWidth={1.5} aria-hidden="true" />
          </button>

          <p className="mt-3.5 font-sans text-[11px] tracking-[0.05em] text-ivory-warm/40">
            Drag to turn in 3D
          </p>
        </motion.div>
      </div>

      {/* Discreet Bottom-Left Replay Flight Control */}
      <motion.button
        type="button"
        onClick={onReplayFlight}
        initial={instantReveal ? { opacity: 1 } : { opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: instantReveal ? 0 : 1.0, duration: 0.6 }}
        aria-label="Replay flight introduction"
        className="quiet-glass fixed bottom-6 left-6 z-40 inline-flex items-center gap-2 rounded-full border-ivory-warm/15 px-3.5 py-2 text-xs font-medium text-ivory-warm/80 hover:text-ivory-warm"
      >
        <RotateCcw className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
        <span className="hidden sm:inline">Replay Flight</span>
      </motion.button>
    </motion.section>
  );
}
