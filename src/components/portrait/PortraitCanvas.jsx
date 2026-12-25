import React, { useEffect, useRef } from 'react';
import { LOVE_LANGUAGES } from '../../data/loveLanguages';

const PORTRAIT_ASPECT = 0.8; // 4:5 portrait proportions
const NUM_ROWS = 144;
const HERO_FOCAL_U = 0.5;
const HERO_FOCAL_V = 0.41;
const PORTRAIT_SCREEN_CENTER_Y = 0.478;
const PHOTO_SIZE = 1024;
const PHASE1_END = 1.4;
const PHASE2_END = 5.6;
const REVEAL_READY_SEC = 5.0;
const MACRO_ZOOM = 8.5;

const PORTRAIT_CANDIDATES = [
  '/media/her-portrait.jpg',
  '/media/her-portrait.jpeg',
  '/media/her-portrait.png',
  '/media/her-portrait.webp',
];

const HERO_SURROUND_CODES = [
  'pl', // Kocham cię
  'ur', // میں تم سے محبت کرتا ہوں
  'fr', // Je t'aime
  'es', // Te amo
  'ar', // أحبك
  'ko', // 사랑해
  'tr', // Seni seviyorum
  'it', // Ti amo
  'ja', // 愛してる
  'hi', // Main tumse pyaar karta hoon
  'de', // Ich liebe dich
  'ru', // Я тебя люблю
  'zh', // 我爱你
  'cs', // Miluji tě
  'el', // Σ’ αγαπώ
  'pnb', // میں تینوں پیار کردا ہاں
  'pt', // Eu te amo
  'tl', // Mahal kita
  'sv', // Jag älskar dig
  'fa', // دوستت دارم
];

function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function easeInOutQuart(x) {
  const t = clamp(x, 0, 1);
  return t < 0.5 ? 8 * t * t * t * t : 1 - Math.pow(-2 * t + 2, 4) / 2;
}

function loadPrivatePortraitImage() {
  return new Promise((resolve) => {
    let idx = 0;
    const tryNext = () => {
      if (idx >= PORTRAIT_CANDIDATES.length) {
        resolve(null);
        return;
      }
      const url = PORTRAIT_CANDIDATES[idx++];
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        if (img.naturalWidth > 0 && img.naturalHeight > 0) {
          resolve(img);
        } else {
          tryNext();
        }
      };
      img.onerror = () => tryNext();
      img.src = url;
    };
    tryNext();
  });
}

/**
 * Safe procedural fallback portrait when private her-portrait.* is absent (e.g., public repo clone).
 * Renders a sculpted luminous golden heart & starlight silhouette on a 1024x1024 canvas.
 */
function buildFallbackSilhouetteCanvas() {
  const canvas = document.createElement('canvas');
  canvas.width = PHOTO_SIZE;
  canvas.height = PHOTO_SIZE;
  const ctx = canvas.getContext('2d');
  const imgData = ctx.createImageData(PHOTO_SIZE, PHOTO_SIZE);
  const data = imgData.data;

  for (let y = 0; y < PHOTO_SIZE; y += 1) {
    const v = y / (PHOTO_SIZE - 1);
    const hy = (0.47 - v) * 2.55;
    for (let x = 0; x < PHOTO_SIZE; x += 1) {
      const u = x / (PHOTO_SIZE - 1);
      const hx = (u - 0.5) * 2.35;
      const a = hx * hx + hy * hy - 0.72;
      const implicit = a * a * a - hx * hx * hy * hy * hy;

      const inside = 1 - smoothstep(-0.18, 0.22, implicit);
      const rim = Math.exp(-Math.abs(implicit) * 7.5) * 0.55;
      const coreGlow = Math.exp(-(hx * hx * 1.6 + (hy - 0.08) * (hy - 0.08) * 1.9)) * 0.85;
      const halo = Math.exp(-((u - 0.5) * (u - 0.5) * 7.5 + (v - 0.45) * (v - 0.45) * 7.0)) * 0.35;

      const edgeGuard =
        smoothstep(0.03, 0.14, u) *
        smoothstep(0.03, 0.14, 1 - u) *
        smoothstep(0.03, 0.14, v) *
        smoothstep(0.03, 0.14, 1 - v);

      const bustMask = clamp((inside * 0.95 + halo) * edgeGuard, 0, 1);
      const lum = clamp((inside * (0.28 + 0.68 * coreGlow) + rim * 0.75 + halo * 0.35) * edgeGuard, 0, 1);

      const i = (y * PHOTO_SIZE + x) * 4;
      data[i] = Math.round(lum * 255);
      data[i + 1] = Math.round(clamp(rim, 0, 1) * 255);
      data[i + 2] = Math.round(bustMask * 255);
      data[i + 3] = 255;
    }
  }
  ctx.putImageData(imgData, 0, 0);
  return canvas;
}

/**
 * Face-preserving portrait preprocessor for uPhotoTex (1024x1024 POT representing 4:5 portrait):
 * - Upper-center 4:5 framing crop (keeps hair crown, glasses/eyes, nose, smile, and shoulders centered)
 * - Warm skin-aware luminance + cool background suppression
 * - Face-oval adaptive percentile auto-levels
 * - Fast separable box-blur unsharp mask (sharpens eyes, lashes, glasses frames, smile, and hair curls)
 * - 2-lobe organic portrait bust vignette (eliminates room walls/corners with zero rectangular edges)
 */
function preprocessPortraitToCanvas(img) {
  if (!img) {
    return buildFallbackSilhouetteCanvas();
  }

  const canvas = document.createElement('canvas');
  canvas.width = PHOTO_SIZE;
  canvas.height = PHOTO_SIZE;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });

  const sw = img.naturalWidth;
  const sh = img.naturalHeight;
  let sx;
  let sy;
  let sWidth;
  let sHeight;

  if (sw / sh < PORTRAIT_ASPECT) {
    sWidth = sw * 0.86;
    sHeight = sWidth / PORTRAIT_ASPECT;
    sx = (sw - sWidth) * 0.5;
    sy = Math.max(0, (sh - sHeight) * 0.21);
  } else {
    sHeight = sh * 0.86;
    sWidth = sHeight * PORTRAIT_ASPECT;
    sx = (sw - sWidth) * 0.5;
    sy = Math.max(0, (sh - sHeight) * 0.19);
  }

  ctx.drawImage(img, sx, sy, sWidth, sHeight, 0, 0, PHOTO_SIZE, PHOTO_SIZE);

  const imgData = ctx.getImageData(0, 0, PHOTO_SIZE, PHOTO_SIZE);
  const data = imgData.data;
  const total = PHOTO_SIZE * PHOTO_SIZE;
  const rawL = new Float32Array(total);
  const hist = new Uint32Array(256);
  let faceCount = 0;

  // 1. Warm skin-aware luminance + cool background clutter suppression
  for (let y = 0; y < PHOTO_SIZE; y += 1) {
    const v = y / (PHOTO_SIZE - 1);
    const inFaceY = v > 0.17 && v < 0.60;
    for (let x = 0; x < PHOTO_SIZE; x += 1) {
      const idx = y * PHOTO_SIZE + x;
      const p = idx * 4;
      const r = data[p] / 255;
      const g = data[p + 1] / 255;
      const b = data[p + 2] / 255;

      const warmL = 0.36 * r + 0.53 * g + 0.11 * b;
      const coolExcess = Math.max(0, b - r);
      const l = Math.max(0, warmL - coolExcess * 0.52);
      rawL[idx] = l;

      if (inFaceY) {
        const u = x / (PHOTO_SIZE - 1);
        if (Math.abs(u - 0.5) < 0.23) {
          hist[Math.min(255, (l * 255) | 0)] += 1;
          faceCount += 1;
        }
      }
    }
  }

  // 2. Adaptive percentile auto-levels measured inside the face oval
  let pLow = 0.08;
  let pHigh = 0.92;
  if (faceCount > 0) {
    const lowTarget = faceCount * 0.06;
    const highTarget = faceCount * 0.96;
    let acc = 0;
    for (let b = 0; b < 256; b += 1) {
      acc += hist[b];
      if (acc >= lowTarget) {
        pLow = b / 255;
        break;
      }
    }
    acc = 0;
    for (let b = 0; b < 256; b += 1) {
      acc += hist[b];
      if (acc >= highTarget) {
        pHigh = b / 255;
        break;
      }
    }
  }
  const lowCut = pLow * 0.84;
  const invSpan = 1 / Math.max(0.24, pHigh - lowCut);

  const normL = new Float32Array(total);
  for (let i = 0; i < total; i += 1) {
    normL[i] = clamp((rawL[i] - lowCut) * invSpan, 0, 1);
  }

  // 3. Fast O(N) separable sliding-window box blur (radius = 7px) for unsharp mask
  const radius = 7;
  const winSize = radius * 2 + 1;
  const tempBlur = new Float32Array(total);
  const blurL = new Float32Array(total);

  for (let y = 0; y < PHOTO_SIZE; y += 1) {
    const rowOff = y * PHOTO_SIZE;
    let sum = normL[rowOff] * (radius + 1);
    for (let k = 1; k <= radius; k += 1) {
      sum += normL[rowOff + k];
    }
    for (let x = 0; x < PHOTO_SIZE; x += 1) {
      tempBlur[rowOff + x] = sum / winSize;
      const addIdx = Math.min(PHOTO_SIZE - 1, x + radius + 1);
      const remIdx = Math.max(0, x - radius);
      sum += normL[rowOff + addIdx] - normL[rowOff + remIdx];
    }
  }

  for (let x = 0; x < PHOTO_SIZE; x += 1) {
    let sum = tempBlur[x] * (radius + 1);
    for (let k = 1; k <= radius; k += 1) {
      sum += tempBlur[k * PHOTO_SIZE + x];
    }
    for (let y = 0; y < PHOTO_SIZE; y += 1) {
      blurL[y * PHOTO_SIZE + x] = sum / winSize;
      const addY = Math.min(PHOTO_SIZE - 1, y + radius + 1);
      const remY = Math.max(0, y - radius);
      sum += tempBlur[addY * PHOTO_SIZE + x] - tempBlur[remY * PHOTO_SIZE + x];
    }
  }

  // 4. Local feature sharpening + 2-lobe organic portrait bust vignette
  for (let y = 0; y < PHOTO_SIZE; y += 1) {
    const v = y / (PHOTO_SIZE - 1);
    const edgeV = smoothstep(0.03, 0.12, v) * smoothstep(0.03, 0.14, 1 - v);
    for (let x = 0; x < PHOTO_SIZE; x += 1) {
      const u = x / (PHOTO_SIZE - 1);
      const idx = y * PHOTO_SIZE + x;

      const detail = normL[idx] - blurL[idx];
      const sharp = clamp(normL[idx] + detail * 1.55, 0, 1);
      const curved = Math.pow(sharp, 0.78);

      // 2-lobe organic bust silhouette: head/hair oval smoothly unioned with upper shoulders oval
      const dHead = Math.hypot((u - 0.5) / 0.36, (v - 0.39) / 0.36);
      const dBust = Math.hypot((u - 0.5) / 0.45, (v - 0.75) / 0.24);
      const mHead = 1 - smoothstep(0.66, 1.02, dHead);
      const mBust = 1 - smoothstep(0.62, 1.0, dBust);
      const edgeU = smoothstep(0.03, 0.13, u) * smoothstep(0.03, 0.13, 1 - u);
      const bustMask = (1 - (1 - mHead) * (1 - mBust)) * edgeU * edgeV;

      // Sculpted warm-bronze floor inside dark hair/shoulders so wavy hair & silhouette glow softly
      const sculptedL = clamp(curved * 0.94 + 0.17 * Math.pow(bustMask, 1.25), 0, 1) * bustMask;

      const p = idx * 4;
      data[p] = Math.round(sculptedL * 255);
      data[p + 1] = Math.round(clamp(Math.abs(detail) * 3.0, 0, 1) * 255);
      data[p + 2] = Math.round(bustMask * 255);
      data[p + 3] = 255;
    }
  }

  ctx.putImageData(imgData, 0, 0);
  return canvas;
}

/**
 * Builds the ultra-sharp power-of-two (4096x4096 or 2048x2048) 143-language typography atlas
 * with 1:1 unstretched proportions for the 4:5 portrait domain and an O(1) per-row lookup grid.
 */
function buildTypographyAtlas(atlasSize) {
  const canvas = document.createElement('canvas');
  canvas.width = atlasSize;
  canvas.height = atlasSize;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, atlasSize, atlasSize);

  // Aspect compensation: map logical 4:5 (0.80 : 1.0) onto square POT texture for 1:1 unstretched glyphs
  ctx.save();
  ctx.scale(1 / PORTRAIT_ASPECT, 1);

  const W_LOG = atlasSize * PORTRAIT_ASPECT;
  const H_LOG = atlasSize;
  const rowH = H_LOG / NUM_ROWS;
  const baseFontSize = Math.max(10, Math.round(rowH * 0.81));

  ctx.fillStyle = '#FFFFFF';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';

  const byCode = new Map(LOVE_LANGUAGES.map((entry) => [entry.code, entry]));
  const heroEnglish = byCode.get('en') || { code: 'en', language: 'English', phrase: 'I love you' };
  const heroRingEntries = HERO_SURROUND_CODES.map((c) => byCode.get(c)).filter(Boolean);

  // Deterministic permutation over all 143 languages so every language repeats evenly
  const langCount = LOVE_LANGUAGES.length;
  let seqIdx = 0;
  const nextEntry = (rowIdx, colIdx) => {
    const idx = (seqIdx * 17 + rowIdx * 29 + colIdx * 7) % langCount;
    seqIdx += 1;
    return LOVE_LANGUAGES[idx];
  };

  const fontForEntry = (entry, italicAlt, isHeroCenter = false) => {
    const size = isHeroCenter ? Math.round(baseFontSize * 1.12) : baseFontSize;
    if (entry.script === 'urdu' || entry.script === 'arabic') {
      return `600 ${Math.round(size * 0.78)}px "Noto Nastaliq Urdu", "Segoe UI", Tahoma, serif`;
    }
    if (entry.script === 'jp' || entry.code === 'ko') {
      return `500 ${Math.round(size * 0.82)}px "Noto Serif JP", "Plus Jakarta Sans", sans-serif`;
    }
    const style = isHeroCenter ? 'italic 600' : italicAlt ? 'italic 600' : '600';
    return `${style} ${size}px "Cormorant Garamond", Georgia, serif`;
  };

  const sepText = ' \u00B7 ';
  const sepFont = `500 ${Math.round(baseFontSize * 0.82)}px "Cormorant Garamond", Georgia, serif`;
  ctx.font = sepFont;
  const sepW = ctx.measureText(sepText).width;

  const heroRow = Math.round(HERO_FOCAL_V * NUM_ROWS);
  const rowGrid = Array.from({ length: NUM_ROWS }, () => []);

  const drawRowGeneric = (r, curatedCenterList) => {
    const y = (r + 0.52) * rowH;
    const spans = rowGrid[r];

    if (r === heroRow) {
      // Deliberately center the iconic "I love you" phrase right at HERO_FOCAL_U (0.50)
      const heroFont = fontForEntry(heroEnglish, true, true);
      ctx.font = heroFont;
      const heroW = ctx.measureText(heroEnglish.phrase).width;
      const heroStart = W_LOG * HERO_FOCAL_U - heroW * 0.5;
      const heroEnd = heroStart + heroW;

      ctx.fillText(heroEnglish.phrase, heroStart, y);
      spans.push({
        u0: heroStart / W_LOG,
        u1: heroEnd / W_LOG,
        language: heroEnglish.language,
        phrase: heroEnglish.phrase,
      });

      // Fill rightward from hero centerpiece
      let rx = heroEnd;
      let rc = 0;
      while (rx < W_LOG + 20) {
        ctx.font = sepFont;
        ctx.fillText(sepText, rx, y);
        rx += sepW;
        const entry =
          rc < curatedCenterList.length
            ? curatedCenterList[rc]
            : nextEntry(r, rc + 3);
        const italic = (r + rc) % 2 === 0;
        ctx.font = fontForEntry(entry, italic, false);
        const w = ctx.measureText(entry.phrase).width;
        ctx.fillText(entry.phrase, rx, y);
        spans.push({
          u0: rx / W_LOG,
          u1: (rx + w) / W_LOG,
          language: entry.language,
          phrase: entry.phrase,
        });
        rx += w;
        rc += 1;
      }

      // Fill leftward from hero centerpiece
      let lx = heroStart;
      let lc = 0;
      const leftSpans = [];
      while (lx > -40) {
        lx -= sepW;
        ctx.font = sepFont;
        ctx.fillText(sepText, lx, y);
        const entry =
          lc < curatedCenterList.length
            ? curatedCenterList[curatedCenterList.length - 1 - lc]
            : nextEntry(r + 11, lc + 5);
        const italic = (r + lc + 1) % 2 === 0;
        ctx.font = fontForEntry(entry, italic, false);
        const w = ctx.measureText(entry.phrase).width;
        lx -= w;
        ctx.fillText(entry.phrase, lx, y);
        leftSpans.push({
          u0: lx / W_LOG,
          u1: (lx + w) / W_LOG,
          language: entry.language,
          phrase: entry.phrase,
        });
        lc += 1;
      }
      leftSpans.reverse();
      rowGrid[r] = [...leftSpans, ...spans];
      return;
    }

    // Standard dense multilingual row with staggered start offset (zero vertical rivers)
    let x = -((r * 73) % 190);
    let col = 0;
    const isNearHero = Math.abs(r - heroRow) <= 3;

    while (x < W_LOG + 30) {
      let entry;
      if (isNearHero && x > W_LOG * 0.24 && x < W_LOG * 0.76) {
        entry = heroRingEntries[(Math.abs(r - heroRow) * 5 + col * 3) % heroRingEntries.length];
      } else {
        entry = nextEntry(r, col);
      }

      const italic = (r + col) % 3 === 0;
      ctx.font = fontForEntry(entry, italic, false);
      const w = ctx.measureText(entry.phrase).width;
      ctx.fillText(entry.phrase, x, y);

      if (x + w > 0 && x < W_LOG) {
        spans.push({
          u0: x / W_LOG,
          u1: (x + w) / W_LOG,
          language: entry.language,
          phrase: entry.phrase,
        });
      }

      x += w;
      ctx.font = sepFont;
      ctx.fillText(sepText, x, y);
      x += sepW;
      col += 1;
    }
  };

  for (let r = 0; r < NUM_ROWS; r += 1) {
    drawRowGeneric(r, heroRingEntries);
  }

  ctx.restore();
  return { canvas, rowGrid };
}

function lookupWordAtUV(rowGrid, u, v) {
  if (!rowGrid || u < 0 || u > 1 || v < 0 || v > 1) return null;
  const r = clamp(Math.floor(v * NUM_ROWS), 0, NUM_ROWS - 1);
  const spans = rowGrid[r];
  if (!spans || spans.length === 0) return null;
  for (let i = 0; i < spans.length; i += 1) {
    const s = spans[i];
    if (u >= s.u0 && u <= s.u1) {
      return { language: s.language, phrase: s.phrase };
    }
  }
  // Nearest span fallback when hovering right on a middot separator
  let best = spans[0];
  let bestDist = Infinity;
  for (let i = 0; i < spans.length; i += 1) {
    const mid = 0.5 * (spans[i].u0 + spans[i].u1);
    const d = Math.abs(u - mid);
    if (d < bestDist) {
      bestDist = d;
      best = spans[i];
    }
  }
  return best ? { language: best.language, phrase: best.phrase } : null;
}

const BG_VS = `
attribute vec2 aQuad;
varying vec2 vNdc;
void main() {
  vNdc = aQuad;
  gl_Position = vec4(aQuad, 0.0, 1.0);
}
`;

const BG_FS = `
precision mediump float;
uniform float uAsp;
uniform float uT;
varying vec2 vNdc;

void main() {
  vec2 d = vNdc - vec2(0.0, 0.04);
  d.x *= max(uAsp * 0.62, 0.75);
  float dist = length(d);
  float breath = 0.94 + 0.06 * sin(uT * 0.45);
  float glow = exp(-dist * dist * 1.55) * breath;

  // Midnight #05030B outer cosmos -> faint warm antique-plum velvet breath behind portrait
  vec3 outerCol = vec3(0.0196, 0.0118, 0.0431);
  vec3 centerCol = vec3(0.1020, 0.0471, 0.0863);
  gl_FragColor = vec4(mix(outerCol, centerCol, clamp(glow, 0.0, 1.0)), 1.0);
}
`;

const STAR_VS = `
attribute vec3 aPos;  // x, y in [-1..1] sky plane, z = depth
attribute vec3 aMeta; // x = sizePx, y = phase, z = kind (0 = star, 1 = champagne dust mote)

uniform float uT;
uniform float uDpr;

varying float vAlpha;
varying vec3 vCol;
varying float vKind;

void main() {
  float ph = aMeta.y;
  vKind = aMeta.z;
  vec2 pos = aPos.xy;
  if (vKind > 0.5) {
    pos.x += sin(uT * 0.16 + ph) * 0.05;
    pos.y += fract(uT * 0.018 + ph * 0.159) * 0.28 - 0.14;
  } else {
    pos.x += sin(uT * 0.07 + ph) * 0.006;
    pos.y += cos(uT * 0.06 + ph * 1.3) * 0.006;
  }

  gl_Position = vec4(pos, 0.0, 1.0);

  if (vKind > 0.5) {
    float pulse = 0.65 + 0.35 * sin(uT * 0.9 + ph * 2.0);
    gl_PointSize = aMeta.x * uDpr * pulse;
    vAlpha = 0.22 + 0.32 * pulse;
    vCol = vec3(0.957, 0.816, 0.620); // warm champagne gold
  } else {
    float tw = 0.5 + 0.5 * sin(uT * (0.75 + 0.4 * sin(ph)) + ph * 3.7);
    gl_PointSize = aMeta.x * uDpr * (0.85 + 0.25 * tw);
    vAlpha = 0.22 + 0.48 * tw * tw;
    vCol = mix(vec3(0.980, 0.949, 0.902), vec3(0.950, 0.835, 0.680), fract(ph * 2.13));
  }
}
`;

const STAR_FS = `
precision mediump float;
varying float vAlpha;
varying vec3 vCol;
varying float vKind;

void main() {
  vec2 d = gl_PointCoord - 0.5;
  float r2 = dot(d, d);
  if (r2 > 0.25) discard;
  float falloff = vKind > 0.5
    ? exp(-r2 * 10.0) * (1.0 - smoothstep(0.12, 0.25, r2))
    : exp(-r2 * 22.0) * (1.0 - smoothstep(0.14, 0.25, r2));
  gl_FragColor = vec4(vCol, vAlpha * falloff);
}
`;

const PORTRAIT_VS = `
attribute vec2 aQuad;
varying vec2 vScreenUv;
void main() {
  // vScreenUv: (0,0) top-left -> (1,1) bottom-right matching Canvas 2D & DOM pointer coordinates
  vScreenUv = vec2(aQuad.x * 0.5 + 0.5, 0.5 - aQuad.y * 0.5);
  gl_Position = vec4(aQuad, 0.0, 1.0);
}
`;

const PORTRAIT_FS = `
precision highp float;

uniform sampler2D uTextTex;
uniform sampler2D uPhotoTex;
uniform vec2 uResCss;
uniform vec2 uPortSize;
uniform float uCenterY;
uniform vec2 uCamCenter;
uniform float uZoom;
uniform vec2 uCursorUV;
uniform float uHover;
uniform float uPullPulse;
uniform float uT;

varying vec2 vScreenUv;

vec3 goldRamp(float v) {
  vec3 c0 = vec3(0.165, 0.090, 0.051); // #2A170D warm espresso-amber
  vec3 c1 = vec3(0.420, 0.247, 0.129); // #6B3F21 deep antique bronze
  vec3 c2 = vec3(0.710, 0.490, 0.267); // #B57D44 rich antique gold
  vec3 c3 = vec3(0.902, 0.729, 0.478); // #E6BA7A champagne gold
  vec3 c4 = vec3(0.969, 0.875, 0.698); // #F7DFB2 luminous cream gold
  vec3 c5 = vec3(1.000, 0.973, 0.918); // #FFF8EA warm ivory highlight

  if (v < 0.28) return mix(c0, c1, smoothstep(0.02, 0.28, v));
  if (v < 0.50) return mix(c1, c2, smoothstep(0.28, 0.50, v));
  if (v < 0.68) return mix(c2, c3, smoothstep(0.50, 0.68, v));
  if (v < 0.86) return mix(c3, c4, smoothstep(0.68, 0.86, v));
  return mix(c4, c5, smoothstep(0.86, 1.00, v));
}

void main() {
  vec2 px = vScreenUv * uResCss;
  vec2 rel = (px - vec2(uResCss.x * 0.5, uResCss.y * uCenterY)) / uPortSize;
  vec2 uv = uCamCenter + rel / uZoom;

  // Clean zero-seam boundary check outside portrait UV [0..1]
  float inBounds =
    step(0.0, uv.x) * step(uv.x, 1.0) *
    step(0.0, uv.y) * step(uv.y, 1.0);
  if (inBounds < 0.5) discard;

  vec4 photoSample = texture2D(uPhotoTex, uv);
  float photoLum = photoSample.r;
  float bustMask = photoSample.b;

  // Crisp mipmapped glyph mask + hardware-filtered soft word glow
  float sharpGlyph = texture2D(uTextTex, uv, -0.35).r;
  float softWord = texture2D(uTextTex, uv, 1.55).r;

  // Macro opening readable floor: keeps opening 8.5x close-up words bright and iconic in antique gold
  float macroReveal = smoothstep(1.5, 5.2, uZoom);
  float dFocal = length((uv - uCamCenter) * vec2(0.80, 1.0));
  float macroFloor = macroReveal * 0.68 * exp(-dFocal * dFocal * 24.0);

  // Interactive rose-gold cursor spotlight
  float dCur = length((uv - uCursorUV) * vec2(0.80, 1.0));
  float spot = uHover * exp(-(dCur * dCur) / (0.125 * 0.125)) * max(bustMask, macroReveal * 0.85);

  // Subtle dreamy warm shimmer wave during mid-pullout
  float radialD = length((uv - vec2(0.50, 0.44)) * vec2(0.80, 1.0));
  float shimmerWave = uPullPulse * exp(-pow((radialD - 0.34) * 5.2, 2.0)) * bustMask * 0.24;

  // Combine portrait luminance with macro floor and spotlight lift
  float lum = clamp(max(photoLum, macroFloor) + spot * 0.24 + shimmerWave, 0.0, 1.0);

  // Gentle micro-gap bridge ONLY inside bright facial highlights at full view so eyes & smile stay lifelike
  float bridge = smoothstep(0.38, 0.92, lum) * (1.0 - macroReveal * 0.78);
  float textMask = mix(sharpGlyph, max(sharpGlyph, softWord * 0.60), bridge);

  float wordVal = textMask * smoothstep(0.025, 0.90, lum) * 1.12;
  float underlay = 0.115 * pow(photoLum, 1.32) * bustMask * (1.0 - macroReveal * 0.85);
  float highlightBloom = softWord * pow(lum, 1.85) * 0.23;

  // Gentle living champagne shimmer across bright words
  float microSpark = 0.97 + 0.03 * sin(uT * 1.4 + uv.x * 28.0 + uv.y * 19.0);
  float finalVal = clamp((wordVal + underlay + highlightBloom) * microSpark, 0.0, 1.0);

  vec3 goldCol = goldRamp(finalVal);

  // Luminous rose-gold & pearlescent ivory cursor spotlight shift (#FFD5DF / #FFF0C8)
  vec3 rosePearl = mix(vec3(1.000, 0.835, 0.875), vec3(1.000, 0.941, 0.784), clamp(finalVal * 1.15, 0.0, 1.0));
  vec3 litCol = mix(goldCol, rosePearl, spot * 0.72);
  litCol += vec3(1.000, 0.835, 0.875) * (spot * 0.045 * (0.4 + 0.6 * sharpGlyph));

  float alpha = clamp(finalVal * 1.32 + spot * 0.10, 0.0, 1.0);
  if (alpha < 0.004) discard;
  gl_FragColor = vec4(litCol, alpha);
}
`;

/**
 * WebGL/GLSL Golden 143-Language Typography Portrait Canvas.
 * Handles 4096x4096 mipmapped multilingual atlas, face-preserving portrait preprocessing,
 * 3-phase cinematic 8.5x -> 1.0x reveal, rose-gold spotlight, wheel/hold zoom, and O(1) word lookup.
 */
export default function PortraitCanvas({
  lockedTime = null,
  replayKey = 0,
  resetZoomKey = 0,
  onPhaseChange,
  onHoverChange,
  onZoomChange,
}) {
  const canvasRef = useRef(null);
  const lockedTimeRef = useRef(lockedTime);
  const callbacksRef = useRef({ onPhaseChange, onHoverChange, onZoomChange });
  const controlApiRef = useRef({ replay: null, resetZoom: null });

  lockedTimeRef.current = lockedTime;
  callbacksRef.current = { onPhaseChange, onHoverChange, onZoomChange };

  useEffect(() => {
    if (replayKey > 0 && controlApiRef.current.replay) {
      controlApiRef.current.replay();
    }
  }, [replayKey]);

  useEffect(() => {
    if (resetZoomKey > 0 && controlApiRef.current.resetZoom) {
      controlApiRef.current.resetZoom();
    }
  }, [resetZoomKey]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;

    const gl = canvas.getContext('webgl', {
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    });
    if (!gl) return undefined;

    let isDisposed = false;
    let rafId = 0;

    const compileShader = (type, src) => {
      const sh = gl.createShader(type);
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
        const err = gl.getShaderInfoLog(sh);
        gl.deleteShader(sh);
        throw new Error(`PortraitCanvas shader error: ${err}`);
      }
      return sh;
    };

    const createProgram = (vSrc, fSrc) => {
      const vs = compileShader(gl.VERTEX_SHADER, vSrc);
      const fs = compileShader(gl.FRAGMENT_SHADER, fSrc);
      const prog = gl.createProgram();
      gl.attachShader(prog, vs);
      gl.attachShader(prog, fs);
      gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
        const err = gl.getProgramInfoLog(prog);
        gl.deleteShader(vs);
        gl.deleteShader(fs);
        gl.deleteProgram(prog);
        throw new Error(`PortraitCanvas link error: ${err}`);
      }
      return { prog, vs, fs };
    };

    const bgP = createProgram(BG_VS, BG_FS);
    const starP = createProgram(STAR_VS, STAR_FS);
    const portP = createProgram(PORTRAIT_VS, PORTRAIT_FS);

    const bgLoc = {
      aQuad: gl.getAttribLocation(bgP.prog, 'aQuad'),
      uAsp: gl.getUniformLocation(bgP.prog, 'uAsp'),
      uT: gl.getUniformLocation(bgP.prog, 'uT'),
    };

    const starLoc = {
      aPos: gl.getAttribLocation(starP.prog, 'aPos'),
      aMeta: gl.getAttribLocation(starP.prog, 'aMeta'),
      uT: gl.getUniformLocation(starP.prog, 'uT'),
      uDpr: gl.getUniformLocation(starP.prog, 'uDpr'),
    };

    const portLoc = {
      aQuad: gl.getAttribLocation(portP.prog, 'aQuad'),
      uTextTex: gl.getUniformLocation(portP.prog, 'uTextTex'),
      uPhotoTex: gl.getUniformLocation(portP.prog, 'uPhotoTex'),
      uResCss: gl.getUniformLocation(portP.prog, 'uResCss'),
      uPortSize: gl.getUniformLocation(portP.prog, 'uPortSize'),
      uCenterY: gl.getUniformLocation(portP.prog, 'uCenterY'),
      uCamCenter: gl.getUniformLocation(portP.prog, 'uCamCenter'),
      uZoom: gl.getUniformLocation(portP.prog, 'uZoom'),
      uCursorUV: gl.getUniformLocation(portP.prog, 'uCursorUV'),
      uHover: gl.getUniformLocation(portP.prog, 'uHover'),
      uPullPulse: gl.getUniformLocation(portP.prog, 'uPullPulse'),
      uT: gl.getUniformLocation(portP.prog, 'uT'),
    };

    const quadBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);

    // 140 delicate twinkling distant stars + 14 slow-drifting champagne-gold dust motes
    let seed = 73312026;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    const starCount = 154;
    const starArr = new Float32Array(starCount * 6);
    for (let i = 0; i < starCount; i += 1) {
      const idx = i * 6;
      const isDust = i >= 140;
      starArr[idx] = (rand() * 2 - 1) * 0.98;
      starArr[idx + 1] = (rand() * 2 - 1) * 0.96;
      starArr[idx + 2] = rand();
      starArr[idx + 3] = isDust ? 2.4 + rand() * 2.2 : 1.1 + rand() * 1.4;
      starArr[idx + 4] = rand() * Math.PI * 2;
      starArr[idx + 5] = isDust ? 1.0 : 0.0;
    }
    const starBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, starBuf);
    gl.bufferData(gl.ARRAY_BUFFER, starArr, gl.STATIC_DRAW);

    const disableAllAttribs = () => {
      const indices = new Set(
        [bgLoc.aQuad, starLoc.aPos, starLoc.aMeta, portLoc.aQuad].filter((i) => i >= 0)
      );
      indices.forEach((i) => gl.disableVertexAttribArray(i));
    };

    const anisoExt =
      gl.getExtension('EXT_texture_filter_anisotropic') ||
      gl.getExtension('MOZ_EXT_texture_filter_anisotropic') ||
      gl.getExtension('WEBKIT_EXT_texture_filter_anisotropic');
    const maxAniso = anisoExt
      ? Math.min(8, gl.getParameter(anisoExt.MAX_TEXTURE_MAX_ANISOTROPY_EXT) || 4)
      : 1;

    const uploadMipTexture = (sourceCanvas, enableAniso) => {
      const tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, sourceCanvas);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      if (enableAniso && anisoExt && maxAniso > 1) {
        gl.texParameterf(gl.TEXTURE_2D, anisoExt.TEXTURE_MAX_ANISOTROPY_EXT, maxAniso);
      }
      gl.generateMipmap(gl.TEXTURE_2D);
      return tex;
    };

    let textTex = null;
    let photoTex = null;
    let rowGrid = null;
    let texturesReady = false;

    let W = window.innerWidth;
    let H = window.innerHeight;
    let DPR = Math.min(window.devicePixelRatio || 1, 2);
    let portW = 420;
    let portH = 525;

    const resize = () => {
      DPR = Math.min(window.devicePixelRatio || 1, 2);
      W = window.innerWidth;
      H = window.innerHeight;
      canvas.width = Math.max(1, Math.floor(W * DPR));
      canvas.height = Math.max(1, Math.floor(H * DPR));
      gl.viewport(0, 0, canvas.width, canvas.height);

      // Fit 4:5 portrait cleanly between top readout and bottom caption/CTA with generous breathing room
      const maxH = H * (W < 640 ? 0.66 : 0.78);
      const maxW = W * (W < 640 ? 0.90 : 0.86);
      portH = Math.min(maxH, maxW / PORTRAIT_ASPECT);
      portW = portH * PORTRAIT_ASPECT;
    };
    resize();
    window.addEventListener('resize', resize);

    // Camera & interactive state
    const state = {
      revealTime: lockedTimeRef.current !== null ? lockedTimeRef.current : 0,
      animTime: 0,
      phaseReported: '',
      camCenterU: HERO_FOCAL_U,
      camCenterV: HERO_FOCAL_V,
      zoom: MACRO_ZOOM,
      userZoomTarget: 1.0,
      userZoomActive: false,
      userCenterU: 0.5,
      userCenterV: 0.5,
      holdingPeek: false,
      pointerInside: false,
      cursorClientX: W * 0.5,
      cursorClientY: H * 0.5,
      cursorU: 0.5,
      cursorV: 0.44,
      hoverStrength: 0,
      lastReportedWordKey: '',
      lastReportedZoom: 1.0,
    };

    const screenToPortraitUV = (clientX, clientY) => {
      const relX = (clientX - W * 0.5) / Math.max(1, portW);
      const relY = (clientY - H * PORTRAIT_SCREEN_CENTER_Y) / Math.max(1, portH);
      return {
        u: state.camCenterU + relX / Math.max(0.5, state.zoom),
        v: state.camCenterV + relY / Math.max(0.5, state.zoom),
      };
    };

    const isInsidePortraitBust = (u, v) => {
      if (u < 0.02 || u > 0.98 || v < 0.02 || v > 0.98) return false;
      if (state.zoom > 1.8) return true;
      const dHead = Math.hypot((u - 0.5) / 0.36, (v - 0.39) / 0.36);
      const dBust = Math.hypot((u - 0.5) / 0.45, (v - 0.75) / 0.24);
      return dHead < 1.02 || dBust < 1.0;
    };

    const isInteractiveUiTarget = (el) =>
      Boolean(
        el &&
          typeof el.closest === 'function' &&
          el.closest('[data-ui-interactive="true"], button, a, input, textarea')
      );

    const emitHoverState = (active, clientX, clientY, word) => {
      const cb = callbacksRef.current.onHoverChange;
      if (!cb) return;
      const key = active && word ? `${word.language}|${word.phrase}` : '';
      state.lastReportedWordKey = key;
      cb({
        active: Boolean(active && word),
        language: word ? word.language : '',
        phrase: word ? word.phrase : '',
        clientX,
        clientY,
      });
    };

    const onPointerMove = (e) => {
      if (isInteractiveUiTarget(e.target)) {
        if (state.pointerInside) {
          state.pointerInside = false;
          emitHoverState(false, e.clientX, e.clientY, null);
        }
        return;
      }
      state.cursorClientX = e.clientX;
      state.cursorClientY = e.clientY;
      const { u, v } = screenToPortraitUV(e.clientX, e.clientY);
      const inBust = isInsidePortraitBust(u, v);
      state.pointerInside = inBust;
      if (inBust) {
        state.cursorU = clamp(u, 0, 1);
        state.cursorV = clamp(v, 0, 1);
        const word = lookupWordAtUV(rowGrid, state.cursorU, state.cursorV);
        emitHoverState(true, e.clientX, e.clientY, word);
      } else {
        emitHoverState(false, e.clientX, e.clientY, null);
      }
    };

    const onPointerDown = (e) => {
      if (e.button !== 0 || isInteractiveUiTarget(e.target)) return;
      const { u, v } = screenToPortraitUV(e.clientX, e.clientY);
      if (!isInsidePortraitBust(u, v)) return;
      if (state.revealTime >= PHASE2_END - 0.4) {
        state.holdingPeek = true;
        state.cursorU = clamp(u, 0, 1);
        state.cursorV = clamp(v, 0, 1);
        state.userCenterU = clamp(u, 0.14, 0.86);
        state.userCenterV = clamp(v, 0.14, 0.86);
      }
    };

    const onPointerUp = () => {
      state.holdingPeek = false;
    };

    const onPointerLeave = () => {
      state.holdingPeek = false;
      state.pointerInside = false;
      emitHoverState(false, state.cursorClientX, state.cursorClientY, null);
    };

    const onWheel = (e) => {
      if (isInteractiveUiTarget(e.target)) return;
      if (state.revealTime < REVEAL_READY_SEC - 0.2) return;
      e.preventDefault();

      const { u, v } = screenToPortraitUV(e.clientX, e.clientY);
      const factor = e.deltaY < 0 ? 1.18 : 1 / 1.18;
      const nextZoom = clamp(state.userZoomTarget * factor, 1.0, 4.8);
      state.userZoomTarget = nextZoom;

      if (nextZoom <= 1.03) {
        state.userZoomTarget = 1.0;
        state.userZoomActive = false;
        state.userCenterU = 0.5;
        state.userCenterV = 0.5;
      } else {
        state.userZoomActive = true;
        const clampedU = clamp(u, 0.08, 0.92);
        const clampedV = clamp(v, 0.08, 0.92);
        const relX = (e.clientX - W * 0.5) / Math.max(1, portW);
        const relY = (e.clientY - H * PORTRAIT_SCREEN_CENTER_Y) / Math.max(1, portH);
        state.userCenterU = clamp(clampedU - relX / nextZoom, 0.1, 0.9);
        state.userCenterV = clamp(clampedV - relY / nextZoom, 0.1, 0.9);
      }
    };

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
    document.addEventListener('mouseleave', onPointerLeave);
    canvas.addEventListener('wheel', onWheel, { passive: false });

    controlApiRef.current = {
      replay: () => {
        state.revealTime = 0;
        state.userZoomTarget = 1.0;
        state.userZoomActive = false;
        state.holdingPeek = false;
        state.userCenterU = 0.5;
        state.userCenterV = 0.5;
        state.zoom = MACRO_ZOOM;
        state.camCenterU = HERO_FOCAL_U;
        state.camCenterV = HERO_FOCAL_V;
        state.phaseReported = 'opening';
        callbacksRef.current.onPhaseChange?.('opening');
        callbacksRef.current.onZoomChange?.(1.0);
      },
      resetZoom: () => {
        state.userZoomTarget = 1.0;
        state.userZoomActive = false;
        state.holdingPeek = false;
        state.userCenterU = 0.5;
        state.userCenterV = 0.5;
      },
    };

    // Build textures asynchronously once Google Fonts + private photo finish loading
    const fontsReadyPromise =
      document.fonts && document.fonts.ready
        ? Promise.race([
            document.fonts.ready,
            new Promise((resolve) => window.setTimeout(resolve, 1200)),
          ])
        : Promise.resolve();

    Promise.all([fontsReadyPromise, loadPrivatePortraitImage()]).then(([, img]) => {
      if (isDisposed) return;

      const maxTex = gl.getParameter(gl.MAX_TEXTURE_SIZE) || 4096;
      const atlasSize = Math.min(4096, maxTex >= 4096 ? 4096 : 2048);

      const atlas = buildTypographyAtlas(atlasSize);
      rowGrid = atlas.rowGrid;
      textTex = uploadMipTexture(atlas.canvas, true);

      const photoCanvas = preprocessPortraitToCanvas(img);
      photoTex = uploadMipTexture(photoCanvas, false);

      texturesReady = true;
      state.revealTime = lockedTimeRef.current !== null ? lockedTimeRef.current : 0;
    });

    let lastNow = performance.now();

    const frameLoop = (now) => {
      rafId = window.requestAnimationFrame(frameLoop);
      const rawDt = (now - lastNow) / 1000;
      const dt = Math.min(0.05, Math.max(0.001, rawDt));
      const dtSmooth = Math.min(0.2, Math.max(0.001, rawDt));
      lastNow = now;
      state.animTime += dt;

      if (texturesReady) {
        if (lockedTimeRef.current !== null) {
          state.revealTime = lockedTimeRef.current;
        } else {
          state.revealTime += dt;
        }
      }

      const rt = state.revealTime;
      const nextPhase =
        rt < PHASE1_END ? 'opening' : rt < REVEAL_READY_SEC ? 'pullout' : 'ready';
      if (nextPhase !== state.phaseReported) {
        state.phaseReported = nextPhase;
        callbacksRef.current.onPhaseChange?.(nextPhase);
      }

      // Compute 3-phase cinematic camera zoom & center
      let pullPulse = 0;
      if (rt < PHASE1_END) {
        const driftX = Math.sin(state.animTime * 0.7) * 0.0028;
        const driftY = Math.cos(state.animTime * 0.55) * 0.0022;
        state.zoom = MACRO_ZOOM;
        state.camCenterU = HERO_FOCAL_U + driftX;
        state.camCenterV = HERO_FOCAL_V + driftY;
      } else if (rt < PHASE2_END && !state.userZoomActive && !state.holdingPeek) {
        const p = clamp((rt - PHASE1_END) / (PHASE2_END - PHASE1_END), 0, 1);
        const eased = easeInOutQuart(p);
        // Logarithmic optical zoom interpolation for silky real-lens dolly pull-back
        state.zoom = MACRO_ZOOM * Math.pow(1 / MACRO_ZOOM, eased);
        state.camCenterU = HERO_FOCAL_U + (0.5 - HERO_FOCAL_U) * eased;
        state.camCenterV = HERO_FOCAL_V + (0.5 - HERO_FOCAL_V) * eased;
        pullPulse = Math.sin(p * Math.PI);
      } else {
        const desiredZoom = state.holdingPeek
          ? Math.max(2.4, state.userZoomTarget)
          : state.userZoomActive
            ? state.userZoomTarget
            : 1.0;
        const desiredU =
          state.holdingPeek || state.userZoomActive ? state.userCenterU : 0.5;
        const desiredV =
          state.holdingPeek || state.userZoomActive ? state.userCenterV : 0.5;
        const kCam = 1 - Math.exp(-dtSmooth * 7.0);
        state.zoom += (desiredZoom - state.zoom) * kCam;
        state.camCenterU += (desiredU - state.camCenterU) * kCam;
        state.camCenterV += (desiredV - state.camCenterV) * kCam;

        if (Math.abs(state.zoom - state.lastReportedZoom) > 0.06) {
          state.lastReportedZoom = state.zoom;
          callbacksRef.current.onZoomChange?.(state.zoom);
        }
      }

      // Smooth spotlight hover fade
      const targetHover = state.pointerInside ? 1.0 : 0.0;
      state.hoverStrength += (targetHover - state.hoverStrength) * (1 - Math.exp(-dtSmooth * 9.0));

      const asp = canvas.width / Math.max(1, canvas.height);

      gl.disable(gl.DEPTH_TEST);
      gl.depthMask(false);
      gl.clearColor(0.0196, 0.0118, 0.0431, 1.0);
      gl.clear(gl.COLOR_BUFFER_BIT);

      // Pass 0: Midnight velvet cosmos backdrop (#05030B + subtle warm antique-plum center breath)
      gl.disable(gl.BLEND);
      disableAllAttribs();
      gl.useProgram(bgP.prog);
      gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf);
      gl.enableVertexAttribArray(bgLoc.aQuad);
      gl.vertexAttribPointer(bgLoc.aQuad, 2, gl.FLOAT, false, 0, 0);
      gl.uniform1f(bgLoc.uAsp, asp);
      gl.uniform1f(bgLoc.uT, state.animTime);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

      // Pass 1: 140 twinkling distant stars + 14 champagne-gold dust motes
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
      disableAllAttribs();
      gl.useProgram(starP.prog);
      gl.bindBuffer(gl.ARRAY_BUFFER, starBuf);
      gl.enableVertexAttribArray(starLoc.aPos);
      gl.vertexAttribPointer(starLoc.aPos, 3, gl.FLOAT, false, 24, 0);
      gl.enableVertexAttribArray(starLoc.aMeta);
      gl.vertexAttribPointer(starLoc.aMeta, 3, gl.FLOAT, false, 24, 12);
      gl.uniform1f(starLoc.uT, state.animTime);
      gl.uniform1f(starLoc.uDpr, DPR);
      gl.drawArrays(gl.POINTS, 0, starCount);

      // Pass 2: Golden 143-Language Typography Portrait
      if (texturesReady && textTex && photoTex) {
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
        disableAllAttribs();
        gl.useProgram(portP.prog);
        gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf);
        gl.enableVertexAttribArray(portLoc.aQuad);
        gl.vertexAttribPointer(portLoc.aQuad, 2, gl.FLOAT, false, 0, 0);

        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, textTex);
        gl.uniform1i(portLoc.uTextTex, 0);

        gl.activeTexture(gl.TEXTURE1);
        gl.bindTexture(gl.TEXTURE_2D, photoTex);
        gl.uniform1i(portLoc.uPhotoTex, 1);

        gl.uniform2f(portLoc.uResCss, W, H);
        gl.uniform2f(portLoc.uPortSize, portW, portH);
        gl.uniform1f(portLoc.uCenterY, PORTRAIT_SCREEN_CENTER_Y);
        gl.uniform2f(portLoc.uCamCenter, state.camCenterU, state.camCenterV);
        gl.uniform1f(portLoc.uZoom, state.zoom);
        gl.uniform2f(portLoc.uCursorUV, state.cursorU, state.cursorV);
        gl.uniform1f(portLoc.uHover, state.hoverStrength);
        gl.uniform1f(portLoc.uPullPulse, pullPulse);
        gl.uniform1f(portLoc.uT, state.animTime);

        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      }
    };

    rafId = window.requestAnimationFrame(frameLoop);

    return () => {
      isDisposed = true;
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
      document.removeEventListener('mouseleave', onPointerLeave);
      canvas.removeEventListener('wheel', onWheel);

      if (textTex) gl.deleteTexture(textTex);
      if (photoTex) gl.deleteTexture(photoTex);
      gl.deleteBuffer(quadBuf);
      gl.deleteBuffer(starBuf);
      gl.deleteShader(bgP.vs);
      gl.deleteShader(bgP.fs);
      gl.deleteProgram(bgP.prog);
      gl.deleteShader(starP.vs);
      gl.deleteShader(starP.fs);
      gl.deleteProgram(starP.prog);
      gl.deleteShader(portP.vs);
      gl.deleteShader(portP.fs);
      gl.deleteProgram(portP.prog);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      className="fixed inset-0 z-10 block h-full w-full cursor-crosshair bg-[#05030B]"
      style={{ touchAction: 'none' }}
      aria-label="Interactive golden 143-language typography portrait"
    />
  );
}
