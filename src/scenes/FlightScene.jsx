import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowRight, Play } from 'lucide-react';
import FlightHUD from '../components/flight/FlightHUD';

const FLIGHT_VIDEO_SRC = '/media/flight_intro.mp4';

export default function FlightScene({ onHandoff }) {
  const [progress, setProgress] = useState(0);
  const [autoplayBlocked, setAutoplayBlocked] = useState(false);
  const videoRef = useRef(null);
  const handoffFiredRef = useRef(false);

  const triggerHandoffOnce = useCallback(() => {
    if (handoffFiredRef.current) return;
    handoffFiredRef.current = true;
    onHandoff();
  }, [onHandoff]);

  // Attempt muted autoplay on mount; if browser policy rejects, surface minimal "Tap to Start Flight" button
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return undefined;

    let cancelled = false;
    const attemptPlay = () => {
      const playPromise = video.play();
      if (playPromise && typeof playPromise.then === 'function') {
        playPromise
          .then(() => {
            if (!cancelled) setAutoplayBlocked(false);
          })
          .catch(() => {
            if (!cancelled) setAutoplayBlocked(true);
          });
      }
    };

    if (video.readyState >= 2) {
      attemptPlay();
    } else {
      video.addEventListener('canplay', attemptPlay, { once: true });
    }

    return () => {
      cancelled = true;
      video.removeEventListener('canplay', attemptPlay);
    };
  }, []);

  // Sync HUD smoothly to video.currentTime / video.duration at 60fps & hand off at duration - 0.5s
  useEffect(() => {
    let rafId = 0;
    const syncClock = () => {
      rafId = window.requestAnimationFrame(syncClock);
      const video = videoRef.current;
      if (!video || !Number.isFinite(video.duration) || video.duration <= 0) return;

      const current = video.currentTime || 0;
      const dur = video.duration;
      setProgress(Math.max(0, Math.min(1, current / dur)));

      if (current >= Math.max(0, dur - 0.5)) {
        triggerHandoffOnce();
      }
    };

    rafId = window.requestAnimationFrame(syncClock);
    return () => window.cancelAnimationFrame(rafId);
  }, [triggerHandoffOnce]);

  const handleManualStart = useCallback(() => {
    const video = videoRef.current;
    if (!video) return;
    setAutoplayBlocked(false);
    video.play().catch(() => {});
  }, []);

  return (
    <motion.section
      key="stage-flight"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1, transition: { duration: 0.4, ease: [0.22, 1, 0.36, 1] } }}
      exit={{ opacity: 0, transition: { duration: 0.6, ease: [0.22, 1, 0.36, 1] } }}
      className="fixed inset-0 z-10 h-full w-full overflow-hidden bg-[#070913]"
      aria-label="Karachi to Faisalabad cinema flight"
    >
      <video
        ref={videoRef}
        src={FLIGHT_VIDEO_SRC}
        className="fixed inset-0 h-full w-full bg-[#070913] object-cover"
        preload="auto"
        playsInline
        autoPlay
        muted
        onPlay={() => setAutoplayBlocked(false)}
        onEnded={triggerHandoffOnce}
      />

      <FlightHUD progress={progress} />

      {/* Graceful Autoplay-Rejection Fallback Button */}
      <AnimatePresence>
        {autoplayBlocked && (
          <motion.div
            key="autoplay-overlay"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.3 }}
            className="fixed inset-0 z-40 flex items-center justify-center bg-[#070913]/65 backdrop-blur-sm"
          >
            <button
              type="button"
              onClick={handleManualStart}
              className="stationery-cta inline-flex items-center gap-2.5 rounded-full px-7 py-3 text-sm font-medium tracking-[0.05em] text-ivory-warm"
            >
              <Play className="h-4 w-4 text-gold-champagne" strokeWidth={1.6} aria-hidden="true" />
              <span>Tap to Start Flight</span>
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Discreet Skip Control for Replays or Quick Jump */}
      <button
        type="button"
        onClick={triggerHandoffOnce}
        aria-label="Skip flight introduction"
        className="quiet-glass fixed bottom-6 right-6 z-40 inline-flex items-center gap-1.5 rounded-full border-ivory-warm/15 px-3.5 py-2 text-xs font-medium text-ivory-warm/72 hover:text-ivory-warm"
      >
        <span>Skip</span>
        <ArrowRight className="h-3.5 w-3.5 text-gold-champagne/85" strokeWidth={1.6} aria-hidden="true" />
      </button>
    </motion.section>
  );
}
