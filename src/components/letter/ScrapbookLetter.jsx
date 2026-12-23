import React, { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowLeft, ArrowRight, Lock } from 'lucide-react';
import { STORY_CONFIG } from '../../config/storyConfig';

/**
 * 2-Page Warm Tactile Cotton Stationery Letter (#FAF4E8)
 * - Inner champagne hairline frame (#D9C3A3), ultra-faint 4% botanical rose sketch watermark,
 *   silky Framer Motion page-turn transition, and heartfelt Karachi <-> Faisalabad prose.
 */
export default function ScrapbookLetter({ onUnlockBooking }) {
  const [page, setPage] = useState(1);
  const [direction, setDirection] = useState(1);

  const goToPage = (nextPage) => {
    setDirection(nextPage > page ? 1 : -1);
    setPage(nextPage);
  };

  return (
    <motion.div
      key="scrapbook-letter-shell"
      initial={{ opacity: 0, y: 20, scale: 0.97 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: -12 }}
      transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
      className="relative mx-auto w-full max-w-[600px] px-4"
      style={{ perspective: '1200px' }}
    >
      {/* Subtle second-page stationery stack peeking cleanly behind the active sheet */}
      <div
        className="pointer-events-none absolute inset-x-6 -bottom-2 top-2 rounded-[8px] border border-[#CBB596]/40 bg-[#EFE4D2]/85 shadow-xl"
        style={{ transform: 'rotate(-0.85deg)' }}
        aria-hidden="true"
      />

      {/* Primary Cotton Rag Paper Sheet */}
      <div className="linen-paper-surface relative max-h-[calc(100dvh-5.5rem)] overflow-y-auto rounded-[8px] border border-[#D9C3A3] px-7 py-6 text-[#241B19] sm:px-11 sm:py-8">
        {/* Delicate Inner Champagne Hairline Frame */}
        <div className="pointer-events-none absolute inset-3 rounded-[4px] border border-[#D9C3A3]/75 sm:inset-4" />

        {/* Ultra-faint 4% Opacity Botanical Rose Sketch Watermark */}
        <svg
          viewBox="0 0 220 260"
          className="pointer-events-none absolute left-1/2 top-1/2 h-[220px] w-[190px] -translate-x-1/2 -translate-y-1/2 text-[#7A3544] opacity-[0.045]"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.25"
          aria-hidden="true"
        >
          <path d="M110,88 C95,62 128,55 122,82 C142,68 148,100 120,105 C135,122 100,132 95,108 C72,115 68,82 95,78 C86,58 118,46 130,68" />
          <path d="M110,124 C108,162 113,205 106,245" />
          <path d="M110,168 C84,158 70,174 86,184 C98,188 106,178 110,168 Z" />
          <path d="M109,192 C136,180 150,196 134,206 C122,210 114,200 109,192 Z" />
        </svg>

        {/* Page Content with Silky Editorial Page-Turn Transition */}
        <AnimatePresence mode="wait" custom={direction}>
          {page === 1 ? (
            <motion.article
              key="letter-page-1"
              custom={direction}
              initial={{ opacity: 0, x: direction * 26, rotateY: direction * 6 }}
              animate={{ opacity: 1, x: 0, rotateY: 0 }}
              exit={{ opacity: 0, x: direction * -26, rotateY: direction * -6 }}
              transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
              className="relative z-10 flex flex-col"
            >
              {/* Top Page Meta Header */}
              <header className="mb-5 flex items-center justify-between border-b border-[#D9C3A3]/70 pb-3">
                <span className="tabular-nums-strict font-mono text-[10.5px] tracking-[0.18em] text-[#7D6347]">
                  01 / 02 {'\u00B7'} ACROSS 1,135 KILOMETERS
                </span>
                <span className="font-mono text-[10px] tracking-[0.18em] text-[#9E2A3B]/80">
                  {STORY_CONFIG.fromCode} {'\u21C4'} {STORY_CONFIG.toCode}
                </span>
              </header>

              {/* Editorial Greeting */}
              <h2 className="mb-4 font-serif text-2xl font-medium italic text-[#231917] sm:text-[28px]">
                Dear {STORY_CONFIG.receiverName},
              </h2>

              {/* Sincere, Grounded Long-Distance Prose */}
              <div className="space-y-3.5 font-serif text-[17.5px] leading-[1.64] text-[#2F2320] sm:text-[19px]">
                <p>
                  It still feels strange how 1,135 kilometers between Karachi and Faisalabad can
                  disappear behind a single screen. Different cities, different routines, miles of
                  highway in between {'\u2014'} aur phir bhi, talking to you feels quieter and
                  closer than almost anything around me.
                </p>
                <p>
                  Somewhere between late-night conversations, effortless laughs, and those small
                  everyday moments you share without thinking twice, you quietly became the best
                  part of my day.
                </p>
                <p>
                  I never planned for someone this far away to feel this close {'\u2014'} bas pata
                  hi nahi chala kab tumhari baatien mera sab se sukoon wala waqt ban gayin.
                </p>
              </div>

              {/* Page 1 Footer */}
              <footer className="mt-6 flex items-center justify-between border-t border-[#D9C3A3]/60 pt-4">
                <span className="font-mono text-[10px] tracking-[0.16em] text-[#8E7458]">
                  PAGE ONE OF TWO
                </span>

                <button
                  type="button"
                  onClick={() => goToPage(2)}
                  className="paper-ink-cta inline-flex items-center gap-2.5 rounded-full px-6 py-2.5 text-xs font-medium tracking-[0.07em]"
                >
                  <span>Turn Page</span>
                  <ArrowRight className="h-3.5 w-3.5 text-gold-champagne" strokeWidth={1.6} aria-hidden="true" />
                </button>
              </footer>
            </motion.article>
          ) : (
            <motion.article
              key="letter-page-2"
              custom={direction}
              initial={{ opacity: 0, x: direction * 26, rotateY: direction * 6 }}
              animate={{ opacity: 1, x: 0, rotateY: 0 }}
              exit={{ opacity: 0, x: direction * -26, rotateY: direction * -6 }}
              transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
              className="relative z-10 flex flex-col"
            >
              {/* Top Page Meta Header */}
              <header className="mb-4 flex items-center justify-between border-b border-[#D9C3A3]/70 pb-3">
                <span className="tabular-nums-strict font-mono text-[10.5px] tracking-[0.18em] text-[#7D6347]">
                  02 / 02 {'\u00B7'} ONE HONEST THING
                </span>
                <span className="font-mono text-[10px] tracking-[0.18em] text-[#9E2A3B]/80">
                  {STORY_CONFIG.fromCode} {'\u21C4'} {STORY_CONFIG.toCode}
                </span>
              </header>

              {/* Page 2 Sincere Confession Prose */}
              <div className="space-y-3.5 font-serif text-[17.5px] leading-[1.62] text-[#2F2320] sm:text-[18.5px]">
                <p>
                  Sending a normal text never felt like enough for someone as rare as you. Anyone
                  can type a few lines in ten seconds {'\u2014'} I wanted to build this little
                  midnight world from scratch so it carries the patience and care I genuinely hold
                  for you.
                </p>
                <p>
                  So without hiding behind jokes or distance, here is the one honest thing I
                  brought all the way from Karachi: you mean far more to me than I usually know how
                  to put into ordinary words.
                </p>
                <p>
                  No rush and no noise {'\u2014'} just a quiet certainty that some people, and some
                  stories, are worth every single mile and every day of waiting.
                </p>
              </div>

              {/* Warm Signature Block */}
              <div className="mt-5 flex flex-col items-end">
                <p className="font-serif text-[26px] font-medium italic leading-none text-[#231917]">
                  {'\u2014'} {STORY_CONFIG.senderName}
                </p>
                <span className="mt-1.5 font-mono text-[9.5px] tracking-[0.2em] text-[#8A6D4E]">
                  {STORY_CONFIG.fromCity} {'\u21C4'} {STORY_CONFIG.toCity}
                </span>
              </div>

              {/* Page 2 Footer Controls */}
              <footer className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-[#D9C3A3]/60 pt-4">
                <button
                  type="button"
                  onClick={() => goToPage(1)}
                  className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 font-sans text-xs font-medium text-[#6B543E] transition-colors hover:bg-[#E7D8C2]/60 hover:text-[#231917] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#9E2A3B]"
                >
                  <ArrowLeft className="h-3.5 w-3.5" strokeWidth={1.6} aria-hidden="true" />
                  <span>Page 1</span>
                </button>

                <button
                  type="button"
                  onClick={onUnlockBooking}
                  className="paper-ink-cta inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-xs font-medium tracking-[0.05em] sm:px-6"
                >
                  <Lock className="h-3.5 w-3.5 text-gold-champagne" strokeWidth={1.6} aria-hidden="true" />
                  <span>Unlock Future Chapter (2030 / 2031)</span>
                </button>
              </footer>
            </motion.article>
          )}
        </AnimatePresence>
      </div>
    </motion.div>
  );
}
