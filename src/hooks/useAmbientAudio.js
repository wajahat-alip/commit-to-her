import { useCallback, useEffect, useRef, useState } from 'react';
import { STORY_CONFIG } from '../config/storyConfig';

/**
 * Strictly user-triggered ambient audio controller.
 * Primary source: /audio/bg-music.mp3.
 * If bg-music.mp3 is not yet placed in /public/audio/, gracefully synthesizes
 * a quiet, warm felt-pad harmonic loop via Web Audio API so toggling never errors.
 */
export function useAmbientAudio() {
  const [isPlaying, setIsPlaying] = useState(false);
  const audioRef = useRef(null);
  const synthRef = useRef(null);
  const fadeTimerRef = useRef(null);

  const stopSynth = useCallback(() => {
    const synth = synthRef.current;
    if (!synth) return;
    if (synth.intervalId) {
      window.clearInterval(synth.intervalId);
    }
    try {
      const now = synth.ctx.currentTime;
      synth.masterGain.gain.cancelScheduledValues(now);
      synth.masterGain.gain.setTargetAtTime(0.0001, now, 0.25);
      window.setTimeout(() => {
        synth.oscillators.forEach((osc) => {
          try {
            osc.stop();
          } catch {
            // already stopped
          }
        });
        synth.ctx.close().catch(() => {});
      }, 650);
    } catch {
      // ignore teardown errors
    }
    synthRef.current = null;
  }, []);

  const startSynthFallback = useCallback(() => {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return false;

    const ctx = new AudioCtx();
    const masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(0.0001, ctx.currentTime);
    masterGain.gain.linearRampToValueAtTime(0.065, ctx.currentTime + 1.4);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(620, ctx.currentTime);
    filter.connect(masterGain);
    masterGain.connect(ctx.destination);

    // Warm Shinkai twilight harmonic voicing (Dmaj9 -> Bm9 -> Gmaj7 -> A6)
    const chords = [
      [146.83, 220.0, 277.18, 329.63],
      [123.47, 185.0, 220.0, 293.66],
      [98.0, 146.83, 196.0, 246.94],
      [110.0, 164.81, 220.0, 277.18],
    ];
    let chordIndex = 0;

    const oscillators = chords[0].map((freq) => {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, ctx.currentTime);
      const voiceGain = ctx.createGain();
      voiceGain.gain.setValueAtTime(0.22, ctx.currentTime);
      osc.connect(voiceGain);
      voiceGain.connect(filter);
      osc.start();
      return osc;
    });

    const intervalId = window.setInterval(() => {
      chordIndex = (chordIndex + 1) % chords.length;
      const nextChord = chords[chordIndex];
      const now = ctx.currentTime;
      oscillators.forEach((osc, idx) => {
        osc.frequency.setTargetAtTime(nextChord[idx], now, 0.85);
      });
    }, 4800);

    synthRef.current = { ctx, masterGain, oscillators, intervalId };
    return true;
  }, []);

  const stopAll = useCallback(() => {
    if (fadeTimerRef.current) {
      window.clearInterval(fadeTimerRef.current);
      fadeTimerRef.current = null;
    }

    const audio = audioRef.current;
    if (audio && !audio.paused) {
      fadeTimerRef.current = window.setInterval(() => {
        if (audio.volume > 0.04) {
          audio.volume = Math.max(0, audio.volume - 0.05);
        } else {
          audio.volume = 0;
          audio.pause();
          window.clearInterval(fadeTimerRef.current);
          fadeTimerRef.current = null;
        }
      }, 30);
    }

    stopSynth();
    setIsPlaying(false);
  }, [stopSynth]);

  const startPlayback = useCallback(async () => {
    try {
      const probe = await fetch(STORY_CONFIG.media.bgMusic, { method: 'HEAD' });
      const contentType = probe.headers.get('content-type') || '';
      const hasAudioFile = probe.ok && (contentType.startsWith('audio/') || contentType.includes('octet-stream'));

      if (hasAudioFile) {
        if (!audioRef.current) {
          const el = new Audio(STORY_CONFIG.media.bgMusic);
          el.loop = true;
          el.preload = 'auto';
          el.volume = 0;
          audioRef.current = el;
        }
        const audio = audioRef.current;
        await audio.play();
        if (fadeTimerRef.current) window.clearInterval(fadeTimerRef.current);
        fadeTimerRef.current = window.setInterval(() => {
          if (audio.volume < 0.42) {
            audio.volume = Math.min(0.45, audio.volume + 0.04);
          } else {
            window.clearInterval(fadeTimerRef.current);
            fadeTimerRef.current = null;
          }
        }, 40);
        setIsPlaying(true);
        return;
      }
    } catch {
      // Fallback to gentle felt-pad Web Audio synthesis when mp3 is absent
    }

    if (startSynthFallback()) {
      setIsPlaying(true);
    }
  }, [startSynthFallback]);

  const toggleMusic = useCallback(() => {
    if (isPlaying) {
      stopAll();
    } else {
      startPlayback();
    }
  }, [isPlaying, startPlayback, stopAll]);

  useEffect(() => {
    return () => {
      if (fadeTimerRef.current) window.clearInterval(fadeTimerRef.current);
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current.src = '';
        audioRef.current = null;
      }
      stopSynth();
    };
  }, [stopSynth]);

  return { isPlaying, toggleMusic };
}
