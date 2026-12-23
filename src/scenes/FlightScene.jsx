import React, { useCallback, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { STORY_CONFIG } from '../config/storyConfig';
import FlightCanvas from '../components/flight/FlightCanvas';
import FlightHUD from '../components/flight/FlightHUD';

export default function FlightScene({ onHandoff, lockedTime = null }) {
  const [currentTime, setCurrentTime] = useState(lockedTime ?? 0);
  const handoffFiredRef = useRef(false);

  const handleTimeUpdate = useCallback(
    (elapsedSec) => {
      setCurrentTime(elapsedSec);
      if (lockedTime === null && elapsedSec >= STORY_CONFIG.handoffTimeSec && !handoffFiredRef.current) {
        handoffFiredRef.current = true;
        onHandoff();
      }
    },
    [lockedTime, onHandoff]
  );

  return (
    <motion.section
      key="stage-flight"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
      className="fixed inset-0 z-10 h-full w-full overflow-hidden bg-ink-deep"
      aria-label="Karachi to Faisalabad real-time 3D flight"
    >
      <FlightCanvas onTimeUpdate={handleTimeUpdate} lockedTime={lockedTime} />
      <FlightHUD currentTime={currentTime} />
    </motion.section>
  );
}
