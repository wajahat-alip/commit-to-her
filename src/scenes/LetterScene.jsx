import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowLeft } from 'lucide-react';
import VintageEnvelope from '../components/letter/VintageEnvelope';
import ScrapbookLetter from '../components/letter/ScrapbookLetter';

function useAmbientDustMotes(count = 36) {
  return useMemo(() => {
    let seed = 9876543;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    return Array.from({ length: count }, (_, idx) => ({
      id: idx,
      left: `${(rand() * 100).toFixed(2)}%`,
      top: `${(rand() * 100).toFixed(2)}%`,
      size: (1.5 + rand() * 2.2).toFixed(1),
      duration: (5.5 + rand() * 5.5).toFixed(1),
      delay: (rand() * 4).toFixed(1),
      driftY: Math.round(-16 - rand() * 24),
      opacity: (0.2 + rand() * 0.45).toFixed(2),
    }));
  }, [count]);
}

export default function LetterScene({ onBackToRose, onUnlockBooking }) {
  const [envelopeState, setEnvelopeState] = useState('closed'); // 'closed' | 'opening' | 'teaser' | 'reading'
  const openTimerRef = useRef(null);
  const dustMotes = useAmbientDustMotes(36);

  // Exact opening choreography:
  // 0.00s -> 0.35s: wax seal releases with gold sparkle burst
  // 0.25s -> 0.90s: top triangular flap hinges open -180deg (dropping to z-12 at ~0.56s)
  // 0.75s -> 1.45s: teaser card smoothly slides UP out of the inside pocket ('teaser')
  const handleSealTap = useCallback(() => {
    if (envelopeState !== 'closed') return;
    setEnvelopeState('opening');
    openTimerRef.current = window.setTimeout(() => {
      setEnvelopeState('teaser');
    }, 750);
  }, [envelopeState]);

  const handleReadMore = useCallback(() => {
    setEnvelopeState('reading');
  }, []);

  useEffect(() => {
    return () => {
      if (openTimerRef.current) {
        window.clearTimeout(openTimerRef.current);
      }
    };
  }, []);

  return (
    <motion.section
      key="stage-letter"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
      className="fixed inset-0 z-20 flex h-full w-full items-center justify-center overflow-hidden bg-ink-deep px-4 py-16"
      style={{
        background:
          'radial-gradient(ellipse 68% 58% at 50% 48%, rgba(242, 207, 160, 0.09) 0%, rgba(42, 30, 48, 0.24) 38%, #070913 78%)',
      }}
      aria-label="Wax-sealed linen envelope and personal letter"
    >
      {/* Gentle Floating Midnight Candlelight Dust Motes */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden" aria-hidden="true">
        {dustMotes.map((m) => (
          <motion.span
            key={m.id}
            animate={{
              y: [0, m.driftY, 0],
              opacity: [0.08, Number(m.opacity), 0.08],
            }}
            transition={{
              duration: Number(m.duration),
              delay: Number(m.delay),
              repeat: Infinity,
              ease: 'easeInOut',
            }}
            className="absolute rounded-full bg-gold-champagne"
            style={{
              left: m.left,
              top: m.top,
              width: `${m.size}px`,
              height: `${m.size}px`,
              boxShadow: '0 0 6px rgba(242, 207, 160, 0.45)',
            }}
          />
        ))}
      </div>

      {/* Discreet Top-Left Back to Rose Control */}
      <button
        type="button"
        onClick={onBackToRose}
        aria-label="Back to 3D blooming rose"
        className="quiet-glass fixed left-6 top-6 z-50 inline-flex items-center gap-2 rounded-full border-ivory-warm/15 px-4 py-2 text-xs font-medium tracking-wide text-ivory-warm/80 hover:text-ivory-warm"
      >
        <ArrowLeft className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
        <span>Back to Rose</span>
      </button>

      {/* Main Centered Stationery Stage — simultaneous crossfade eliminates any dark grey box flash on Read More! */}
      <div className="relative z-10 h-full w-full">
        <AnimatePresence mode="sync">
          {envelopeState !== 'reading' ? (
            <motion.div
              key="envelope-phase"
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: -10 }}
              transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
              className="absolute inset-0 flex items-center justify-center"
            >
              <VintageEnvelope
                envelopeState={envelopeState}
                onSealTap={handleSealTap}
                onReadMore={handleReadMore}
              />
            </motion.div>
          ) : (
            <motion.div
              key="letter-phase"
              initial={{ opacity: 0, scale: 0.96, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.97 }}
              transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
              className="absolute inset-0 flex items-center justify-center"
            >
              <ScrapbookLetter onUnlockBooking={onUnlockBooking} />
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </motion.section>
  );
}
