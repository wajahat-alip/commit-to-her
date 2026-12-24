import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowLeft,
  Check,
  Download,
  Loader2,
  RotateCcw,
  X,
} from 'lucide-react';
import { STORY_CONFIG } from '../config/storyConfig';
import { notifyWajahat } from '../utils/notifyWajahat';
import { downloadGoldenTicketPng } from '../utils/generateGoldenTicketPng';

function FallbackGif({ gifKey, alt, className, width, height }) {
  const asset = STORY_CONFIG.reactionGifs?.[gifKey];
  const [src, setSrc] = useState(asset?.local || asset?.remote || '');

  useEffect(() => {
    setSrc(asset?.local || asset?.remote || '');
  }, [asset?.local, asset?.remote]);

  const handleError = useCallback(() => {
    if (asset?.remote && src !== asset.remote) {
      setSrc(asset.remote);
    }
  }, [asset?.remote, src]);

  return (
    <img
      src={src}
      alt={alt}
      width={width}
      height={height}
      onError={handleError}
      className={className}
    />
  );
}

/**
 * Scene 4 — Future Chapter · 2030 / 2031 (stage: 'booking')
 * Luxury midnight-velvet Future Boarding Pass & Keepsake Ticket running over the live champagne-gold LilyCanvas.
 */
export default function BookingScene({ onBackToQuestion, onReplayJourney }) {
  const years = STORY_CONFIG.bookingYears || ['2030', '2031', 'Jab Naseeb Chahe \u2728'];
  const meetups = STORY_CONFIG.bookingMeetups || [
    'Midnight Chai & Long Walk',
    'Karachi Sea View Sunset',
    'Ghanta Ghar se Forever',
    'Apna Custom Plan',
  ];

  const [selectedYear, setSelectedYear] = useState(years[0]);
  const [selectedMeetup, setSelectedMeetup] = useState(meetups[0]);
  const [customPlan, setCustomPlan] = useState('');
  const [promiseNote, setPromiseNote] = useState('');
  const [isReserving, setIsReserving] = useState(false);
  const [isReserved, setIsReserved] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);
  const [showPeek2035, setShowPeek2035] = useState(false);

  const sparkleDust = useMemo(
    () => [
      { id: 1, x: -34, y: -26, delay: 0.06 },
      { id: 2, x: 38, y: -22, delay: 0.12 },
      { id: 3, x: -42, y: 14, delay: 0.16 },
      { id: 4, x: 40, y: 18, delay: 0.08 },
      { id: 5, x: 0, y: -38, delay: 0.1 },
      { id: 6, x: 18, y: 34, delay: 0.18 },
    ],
    []
  );

  useEffect(() => {
    if (!showPeek2035) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setShowPeek2035(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showPeek2035]);

  const resolvedMeetupPlan =
    selectedMeetup === 'Apna Custom Plan'
      ? customPlan.trim() || 'Our Custom First Meetup'
      : selectedMeetup;

  const handleReserve = async (e) => {
    e.preventDefault();
    if (isReserving || isReserved) return;

    setIsReserving(true);
    await notifyWajahat({
      subject: `Future Chapter Reserved (${selectedYear}) \u2014 Dilawaiz & Wajahat`,
      stage: 'booking',
      choice: `${selectedYear} \u00B7 ${resolvedMeetupPlan}`,
      custom_note: promiseNote.trim() || '(no promise note)',
      extra: {
        year: selectedYear,
        meetup_plan: resolvedMeetupPlan,
      },
    });
    setIsReserving(false);
    setIsReserved(true);
  };

  const handleDownloadTicket = async () => {
    if (isDownloading) return;
    setIsDownloading(true);
    try {
      await downloadGoldenTicketPng({
        year: selectedYear,
        meetupPlan: resolvedMeetupPlan,
        note: promiseNote.trim(),
      });
    } finally {
      setIsDownloading(false);
    }
  };

  return (
    <motion.section
      key="stage-booking"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
      className="pointer-events-none fixed inset-0 z-20 h-full w-full overflow-y-auto lg:overflow-hidden"
      aria-labelledby="booking-heading"
    >
      <div className="flex min-h-full w-full flex-col items-center justify-start px-4 pb-24 pt-[22dvh] lg:h-full lg:flex-row lg:items-center lg:justify-end lg:px-14 lg:pb-10 lg:pt-16 xl:pr-24">
        <div className="pointer-events-auto relative flex w-full max-w-[492px] flex-col items-center">
          {/* Luxury Midnight-Velvet Boarding Pass / Keepsake Ticket */}
          <motion.div
            data-ui-interactive="true"
            initial={{ opacity: 0, y: 18, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
            className="relative w-full overflow-hidden rounded-2xl border border-[#F2CFA0]/40 bg-[#0E0816]/90 p-5 shadow-[0_28px_75px_rgba(0,0,0,0.82)] backdrop-blur-xl sm:p-6 lg:max-h-[calc(100dvh-5.5rem)] lg:overflow-y-auto"
          >
            {/* Inner Champagne Hairline Border */}
            <div
              className="pointer-events-none absolute inset-2 rounded-[12px] border border-[#F2CFA0]/20"
              aria-hidden="true"
            />

            {/* Ticket Header (KHI ✈ LYP · 1,135 KM + Framed Lantern Thumbnail) */}
            <header className="relative z-10 flex items-center justify-between gap-3 pb-4">
              <div className="min-w-0">
                <p className="tabular-nums-strict font-mono text-[10px] tracking-[0.2em] text-gold-champagne/88">
                  {STORY_CONFIG.fromCode} {'\u2708'} {STORY_CONFIG.toCode} {'\u00B7'} 1,135 KM
                </p>
                <h1
                  id="booking-heading"
                  className="mt-1 font-serif text-[24px] font-normal leading-tight text-ivory-warm sm:text-[27px]"
                >
                  Future Chapter {'\u00B7'} 2030 / 2031
                </h1>
                <p className="mt-0.5 font-mono text-[9.5px] tracking-[0.18em] text-ivory-warm/52">
                  PASSENGERS: {STORY_CONFIG.receiverName.toUpperCase()} &amp;{' '}
                  {STORY_CONFIG.senderName.toUpperCase()}
                </p>
              </div>

              <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-xl border border-[#F2CFA0]/45 bg-[#190F26] shadow-[0_6px_18px_rgba(242,207,160,0.16)] sm:h-[60px] sm:w-[60px]">
                <FallbackGif
                  gifKey="tangledLanterns"
                  alt="Floating golden lanterns"
                  width={60}
                  height={60}
                  className="h-full w-full object-cover"
                />
              </div>
            </header>

            {/* Perforated Boarding Pass Divider with Left/Right Ticket Notches */}
            <div className="relative z-10 my-1 flex items-center" aria-hidden="true">
              <span className="-ml-7 h-5 w-5 shrink-0 rounded-full border border-[#F2CFA0]/35 bg-[#06040D] sm:-ml-8" />
              <div className="mx-2 h-px flex-1 border-t border-dashed border-[#F2CFA0]/30" />
              <span className="-mr-7 h-5 w-5 shrink-0 rounded-full border border-[#F2CFA0]/35 bg-[#06040D] sm:-mr-8" />
            </div>

            {/* Interactive Booking Form OR Locked Wax-Stamped Ticket */}
            <div className="relative z-10 pt-3">
              <AnimatePresence mode="wait">
                {!isReserved ? (
                  <motion.form
                    key="booking-form"
                    onSubmit={handleReserve}
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.32 }}
                    className="space-y-4"
                  >
                    {/* 1. Select Our Year */}
                    <fieldset>
                      <legend className="mb-2 font-mono text-[10px] tracking-[0.2em] text-gold-champagne/80">
                        SELECT OUR YEAR
                      </legend>
                      <div className="grid grid-cols-3 gap-2">
                        {years.map((yr) => {
                          const active = selectedYear === yr;
                          return (
                            <button
                              key={yr}
                              type="button"
                              aria-pressed={active}
                              onClick={() => setSelectedYear(yr)}
                              className={[
                                'rounded-xl border px-2.5 py-2 text-center text-[12px] font-medium transition-[background-color,border-color,color] duration-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-gold-champagne sm:text-[12.5px]',
                                active
                                  ? 'border-[#F2CFA0]/75 bg-[#F2CFA0]/20 text-ivory-warm'
                                  : 'border-ivory-warm/15 bg-[#140C20]/80 text-ivory-warm/80 hover:border-[#F2CFA0]/35 hover:text-ivory-warm',
                              ].join(' ')}
                            >
                              {yr}
                            </button>
                          );
                        })}
                      </div>
                    </fieldset>

                    {/* 2. Pick Our First Meetup */}
                    <fieldset>
                      <legend className="mb-2 font-mono text-[10px] tracking-[0.2em] text-gold-champagne/80">
                        PICK OUR FIRST MEETUP
                      </legend>
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        {meetups.map((plan) => {
                          const active = selectedMeetup === plan;
                          return (
                            <button
                              key={plan}
                              type="button"
                              aria-pressed={active}
                              onClick={() => setSelectedMeetup(plan)}
                              className={[
                                'flex items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-left text-[12.5px] font-medium transition-[background-color,border-color,color] duration-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-gold-champagne',
                                active
                                  ? 'border-[#F2CFA0]/70 bg-[#9E2A3B]/30 text-ivory-warm'
                                  : 'border-ivory-warm/15 bg-[#140C20]/80 text-ivory-warm/80 hover:border-[#F2CFA0]/35 hover:text-ivory-warm',
                              ].join(' ')}
                            >
                              <span className="leading-snug">{plan}</span>
                              {active && (
                                <Check
                                  className="h-3.5 w-3.5 shrink-0 text-gold-champagne"
                                  strokeWidth={1.8}
                                  aria-hidden="true"
                                />
                              )}
                            </button>
                          );
                        })}
                      </div>

                      {selectedMeetup === 'Apna Custom Plan' && (
                        <div className="mt-2">
                          <label htmlFor="custom-meetup-input" className="sr-only">
                            Write your custom first meetup plan
                          </label>
                          <input
                            id="custom-meetup-input"
                            type="text"
                            value={customPlan}
                            onChange={(e) => setCustomPlan(e.target.value)}
                            placeholder="Apna custom meetup plan likho..."
                            maxLength={120}
                            className="w-full rounded-xl border border-[#F2CFA0]/35 bg-[#080510]/85 px-3.5 py-2 font-sans text-[12.5px] text-ivory-warm placeholder:text-ivory-warm/40 focus:border-[#F2CFA0]/75 focus:outline-none"
                          />
                        </div>
                      )}
                    </fieldset>

                    {/* 3. Optional Promise / Note */}
                    <div>
                      <label
                        htmlFor="booking-promise-note"
                        className="mb-1.5 block font-mono text-[10px] tracking-[0.2em] text-gold-champagne/80"
                      >
                        OPTIONAL PROMISE OR NOTE
                      </label>
                      <input
                        id="booking-promise-note"
                        type="text"
                        value={promiseNote}
                        onChange={(e) => setPromiseNote(e.target.value)}
                        placeholder="Koi chhota sa note ya promise (optional)..."
                        maxLength={180}
                        className="w-full rounded-xl border border-ivory-warm/15 bg-[#080510]/85 px-3.5 py-2.5 font-sans text-[12.5px] text-ivory-warm placeholder:text-ivory-warm/45 transition-colors focus:border-[#F2CFA0]/60 focus:outline-none"
                      />
                    </div>

                    {/* Confirm CTA */}
                    <button
                      type="submit"
                      disabled={isReserving}
                      className="flex w-full items-center justify-center gap-2 rounded-full border border-[#FFF3D6]/70 bg-gradient-to-r from-[#E2B97C] via-[#F5DBA8] to-[#E2B97C] px-6 py-2.5 text-xs font-semibold tracking-[0.07em] text-[#140812] shadow-[0_0_24px_rgba(242,207,160,0.34)] transition-all duration-300 hover:brightness-105 hover:shadow-[0_0_30px_rgba(242,207,160,0.48)] active:scale-[0.985] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-champagne disabled:cursor-wait disabled:opacity-80 sm:text-[13px]"
                    >
                      {isReserving ? (
                        <>
                          <Loader2
                            className="h-4 w-4 animate-spin text-[#140812]"
                            strokeWidth={1.7}
                            aria-hidden="true"
                          />
                          <span>Sealing Boarding Pass...</span>
                        </>
                      ) : (
                        <span>Reserve Our Chapter {'\u2728'}</span>
                      )}
                    </button>
                  </motion.form>
                ) : (
                  <motion.div
                    key="booking-reserved"
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
                    className="relative"
                  >
                    {/* Locked Summary Grid + Animated Crimson-Gold Wax Foil Stamp */}
                    <div className="relative rounded-xl border border-[#F2CFA0]/25 bg-[#090511]/85 p-4">
                      <dl className="grid grid-cols-2 gap-x-4 gap-y-3 pr-24">
                        <div>
                          <dt className="font-mono text-[9.5px] tracking-[0.18em] text-gold-champagne/72">
                            YEAR
                          </dt>
                          <dd className="mt-0.5 font-serif text-[20px] font-medium text-ivory-warm">
                            {selectedYear}
                          </dd>
                        </div>
                        <div>
                          <dt className="font-mono text-[9.5px] tracking-[0.18em] text-gold-champagne/72">
                            ROUTE
                          </dt>
                          <dd className="tabular-nums-strict mt-0.5 font-mono text-[12px] text-ivory-warm/90">
                            {STORY_CONFIG.fromCode} {'\u21C4'} {STORY_CONFIG.toCode}
                          </dd>
                        </div>
                        <div className="col-span-2">
                          <dt className="font-mono text-[9.5px] tracking-[0.18em] text-gold-champagne/72">
                            FIRST MEETUP
                          </dt>
                          <dd className="mt-0.5 font-sans text-[13.5px] font-medium text-ivory-warm">
                            {resolvedMeetupPlan}
                          </dd>
                        </div>
                        {promiseNote.trim() && (
                          <div className="col-span-2">
                            <dt className="font-mono text-[9.5px] tracking-[0.18em] text-gold-champagne/72">
                              PROMISE
                            </dt>
                            <dd className="mt-0.5 font-serif text-[16px] italic text-rose-blush/92">
                              {'\u201C'}
                              {promiseNote.trim()}
                              {'\u201D'}
                            </dd>
                          </div>
                        )}
                      </dl>

                      {/* Sculpted Crimson-and-Gold RESERVED Wax Seal Stamp */}
                      <div className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2">
                        {sparkleDust.map((sp) => (
                          <motion.span
                            key={sp.id}
                            initial={{ opacity: 0, x: 0, y: 0, scale: 0.4 }}
                            animate={{
                              opacity: [0, 1, 0],
                              x: sp.x,
                              y: sp.y,
                              scale: [0.4, 1.1, 0.2],
                            }}
                            transition={{ duration: 0.9, delay: sp.delay, ease: [0.22, 1, 0.36, 1] }}
                            className="absolute left-1/2 top-1/2 h-1.5 w-1.5 rounded-full bg-gold-champagne"
                            style={{ boxShadow: '0 0 8px rgba(242,207,160,0.9)' }}
                          />
                        ))}

                        <motion.div
                          initial={{ scale: 1.55, opacity: 0, rotate: -18 }}
                          animate={{ scale: 1, opacity: 1, rotate: -8 }}
                          transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
                          className="flex h-[84px] w-[84px] flex-col items-center justify-center rounded-full border-2 border-[#F2CFA0]/85 text-center shadow-[0_10px_24px_rgba(0,0,0,0.65)]"
                          style={{
                            background:
                              'radial-gradient(circle at 32% 28%, #C7384D 0%, #9E2A3B 58%, #5D1420 100%)',
                          }}
                        >
                          <div className="flex h-[70px] w-[70px] flex-col items-center justify-center rounded-full border border-dashed border-[#F2CFA0]/70 px-1">
                            <span className="font-mono text-[8px] font-semibold tracking-[0.14em] text-ivory-warm">
                              RESERVED
                            </span>
                            <span className="my-0.5 font-serif text-[13px] italic leading-none text-gold-champagne">
                              D &amp; W
                            </span>
                            <span className="font-mono text-[6.5px] tracking-[0.1em] text-ivory-warm/80">
                              DILAWAIZ &amp; WAJAHAT
                            </span>
                          </div>
                        </motion.div>
                      </div>
                    </div>

                    {/* Primary Download Golden Ticket (PNG) CTA */}
                    <div className="mt-4 flex flex-col items-center gap-2.5">
                      <button
                        type="button"
                        onClick={handleDownloadTicket}
                        disabled={isDownloading}
                        className="stationery-cta flex w-full items-center justify-center gap-2 rounded-full px-6 py-2.5 text-xs font-medium tracking-[0.06em] text-ivory-warm sm:text-[13px]"
                      >
                        {isDownloading ? (
                          <>
                            <Loader2
                              className="h-4 w-4 animate-spin text-gold-champagne"
                              strokeWidth={1.6}
                              aria-hidden="true"
                            />
                            <span>Preparing Golden Ticket...</span>
                          </>
                        ) : (
                          <>
                            <Download
                              className="h-4 w-4 text-gold-champagne"
                              strokeWidth={1.6}
                              aria-hidden="true"
                            />
                            <span>Download Golden Ticket (PNG)</span>
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setIsReserved(false);
                          setShowPeek2035(false);
                        }}
                        className="font-sans text-[11.5px] text-ivory-warm/58 transition-colors hover:text-gold-champagne"
                      >
                        Edit details
                      </button>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </motion.div>

          {/* Discreet Optional Playful Pill below Locked Ticket: "Peek into 2035+? 👀" */}
          <AnimatePresence>
            {isReserved && (
              <motion.div
                key="peek-2035-trigger"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 6 }}
                transition={{ delay: 0.25, duration: 0.45 }}
                className="relative mt-3"
              >
                <button
                  type="button"
                  onClick={() => setShowPeek2035((prev) => !prev)}
                  aria-expanded={showPeek2035}
                  className="inline-flex items-center gap-2 rounded-full border border-[#F2CFA0]/30 bg-[#0B0714]/80 px-4 py-1.5 text-xs font-medium text-ivory-warm/85 shadow-[0_8px_24px_rgba(0,0,0,0.5)] backdrop-blur-md transition-colors hover:border-[#F2CFA0]/60 hover:text-ivory-warm focus-visible:outline focus-visible:outline-2 focus-visible:outline-gold-champagne"
                >
                  <span>Peek into 2035+? {'\uD83D\uDC40'}</span>
                </button>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>

      {/* Charming Mini Polaroid Popover for "Peek into 2035+?" */}
      <AnimatePresence>
        {showPeek2035 && (
          <motion.div
            key="peek-2035-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.24 }}
            onClick={() => setShowPeek2035(false)}
            className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-[#04020A]/70 px-4 backdrop-blur-sm"
            role="dialog"
            aria-modal="true"
            aria-label="Playful peek into 2035 and beyond"
          >
            <motion.figure
              data-ui-interactive="true"
              initial={{ opacity: 0, scale: 0.9, y: 14, rotate: -3 }}
              animate={{ opacity: 1, scale: 1, y: 0, rotate: -1.5 }}
              exit={{ opacity: 0, scale: 0.94, y: 8 }}
              transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
              onClick={(e) => e.stopPropagation()}
              className="relative w-full max-w-[272px] rounded-[6px] bg-[#FAF4E8] p-3 pb-4 text-[#2A1F1C] shadow-[0_26px_70px_rgba(0,0,0,0.78)]"
            >
              <span
                aria-hidden="true"
                className="pointer-events-none absolute -top-2.5 left-1/2 h-4 w-16 -translate-x-1/2 rotate-[2deg] rounded-[2px] border border-[#D4B891]/50 bg-[#EAD7B7]/75"
              />

              <button
                type="button"
                onClick={() => setShowPeek2035(false)}
                aria-label="Close 2035 preview"
                className="absolute -right-2.5 -top-2.5 flex h-7 w-7 items-center justify-center rounded-full border border-[#F2CFA0]/45 bg-[#120A1D] text-ivory-warm shadow-md transition-colors hover:bg-[#1D112D] focus-visible:outline focus-visible:outline-2 focus-visible:outline-gold-champagne"
              >
                <X className="h-3.5 w-3.5" strokeWidth={1.6} aria-hidden="true" />
              </button>

              <div className="h-[172px] w-full overflow-hidden rounded-[3px] bg-[#140E1D]">
                <FallbackGif
                  gifKey="kittyFuture"
                  alt="Cute kitten future reaction"
                  width={248}
                  height={172}
                  className="h-full w-full object-cover"
                />
              </div>

              <figcaption className="mt-3 text-center font-serif text-[16px] italic leading-snug text-[#342520]">
                Just kidding... ya shayad nahi? {'\uD83D\uDE0C'}
              </figcaption>
            </motion.figure>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Clean Bottom Navigation Pills */}
      <div className="pointer-events-auto fixed bottom-5 left-5 z-40">
        <button
          type="button"
          onClick={onBackToQuestion}
          aria-label="Back to question"
          className="inline-flex items-center gap-2 rounded-full border border-[#F2CFA0]/30 bg-[#070510]/85 px-3.5 py-2 text-xs font-medium text-ivory-warm/90 shadow-[0_8px_24px_rgba(0,0,0,0.5)] backdrop-blur-md transition-colors hover:border-[#F2CFA0]/60 hover:text-ivory-warm focus-visible:outline focus-visible:outline-2 focus-visible:outline-gold-champagne"
        >
          <ArrowLeft className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
          <span>Back to Question</span>
        </button>
      </div>

      <div className="pointer-events-auto fixed bottom-5 right-5 z-40">
        <button
          type="button"
          onClick={onReplayJourney}
          aria-label="Replay entire journey"
          className="inline-flex items-center gap-2 rounded-full border border-[#F2CFA0]/30 bg-[#070510]/85 px-3.5 py-2 text-xs font-medium text-ivory-warm/90 shadow-[0_8px_24px_rgba(0,0,0,0.5)] backdrop-blur-md transition-colors hover:border-[#F2CFA0]/60 hover:text-ivory-warm focus-visible:outline focus-visible:outline-2 focus-visible:outline-gold-champagne"
        >
          <span>Replay Journey</span>
          <RotateCcw className="h-3.5 w-3.5 text-gold-champagne" strokeWidth={1.5} aria-hidden="true" />
        </button>
      </div>
    </motion.section>
  );
}
