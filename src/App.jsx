import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence } from 'framer-motion';
import FlightScene from './scenes/FlightScene';
import HeartScene from './scenes/HeartScene';
import RoseScene from './scenes/RoseScene';
import PortraitScene from './scenes/PortraitScene';
import LetterScene from './scenes/LetterScene';
import QuestionScene from './scenes/QuestionScene';
import BookingScene from './scenes/BookingScene';
import LilyCanvas from './components/lily/LilyCanvas';
import FilmOverlay from './components/chrome/FilmOverlay';
import MusicToggle from './components/chrome/MusicToggle';
import { useAmbientAudio } from './hooks/useAmbientAudio';

function parseInspectionParams() {
  if (typeof window === 'undefined') {
    return {
      initialStage: 'flight',
      initialRotDeg: null,
      roseTime: null,
      roseZoom: false,
      portraitTime: null,
    };
  }
  const params = new URLSearchParams(window.location.search);
  const stageParam = params.get('stage');
  const rotParam = params.get('rot');
  const tParam = params.get('t');
  const zoomParam = params.get('zoom');
  const ptParam = params.get('pt');

  const validStages = ['flight', 'heart', 'rose', 'portrait', 'letter', 'question', 'booking'];
  const initialStage = validStages.includes(stageParam) ? stageParam : 'flight';

  const parsedRot = rotParam !== null && rotParam !== '' ? Number(rotParam) : NaN;
  const initialRotDeg = Number.isFinite(parsedRot) ? parsedRot : null;

  const parsedT = tParam !== null && tParam !== '' ? Number(tParam) : NaN;
  const roseTime = Number.isFinite(parsedT) ? parsedT : null;
  const roseZoom = zoomParam === '1' || zoomParam === 'true';

  const parsedPt = ptParam !== null && ptParam !== '' ? Number(ptParam) : NaN;
  const portraitTime = Number.isFinite(parsedPt) ? parsedPt : null;

  return { initialStage, initialRotDeg, roseTime, roseZoom, portraitTime };
}

/**
 * Full 7-stage interactive confession flow:
 * 'flight' -> 'heart' -> 'rose' -> 'portrait' -> 'letter' -> 'question' -> 'booking'
 */
export default function App() {
  const inspection = useMemo(() => parseInspectionParams(), []);
  const [stage, setStage] = useState(inspection.initialStage);
  const [flightRunKey, setFlightRunKey] = useState(0);
  const [activeRotDeg, setActiveRotDeg] = useState(inspection.initialRotDeg);
  const [activeRoseTime, setActiveRoseTime] = useState(inspection.roseTime);
  const [activeRoseZoom, setActiveRoseZoom] = useState(inspection.roseZoom);
  const [activePortraitTime, setActivePortraitTime] = useState(inspection.portraitTime);
  const [lilyMood, setLilyMood] = useState(
    inspection.initialStage === 'booking' ? 'booking' : 'waiting'
  );
  const [portalToLetter, setPortalToLetter] = useState(false);
  const [letterFromPortal, setLetterFromPortal] = useState(false);
  const portalTimersRef = useRef({ mountLetter: null, unmountPortrait: null });
  const { isPlaying, toggleMusic } = useAmbientAudio();

  const clearPortalTimers = useCallback(() => {
    if (portalTimersRef.current.mountLetter) {
      window.clearTimeout(portalTimersRef.current.mountLetter);
      portalTimersRef.current.mountLetter = null;
    }
    if (portalTimersRef.current.unmountPortrait) {
      window.clearTimeout(portalTimersRef.current.unmountPortrait);
      portalTimersRef.current.unmountPortrait = null;
    }
  }, []);

  useEffect(() => () => clearPortalTimers(), [clearPortalTimers]);

  const handleFlightHandoff = useCallback(() => {
    clearPortalTimers();
    setPortalToLetter(false);
    setLetterFromPortal(false);
    setActiveRotDeg(null);
    setStage('heart');
  }, [clearPortalTimers]);

  const handleOpenRose = useCallback(() => {
    clearPortalTimers();
    setPortalToLetter(false);
    setLetterFromPortal(false);
    setActiveRoseTime(null);
    setActiveRoseZoom(false);
    setStage('rose');
  }, [clearPortalTimers]);

  const handleOpenPortrait = useCallback(() => {
    clearPortalTimers();
    setPortalToLetter(false);
    setLetterFromPortal(false);
    setActivePortraitTime(null);
    setStage('portrait');
  }, [clearPortalTimers]);

  const handleBackToPortrait = useCallback(() => {
    clearPortalTimers();
    setPortalToLetter(false);
    setLetterFromPortal(false);
    setActivePortraitTime(null);
    setStage('portrait');
  }, [clearPortalTimers]);

  const handleStepInsideLetter = useCallback(() => {
    if (portalToLetter) return;
    clearPortalTimers();
    setPortalToLetter(true);

    // t = 0.48s: mount LetterScene at z-20 directly beneath the parting 3D golden silk curtain (z-30)
    portalTimersRef.current.mountLetter = window.setTimeout(() => {
      portalTimersRef.current.mountLetter = null;
      setLetterFromPortal(true);
      setStage('letter');
    }, 480);

    // t = 1.58s: cleanly unmount PortraitScene after all parting golden words have dissolved to alpha = 0
    portalTimersRef.current.unmountPortrait = window.setTimeout(() => {
      portalTimersRef.current.unmountPortrait = null;
      setPortalToLetter(false);
    }, 1580);
  }, [portalToLetter, clearPortalTimers]);

  const handleOpenQuestion = useCallback(() => {
    clearPortalTimers();
    setPortalToLetter(false);
    setLetterFromPortal(false);
    setLilyMood('waiting');
    setStage('question');
  }, [clearPortalTimers]);

  const handleOpenBooking = useCallback(() => {
    clearPortalTimers();
    setPortalToLetter(false);
    setLetterFromPortal(false);
    setLilyMood('booking');
    setStage('booking');
  }, [clearPortalTimers]);

  const handleBackToHeart = useCallback(() => {
    clearPortalTimers();
    setPortalToLetter(false);
    setLetterFromPortal(false);
    setActiveRotDeg(null);
    setStage('heart');
  }, [clearPortalTimers]);

  const handleBackToRose = useCallback(() => {
    clearPortalTimers();
    setPortalToLetter(false);
    setLetterFromPortal(false);
    setActiveRoseTime(null);
    setActiveRoseZoom(false);
    setStage('rose');
  }, [clearPortalTimers]);

  const handleBackToLetter = useCallback(() => {
    clearPortalTimers();
    setPortalToLetter(false);
    setLetterFromPortal(false);
    setStage('letter');
  }, [clearPortalTimers]);

  const handleBackToQuestion = useCallback(() => {
    clearPortalTimers();
    setPortalToLetter(false);
    setLetterFromPortal(false);
    setLilyMood('waiting');
    setStage('question');
  }, [clearPortalTimers]);

  const handleReplayFlight = useCallback(() => {
    clearPortalTimers();
    setPortalToLetter(false);
    setLetterFromPortal(false);
    setActiveRotDeg(null);
    setLilyMood('waiting');
    setFlightRunKey((k) => k + 1);
    setStage('flight');
  }, [clearPortalTimers]);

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
            onStepInside={handleOpenPortrait}
            onBackToHeart={handleBackToHeart}
            lockedTime={activeRoseTime}
            initialZoom={activeRoseZoom}
          />
        )}

        {(stage === 'portrait' || portalToLetter) && (
          <PortraitScene
            key="portrait"
            onOpenLetter={handleStepInsideLetter}
            onBackToRose={handleBackToRose}
            lockedTime={activePortraitTime}
            portalExiting={portalToLetter}
          />
        )}

        {stage === 'letter' && (
          <LetterScene
            key="letter"
            onBackToRose={handleBackToPortrait}
            onUnlockBooking={handleOpenQuestion}
            enteredFromPortal={letterFromPortal}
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
