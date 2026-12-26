import React, { useMemo } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowRight } from 'lucide-react';
import { STORY_CONFIG } from '../../config/storyConfig';

/**
 * Physical 3-Layer Vintage Linen Envelope Pocket Stack (perspective: 1200px):
 * - Layer 1 (z-10): Back wall + deep burgundy inner lining (#4A1220)
 * - Layer 2 (z-20): Ivory teaser card tucked COMPLETELY inside the pocket initially, sliding straight UP
 *                   from behind the front opaque pocket lip (0.75s -> 1.45s)
 * - Layer 3 (z-30): Front opaque cotton-linen pocket (left, right, bottom folded triangular flaps) strictly IN FRONT of Layer 2
 * - Layer 4 (z-40 closed -> z-12 once hinged past -90deg): Top triangular flap + unobstructed postmark/stamp + crimson wax seal
 */
export default function VintageEnvelope({
  envelopeState,
  onSealTap,
  onReadMore,
  enteredFromPortal = false,
}) {
  const isClosed = envelopeState === 'closed';
  const isOpening = envelopeState === 'opening' || envelopeState === 'teaser';
  const isExtracting = envelopeState === 'teaser';

  const sealSparks = useMemo(
    () =>
      Array.from({ length: 14 }, (_, idx) => {
        const angle = (idx / 14) * Math.PI * 2 + (idx % 2) * 0.14;
        const dist = 42 + (idx % 3) * 18;
        return {
          id: idx,
          dx: Math.cos(angle) * dist,
          dy: Math.sin(angle) * dist,
          size: idx % 3 === 0 ? 5 : 3.5,
          rose: idx % 3 === 1,
        };
      }),
    []
  );

  return (
    <div className="relative flex w-full max-w-[520px] flex-col items-center justify-center px-4">
      {/* 3D Perspective Stage — lowers subtly as card extracts so open flap & elevated card stay centered */}
      <motion.div
        animate={{ y: isExtracting ? 92 : isOpening ? 42 : 0 }}
        transition={{ duration: 0.72, ease: [0.22, 1, 0.36, 1] }}
        className="relative w-full max-w-[470px] aspect-[1.52/1]"
        style={{ perspective: '1200px' }}
      >
        {/* Warm ambient shadow beneath physical envelope */}
        <div
          className="pointer-events-none absolute -inset-x-3 -bottom-6 top-6 rounded-xl opacity-80 blur-2xl"
          style={{
            background:
              'radial-gradient(ellipse 80% 65% at 50% 60%, rgba(0, 0, 0, 0.78), rgba(7, 9, 19, 0))',
          }}
          aria-hidden="true"
        />

        {/* LAYER 1 (z-10): Envelope Back Wall + Rich Deep Burgundy Inner Lining (#4A1220) */}
        <div
          className="absolute inset-0 z-10 overflow-hidden rounded-[6px] border border-[#CBB698]/60"
          style={{
            background:
              'linear-gradient(180deg, #4A1220 0%, #380D18 55%, #2B0912 100%)',
            boxShadow: '0 24px 56px -14px rgba(0, 0, 0, 0.72)',
          }}
        >
          <div
            className="pointer-events-none absolute inset-2.5 rounded-[3px] border border-gold-champagne/25 opacity-60"
            style={{
              backgroundImage:
                'radial-gradient(circle at 1px 1px, rgba(242, 207, 160, 0.16) 1px, transparent 0)',
              backgroundSize: '14px 14px',
            }}
          />
        </div>

        {/* LAYER 2 (z-20): Ivory Teaser Card — physically tucked INSIDE pocket behind Layer 3 (z-30), sliding straight UP! */}
        <motion.div
          initial={false}
          animate={{
            y: isExtracting ? '-54%' : '6%',
            opacity: isExtracting ? 1 : 0,
            scale: isExtracting ? 1.0 : 0.96,
          }}
          transition={{
            y: { duration: 0.72, ease: [0.22, 1, 0.36, 1] },
            opacity: { duration: 0.25, ease: 'easeOut' },
            scale: { duration: 0.65, ease: [0.22, 1, 0.36, 1] },
          }}
          className="linen-paper-surface absolute inset-x-4 bottom-3 z-20 rounded-[8px] border border-[#D9C3A3] px-5 pb-10 pt-5 text-center sm:inset-x-6 sm:px-7 sm:pb-12 sm:pt-6"
          style={{
            pointerEvents: isExtracting ? 'auto' : 'none',
          }}
        >
          {/* Delicate inner champagne frame */}
          <div className="pointer-events-none absolute inset-2.5 rounded-[4px] border border-[#D9C3A3]/70" />

          <div className="relative z-10 flex flex-col items-center">
            <p className="mb-2.5 font-mono text-[9.5px] tracking-[0.24em] text-[#8A6C48]">
              FROM {STORY_CONFIG.fromCity.toUpperCase()} TO {STORY_CONFIG.toCity.toUpperCase()}
            </p>

            <p className="mb-4 font-serif text-[17.5px] font-normal italic leading-[1.48] text-[#241A18] sm:text-[20.5px]">
              {'\u201C'}Oyee{'\u2026'} I wanted to say a lot of things, par words mein express
              karna mushkil tha {'\u2014'} so I coded this little world just for you{'\u2026'}
              {'\u201D'}
            </p>

            <button
              type="button"
              onClick={onReadMore}
              className="paper-ink-cta inline-flex items-center gap-2.5 rounded-full px-6 py-2 text-xs font-medium tracking-[0.08em]"
            >
              <span>Read More</span>
              <ArrowRight className="h-3.5 w-3.5 text-gold-champagne" strokeWidth={1.6} aria-hidden="true" />
            </button>
          </div>
        </motion.div>

        {/* LAYER 3 (z-30): Front Opaque Cotton-Linen Pocket (strictly IN FRONT OF Layer 2 so card genuinely emerges from behind!) */}
        <div className="pointer-events-none absolute inset-0 z-30 overflow-hidden rounded-[6px]">
          <svg
            viewBox="0 0 490 322"
            preserveAspectRatio="none"
            className="h-full w-full"
            aria-hidden="true"
          >
            <defs>
              <filter id="linenGrain" x="0%" y="0%" width="100%" height="100%">
                <feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="3" stitchTiles="stitch" />
                <feColorMatrix type="saturate" values="0" />
              </filter>
              <linearGradient id="sideLeftGrad" x1="0" y1="0" x2="1" y2="0.4">
                <stop offset="0%" stopColor="#F2E7D5" />
                <stop offset="100%" stopColor="#E9DBC5" />
              </linearGradient>
              <linearGradient id="sideRightGrad" x1="1" y1="0" x2="0" y2="0.4">
                <stop offset="0%" stopColor="#F0E4D1" />
                <stop offset="100%" stopColor="#E6D7C0" />
              </linearGradient>
              <linearGradient id="bottomFlapGrad" x1="0" y1="1" x2="0" y2="0">
                <stop offset="0%" stopColor="#F6EDE0" />
                <stop offset="100%" stopColor="#EFE2CE" />
              </linearGradient>
            </defs>

            {/* Opaque left triangular side fold */}
            <polygon points="0,0 245,172 0,322" fill="url(#sideLeftGrad)" stroke="#D6C2A3" strokeWidth="0.9" />
            {/* Opaque right triangular side fold */}
            <polygon points="490,0 245,172 490,322" fill="url(#sideRightGrad)" stroke="#D6C2A3" strokeWidth="0.9" />
            {/* Opaque bottom triangular fold */}
            <path
              d="M 0,322 L 234,158 Q 245,150 256,158 L 490,322 Z"
              fill="url(#bottomFlapGrad)"
              stroke="#D6C2A3"
              strokeWidth="1"
            />
            <rect width="490" height="322" filter="url(#linenGrain)" opacity="0.05" />
          </svg>

          {/* Center-Bottom Classic Italic Calligraphy Addressing */}
          <div
            className="absolute inset-x-0 bottom-5 flex flex-col items-center text-center transition-opacity duration-500 sm:bottom-6"
            style={{ opacity: isClosed ? 1 : 0.65 }}
          >
            <p className="font-serif text-[25px] font-medium italic leading-tight tracking-[0.015em] text-[#241A18] sm:text-[29px]">
              For {STORY_CONFIG.receiverName}
            </p>
            <p className="mt-0.5 font-mono text-[9.5px] tracking-[0.22em] text-[#7A614A]">
              {STORY_CONFIG.toCity.toUpperCase()} {'\u00B7'} PAKISTAN
            </p>
          </div>
        </div>

        {/* LAYER 4 (z-40 closed -> switches cleanly to z-12 behind Layer 2 once rotateX passes -90deg!) */}
        <motion.div
          initial={false}
          animate={{
            rotateX: isOpening ? -180 : 0,
            zIndex: isOpening ? 12 : 40,
          }}
          transition={{
            rotateX: { delay: isOpening ? 0.25 : 0, duration: 0.65, ease: [0.22, 1, 0.36, 1] },
            zIndex: { delay: isOpening ? 0.56 : 0 },
          }}
          className="pointer-events-none absolute inset-x-0 top-0 h-[58%] origin-top"
          style={{ transformStyle: 'preserve-3d' }}
        >
          {/* Outer face of top triangular flap + Unobstructed Vintage Airmail Stamp & Postmark */}
          <div
            className="absolute inset-0"
            style={{ backfaceVisibility: 'hidden', WebkitBackfaceVisibility: 'hidden' }}
          >
            <svg
              viewBox="0 0 490 186"
              preserveAspectRatio="none"
              className="h-full w-full drop-shadow-[0_6px_12px_rgba(38,24,18,0.16)]"
            >
              <defs>
                <linearGradient id="topFlapOuter" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#FAF3E6" />
                  <stop offset="100%" stopColor="#EFE3CF" />
                </linearGradient>
              </defs>
              <path
                d="M 0,0 L 490,0 L 256,174 Q 245,182 234,174 Z"
                fill="url(#topFlapOuter)"
                stroke="#D4BFA0"
                strokeWidth="1"
              />
            </svg>

            {/* Unobstructed Vintage Airmail Stamp + Circular KARACHI <-> FAISALABAD Cancellation Postmark */}
            <div className="absolute right-4 top-3 flex items-start sm:right-5 sm:top-3.5">
              <svg
                viewBox="0 0 116 116"
                className="-mr-5 mt-0.5 h-[70px] w-[70px] -rotate-12 text-[#543728]/80 sm:h-[76px] sm:w-[76px]"
                aria-hidden="true"
              >
                <circle cx="58" cy="58" r="46" fill="none" stroke="currentColor" strokeWidth="1.4" />
                <circle cx="58" cy="58" r="35" fill="none" stroke="currentColor" strokeWidth="0.95" strokeDasharray="3 2" />
                <defs>
                  <path id="postTopArc" d="M 19,58 A 39,39 0 0,1 97,58" />
                  <path id="postBotArc" d="M 97,62 A 39,39 0 0,1 19,62" />
                </defs>
                <text fill="currentColor" fontSize="8.3" fontFamily="JetBrains Mono, monospace" letterSpacing="1.5">
                  <textPath href="#postTopArc" startOffset="50%" textAnchor="middle">
                    KARACHI {'\u21C4'} FAISALABAD
                  </textPath>
                </text>
                <text fill="currentColor" fontSize="7.4" fontFamily="JetBrains Mono, monospace" letterSpacing="1.3">
                  <textPath href="#postBotArc" startOffset="50%" textAnchor="middle">
                    AIRMAIL {'\u00B7'} 1,135 KM
                  </textPath>
                </text>
                <line x1="30" y1="53" x2="86" y2="53" stroke="currentColor" strokeWidth="0.85" />
                <line x1="30" y1="64" x2="86" y2="64" stroke="currentColor" strokeWidth="0.85" />
                <text
                  x="58"
                  y="61.5"
                  textAnchor="middle"
                  fill="currentColor"
                  fontSize="8.2"
                  fontFamily="JetBrains Mono, monospace"
                  letterSpacing="1.2"
                >
                  KHI {'\u21C4'} LYP
                </text>
              </svg>

              <div className="relative flex h-[62px] w-[50px] flex-col items-center justify-between rounded-[2px] border border-dashed border-[#B28D67] bg-[#FAF4E8] p-1.5 text-center shadow-sm sm:h-[68px] sm:w-[54px]">
                <span className="font-mono text-[6.5px] font-medium tracking-[0.12em] text-[#8E2F3E]">
                  SPECIAL
                </span>
                <svg viewBox="0 0 36 24" className="h-5 w-7 text-[#8E2F3E]/85" aria-hidden="true">
                  <path
                    d="M4,18 L31,6 L19,20 L15,14 Z"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.2"
                    strokeLinejoin="round"
                  />
                  <circle cx="8" cy="7" r="2.2" fill="none" stroke="#B68B55" strokeWidth="1" />
                </svg>
                <div className="flex flex-col leading-none">
                  <span className="font-mono text-[7px] font-medium text-[#3E2A20]">1,135 KM</span>
                  <span className="mt-0.5 font-mono text-[5.5px] tracking-[0.14em] text-[#7D6347]">
                    DELIVERY
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Inner deep burgundy lining face of top flap (seen when hinged upward -180deg) */}
          <div
            className="absolute inset-0"
            style={{
              transform: 'rotateX(180deg)',
              backfaceVisibility: 'hidden',
              WebkitBackfaceVisibility: 'hidden',
            }}
          >
            <svg viewBox="0 0 490 186" preserveAspectRatio="none" className="h-full w-full">
              <defs>
                <linearGradient id="topFlapInner" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#5C192A" />
                  <stop offset="100%" stopColor="#4A1220" />
                </linearGradient>
              </defs>
              <path
                d="M 0,186 L 490,186 L 256,12 Q 245,4 234,12 Z"
                fill="url(#topFlapInner)"
                stroke="rgba(242,207,160,0.32)"
                strokeWidth="1"
              />
            </svg>
          </div>
        </motion.div>

        {/* Single Diagonal Molten-Gold Sheen Sweep on Portal Settling (1.22s - 1.75s global => 0.74s local delay) */}
        {enteredFromPortal && isClosed && (
          <div
            className="pointer-events-none absolute inset-0 z-[45] overflow-hidden rounded-[6px]"
            aria-hidden="true"
          >
            <motion.div
              initial={{ x: '-135%' }}
              animate={{ x: '145%' }}
              transition={{ delay: 0.74, duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
              className="h-full w-full"
              style={{
                background:
                  'linear-gradient(115deg, transparent 30%, rgba(255, 236, 190, 0.26) 50%, transparent 70%)',
              }}
            />
          </div>
        )}

        {/* Sculpted Crimson Wax Seal (#9E2A3B) + Gold Sparkles — dissolves cleanly (0.0s -> 0.35s) with ZERO ghosting */}
        <div className="pointer-events-none absolute left-1/2 top-[53.5%] z-50 -translate-x-1/2 -translate-y-1/2">
          <AnimatePresence>
            {isOpening &&
              sealSparks.map((sp) => (
                <motion.span
                  key={sp.id}
                  initial={{ x: 0, y: 0, scale: 0.45, opacity: 1 }}
                  animate={{ x: sp.dx, y: sp.dy, scale: 0, opacity: 0 }}
                  transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
                  className="absolute left-0 top-0 rounded-full"
                  style={{
                    width: `${sp.size}px`,
                    height: `${sp.size}px`,
                    backgroundColor: sp.rose ? '#E68A99' : '#F2CFA0',
                    boxShadow: '0 0 8px rgba(242, 207, 160, 0.85)',
                  }}
                />
              ))}
          </AnimatePresence>

          <AnimatePresence>
            {isClosed && (
              <motion.button
                key="crimson-wax-seal"
                type="button"
                onClick={onSealTap}
                aria-label="Tap the crimson wax seal to open envelope"
                initial={{ scale: 0.94, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 1.16, opacity: 0 }}
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.95 }}
                transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
                className="pointer-events-auto group relative flex h-[74px] w-[74px] cursor-pointer items-center justify-center focus:outline-none focus-visible:ring-2 focus-visible:ring-gold-champagne focus-visible:ring-offset-2 focus-visible:ring-offset-[#EFE2CE] sm:h-[78px] sm:w-[78px]"
              >
                {/* Warm subtle burgundy-gold heartbeat aura when arriving via portal */}
                {enteredFromPortal && (
                  <motion.span
                    initial={{ scale: 0.92, opacity: 0 }}
                    animate={{ scale: [0.94, 1.2, 1.1], opacity: [0, 0.52, 0] }}
                    transition={{ delay: 0.76, duration: 0.56, ease: 'easeInOut' }}
                    className="pointer-events-none absolute -inset-4 rounded-full"
                    style={{
                      background:
                        'radial-gradient(circle, rgba(216, 177, 110, 0.38) 0%, rgba(125, 20, 34, 0.22) 38%, transparent 64%)',
                    }}
                    aria-hidden="true"
                  />
                )}

                <motion.div
                  initial={false}
                  animate={enteredFromPortal ? { scale: [1, 1.07, 1] } : { scale: 1 }}
                  transition={
                    enteredFromPortal
                      ? { delay: 0.76, duration: 0.52, ease: 'easeInOut' }
                      : { duration: 0.2 }
                  }
                  className="relative h-full w-full"
                  style={{
                    filter:
                      'drop-shadow(0 2px 3px rgba(38, 12, 10, 0.55)) drop-shadow(0 6px 14px rgba(42, 14, 12, 0.34))',
                  }}
                >
                  {/* Hand-Poured Heirloom Burgundy / Oxblood Wax Seal SVG */}
                  <svg
                    viewBox="0 0 120 120"
                    className="h-full w-full overflow-visible"
                    aria-hidden="true"
                  >
                    <defs>
                      {/* Organic melted wax silhouette path for clipping micro-texture */}
                      <clipPath id="heirloomWaxClip">
                        <path d="M58,8 C69,7 80,10 90,16 C100,22 108,32 110,45 C113,56 114,68 108,80 C103,92 94,102 82,108 C71,113 58,115 45,111 C32,107 20,100 13,89 C7,78 6,64 9,51 C11,39 14,27 23,19 C33,11 46,9 58,8 Z" />
                      </clipPath>

                      {/* Outer poured oxblood/burgundy wax gradient */}
                      <radialGradient id="waxPouredBase" cx="34%" cy="28%" r="72%">
                        <stop offset="0%" stopColor="#A32030" />
                        <stop offset="32%" stopColor="#851725" />
                        <stop offset="68%" stopColor="#630E1A" />
                        <stop offset="100%" stopColor="#3F070F" />
                      </radialGradient>

                      {/* Raised pressed wax lip ridge gradient */}
                      <linearGradient id="waxRidgeBevel" x1="16%" y1="14%" x2="86%" y2="88%">
                        <stop offset="0%" stopColor="#C13B4A" />
                        <stop offset="30%" stopColor="#8F1A29" />
                        <stop offset="72%" stopColor="#580C17" />
                        <stop offset="100%" stopColor="#32050B" />
                      </linearGradient>

                      {/* Recessed circular stamped inner dish gradient (top-left recessed shadow, bottom-right warm bounce) */}
                      <radialGradient id="waxInnerDish" cx="64%" cy="66%" r="68%">
                        <stop offset="0%" stopColor="#8C1A2A" />
                        <stop offset="52%" stopColor="#6D111E" />
                        <stop offset="84%" stopColor="#4D0A14" />
                        <stop offset="100%" stopColor="#34050B" />
                      </radialGradient>

                      {/* Soft antique brushed wax-gold gradient for physically pressed monogram */}
                      <linearGradient id="waxAntiqueGold" x1="20%" y1="15%" x2="80%" y2="88%">
                        <stop offset="0%" stopColor="#E4C488" />
                        <stop offset="48%" stopColor="#CEA25E" />
                        <stop offset="100%" stopColor="#A97939" />
                      </linearGradient>

                      {/* Tactile organic wax micro-texture filter */}
                      <filter id="waxMicroGrain" x="0%" y="0%" width="100%" height="100%">
                        <feTurbulence
                          type="fractalNoise"
                          baseFrequency="0.65"
                          numOctaves="2"
                          seed="11"
                          result="noise"
                        />
                        <feColorMatrix type="saturate" values="0" />
                      </filter>

                      {/* Soft specular satin sheen blur */}
                      <filter id="waxSheenBlur" x="-30%" y="-30%" width="160%" height="160%">
                        <feGaussianBlur stdDeviation="2.6" />
                      </filter>
                    </defs>

                    {/* 1. Outer Hand-Poured Melted-Wax Organic Silhouette */}
                    <path
                      d="M58,8 C69,7 80,10 90,16 C100,22 108,32 110,45 C113,56 114,68 108,80 C103,92 94,102 82,108 C71,113 58,115 45,111 C32,107 20,100 13,89 C7,78 6,64 9,51 C11,39 14,27 23,19 C33,11 46,9 58,8 Z"
                      fill="url(#waxPouredBase)"
                      stroke="#38060D"
                      strokeWidth="1.2"
                    />

                    {/* Subtle melted outer bulge lobes & pooled wax rim variation */}
                    <path
                      d="M25,24 C36,15 51,12 66,13 C82,14 96,23 103,37 C109,50 109,68 101,83 C93,97 78,106 61,108 C44,109 27,101 18,87 C11,75 11,58 15,43 C17,35 20,28 25,24 Z"
                      fill="none"
                      stroke="rgba(255, 206, 188, 0.14)"
                      strokeWidth="2.4"
                      clipPath="url(#heirloomWaxClip)"
                    />

                    {/* Upper-left poured wax satin specular bulge (brightens softly on hover) */}
                    <ellipse
                      cx="38"
                      cy="26"
                      rx="18"
                      ry="8.5"
                      transform="rotate(-28 38 26)"
                      fill="rgba(255, 214, 198, 0.28)"
                      filter="url(#waxSheenBlur)"
                      clipPath="url(#heirloomWaxClip)"
                      className="transition-opacity duration-300 group-hover:opacity-100"
                    />

                    {/* Subtle bottom-right rim reflection */}
                    <ellipse
                      cx="88"
                      cy="94"
                      rx="14"
                      ry="5"
                      transform="rotate(-34 88 94)"
                      fill="rgba(225, 110, 105, 0.16)"
                      filter="url(#waxSheenBlur)"
                      clipPath="url(#heirloomWaxClip)"
                    />

                    {/* 2. Thick Raised Pressed Wax Bevel Ring */}
                    <path
                      d="M60,20 C72,19.5 83,24 91,32 C99,40 102,51 101,62 C100,74 95,85 86,92 C77,99 66,102 55,101 C43,100 32,94 25,84 C19,75 17,63 19,51 C21,40 27,29 37,24 C44,20.5 52,20.2 60,20 Z"
                      fill="url(#waxRidgeBevel)"
                      stroke="#3A070E"
                      strokeWidth="1.4"
                    />

                    {/* Raised ridge upper-left catchlight arc */}
                    <path
                      d="M27,48 C30,34 42,24 58,23 C67,22.5 76,25 83,30"
                      fill="none"
                      stroke="rgba(255, 218, 202, 0.34)"
                      strokeWidth="2.2"
                      strokeLinecap="round"
                    />

                    {/* 3. Recessed Circular Stamped Well + Inner Dark Bevel Shadow */}
                    <circle
                      cx="60"
                      cy="60.5"
                      r="33.5"
                      fill="url(#waxInnerDish)"
                      stroke="#34050B"
                      strokeWidth="2.2"
                    />
                    {/* Top-left inner recessed shadow crescent */}
                    <path
                      d="M32,74 A31.5,31.5 0 0,1 83,39"
                      fill="none"
                      stroke="rgba(34, 4, 9, 0.68)"
                      strokeWidth="2.4"
                      strokeLinecap="round"
                    />
                    {/* Bottom-right warm inner bounce crescent */}
                    <path
                      d="M86,47 A31.5,31.5 0 0,1 42,86"
                      fill="none"
                      stroke="rgba(225, 110, 105, 0.24)"
                      strokeWidth="1.6"
                      strokeLinecap="round"
                    />

                    {/* Ultra-fine stamped filigree dotted inner border ring */}
                    <circle
                      cx="60"
                      cy="60.5"
                      r="27.8"
                      fill="none"
                      stroke="rgba(216, 177, 110, 0.38)"
                      strokeWidth="0.95"
                      strokeDasharray="1.4 2.5"
                    />
                    <circle
                      cx="60"
                      cy="60.5"
                      r="25.2"
                      fill="none"
                      stroke="rgba(42, 6, 11, 0.55)"
                      strokeWidth="0.7"
                    />

                    {/* 4. Physically Pressed Antique-Gold Monogram (W + delicate embossed top/bottom flourishes) */}
                    {/* Tiny embossed top diamond flourish */}
                    <path
                      d="M60,36.2 L62.2,38.4 L60,40.6 L57.8,38.4 Z"
                      fill="#2F050B"
                      transform="translate(0.7, 0.9)"
                      opacity="0.85"
                    />
                    <path
                      d="M60,36.2 L62.2,38.4 L60,40.6 L57.8,38.4 Z"
                      fill="url(#waxAntiqueGold)"
                      opacity="0.86"
                    />

                    {/* Cast shadow offset (+0.8px, +1.2px) */}
                    <text
                      x="60.8"
                      y="72.2"
                      textAnchor="middle"
                      fontFamily="Cormorant Garamond, Georgia, serif"
                      fontSize="37"
                      fontWeight="600"
                      fontStyle="italic"
                      fill="#2F050B"
                      opacity="0.9"
                    >
                      W
                    </text>

                    {/* Raised upper-left bevel highlight offset (-0.6px, -0.6px) */}
                    <text
                      x="59.4"
                      y="70.4"
                      textAnchor="middle"
                      fontFamily="Cormorant Garamond, Georgia, serif"
                      fontSize="37"
                      fontWeight="600"
                      fontStyle="italic"
                      fill="rgba(255, 224, 178, 0.45)"
                    >
                      W
                    </text>

                    {/* Main molded antique brushed wax-gold fill */}
                    <text
                      x="60"
                      y="71"
                      textAnchor="middle"
                      fontFamily="Cormorant Garamond, Georgia, serif"
                      fontSize="37"
                      fontWeight="600"
                      fontStyle="italic"
                      fill="url(#waxAntiqueGold)"
                    >
                      W
                    </text>

                    {/* Delicate bottom botanical flourish */}
                    <path
                      d="M52,81.5 Q60,84.8 68,81.5"
                      fill="none"
                      stroke="#2F050B"
                      strokeWidth="1.2"
                      strokeLinecap="round"
                      transform="translate(0.6, 0.8)"
                      opacity="0.75"
                    />
                    <path
                      d="M52,81.5 Q60,84.8 68,81.5"
                      fill="none"
                      stroke="url(#waxAntiqueGold)"
                      strokeWidth="1.05"
                      strokeLinecap="round"
                      opacity="0.78"
                    />

                    {/* Subtle organic wax micro-texture clipped strictly inside the poured wax blob */}
                    <rect
                      x="0"
                      y="0"
                      width="120"
                      height="120"
                      filter="url(#waxMicroGrain)"
                      opacity="0.10"
                      clipPath="url(#heirloomWaxClip)"
                      style={{ mixBlendMode: 'overlay' }}
                    />
                  </svg>
                </motion.div>
              </motion.button>
            )}
          </AnimatePresence>
        </div>
      </motion.div>

      {/* Minimal prompt underneath closed envelope */}
      <AnimatePresence>
        {isClosed && (
          <motion.p
            key="seal-hint"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={
              enteredFromPortal
                ? { delay: 0.84, duration: 0.4, ease: 'easeOut' }
                : { delay: 0.25, duration: 0.45 }
            }
            className="mt-7 font-mono text-[11px] tracking-[0.22em] text-gold-champagne/92"
          >
            TAP THE WAX SEAL TO OPEN
          </motion.p>
        )}
      </AnimatePresence>
    </div>
  );
}
