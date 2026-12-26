import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowLeft } from 'lucide-react';
import VintageEnvelope from '../components/letter/VintageEnvelope';
import ScrapbookLetter from '../components/letter/ScrapbookLetter';

const PORTAL_WHISPER_PHRASES = [
  'I love you',
  "Je t'aime",
  '\u0645\u06CC\u06BA \u062A\u0645 \u0633\u06D2 \u0645\u062D\u0628\u062A \u06A9\u0631\u062A\u0627 \u06C1\u0648\u06BA',
  'Te amo',
  '\u0623\u062D\u0628\u0643',
  '\uC0AC\uB791\uD574',
  '\u611B\u3057\u3066\u308B',
  'Ich liebe dich',
  'Ti amo',
  'Kocham ci\u0119',
  "\u03A3' \u03B1\u03B3\u03B1\u03C0\u03CE",
  'Seni seviyorum',
  '\u042F \u0442\u0435\u0431\u044F \u043B\u044E\u0431\u043B\u044E',
  'Eu te amo',
  'Jag \u00E4lskar dig',
  'Mahal kita',
];

function usePortalWhispers() {
  return useMemo(
    () =>
      PORTAL_WHISPER_PHRASES.map((phrase, idx) => {
        // Arrange 16 whispers along an elliptical ring strictly OUTSIDE the centered envelope silhouette
        const angle = (idx / PORTAL_WHISPER_PHRASES.length) * Math.PI * 2 - Math.PI * 0.42;
        const cosA = Math.cos(angle);
        const sinA = Math.sin(angle);
        const startRx = 318 + (idx % 3) * 18;
        const startRy = 186 + ((idx + 1) % 3) * 18;
        const radialDrift = 58 + ((idx * 17) % 66); // +55px to +125px outward
        const upwardFloat = -16 - ((idx * 9) % 22); // -16px to -38px gentle upward drift

        return {
          id: idx,
          phrase,
          startX: Math.round(cosA * startRx),
          startY: Math.round(sinA * startRy),
          endX: Math.round(cosA * (startRx + radialDrift)),
          endY: Math.round(sinA * (startRy + radialDrift * 0.62) + upwardFloat),
          delay: Number((0.05 + (idx % 8) * 0.055).toFixed(3)), // 0.05s - 0.435s gentle stagger
          duration: Number((2.55 + (idx % 5) * 0.11).toFixed(2)), // 2.55s - 2.99s dreamy drift
          fontSize: idx % 4 === 0 ? '18px' : '16px',
        };
      }),
    []
  );
}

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

export default function LetterScene({
  onBackToRose,
  onUnlockBooking,
  enteredFromPortal = false,
}) {
  const [envelopeState, setEnvelopeState] = useState('closed'); // 'closed' | 'opening' | 'teaser' | 'reading'
  const [portalClickLocked, setPortalClickLocked] = useState(() => Boolean(enteredFromPortal));
  const openTimerRef = useRef(null);
  const dustMotes = useAmbientDustMotes(36);
  const portalWhispers = usePortalWhispers();

  useEffect(() => {
    if (!enteredFromPortal) {
      setPortalClickLocked(false);
      return undefined;
    }
    setPortalClickLocked(true);
    const unlockId = window.setTimeout(() => {
      setPortalClickLocked(false);
    }, 780);
    return () => window.clearTimeout(unlockId);
  }, [enteredFromPortal]);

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
      transition={{ duration: enteredFromPortal ? 0.24 : 0.7, ease: [0.22, 1, 0.36, 1] }}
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

      {/* Warm Candlelight Portal Aura (0.48s -> 1.45s global, settling to 0.14 ambient warmth) */}
      {enteredFromPortal && (
        <motion.div
          initial={{ scale: 0.45, opacity: 0 }}
          animate={{ scale: [0.45, 1.15, 1.08], opacity: [0, 1, 0.5] }}
          transition={{ duration: 0.97, times: [0, 0.62, 1], ease: [0.22, 1, 0.36, 1] }}
          className="pointer-events-none fixed left-1/2 top-1/2 z-[6] h-[540px] w-[680px] -translate-x-1/2 -translate-y-1/2 rounded-full"
          style={{
            background:
              'radial-gradient(circle, rgba(246, 206, 136, 0.28) 0%, rgba(196, 130, 72, 0.10) 42%, transparent 72%)',
          }}
          aria-hidden="true"
        />
      )}

      {/* 16 Curated Floating Golden Whisper Words (calm 2.5s - 3.0s graceful drift outside envelope) */}
      {enteredFromPortal && (
        <div
          className="pointer-events-none fixed inset-0 z-[8] overflow-hidden"
          aria-hidden="true"
        >
          {portalWhispers.map((w) => (
            <motion.span
              key={w.id}
              initial={{ x: w.startX, y: w.startY, opacity: 0, scale: 0.94 }}
              animate={{
                x: w.endX,
                y: w.endY,
                opacity: [0, 0.85, 0.85, 0],
                scale: [0.94, 1.02, 1.03, 0.98],
              }}
              transition={{
                duration: w.duration,
                delay: w.delay,
                times: [0, 0.25, 0.65, 1],
                ease: [0.22, 1, 0.36, 1],
              }}
              className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 whitespace-nowrap italic"
              style={{
                fontFamily:
                  '"Cormorant Garamond", "Noto Nastaliq Urdu", "Noto Serif JP", Georgia, serif',
                fontSize: w.fontSize,
                color: '#F5D69B',
                textShadow: '0 0 14px rgba(245, 214, 155, 0.42)',
              }}
            >
              {w.phrase}
            </motion.span>
          ))}
        </div>
      )}

      {/* Discreet Top-Left Back Navigation (fades in cleanly at 1.32s - 1.72s global when entering from portal) */}
      <motion.button
        type="button"
        onClick={onBackToRose}
        aria-label="Back to golden typography portrait"
        initial={enteredFromPortal ? { opacity: 0, y: -6 } : false}
        animate={{ opacity: 1, y: 0 }}
        transition={
          enteredFromPortal
            ? { delay: 0.84, duration: 0.4, ease: 'easeOut' }
            : { duration: 0.3 }
        }
        className="quiet-glass fixed left-6 top-6 z-50 inline-flex items-center gap-2 rounded-full border-ivory-warm/15 px-4 py-2 text-xs font-medium tracking-wide text-ivory-warm/80 hover:text-ivory-warm"
      >
        <ArrowLeft className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
        <span>Back</span>
      </motion.button>

      {/* Main Centered Stationery Stage — 3D rising envelope entrance when entering from Golden Silk Portal */}
      <div
        className="relative z-10 h-full w-full"
        style={{ perspective: '1200px' }}
      >
        <AnimatePresence mode="sync">
          {envelopeState !== 'reading' ? (
            <motion.div
              key="envelope-phase"
              initial={
                enteredFromPortal
                  ? { opacity: 0, scale: 0.48, y: 42, rotateX: 16, rotateZ: -3 }
                  : { opacity: 0, y: 14 }
              }
              animate={
                enteredFromPortal
                  ? { opacity: 1, scale: 1, y: 0, rotateX: 0, rotateZ: 0 }
                  : { opacity: 1, y: 0 }
              }
              exit={{ opacity: 0, scale: 0.96, y: -10 }}
              transition={
                enteredFromPortal
                  ? {
                      opacity: { delay: 0.01, duration: 0.36, ease: 'easeOut' },
                      scale: { delay: 0.02, duration: 0.92, ease: [0.22, 1, 0.36, 1] },
                      y: { delay: 0.02, duration: 0.92, ease: [0.22, 1, 0.36, 1] },
                      rotateX: { delay: 0.02, duration: 0.92, ease: [0.22, 1, 0.36, 1] },
                      rotateZ: { delay: 0.02, duration: 0.92, ease: [0.22, 1, 0.36, 1] },
                    }
                  : { duration: 0.55, ease: [0.22, 1, 0.36, 1] }
              }
              className="absolute inset-0 flex items-center justify-center"
              style={{
                transformStyle: 'preserve-3d',
                pointerEvents: portalClickLocked ? 'none' : 'auto',
              }}
            >
              <VintageEnvelope
                envelopeState={envelopeState}
                onSealTap={handleSealTap}
                onReadMore={handleReadMore}
                enteredFromPortal={enteredFromPortal}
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
