import React, { useCallback, useMemo, useState } from 'react';
import { AnimatePresence } from 'framer-motion';
import FlightScene from './scenes/FlightScene';
import HeartScene from './scenes/HeartScene';
import RoseScene from './scenes/RoseScene';
import LetterScene from './scenes/LetterScene';
import BookingSceneStub from './scenes/BookingSceneStub';
import FilmOverlay from './components/chrome/FilmOverlay';
import MusicToggle from './components/chrome/MusicToggle';
import { useAmbientAudio } from './hooks/useAmbientAudio';

function parseInspectionParams() {
  if (typeof window === 'undefined') {
    return { initialStage: 'flight', initialRotDeg: null, instantBloom: false };
  }
  const params = new URLSearchParams(window.location.search);
  const stageParam = params.get('stage');
  const rotParam = params.get('rot');
  const instantParam = params.get('instant');

  const validStages = ['flight', 'heart', 'rose', 'letter', 'booking'];
  const initialStage = validStages.includes(stageParam) ? stageParam : 'flight';

  const parsedRot = rotParam !== null && rotParam !== '' ? Number(rotParam) : NaN;
  const initialRotDeg = Number.isFinite(parsedRot) ? parsedRot : null;
  const instantBloom = instantParam === '1' || instantParam === 'true';

  return { initialStage, initialRotDeg, instantBloom };
}

/**
 * Modular stage state machine ready for all 6 chapters:
 * 'flight' -> 'heart' -> 'rose' -> 'letter' -> 'booking' -> 'finale'
 */
export default function App() {
  const inspection = useMemo(() => parseInspectionParams(), []);
  const [stage, setStage] = useState(inspection.initialStage);
  const [flightRunKey, setFlightRunKey] = useState(0);
  const [activeRotDeg, setActiveRotDeg] = useState(inspection.initialRotDeg);
  const [activeInstantBloom, setActiveInstantBloom] = useState(inspection.instantBloom);
  const { isPlaying, toggleMusic } = useAmbientAudio();

  const handleFlightHandoff = useCallback(() => {
    setActiveRotDeg(null);
    setStage('heart');
  }, []);

  const handleOpenRose = useCallback(() => {
    setActiveInstantBloom(false);
    setStage('rose');
  }, []);

  const handleStepInsideLetter = useCallback(() => {
    setStage('letter');
  }, []);

  const handleUnlockBooking = useCallback(() => {
    setStage('booking');
  }, []);

  const handleBackToHeart = useCallback(() => {
    setActiveRotDeg(null);
    setStage('heart');
  }, []);

  const handleBackToRose = useCallback(() => {
    setActiveInstantBloom(true);
    setStage('rose');
  }, []);

  const handleBackToLetter = useCallback(() => {
    setStage('letter');
  }, []);

  const handleReplayFlight = useCallback(() => {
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
          <FlightScene key={`flight-${flightRunKey}`} onHandoff={handleFlightHandoff} />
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
          <RoseScene
            key="rose"
            onStepInside={handleStepInsideLetter}
            onBackToHeart={handleBackToHeart}
            instantBloom={activeInstantBloom}
          />
        )}

        {stage === 'letter' && (
          <LetterScene
            key="letter"
            onBackToRose={handleBackToRose}
            onUnlockBooking={handleUnlockBooking}
          />
        )}

        {stage === 'booking' && (
          <BookingSceneStub key="booking" onBackToLetter={handleBackToLetter} />
        )}
      </AnimatePresence>

      {/* Subtle 2.5% native-pixel animated 35mm film grain + soft radial vignette */}
      <FilmOverlay />
    </main>
  );
}
