import React from 'react';
import { motion } from 'framer-motion';
import { ArrowLeft, RotateCcw } from 'lucide-react';
import { STORY_CONFIG } from '../config/storyConfig';

/**
 * Sleek Scene 2 ('rose') transition stub.
 * Confirms clean GPU disposal of 'heart' and ready stage handoff for upcoming scenes:
 * 'rose' -> 'letter' -> 'booking' -> 'finale'.
 */
export default function RoseSceneStub({ onBackToHeart, onReplayFlight }) {
  const { senderName, receiverName } = STORY_CONFIG;

  return (
    <motion.section
      key="stage-rose"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
      className="fixed inset-0 z-20 flex h-full w-full flex-col items-center justify-center px-6 text-center"
      style={{
        background:
          'radial-gradient(ellipse 80% 70% at 50% 42%, #111528 0%, #070913 72%)',
      }}
      aria-label="Scene 2 Rose placeholder"
    >
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.15, duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
        className="max-w-md rounded-2xl border border-ivory-warm/10 bg-ink-deep/65 px-8 py-10 backdrop-blur-md"
      >
        <p className="mb-3 font-mono text-[11px] tracking-[0.22em] text-gold-champagne/75">
          SCENE 02 {'\u00B7'} ROSE
        </p>
        <h2 className="mb-3 font-serif text-3xl font-normal text-ivory-warm sm:text-4xl">
          The blooming rose awaits
        </h2>
        <p className="mb-8 font-sans text-sm leading-relaxed text-ivory-warm/60">
          Transition verified cleanly from {senderName} to {receiverName}. WebGL resources from Scene 1 have been
          released, ready for Scene 2 ({'\u2018'}rose{'\u2019'}), {'\u2018'}letter{'\u2019'}, {'\u2018'}booking
          {'\u2019'}, and {'\u2018'}finale{'\u2019'}.
        </p>

        <div className="flex items-center justify-center gap-3">
          <button
            type="button"
            onClick={onBackToHeart}
            className="stationery-cta inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-xs font-medium tracking-[0.04em] text-ivory-warm"
          >
            <ArrowLeft className="h-4 w-4 text-gold-champagne" strokeWidth={1.5} aria-hidden="true" />
            <span>Back to Heart</span>
          </button>

          <button
            type="button"
            onClick={onReplayFlight}
            className="quiet-glass inline-flex items-center gap-2 rounded-full px-4 py-2.5 text-xs font-medium text-ivory-warm/70 hover:text-ivory-warm"
          >
            <RotateCcw className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
            <span>Replay Flight</span>
          </button>
        </div>
      </motion.div>
    </motion.section>
  );
}
