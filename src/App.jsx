import React, { useCallback, useMemo, useState } from 'react';
import { AnimatePresence } from 'framer-motion';
import FlightScene from './scenes/FlightScene';
import HeartScene from './scenes/HeartScene';
import RoseSceneStub from './scenes/RoseSceneStub';
import FilmOverlay from './components/chrome/FilmOverlay';
import MusicToggle from './components/chrome/MusicToggle';
import { useAmbientAudio } from './hooks/useAmbientAudio';

function parseInspectionParams() {
  if (typeof window === 'undefined') {
    return { initialStage: 'flight', lockedTime: null, initialRotDeg: null };
  }
  const params = new URLSearchParams(window.location.search);
  const stageParam = params.get('stage');
  const tParam = params.get('t');
  const rotParam = params.get('rot');

  const initialStage =
    stageParam === 'heart' || stageParam === 'rose' || stageParam === 'flight'
      ? stageParam
      : 'flight';

  const parsedT = tParam !== null && tParam !== '' ? Number(tParam) : NaN;
  const lockedTime = Number.isFinite(parsedT) ? parsedT : null;

  const parsedRot = rotParam !== null && rotParam !== '' ? Number(rotParam) : NaN;
  const initialRotDeg = Number.isFinite(parsedRot) ? parsedRot : null;

  return { initialStage, lockedTime, initialRotDeg };
}

/**
 * Modular stage state machine ready for all 6 chapters:
 * 'flight' -> 'heart' -> 'rose' -> 'letter' -> 'booking' -> 'finale'
 */
export default function App() {
  const inspection = useMemo(() => parseInspectionParams(), []);
  const [stage, setStage] = useState(inspection.initialStage);
  const [flightRunKey, setFlightRunKey] = useState(0);
  const [activeLockedTime, setActiveLockedTime] = useState(inspection.lockedTime);
  const [activeRotDeg, setActiveRotDeg] = useState(inspection.initialRotDeg);
  const { isPlaying, toggleMusic } = useAmbientAudio();

  const handleFlightHandoff = useCallback(() => {
    setActiveRotDeg(null);
    setStage('heart');
  }, []);

  const handleOpenRose = useCallback(() => {
    setStage('rose');
  }, []);

  const handleBackToHeart = useCallback(() => {
    setActiveRotDeg(null);
    setStage('heart');
  }, []);

  const handleReplayFlight = useCallback(() => {
    setActiveLockedTime(null);
    setActiveRotDeg(null);
    setFlightRunKey((k) => k + 1);
    setStage('flight');
  }, []);

  return (
    <main className="relative h-full w-full overflow-hidden bg-ink-deep text-ivory-warm">
      {/* Persistent top-right user-triggered ambient music toggle */}
      <MusicToggle isPlaying={isPlaying} onToggle={toggleMusic} />

      {/* Silky crossfade scene orchestrator */}
      <AnimatePresence mode="sync">
        {stage === 'flight' && (
          <FlightScene
            key={`flight-${flightRunKey}`}
            onHandoff={handleFlightHandoff}
            lockedTime={activeLockedTime}
          />
        )}

        {stage === 'heart' && (
          <HeartScene
            key="heart"
            onOpenNext={handleOpenRose}
            onReplayFlight={handleReplayFlight}
            initialRotDeg={activeRotDeg}
          />
        )}

        {stage === 'rose' && (
          <RoseSceneStub
            key="rose"
            onBackToHeart={handleBackToHeart}
            onReplayFlight={handleReplayFlight}
          />
        )}
      </AnimatePresence>

      {/* Subtle 2.5% native-pixel animated 35mm film grain + soft radial vignette */}
      <FilmOverlay />
    </main>
  );
}
