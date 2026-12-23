import React, { useMemo } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowRight } from 'lucide-react';
import { STORY_CONFIG } from '../../config/storyConfig';

/**
 * Tactile 3D Vintage Linen Envelope with sculpted crimson wax seal ('W'),
 * Karachi <-> Faisalabad vintage postmark, 3D hinged triangular flap,
 * golden seal-release sparkles, and rising ivory teaser card.
 */
export default function VintageEnvelope({ envelopeState, onSealTap, onReadMore }) {
  const isClosed = envelopeState === 'closed';
  const isOpened = envelopeState === 'opening' || envelopeState === 'teaser';
  const isTeaser = envelopeState === 'teaser';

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
      {/* 3D Perspective Stage — shifts gracefully downward once opened so flap + rising card stay perfectly centered */}
      <motion.div
        animate={{ y: isOpened ? 76 : 0 }}
        transition={{ duration: 0.78, ease: [0.22, 1, 0.36, 1] }}
        className="relative w-full max-w-[490px] aspect-[1.52/1]"
        style={{ perspective: '1300px' }}
      >
        {/* Soft warm table shadow underneath the physical envelope */}
        <div
          className="pointer-events-none absolute -inset-x-3 -bottom-6 top-6 rounded-xl opacity-80 blur-2xl"
          style={{
            background:
              'radial-gradient(ellipse 80% 65% at 50% 60%, rgba(0, 0, 0, 0.78), rgba(7, 9, 19, 0))',
          }}
          aria-hidden="true"
        />

        {/* LAYER 1: Envelope Interior Lining (visible when top flap hinges open) */}
        <div
          className="absolute inset-0 z-10 overflow-hidden rounded-[6px] border border-[#CBB698]/60"
          style={{
            background:
              'linear-gradient(180deg, #25171F 0%, #34212B 52%, #2B1B24 100%)',
            boxShadow: '0 24px 56px -14px rgba(0, 0, 0, 0.72)',
          }}
        >
          {/* Delicate champagne geometric antique lining inside the envelope pocket */}
          <div
            className="pointer-events-none absolute inset-2.5 rounded-[3px] border border-gold-champagne/25 opacity-60"
            style={{
              backgroundImage:
                'radial-gradient(circle at 1px 1px, rgba(242, 207, 160, 0.14) 1px, transparent 0)',
              backgroundSize: '14px 14px',
            }}
          />
        </div>

        {/* LAYER 2: Top Hinged Triangular Linen Flap (rotates open -176deg in 3D, drops behind rising card!) */}
        <motion.div
          initial={false}
          animate={{
            rotateX: isOpened ? -176 : 0,
            zIndex: isTeaser ? 15 : 40,
          }}
          transition={{
            rotateX: { duration: 0.82, ease: [0.22, 1, 0.36, 1] },
            zIndex: { delay: isOpened ? 0.36 : 0 },
          }}
          className="pointer-events-none absolute inset-x-0 top-0 h-[58%] origin-top"
          style={{ transformStyle: 'preserve-3d' }}
        >
          {/* Outer face of top triangular flap + Unobstructed Vintage Airmail Stamp & Karachi <-> Faisalabad Postmark */}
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

            {/* Unobstructed Vintage Airmail Postage Stamp & Circular Cancellation Postmark stamped onto closed flap */}
            <div className="absolute right-4 top-3 flex items-start sm:right-5 sm:top-3.5">
              {/* Overlapping Circular Postal Cancellation Mark: KARACHI <-> FAISALABAD */}
              <svg
                viewBox="0 0 116 116"
                className="-mr-5 mt-0.5 h-[72px] w-[72px] -rotate-12 text-[#543728]/80 sm:h-[78px] sm:w-[78px]"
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

              {/* Perforated Vintage Postage Stamp */}
              <div className="relative flex h-[64px] w-[52px] flex-col items-center justify-between rounded-[2px] border border-dashed border-[#B28D67] bg-[#FAF4E8] p-1.5 text-center shadow-sm sm:h-[70px] sm:w-[56px]">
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

          {/* Inner lining face of top flap (seen when hinged upward -176deg) */}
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
                  <stop offset="0%" stopColor="#3B2531" />
                  <stop offset="100%" stopColor="#26171F" />
                </linearGradient>
              </defs>
              <path
                d="M 0,186 L 490,186 L 256,12 Q 245,4 234,12 Z"
                fill="url(#topFlapInner)"
                stroke="rgba(242,207,160,0.3)"
                strokeWidth="1"
              />
            </svg>
          </div>
        </motion.div>

        {/* LAYER 3: Rising Ivory Linen Teaser Card (glides smoothly up out of pocket into focus!) */}
        <AnimatePresence>
          {isOpened && (
            <motion.div
              key="teaser-card"
              initial={{ y: 24, scale: 0.92, opacity: 0 }}
              animate={{
                y: isTeaser ? -136 : -44,
                scale: isTeaser ? 1.02 : 0.96,
                opacity: 1,
              }}
              exit={{ y: 20, opacity: 0 }}
              transition={{
                delay: 0.36,
                duration: 0.78,
                ease: [0.22, 1, 0.36, 1],
              }}
              className="linen-paper-surface absolute inset-x-4 top-2 z-[35] rounded-[8px] border border-[#D9C3A3] px-6 py-6 text-center sm:inset-x-6 sm:px-8 sm:py-7"
            >
              {/* Delicate inner champagne frame */}
              <div className="pointer-events-none absolute inset-2.5 rounded-[4px] border border-[#D9C3A3]/70" />

              <div className="relative z-10 flex flex-col items-center">
                <p className="mb-3 font-mono text-[10px] tracking-[0.24em] text-[#8A6C48]">
                  FROM {STORY_CONFIG.fromCity.toUpperCase()} TO {STORY_CONFIG.toCity.toUpperCase()}
                </p>

                <p className="mb-5 font-serif text-[19px] font-normal italic leading-[1.52] text-[#241A18] sm:text-[22px]">
                  {'\u201C'}Oyee{'\u2026'} I wanted to say a lot of things, par words mein express
                  karna mushkil tha {'\u2014'} so I coded this little world just for you{'\u2026'}
                  {'\u201D'}
                </p>

                <button
                  type="button"
                  onClick={onReadMore}
                  className="paper-ink-cta inline-flex items-center gap-2.5 rounded-full px-6 py-2.5 text-xs font-medium tracking-[0.08em]"
                >
                  <span>Read More</span>
                  <ArrowRight className="h-3.5 w-3.5 text-gold-champagne" strokeWidth={1.6} aria-hidden="true" />
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* LAYER 4: Front Folded Cotton-Linen Pocket Body + Vintage Stamp + Postmark + Addressing */}
        <div
          className="pointer-events-none absolute inset-0 z-30 overflow-hidden rounded-[6px]"
          style={{
            boxShadow: 'inset 0 0 0 1px rgba(212, 191, 160, 0.65)',
          }}
        >
          {/* SVG Folded Left, Right & Bottom Triangular Linen Flaps + Paper Fiber Texture */}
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

            {/* Left triangular side fold */}
            <polygon points="0,0 245,168 0,322" fill="url(#sideLeftGrad)" stroke="#D6C2A3" strokeWidth="0.9" />
            {/* Right triangular side fold */}
            <polygon points="490,0 245,168 490,322" fill="url(#sideRightGrad)" stroke="#D6C2A3" strokeWidth="0.9" />
            {/* Bottom triangular fold */}
            <path
              d="M 0,322 L 234,154 Q 245,146 256,154 L 490,322 Z"
              fill="url(#bottomFlapGrad)"
              stroke="#D6C2A3"
              strokeWidth="1"
            />
            {/* Tactile cotton paper fiber grain overlay */}
            <rect width="490" height="322" filter="url(#linenGrain)" opacity="0.05" />
          </svg>

          {/* Center-Bottom Classic Italic Calligraphy Addressing */}
          <div
            className="absolute inset-x-0 bottom-5 flex flex-col items-center text-center transition-opacity duration-400 sm:bottom-6"
            style={{ opacity: isClosed ? 1 : 0.35 }}
          >
            <p className="font-serif text-[26px] font-medium italic leading-tight tracking-[0.015em] text-[#241A18] sm:text-[30px]">
              For {STORY_CONFIG.receiverName}
            </p>
            <p className="mt-0.5 font-mono text-[9.5px] tracking-[0.22em] text-[#7A614A]">
              {STORY_CONFIG.toCity.toUpperCase()} {'\u00B7'} PAKISTAN
            </p>
          </div>
        </div>

        {/* LAYER 5: Sculpted Crimson Wax Seal (#9E2A3B) + Golden Sparkle Burst on Release */}
        <div className="pointer-events-none absolute left-1/2 top-[53.5%] z-50 -translate-x-1/2 -translate-y-1/2">
          {/* Champagne-gold burst particles when seal breaks */}
          <AnimatePresence>
            {isOpened &&
              sealSparks.map((sp) => (
                <motion.span
                  key={sp.id}
                  initial={{ x: 0, y: 0, scale: 0.4, opacity: 1 }}
                  animate={{ x: sp.dx, y: sp.dy, scale: 0, opacity: 0 }}
                  transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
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
                exit={{ scale: 1.22, opacity: 0 }}
                whileHover={{ scale: 1.06 }}
                whileTap={{ scale: 0.94 }}
                transition={{ duration: 0.38, ease: [0.22, 1, 0.36, 1] }}
                className="pointer-events-auto group relative flex h-[74px] w-[74px] cursor-pointer items-center justify-center rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-gold-champagne"
              >
                {/* Gentle breathing gold halo pulse around wax seal */}
                <motion.span
                  animate={{ scale: [1, 1.24, 1], opacity: [0.42, 0.08, 0.42] }}
                  transition={{ duration: 2.8, repeat: Infinity, ease: 'easeInOut' }}
                  className="pointer-events-none absolute inset-0 rounded-full border border-gold-champagne/65"
                />

                {/* Multi-layered Sculpted Organic Crimson Wax Seal SVG */}
                <svg
                  viewBox="0 0 96 96"
                  className="h-full w-full drop-shadow-[0_8px_14px_rgba(45,10,18,0.52)]"
                  aria-hidden="true"
                >
                  <defs>
                    <radialGradient id="waxBody" cx="36%" cy="32%" r="68%">
                      <stop offset="0%" stopColor="#C9465B" />
                      <stop offset="48%" stopColor="#9E2A3B" />
                      <stop offset="100%" stopColor="#651523" />
                    </radialGradient>
                    <radialGradient id="waxInner" cx="62%" cy="66%" r="65%">
                      <stop offset="0%" stopColor="#B53549" />
                      <stop offset="70%" stopColor="#892030" />
                      <stop offset="100%" stopColor="#5C121F" />
                    </radialGradient>
                  </defs>

                  {/* Organic wavy pressed wax silhouette */}
                  <path
                    d="M48,5 C60,4 73,10 81,19 C89,29 93,41 90,54 C87,68 79,80 67,86 C55,92 41,92 29,86 C16,80 8,69 6,55 C4,41 8,27 17,17 C25,9 36,6 48,5 Z"
                    fill="url(#waxBody)"
                  />
                  {/* Raised wax lip ring */}
                  <circle
                    cx="48"
                    cy="48"
                    r="32"
                    fill="url(#waxInner)"
                    stroke="#61121F"
                    strokeWidth="2.2"
                  />
                  <circle
                    cx="48"
                    cy="48"
                    r="29.5"
                    fill="none"
                    stroke="rgba(249, 213, 220, 0.24)"
                    strokeWidth="1"
                  />
                  {/* Upper-left lacquer specular glint */}
                  <ellipse
                    cx="33"
                    cy="29"
                    rx="10"
                    ry="5"
                    transform="rotate(-32 33 29)"
                    fill="rgba(255, 232, 236, 0.26)"
                  />
                  {/* Embossed serif 'W' crest */}
                  <text
                    x="48"
                    y="57"
                    textAnchor="middle"
                    fontFamily="Cormorant Garamond, Georgia, serif"
                    fontSize="31"
                    fontWeight="600"
                    fontStyle="italic"
                    fill="#F4DEC0"
                    style={{ filter: 'drop-shadow(0 1px 1px rgba(55,8,16,0.8))' }}
                  >
                    W
                  </text>
                </svg>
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
            transition={{ delay: 0.25, duration: 0.5 }}
            className="mt-7 font-mono text-[11px] tracking-[0.22em] text-gold-champagne/92"
          >
            TAP THE WAX SEAL TO OPEN
          </motion.p>
        )}
      </AnimatePresence>
    </div>
  );
}
