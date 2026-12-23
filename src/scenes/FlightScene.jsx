import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { ArrowRight, Film } from 'lucide-react';
import { STORY_CONFIG } from '../config/storyConfig';
import FlightHUD from '../components/flight/FlightHUD';

/**
 * Generates deterministic pinpoint stars for the clean #070913 standby screen
 * shown only when /public/media/flight_intro.mp4 is not yet added.
 */
function useStandbyStars(count = 110) {
  return useMemo(() => {
    let seed = 11352486;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    return Array.from({ length: count }, (_, idx) => ({
      id: idx,
      left: `${(rand() * 100).toFixed(2)}%`,
      top: `${(rand() * 100).toFixed(2)}%`,
      size: rand() < 0.16 ? 2 : 1,
      opacity: (0.18 + rand() * 0.52).toFixed(2),
      gold: rand() < 0.25,
    }));
  }, [count]);
}

export default function FlightScene({ onHandoff }) {
  const [mediaState, setMediaState] = useState('checking'); // 'checking' | 'ready' | 'missing'
  const [progress, setProgress] = useState(0);
  const videoRef = useRef(null);
  const handoffFiredRef = useRef(false);
  const stars = useStandbyStars(110);

  const triggerHandoffOnce = useCallback(() => {
    if (handoffFiredRef.current) return;
    handoffFiredRef.current = true;
    onHandoff();
  }, [onHandoff]);

  // Verify real video asset exists in /public/media/ (guard against Vite SPA HTML 200 fallback)
  useEffect(() => {
    let cancelled = false;

    async function probeVideo(url) {
      try {
        const res = await fetch(url, { method: 'HEAD' });
        const ct = (res.headers.get('content-type') || '').toLowerCase();
        return res.ok && (ct.startsWith('video/') || ct.includes('octet-stream'));
      } catch {
        return false;
      }
    }

    (async () => {
      const hasMp4 = await probeVideo(STORY_CONFIG.media.videoMp4);
      if (cancelled) return;
      if (hasMp4) {
        setMediaState('ready');
        return;
      }
      const hasWebm = await probeVideo(STORY_CONFIG.media.videoWebm);
      if (cancelled) return;
      setMediaState(hasWebm ? 'ready' : 'missing');
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  // Sync HUD dynamically to video.currentTime / video.duration at 60fps
  useEffect(() => {
    if (mediaState !== 'ready') return undefined;

    let rafId = 0;
    const syncProgress = () => {
      rafId = window.requestAnimationFrame(syncProgress);
      const video = videoRef.current;
      if (!video || !Number.isFinite(video.duration) || video.duration <= 0) return;

      const current = video.currentTime || 0;
      const dur = video.duration;
      setProgress(Math.max(0, Math.min(1, current / dur)));

      if (current >= Math.max(0, dur - 0.5)) {
        triggerHandoffOnce();
      }
    };

    rafId = window.requestAnimationFrame(syncProgress);
    return () => window.cancelAnimationFrame(rafId);
  }, [mediaState, triggerHandoffOnce]);

  return (
    <motion.section
      key="stage-flight"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
      className="fixed inset-0 z-10 h-full w-full overflow-hidden bg-ink-deep"
      aria-label="Karachi to Faisalabad cinema flight"
    >
      {mediaState === 'ready' && (
        <>
          <video
            ref={videoRef}
            className="h-full w-full object-cover"
            muted
            playsInline
            autoPlay
            preload="auto"
            poster={STORY_CONFIG.media.posterWebp}
            onError={() => setMediaState('missing')}
            onEnded={triggerHandoffOnce}
          >
            <source src={STORY_CONFIG.media.videoWebm} type="video/webm" />
            <source src={STORY_CONFIG.media.videoMp4} type="video/mp4" />
          </video>

          <FlightHUD progress={progress} />
        </>
      )}

      {mediaState === 'missing' && (
        <div
          className="relative flex h-full w-full flex-col items-center justify-center overflow-hidden px-6 text-center"
          style={{
            background:
              'radial-gradient(ellipse 80% 65% at 50% 42%, #111528 0%, #070913 70%)',
          }}
        >
          {/* Quiet deep-space pinpoint starfield */}
          <div className="pointer-events-none absolute inset-0" aria-hidden="true">
            {stars.map((s) => (
              <span
                key={s.id}
                className="absolute rounded-full"
                style={{
                  left: s.left,
                  top: s.top,
                  width: `${s.size}px`,
                  height: `${s.size}px`,
                  opacity: s.opacity,
                  backgroundColor: s.gold ? '#FFD59E' : '#FFF3DC',
                }}
              />
            ))}
          </div>

          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
            className="relative z-10 flex max-w-lg flex-col items-center gap-5 rounded-2xl border border-ivory-warm/10 bg-ink-deep/65 px-8 py-9 backdrop-blur-md"
          >
            <div className="flex items-center gap-2 font-mono text-[11px] tracking-[0.2em] text-gold-champagne/80">
              <Film className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
              <span>
                {STORY_CONFIG.fromCode} {'\u2192'} {STORY_CONFIG.toCode}
              </span>
            </div>

            <p className="font-serif text-xl font-normal leading-relaxed text-ivory-warm/90 sm:text-2xl">
              Drop{' '}
              <code className="rounded bg-ivory-warm/10 px-2 py-0.5 font-mono text-sm text-gold-champagne">
                flight_intro.mp4
              </code>{' '}
              into{' '}
              <code className="rounded bg-ivory-warm/10 px-2 py-0.5 font-mono text-sm text-ivory-warm/80">
                /public/media/
              </code>{' '}
              {'\u2014'} or click Skip to Heart
            </p>

            <button
              type="button"
              onClick={triggerHandoffOnce}
              className="stationery-cta mt-1 inline-flex items-center gap-2.5 rounded-full px-7 py-3 text-sm font-medium tracking-[0.05em] text-ivory-warm"
            >
              <span>Skip to Heart</span>
              <ArrowRight className="h-4 w-4 text-gold-champagne" strokeWidth={1.5} aria-hidden="true" />
            </button>
          </motion.div>
        </div>
      )}
    </motion.section>
  );
}
