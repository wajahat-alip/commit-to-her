import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowLeft,
  Clock,
  Flower2,
  HeartHandshake,
  Loader2,
  MailOpen,
  Send,
  Sparkles,
} from 'lucide-react';
import { STORY_CONFIG } from '../config/storyConfig';
import { notifyWajahat } from '../utils/notifyWajahat';

const OPTIONS = [
  {
    id: 'yes',
    label: 'Haan, I feel the same \u2728',
    gifKey: 'tangledLanterns',
    caption: 'Best moment ever \u2014 ab hamara agla chapter dekho \u2728',
    mood: 'yes',
  },
  {
    id: 'time',
    label: 'Thoda waqt chahiye sochne ke liye',
    gifKey: 'kittyPrince',
    caption: 'Koi jaldi nahi, Dilawaiz \u2014 ek chai par soch lena?',
    mood: 'waiting',
  },
  {
    id: 'friends',
    label: "Let's stay just good friends",
    gifKey: 'catFlower',
    caption: 'Sach bolne ka shukriya \u2014 tumhari comfort sabse pehle hai.',
    mood: 'friends',
  },
];

const DEFAULT_POLAROID = {
  id: 'default',
  gifKey: 'catRose',
  caption: '1,135 km door se dil aur yeh gulab dono tumhare liye...',
};

function ReactionGifImage({ gifKey, alt, className }) {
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
      onError={handleError}
      width={220}
      height={144}
      className={className}
    />
  );
}

/**
 * Scene 3.5 — One Honest Question (stage: 'question')
 * Luxury botanical split-stage editorial card beside/over the live interactive Kenzamn/lily WebGL canvas.
 */
export default function QuestionScene({
  onProceedToBooking,
  onBackToLetter,
  onRevisitRose,
  onMoodChange,
}) {
  const [selectedId, setSelectedId] = useState(null);
  const [customNote, setCustomNote] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [submittedOutcome, setSubmittedOutcome] = useState(null); // null | 'yes' | 'time' | 'friends' | 'custom'
  const handoffTimerRef = useRef(null);

  const activePolaroid = useMemo(() => {
    if (submittedOutcome === 'yes') {
      return OPTIONS[0];
    }
    const found = OPTIONS.find((opt) => opt.id === selectedId);
    return found || DEFAULT_POLAROID;
  }, [selectedId, submittedOutcome]);

  const goldMotes = useMemo(
    () => [
      { id: 1, left: '14%', top: '20%', dx: -16, dy: -26, delay: 0 },
      { id: 2, left: '84%', top: '18%', dx: 18, dy: -24, delay: 0.15 },
      { id: 3, left: '26%', top: '76%', dx: -12, dy: -20, delay: 0.25 },
      { id: 4, left: '78%', top: '72%', dx: 14, dy: -22, delay: 0.1 },
      { id: 5, left: '50%', top: '12%', dx: 4, dy: -28, delay: 0.2 },
      { id: 6, left: '62%', top: '82%', dx: 10, dy: -18, delay: 0.3 },
    ],
    []
  );

  useEffect(() => {
    return () => {
      if (handoffTimerRef.current) {
        window.clearTimeout(handoffTimerRef.current);
      }
    };
  }, []);

  const handleSelectOption = useCallback(
    (opt) => {
      if (isSending || submittedOutcome) return;
      const next = selectedId === opt.id ? null : opt.id;
      setSelectedId(next);
      if (onMoodChange) {
        const nextOpt = OPTIONS.find((o) => o.id === next);
        onMoodChange(nextOpt ? nextOpt.mood : 'waiting');
      }
    },
    [isSending, submittedOutcome, selectedId, onMoodChange]
  );

  const canSubmit = !isSending && (selectedId !== null || customNote.trim().length > 0);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!canSubmit) return;

    setIsSending(true);
    const chosenObj = OPTIONS.find((o) => o.id === selectedId);
    const outcomeKey = chosenObj ? chosenObj.id : 'custom';

    await notifyWajahat({
      subject: `Dilawaiz answered: ${chosenObj ? chosenObj.label : 'Personal Note'}`,
      stage: 'question',
      choice: chosenObj ? chosenObj.label : 'Custom note only',
      custom_note: customNote.trim() || '(no extra note)',
    });

    setIsSending(false);
    setSubmittedOutcome(outcomeKey);

    if (outcomeKey === 'yes') {
      if (onMoodChange) onMoodChange('yes');
      handoffTimerRef.current = window.setTimeout(() => {
        onProceedToBooking();
      }, 1600);
    } else if (outcomeKey === 'friends') {
      if (onMoodChange) onMoodChange('friends');
    } else if (onMoodChange) {
      onMoodChange('waiting');
    }
  };

  return (
    <motion.section
      key="stage-question"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
      className="pointer-events-none fixed inset-0 z-20 h-full w-full overflow-y-auto lg:overflow-hidden"
      aria-labelledby="question-heading"
    >
      {/* Split-Stage Container:
          Desktop >=1024px: Right-aligned editorial card while live WebGL lily glows freely on the left
          Mobile <1024px: Top open breathing room over the glowing lily + scrollable centered glass card */}
      <div className="flex min-h-full w-full items-start justify-center px-4 pb-24 pt-[25dvh] lg:h-full lg:items-center lg:justify-end lg:px-14 lg:pb-10 lg:pt-16 xl:pr-24">
        <motion.div
          data-ui-interactive="true"
          initial={{ opacity: 0, y: 18, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
          className="pointer-events-auto relative w-full max-w-[444px] rounded-2xl border border-[#F2CFA0]/25 bg-[#0B0714]/85 p-5 shadow-[0_24px_70px_rgba(0,0,0,0.75)] backdrop-blur-xl sm:p-5 lg:max-h-[calc(100dvh-5.25rem)] lg:overflow-y-auto"
        >
          {/* Delicate inner champagne hairline */}
          <div
            className="pointer-events-none absolute inset-2 rounded-[12px] border border-[#F2CFA0]/10"
            aria-hidden="true"
          />

          {/* Subtle champagne-gold celebration motes during 'yes' handoff */}
          {submittedOutcome === 'yes' && (
            <div className="pointer-events-none absolute inset-0 overflow-hidden rounded-2xl" aria-hidden="true">
              {goldMotes.map((m) => (
                <motion.span
                  key={m.id}
                  initial={{ opacity: 0, x: 0, y: 0, scale: 0.4 }}
                  animate={{ opacity: [0, 0.95, 0], x: m.dx, y: m.dy, scale: [0.4, 1.15, 0.2] }}
                  transition={{ duration: 1.45, delay: m.delay, ease: [0.22, 1, 0.36, 1] }}
                  className="absolute h-1.5 w-1.5 rounded-full bg-gold-champagne"
                  style={{
                    left: m.left,
                    top: m.top,
                    boxShadow: '0 0 10px rgba(242, 207, 160, 0.85)',
                  }}
                />
              ))}
            </div>
          )}

          {/* Taped Vintage Cream Cotton Polaroid Reaction Frame */}
          <div className="relative z-10 mb-4 flex justify-center pt-1">
            <figure
              className="relative w-[178px] -rotate-[1.5deg] rounded-[5px] bg-[#FAF4E8] p-2 pb-2.5 text-[#2B201D] shadow-[0_14px_34px_rgba(0,0,0,0.58)] sm:w-[196px]"
              style={{
                backgroundImage:
                  'radial-gradient(ellipse 90% 80% at 25% 15%, rgba(255,253,248,0.85), transparent 70%)',
              }}
            >
              {/* Translucent warm washi-tape strip */}
              <span
                aria-hidden="true"
                className="pointer-events-none absolute -top-2.5 left-1/2 h-4 w-14 -translate-x-1/2 rotate-[2deg] rounded-[2px] border border-[#D4B891]/45 bg-[#EAD7B7]/70 backdrop-blur-[1px]"
              />

              <div className="relative h-[102px] w-full overflow-hidden rounded-[2px] bg-[#16101E] sm:h-[112px]">
                <AnimatePresence mode="sync">
                  <motion.div
                    key={activePolaroid.id}
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
                    className="absolute inset-0"
                  >
                    <ReactionGifImage
                      gifKey={activePolaroid.gifKey}
                      alt={activePolaroid.caption}
                      className={
                        activePolaroid.gifKey === 'catRose'
                          ? 'h-full w-full scale-[1.12] object-cover object-[50%_26%]'
                          : 'h-full w-full object-cover'
                      }
                    />
                  </motion.div>
                </AnimatePresence>
              </div>

              <figcaption className="mt-2 min-h-[32px] px-0.5 text-center font-serif text-[13.5px] font-medium italic leading-snug text-[#2A1B22] sm:text-[14px]">
                <AnimatePresence mode="wait">
                  <motion.span
                    key={activePolaroid.id}
                    initial={{ opacity: 0, y: 2 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -2 }}
                    transition={{ duration: 0.25 }}
                    className="block"
                  >
                    {activePolaroid.caption}
                  </motion.span>
                </AnimatePresence>
              </figcaption>
            </figure>
          </div>

          {/* Interactive Question Form OR Post-Submit Keepsake State */}
          <div className="relative z-10">
            <AnimatePresence mode="wait">
              {submittedOutcome === null ? (
                <motion.form
                  key="question-form"
                  onSubmit={handleSubmit}
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
                >
                  <p className="mb-1.5 text-center font-mono text-[10px] tracking-[0.26em] text-gold-champagne/85">
                    {'\u2726'} ONE HONEST QUESTION {'\u2726'}
                  </p>

                  <h1
                    id="question-heading"
                    className="text-center font-serif text-[23px] font-normal leading-tight text-ivory-warm sm:text-[26px]"
                  >
                    Maine apna sach keh diya, {STORY_CONFIG.receiverName}...
                  </h1>

                  <p className="mt-1.5 text-center font-sans text-[12.5px] leading-relaxed text-ivory-warm/72 sm:text-[13px]">
                    Bina kisi pressure ke, sirf tumhara jawab sunna hai. Do you feel the same way?
                  </p>

                  {/* 3 Graceful Luxury Option Pills */}
                  <fieldset className="mt-4 space-y-2">
                    <legend className="sr-only">Choose your honest answer</legend>
                    {OPTIONS.map((opt) => {
                      const isSelected = selectedId === opt.id;
                      const isYes = opt.id === 'yes';
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          aria-pressed={isSelected}
                          onClick={() => handleSelectOption(opt)}
                          className={[
                            'flex w-full items-center justify-between gap-3 rounded-xl border px-4 py-2.5 text-left text-[13px] font-medium transition-[background-color,border-color,color,transform] duration-200 active:scale-[0.99] focus-visible:outline focus-visible:outline-2 focus-visible:outline-gold-champagne sm:text-[13.5px]',
                            isSelected && isYes
                              ? 'border-[#F2CFA0]/75 bg-[#9E2A3B]/35 text-ivory-warm shadow-[inset_0_0_22px_rgba(242,207,160,0.14)]'
                              : isSelected
                                ? 'border-[#F2CFA0]/60 bg-ivory-warm/15 text-ivory-warm'
                                : 'border-ivory-warm/15 bg-[#130D20]/75 text-ivory-warm/85 hover:border-[#F2CFA0]/35 hover:bg-[#19112A]/85 hover:text-ivory-warm',
                          ].join(' ')}
                        >
                          <span>{opt.label}</span>
                          <span
                            className={[
                              'flex h-4 w-4 shrink-0 items-center justify-center rounded-full border transition-colors',
                              isSelected
                                ? 'border-gold-champagne bg-gold-champagne/25'
                                : 'border-ivory-warm/25 bg-transparent',
                            ].join(' ')}
                            aria-hidden="true"
                          >
                            {isSelected && (
                              <span className="h-1.5 w-1.5 rounded-full bg-gold-champagne" />
                            )}
                          </span>
                        </button>
                      );
                    })}
                  </fieldset>

                  {/* Optional Custom Note Textarea */}
                  <div className="mt-3">
                    <label htmlFor="dilawaiz-custom-note" className="sr-only">
                      Write your own note to Wajahat (optional)
                    </label>
                    <textarea
                      id="dilawaiz-custom-note"
                      rows={2}
                      value={customNote}
                      onChange={(e) => setCustomNote(e.target.value)}
                      placeholder="Ya apne alfaaz mein jo dil mein hai likh do... (optional)"
                      maxLength={500}
                      className="w-full resize-none rounded-xl border border-ivory-warm/15 bg-[#07040E]/80 px-3.5 py-2.5 font-sans text-[12.5px] leading-relaxed text-ivory-warm placeholder:text-ivory-warm/45 transition-colors focus:border-[#F2CFA0]/60 focus:outline-none sm:text-[13px]"
                    />
                  </div>

                  {/* Primary Submit CTA */}
                  <div className="mt-3.5">
                    <button
                      type="submit"
                      disabled={!canSubmit}
                      className={
                        canSubmit
                          ? 'flex w-full items-center justify-center gap-2 rounded-full border border-[#FFF3D6]/70 bg-gradient-to-r from-[#E2B97C] via-[#F5DBA8] to-[#E2B97C] px-6 py-2.5 text-xs font-semibold tracking-[0.07em] text-[#140812] shadow-[0_0_24px_rgba(242,207,160,0.34)] transition-all duration-300 hover:brightness-105 hover:shadow-[0_0_30px_rgba(242,207,160,0.48)] active:scale-[0.985] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-champagne sm:text-[13px]'
                          : 'stationery-cta flex w-full cursor-not-allowed items-center justify-center gap-2 rounded-full px-6 py-2.5 text-xs font-medium tracking-[0.07em] text-ivory-warm opacity-45 sm:text-[13px]'
                      }
                    >
                      {isSending ? (
                        <>
                          <Loader2
                            className={[
                              'h-4 w-4 animate-spin',
                              canSubmit ? 'text-[#140812]' : 'text-gold-champagne',
                            ].join(' ')}
                            strokeWidth={1.7}
                            aria-hidden="true"
                          />
                          <span>Sending quietly...</span>
                        </>
                      ) : (
                        <>
                          <span>Send to {STORY_CONFIG.senderName}</span>
                          <Send
                            className={[
                              'h-3.5 w-3.5',
                              canSubmit ? 'text-[#140812]' : 'text-gold-champagne',
                            ].join(' ')}
                            strokeWidth={1.7}
                            aria-hidden="true"
                          />
                        </>
                      )}
                    </button>
                  </div>
                </motion.form>
              ) : submittedOutcome === 'yes' ? (
                <motion.div
                  key="outcome-yes"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
                  className="py-3 text-center"
                >
                  <p className="mb-2 inline-flex items-center gap-1.5 font-mono text-[10.5px] tracking-[0.22em] text-gold-champagne">
                    <Sparkles className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
                    <span>UNLOCKING FUTURE CHAPTER</span>
                  </p>
                  <h2 className="font-serif text-2xl font-normal italic text-ivory-warm sm:text-[26px]">
                    Best moment ever, {STORY_CONFIG.receiverName}...
                  </h2>
                  <p className="mt-2 font-sans text-[13px] leading-relaxed text-ivory-warm/72">
                    1,135 km just got a little warmer. Opening our next chapter now...
                  </p>
                </motion.div>
              ) : submittedOutcome === 'time' ? (
                <motion.div
                  key="outcome-time"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
                  className="py-2 text-center"
                >
                  <div className="mx-auto mb-3 flex h-10 w-10 items-center justify-center rounded-full border border-gold-champagne/30 bg-gold-champagne/10">
                    <Clock className="h-4 w-4 text-gold-champagne" strokeWidth={1.5} aria-hidden="true" />
                  </div>
                  <p className="font-serif text-[20px] italic leading-relaxed text-ivory-warm sm:text-[22px]">
                    {'\u201C'}Koi jaldi nahi hai, {STORY_CONFIG.receiverName}. 1,135 km ka sabr kar
                    sakta hoon, toh tumhare waqt ka bhi. Jab dil kare, baat kar lena.{'\u201D'}
                  </p>
                  <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
                    <button
                      type="button"
                      onClick={onRevisitRose}
                      className="quiet-glass inline-flex items-center gap-2 rounded-full border-[#F2CFA0]/25 px-4 py-2 text-xs font-medium text-ivory-warm/90 hover:text-ivory-warm"
                    >
                      <Flower2 className="h-3.5 w-3.5 text-rose-blush" strokeWidth={1.5} aria-hidden="true" />
                      <span>Revisit 143-Language Rose</span>
                    </button>
                    <button
                      type="button"
                      onClick={onBackToLetter}
                      className="quiet-glass inline-flex items-center gap-2 rounded-full border-ivory-warm/15 px-4 py-2 text-xs font-medium text-ivory-warm/80 hover:text-ivory-warm"
                    >
                      <MailOpen className="h-3.5 w-3.5 text-gold-champagne" strokeWidth={1.5} aria-hidden="true" />
                      <span>Read Letter Again</span>
                    </button>
                  </div>
                </motion.div>
              ) : submittedOutcome === 'friends' ? (
                <motion.div
                  key="outcome-friends"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
                  className="py-2 text-center"
                >
                  <div className="mx-auto mb-3 flex h-10 w-10 items-center justify-center rounded-full border border-ivory-warm/20 bg-ivory-warm/8">
                    <HeartHandshake className="h-4 w-4 text-ivory-warm/85" strokeWidth={1.5} aria-hidden="true" />
                  </div>
                  <p className="font-serif text-[20px] italic leading-relaxed text-ivory-warm sm:text-[22px]">
                    {'\u201C'}Sach bolne ka shukriya, {STORY_CONFIG.receiverName}. Tumhari khushi
                    aur comfort mere liye sabse pehle hai {'\u2014'} koi awkwardness nahi.{'\u201D'}
                  </p>
                  <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
                    <button
                      type="button"
                      onClick={onBackToLetter}
                      className="quiet-glass inline-flex items-center gap-2 rounded-full border-ivory-warm/15 px-4 py-2 text-xs font-medium text-ivory-warm/85 hover:text-ivory-warm"
                    >
                      <ArrowLeft className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
                      <span>Back to Letter</span>
                    </button>
                  </div>
                </motion.div>
              ) : (
                <motion.div
                  key="outcome-custom"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
                  className="py-2 text-center"
                >
                  <p className="mb-2 font-mono text-[10px] tracking-[0.22em] text-gold-champagne">
                    DELIVERED TO {STORY_CONFIG.fromCity.toUpperCase()}
                  </p>
                  <h2 className="font-serif text-[22px] italic leading-snug text-ivory-warm">
                    Tumhara paighaam {STORY_CONFIG.senderName} tak pahunch gaya {'\u2728'}
                  </h2>
                  {customNote.trim() && (
                    <p className="mt-3 rounded-xl border border-[#F2CFA0]/18 bg-[#07040E]/65 px-4 py-2.5 font-serif text-[15px] italic text-rose-blush/90">
                      {'\u201C'}
                      {customNote.trim()}
                      {'\u201D'}
                    </p>
                  )}
                  <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
                    <button
                      type="button"
                      onClick={onBackToLetter}
                      className="quiet-glass inline-flex items-center gap-2 rounded-full border-ivory-warm/15 px-4 py-2 text-xs font-medium text-ivory-warm/85 hover:text-ivory-warm"
                    >
                      <ArrowLeft className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
                      <span>Back to Letter</span>
                    </button>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </motion.div>
      </div>

      {/* Discreet Bottom-Left Back to Letter Control */}
      <div className="pointer-events-auto fixed bottom-5 left-5 z-40">
        <button
          type="button"
          onClick={onBackToLetter}
          aria-label="Back to personal letter"
          className="inline-flex items-center gap-2 rounded-full border border-[#F2CFA0]/30 bg-[#070510]/85 px-3.5 py-2 text-xs font-medium text-ivory-warm/90 shadow-[0_8px_24px_rgba(0,0,0,0.5)] backdrop-blur-md transition-colors hover:border-[#F2CFA0]/60 hover:text-ivory-warm focus-visible:outline focus-visible:outline-2 focus-visible:outline-gold-champagne"
        >
          <ArrowLeft className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
          <span>Back to Letter</span>
        </button>
      </div>
    </motion.section>
  );
}
