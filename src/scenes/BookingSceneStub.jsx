import React from 'react';
import { motion } from 'framer-motion';
import { ArrowLeft, CalendarClock } from 'lucide-react';
import { STORY_CONFIG } from '../config/storyConfig';

/**
 * Minimal midnight-twilight placeholder stub confirming clean arrival at Stage 4 ('booking').
 */
export default function BookingSceneStub({ onBackToLetter }) {
  return (
    <motion.section
      key="stage-booking"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
      className="fixed inset-0 z-20 flex h-full w-full flex-col items-center justify-center px-6 text-center"
      style={{
        background:
          'radial-gradient(ellipse 75% 65% at 50% 42%, #111528 0%, #070913 72%)',
      }}
      aria-label="Future Chapter 2030 / 2031 placeholder"
    >
      <motion.div
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.12, duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
        className="flex max-w-md flex-col items-center rounded-2xl border border-ivory-warm/10 bg-ink-deep/65 px-8 py-10 backdrop-blur-md"
      >
        <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-full border border-gold-champagne/30 bg-gold-champagne/10">
          <CalendarClock className="h-5 w-5 text-gold-champagne" strokeWidth={1.5} aria-hidden="true" />
        </div>

        <p className="mb-2.5 font-mono text-[10.5px] tracking-[0.22em] text-gold-champagne/80">
          SCENE 04 {'\u00B7'} BOOKING
        </p>

        <h1 className="mb-3 whitespace-nowrap font-serif text-2xl font-normal text-ivory-warm sm:text-3xl">
          Future Chapter {'\u00B7'} 2030 / 2031
        </h1>

        <p className="mb-8 font-sans text-sm leading-relaxed text-ivory-warm/60">
          Coming in Phase 3 {'\u2014'} ready for {STORY_CONFIG.senderName} &amp;{' '}
          {STORY_CONFIG.receiverName} ({STORY_CONFIG.fromCity} {'\u21C4'} {STORY_CONFIG.toCity}).
        </p>

        <button
          type="button"
          onClick={onBackToLetter}
          className="stationery-cta inline-flex items-center gap-2 rounded-full px-6 py-2.5 text-xs font-medium tracking-[0.06em] text-ivory-warm"
        >
          <ArrowLeft className="h-4 w-4 text-gold-champagne" strokeWidth={1.5} aria-hidden="true" />
          <span>Back to Letter</span>
        </button>
      </motion.div>
    </motion.section>
  );
}
