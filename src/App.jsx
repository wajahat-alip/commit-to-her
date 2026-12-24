import React, { useCallback, useMemo, useState } from 'react';
import { AnimatePresence } from 'framer-motion';
import FlightScene from './scenes/FlightScene';
import HeartScene from './scenes/HeartScene';
import RoseScene from './scenes/RoseScene';
import LetterScene from './scenes/LetterScene';
import QuestionScene from './scenes/QuestionScene';
import BookingScene from './scenes/BookingScene';
import LilyCanvas from './components/lily/LilyCanvas';
import FilmOverlay from './components/chrome/FilmOverlay';
import MusicToggle from './components/chrome/MusicToggle';
import { useAmbientAudio } from './hooks/useAmbientAudio';

function parseInspectionParams() {
  if (typeof window === 'undefined') {
    return { initialStage: 'flight', initialRotDeg: null, roseTime: null, roseZoom: false };
  }
  const params = new URLSearchParams(window.location.search);
  const stageParam = params.get('stage');
  const rotParam = params.get('rot');
  const tParam = params.get('t');
  const zoomParam = params.get('zoom');

  const validStages = ['flight', 'heart', 'rose', 'letter', 'question', 'booking'];
  const initialStage = validStages.includes(stageParam) ? stageParam : 'flight';

  const parsedRot = rotParam !== null && rotParam !== '' ? Number(rotParam) : NaN;
  const initialRotDeg = Number.isFinite(parsedRot) ? parsedRot : null;

  const parsedT = tParam !== null && tParam !== '' ? Number(tParam) : NaN;
  const roseTime = Number.isFinite(parsedT) ? parsedT : null;
  const roseZoom = zoomParam === '1' || zoomParam === 'true';

  return { initialStage, initialRotDeg, roseTime, roseZoom };
}

/**
 * Full 6-stage interactive confession flow:
 * 'flight' -> 'heart' -> 'rose' -> 'letter' -> 'question' -> 'booking'
 */
export default function App() {
  const inspection = useMemo(() => parseInspectionParams(), []);
  const [stage, setStage] = useState(inspection.initialStage);
  const [flightRunKey, setFlightRunKey] = useState(0);
  const [activeRotDeg, setActiveRotDeg] = useState(inspection.initialRotDeg);
  const [activeRoseTime, setActiveRoseTime] = useState(inspection.roseTime);
  const [activeRoseZoom, setActiveRoseZoom] = useState(inspection.roseZoom);
  const [lilyMood, setLilyMood] = useState(
    inspection.initialStage === 'booking' ? 'booking' : 'waiting'
  );
  const { isPlaying, toggleMusic } = useAmbientAudio();

  const handleFlightHandoff = useCallback(() => {
    setActiveRotDeg(null);
    setStage('heart');
  }, []);

  const handleOpenRose = useCallback(() => {
    setActiveRoseTime(null);
    setActiveRoseZoom(false);
    setStage('rose');
  }, []);

  const handleStepInsideLetter = useCallback(() => {
    setStage('letter');
  }, []);

  const handleOpenQuestion = useCallback(() => {
    setLilyMood('waiting');
    setStage('question');
  }, []);

  const handleOpenBooking = useCallback(() => {
    setLilyMood('booking');
    setStage('booking');
  }, []);

  const handleBackToHeart = useCallback(() => {
    setActiveRotDeg(null);
    setStage('heart');
  }, []);

  const handleBackToRose = useCallback(() => {
    setActiveRoseTime(null);
    setActiveRoseZoom(false);
    setStage('rose');
  }, []);

  const handleBackToLetter = useCallback(() => {
    setStage('letter');
  }, []);

  const handleBackToQuestion = useCallback(() => {
    setLilyMood('waiting');
    setStage('question');
  }, []);

  const handleReplayFlight = useCallback(() => {
    setActiveRotDeg(null);
    setLilyMood('waiting');
    setFlightRunKey((k) => k + 1);
    setStage('flight');
  }, []);

  const showLilyBackdrop = stage === 'question' || stage === 'booking';

  return (
    <main className="relative h-full w-full overflow-hidden bg-ink-deep text-ivory-warm">
      {/* Persistent top-right user-triggered ambient music toggle */}
      <MusicToggle isPlaying={isPlaying} onToggle={toggleMusic} />

      {/* Persistent live Kenzamn/lily WebGL backdrop across Scene 3.5 ('question') and Scene 4 ('booking') */}
      {showLilyBackdrop && (
        <LilyCanvas
          mood={stage === 'booking' ? 'booking' : lilyMood}
          layout={stage === 'booking' ? 'booking' : 'question'}
        />
      )}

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
            lockedTime={activeRoseTime}
            initialZoom={activeRoseZoom}
          />
        )}

        {stage === 'letter' && (
          <LetterScene
            key="letter"
            onBackToRose={handleBackToRose}
            onUnlockBooking={handleOpenQuestion}
          />
        )}

        {stage === 'question' && (
          <QuestionScene
            key="question"
            onProceedToBooking={handleOpenBooking}
            onBackToLetter={handleBackToLetter}
            onRevisitRose={handleBackToRose}
            onMoodChange={setLilyMood}
          />
        )}

        {stage === 'booking' && (
          <BookingScene
            key="booking"
            onBackToQuestion={handleBackToQuestion}
            onReplayJourney={handleReplayFlight}
          />
        )}
      </AnimatePresence>

      {/* Subtle 2.5% native-pixel animated 35mm film grain + soft radial vignette */}
      <FilmOverlay />
    </main>
  );
}
