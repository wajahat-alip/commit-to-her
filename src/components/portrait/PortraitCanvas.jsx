import React, { useEffect, useRef } from 'react';
import { LOVE_LANGUAGES } from '../../data/loveLanguages';

const DEFAULT_PORTRAIT_ASPECT = 0.75; // Full 3:4 portrait preserving hand on shoulder & upper torso
const NUM_ROWS = 140;
const HERO_FOCAL_U = 0.5;
const HERO_FOCAL_V = 0.38;
const PORTRAIT_SCREEN_CENTER_Y = 0.475;
const PHOTO_SIZE = 1024;
const PHASE1_END = 1.3;
const PHASE2_END = 5.4;
const REVEAL_READY_SEC = 5.0;
const MACRO_ZOOM = 11.5;
const CAMERA_FOCAL = 1.18;

const PORTRAIT_CANDIDATES = [
  '/media/her-portrait.jpg',
  '/media/her-portrait.jpeg',
  '/media/her-portrait.png',
  '/media/her-portrait.webp',
];

const HERO_SURROUND_CODES = [
  'ur', // میں تم سے محبت کرتا ہوں
  'ja', // 愛してる
  'fr', // Je t'aime
  'ar', // أحبك
  'es', // Te amo
  'ko', // 사랑해
  'pl', // Kocham cię
  'tr', // Seni seviyorum
  'it', // Ti amo
  'de', // Ich liebe dich
  'zh', // 我爱你
  'hi', // Main tumse pyaar karta hoon
  'ru', // Я тебя люблю
  'cs', // Miluji tě
  'el', // Σ’ αγαπώ
  'pt', // Eu te amo
  'tl', // Mahal kita
  'fa', // دوستت دارم
  'pnb', // میں تینوں پیار کردا ہاں
  'sv', // Jag älskar dig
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
 * Safe procedural fallback when private her-portrait.* is absent (e.g., public repo clone).
 * Stores warm rose-gold RGB in RGB channels and sculpted heart/starlight luminance in A channel.
 */
function buildFallbackPhotoCanvas() {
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
      const hx = (u - 0.5) * 2.25;
      const a = hx * hx + hy * hy - 0.72;
      const implicit = a * a * a - hx * hx * hy * hy * hy;

      const inside = 1 - smoothstep(-0.18, 0.22, implicit);
      const rim = Math.exp(-Math.abs(implicit) * 7.5) * 0.55;
      const coreGlow = Math.exp(-(hx * hx * 1.5 + (hy - 0.08) * (hy - 0.08) * 1.8)) * 0.85;
      const edgeFade =
        smoothstep(0.0, 0.09, u) *
        smoothstep(0.0, 0.09, 1 - u) *
        smoothstep(0.0, 0.09, v) *
        smoothstep(0.0, 0.1, 1 - v);

      const lum = clamp(
        (0.06 + inside * (0.34 + 0.62 * coreGlow) + rim * 0.72) * edgeFade,
        0,
        1
      );
      const i = (y * PHOTO_SIZE + x) * 4;
      data[i] = Math.round(clamp(0.95 * (0.45 + 0.55 * coreGlow), 0, 1) * 255);
      data[i + 1] = Math.round(clamp(0.56 + 0.34 * coreGlow, 0, 1) * 255);
      data[i + 2] = Math.round(clamp(0.64 + 0.22 * coreGlow, 0, 1) * 255);
      data[i + 3] = Math.round(lum * 255);
    }
  }
  ctx.putImageData(imgData, 0, 0);
  return { canvas, aspect: DEFAULT_PORTRAIT_ASPECT };
}

/**
 * Full-composition portrait preprocessor for uPhotoTex (1024x1024 RGBA8 POT):
 * - Preserves her ENTIRE portrait including her hand resting on her shoulder and upper torso
 * - RGB channels store rich true photo colors for the hover/press spotlight reveal
 * - Alpha channel stores luminous, high-clarity portrait luminance with ONLY a gentle 8-10% outer edge feather
 *   and a subtle ambient golden tapestry floor so the full composition glows richly in 1280x720.
 */
function preprocessFullPortrait(img) {
  if (!img) {
    return buildFallbackPhotoCanvas();
  }

  const sw = img.naturalWidth;
  const sh = img.naturalHeight;
  const aspect = clamp(sw / Math.max(1, sh), 0.65, 0.9);

  const canvas = document.createElement('canvas');
  canvas.width = PHOTO_SIZE;
  canvas.height = PHOTO_SIZE;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });

  // Full-frame fit preserving 100% width (keeping her hand on left edge) and 97% height
  const sy = sh * 0.015;
  const sHeight = sh * 0.97;
  ctx.drawImage(img, 0, sy, sw, sHeight, 0, 0, PHOTO_SIZE, PHOTO_SIZE);

  const imgData = ctx.getImageData(0, 0, PHOTO_SIZE, PHOTO_SIZE);
  const data = imgData.data;
  const total = PHOTO_SIZE * PHOTO_SIZE;

  const rawL = new Float32Array(total);
  const rgbR = new Float32Array(total);
  const rgbG = new Float32Array(total);
  const rgbB = new Float32Array(total);
  const hist = new Uint32Array(256);
  let sampleCount = 0;

  for (let y = 0; y < PHOTO_SIZE; y += 1) {
    const v = y / (PHOTO_SIZE - 1);
    const inHistY = v > 0.1 && v < 0.88;
    for (let x = 0; x < PHOTO_SIZE; x += 1) {
      const u = x / (PHOTO_SIZE - 1);
      const idx = y * PHOTO_SIZE + x;
      const p = idx * 4;
      let r = data[p] / 255;
      let g = data[p + 1] / 255;
      let b = data[p + 2] / 255;

      // Gently tame ONLY extreme saturated cyan in the bottom-right background corner (never skin/hand/navy)
      const inFarRightCorner = smoothstep(0.81, 0.91, u) * smoothstep(0.56, 0.68, v);
      const cyanExcess = Math.max(0, b - r - 0.22);
      if (inFarRightCorner > 0.01 && cyanExcess > 0.01) {
        const damp = inFarRightCorner * clamp(cyanExcess * 1.4, 0, 0.78);
        const warmNeutral = 0.24 * r + 0.22 * g + 0.12 * b;
        r = r + (warmNeutral - r) * damp;
        g = g + (warmNeutral * 0.92 - g) * damp;
        b = b + (warmNeutral * 0.85 - b) * damp;
      }

      rgbR[idx] = r;
      rgbG[idx] = g;
      rgbB[idx] = b;

      const l = 0.34 * r + 0.53 * g + 0.13 * b;
      rawL[idx] = l;

      if (inHistY && u > 0.06 && u < 0.88) {
        hist[Math.min(255, (l * 255) | 0)] += 1;
        sampleCount += 1;
      }
    }
  }

  // Adaptive percentile levels over the full subject region (face, hair, hand, shoulders)
  let pLow = 0.05;
  let pHigh = 0.92;
  if (sampleCount > 0) {
    const lowTarget = sampleCount * 0.04;
    const highTarget = sampleCount * 0.96;
    let acc = 0;
    for (let i = 0; i < 256; i += 1) {
      acc += hist[i];
      if (acc >= lowTarget) {
        pLow = i / 255;
        break;
      }
    }
    acc = 0;
    for (let i = 0; i < 256; i += 1) {
      acc += hist[i];
      if (acc >= highTarget) {
        pHigh = i / 255;
        break;
      }
    }
  }
  const lowCut = pLow * 0.8;
  const invSpan = 1 / Math.max(0.28, pHigh - lowCut);

  const normL = new Float32Array(total);
  for (let i = 0; i < total; i += 1) {
    normL[i] = clamp((rawL[i] - lowCut) * invSpan, 0, 1);
  }

  // Fast O(N) separable sliding-window box blur (radius = 6px) for local feature unsharp mask
  const radius = 6;
  const winSize = radius * 2 + 1;
  const tempBlur = new Float32Array(total);
  const blurL = new Float32Array(total);

  for (let y = 0; y < PHOTO_SIZE; y += 1) {
    const rowOff = y * PHOTO_SIZE;
    let sum = normL[rowOff] * (radius + 1);
    for (let k = 1; k <= radius; k += 1) sum += normL[rowOff + k];
    for (let x = 0; x < PHOTO_SIZE; x += 1) {
      tempBlur[rowOff + x] = sum / winSize;
      sum += normL[rowOff + Math.min(PHOTO_SIZE - 1, x + radius + 1)] - normL[rowOff + Math.max(0, x - radius)];
    }
  }

  for (let x = 0; x < PHOTO_SIZE; x += 1) {
    let sum = tempBlur[x] * (radius + 1);
    for (let k = 1; k <= radius; k += 1) sum += tempBlur[k * PHOTO_SIZE + x];
    for (let y = 0; y < PHOTO_SIZE; y += 1) {
      blurL[y * PHOTO_SIZE + x] = sum / winSize;
      sum += tempBlur[Math.min(PHOTO_SIZE - 1, y + radius + 1) * PHOTO_SIZE + x] - tempBlur[Math.max(0, y - radius) * PHOTO_SIZE + x];
    }
  }

  for (let y = 0; y < PHOTO_SIZE; y += 1) {
    const v = y / (PHOTO_SIZE - 1);
    const edgeV = smoothstep(0.0, 0.085, v) * smoothstep(0.0, 0.1, 1 - v);
    for (let x = 0; x < PHOTO_SIZE; x += 1) {
      const u = x / (PHOTO_SIZE - 1);
      const idx = y * PHOTO_SIZE + x;

      const detail = normL[idx] - blurL[idx];
      const sharp = clamp(normL[idx] + detail * 1.4, 0, 1);

      // Bright luminous S-curve & crisp facial midtone contrast so face, glasses, smile & hand pop clearly
      const gammaLifted = Math.pow(sharp, 0.84);
      const sCurve = gammaLifted * gammaLifted * (3 - 2 * gammaLifted);
      const brightL = 0.08 + 0.92 * (gammaLifted * 0.52 + sCurve * 0.48);

      // Soft studio key-light: 1.0 across face, flowing wavy hair, hand-on-shoulder (u=0.02..0.24, v=0.45..0.68), and shoulders;
      // calmly dims ONLY the bright empty wall/shelf spots behind her outer hair silhouette
      const dUpperLeftWall = Math.hypot((u - 0.08) / 0.27, (v - 0.23) / 0.27);
      const dUpperRightWall = Math.hypot((u - 0.93) / 0.24, (v - 0.18) / 0.30);
      const dRightShelfBg = Math.hypot((u - 0.95) / 0.17, (v - 0.53) / 0.24);
      const cornerCalm =
        (1 - 0.82 * (1 - smoothstep(0.18, 1.08, dUpperLeftWall))) *
        (1 - 0.78 * (1 - smoothstep(0.18, 1.08, dUpperRightWall))) *
        (1 - 0.72 * (1 - smoothstep(0.18, 1.02, dRightShelfBg)));

      // Smooth rounded superellipse outer border feather (melts all 4 sides cleanly while 100% preserving her hand!)
      const nx = (u - 0.5) * 2.0;
      const ny = (v - 0.51) * 2.0;
      const superR = Math.pow(Math.pow(Math.abs(nx), 3.6) + Math.pow(Math.abs(ny), 3.6), 1 / 3.6);
      const softFrame = 1 - smoothstep(0.84, 1.02, superR);
      const edgeU = smoothstep(0.0, 0.065, u) * smoothstep(0.0, 0.10, 1 - u);
      const edgeFade = edgeU * edgeV * softFrame;

      // Subtle ambient woven golden tapestry floor (~0.055) inside frame
      const finalLum = clamp((brightL * cornerCalm * 0.945 + 0.055) * edgeFade, 0, 1);

      const p = idx * 4;
      // Authentic balanced true photo RGB for vivid (never white-clipped) spotlight reveal
      const rgbLight = 0.35 + 0.65 * cornerCalm;
      data[p] = Math.round(clamp(rgbR[idx] * rgbLight, 0, 1) * edgeFade * 255);
      data[p + 1] = Math.round(clamp(rgbG[idx] * rgbLight, 0, 1) * edgeFade * 255);
      data[p + 2] = Math.round(clamp(rgbB[idx] * rgbLight, 0, 1) * edgeFade * 255);
      data[p + 3] = Math.round(finalLum * 255);
    }
  }

  ctx.putImageData(imgData, 0, 0);
  return { canvas, aspect };
}

/**
 * Builds a high-resolution shelf-packed Phrase Sprite Atlas (4096x2048 or 2048x2048 POT)
 * containing all 143 "I love you" phrases rendered at crisp high-DPI size for razor-sharp 14x macro zoom.
 */
function buildPhraseSpriteAtlas(maxTexSize) {
  const atlasW = maxTexSize >= 4096 ? 4096 : 2048;
  const atlasH = 2048;
  const scale = atlasW >= 4096 ? 1.0 : 0.65;

  const canvas = document.createElement('canvas');
  canvas.width = atlasW;
  canvas.height = atlasH;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, atlasW, atlasH);

  const fontSize = Math.round(62 * scale);
  const boxH = Math.round(54 * scale); // Tight ink-hugging height eliminates big black gaps between portrait rows
  const padX = Math.round(16 * scale);
  const padY = Math.round(22 * scale); // Generous transparent gutter outside boxH prevents mipmap bleeding
  const shelfH = boxH + padY;

  ctx.fillStyle = '#FFFFFF';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';

  const sprites = [];
  let cursorX = padX;
  let cursorY = padY;

  const fontForEntry = (entry, idx) => {
    if (entry.script === 'urdu' || entry.script === 'arabic') {
      return `600 ${Math.round(fontSize * 0.66)}px "Noto Nastaliq Urdu", "Segoe UI", Tahoma, serif`;
    }
    if (entry.script === 'jp' || entry.code === 'ko') {
      return `500 ${Math.round(fontSize * 0.72)}px "Noto Serif JP", "Plus Jakarta Sans", sans-serif`;
    }
    const italic = entry.code === 'en' || idx % 3 === 0;
    return `${italic ? 'italic ' : ''}600 ${fontSize}px "Cormorant Garamond", Georgia, serif`;
  };

  for (let i = 0; i < LOVE_LANGUAGES.length; i += 1) {
    const entry = LOVE_LANGUAGES[i];
    ctx.font = fontForEntry(entry, i);
    const measuredW = Math.ceil(ctx.measureText(entry.phrase).width);
    const boxW = Math.min(atlasW - padX * 2, measuredW + Math.round(8 * scale));

    if (cursorX + boxW + padX > atlasW) {
      cursorX = padX;
      cursorY += shelfH;
    }
    if (cursorY + boxH > atlasH) {
      break;
    }

    const drawX = cursorX + Math.round(4 * scale);
    const drawY = cursorY + boxH * 0.54;
    ctx.fillText(entry.phrase, drawX, drawY);

    sprites.push({
      code: entry.code,
      language: entry.language,
      phrase: entry.phrase,
      u0: cursorX / atlasW,
      v0: cursorY / atlasH,
      uW: boxW / atlasW,
      vH: boxH / atlasH,
      aspect: boxW / Math.max(1, boxH),
    });

    cursorX += boxW + padX;
  }

  return { canvas, sprites };
}

/**
 * Generates ~4,200 independent 3D word quad instances tightly tiled across 120 rows,
 * placing the iconic English "I love you" centerpiece right at (HERO_FOCAL_U, HERO_FOCAL_V)
 * with curated multilingual phrases surrounding it, plus an O(1) spatial lookup grid.
 */
function buildKineticWordInstances(sprites, portraitAspect) {
  const byCode = new Map(sprites.map((sp) => [sp.code, sp]));
  const heroEnglish = byCode.get('en') || sprites[0];
  const heroSurround = HERO_SURROUND_CODES.map((c) => byCode.get(c)).filter(Boolean);

  // Separate crisp short/medium phrases so rows hold ~34-40 nimble 3D kinetic word quads
  // while still cycling through ALL 143 languages across the entire portrait!
  const compactSprites = sprites.filter((sp) => sp.aspect <= 4.3);
  const allCount = sprites.length;
  const compactCount = Math.max(1, compactSprites.length);

  let rngSeed = 4092026;
  const rand = () => {
    rngSeed = (rngSeed * 1664525 + 1013904223) >>> 0;
    return rngSeed / 4294967296;
  };

  const rowPitchV = 0.985 / NUM_ROWS;
  const baseWordH = rowPitchV * 0.96;
  const gapU = 0.0026;
  const heroRow = Math.round(HERO_FOCAL_V * NUM_ROWS);

  const instances = [];
  const rowGrid = Array.from({ length: NUM_ROWS }, () => []);
  let allSeq = 0;

  const pickSprite = (r, col, isNearHero) => {
    if (isNearHero) {
      return heroSurround[(Math.abs(r - heroRow) * 5 + col * 3) % heroSurround.length];
    }
    // Guarantee every single one of the 143 languages appears frequently while keeping average tile nimble
    if ((r + col) % 3 === 0) {
      const sp = sprites[(allSeq * 17 + r * 23 + col * 7) % allCount];
      allSeq += 1;
      return sp;
    }
    return compactSprites[(r * 31 + col * 13 + allSeq * 5) % compactCount];
  };

  const computeDimensions = (sp, isHeroCenter = false) => {
    const hScale = isHeroCenter ? 1.16 : 1.0;
    let hUV = baseWordH * hScale;
    let wUV = (hUV * sp.aspect) / portraitAspect;
    // Scale extra-long multi-word phrases proportionally (preserving exact 1:1 glyph aspect!)
    const maxW = isHeroCenter ? 0.06 : 0.045;
    if (wUV > maxW) {
      const shrink = maxW / wUV;
      wUV = maxW;
      hUV *= shrink;
    }
    return { wUV, hUV };
  };

  const pushWord = (r, uStart, vCenter, sp, isHeroCenter = false) => {
    const { wUV, hUV } = computeDimensions(sp, isHeroCenter);
    const centerU = uStart + wUV * 0.5;
    const phase = isHeroCenter ? 0.0 : rand() * Math.PI * 2;
    const rowNorm = r / Math.max(1, NUM_ROWS - 1);
    // Row-coherent subtle 3D parallax depth so macro opening words float in layers WITHOUT colliding
    const macroDepth = isHeroCenter ? 0.0 : Math.sin(r * 1.15) * 0.6 + (rand() - 0.5) * 0.25;

    instances.push(
      centerU,
      vCenter,
      wUV,
      hUV,
      sp.u0,
      sp.v0,
      sp.uW,
      sp.vH,
      phase,
      rowNorm,
      macroDepth
    );
    rowGrid[r].push({
      u0: uStart,
      u1: uStart + wUV,
      language: sp.language,
      phrase: sp.phrase,
    });
    return wUV;
  };

  for (let r = 0; r < NUM_ROWS; r += 1) {
    const vCenter = 0.008 + (r + 0.5) * rowPitchV;

    if (r === heroRow) {
      const { wUV: heroW } = computeDimensions(heroEnglish, true);
      const heroStart = HERO_FOCAL_U - heroW * 0.5;
      pushWord(r, heroStart, vCenter, heroEnglish, true);

      // Fill rightward from hero centerpiece
      let rx = heroStart + heroW + gapU;
      let rc = 0;
      while (rx < 0.992) {
        const sp = rc < heroSurround.length ? heroSurround[rc] : pickSprite(r, rc + 2, false);
        const w = pushWord(r, rx, vCenter, sp, false);
        rx += w + gapU;
        rc += 1;
      }

      // Fill leftward from hero centerpiece
      let lx = heroStart - gapU;
      let lc = 0;
      while (lx > 0.006) {
        const sp =
          lc < heroSurround.length
            ? heroSurround[heroSurround.length - 1 - lc]
            : pickSprite(r + 7, lc + 4, false);
        const { wUV: w } = computeDimensions(sp, false);
        const start = lx - w;
        if (start < -0.015) break;
        pushWord(r, start, vCenter, sp, false);
        lx = start - gapU;
        lc += 1;
      }
      rowGrid[r].sort((a, b) => a.u0 - b.u0);
      continue;
    }

    const isNearHero = Math.abs(r - heroRow) <= 4;
    let x = 0.004 - ((r * 0.0137) % 0.022);
    let col = 0;
    while (x < 0.994) {
      const sp = pickSprite(r, col, isNearHero && x > 0.25 && x < 0.75);
      const w = pushWord(r, x, vCenter, sp, false);
      x += w + gapU;
      col += 1;
    }
  }

  return {
    data: new Float32Array(instances),
    count: instances.length / 11,
    rowGrid,
  };
}

function lookupWordAtUV(rowGrid, u, v) {
  if (!rowGrid || u < 0 || u > 1 || v < 0 || v > 1) return null;
  const r = clamp(Math.floor(((v - 0.008) / 0.985) * NUM_ROWS), 0, NUM_ROWS - 1);
  const spans = rowGrid[r];
  if (!spans || spans.length === 0) return null;
  for (let i = 0; i < spans.length; i += 1) {
    const s = spans[i];
    if (u >= s.u0 && u <= s.u1) {
      return { language: s.language, phrase: s.phrase };
    }
  }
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
  vec2 d = vNdc - vec2(0.0, 0.01);
  d.x *= max(uAsp * 0.62, 0.75);
  float dist = length(d);
  float breath = 0.94 + 0.06 * sin(uT * 0.45);
  float glow = exp(-dist * dist * 1.45) * breath;

  vec3 outerCol = vec3(0.0196, 0.0118, 0.0431); // #05030B deep cosmos
  vec3 centerCol = vec3(0.1150, 0.0550, 0.0880); // warm antique velvet breath
  gl_FragColor = vec4(mix(outerCol, centerCol, clamp(glow, 0.0, 1.0)), 1.0);
}
`;

const STAR_VS = `
attribute vec3 aPos;
attribute vec3 aMeta; // x = sizePx, y = phase, z = kind (0 = star, 1 = gold dust)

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
    pos.x += sin(uT * 0.07 + ph) * 0.005;
    pos.y += cos(uT * 0.06 + ph * 1.3) * 0.005;
  }
  gl_Position = vec4(pos, 0.0, 1.0);

  if (vKind > 0.5) {
    float pulse = 0.65 + 0.35 * sin(uT * 0.9 + ph * 2.0);
    gl_PointSize = aMeta.x * uDpr * pulse;
    vAlpha = 0.22 + 0.30 * pulse;
    vCol = vec3(0.957, 0.816, 0.620);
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

// Subtle continuous photographic light whisper behind the 4,200+ kinetic 3D words
const UNDERLAY_VS = `
attribute vec2 aQuad;
varying vec2 vScreenUv;
void main() {
  vScreenUv = vec2(aQuad.x * 0.5 + 0.5, 0.5 - aQuad.y * 0.5);
  gl_Position = vec4(aQuad, 0.0, 1.0);
}
`;

const UNDERLAY_FS = `
precision highp float;
uniform sampler2D uPhotoTex;
uniform vec2 uResCss;
uniform vec2 uPortSize;
uniform float uCenterY;
uniform vec2 uCamCenter;
uniform float uZoom;
uniform float uPortAspect;
uniform vec2 uCursorUV;
uniform float uHover;
uniform float uPressEnergy;
uniform float uMacroAmt;

varying vec2 vScreenUv;

void main() {
  float vis = 1.0 - smoothstep(0.15, 0.72, uMacroAmt);
  if (vis < 0.01) discard;

  vec2 px = vScreenUv * uResCss;
  vec2 rel = (px - vec2(uResCss.x * 0.5, uResCss.y * uCenterY)) / uPortSize;
  vec2 uv = uCamCenter + rel / uZoom;
  if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) discard;

  vec4 photo = texture2D(uPhotoTex, uv);
  float lum = photo.a;
  if (lum < 0.015) discard;

  vec2 deltaW = vec2((uv.x - uCursorUV.x) * uPortAspect, -(uv.y - uCursorUV.y));
  float rField = mix(0.16, 0.22, uPressEnergy) / mix(1.0, sqrt(max(1.0, uZoom)), 0.55);
  float spot = uHover * exp(-dot(deltaW, deltaW) / (rField * rField));

  vec3 warmGold = mix(vec3(0.30, 0.17, 0.08), vec3(0.96, 0.82, 0.56), pow(lum, 0.85));
  float rgbLuma = dot(photo.rgb, vec3(0.299, 0.587, 0.114));
  vec3 satTrue = clamp(mix(vec3(rgbLuma), photo.rgb, 1.32), 0.0, 1.0);
  vec3 trueCol = clamp(pow(max(satTrue, vec3(0.02)), vec3(0.86)) * 1.12, 0.0, 1.0);
  vec3 col = mix(warmGold, trueCol, smoothstep(0.08, 0.72, spot));
  float alpha = (0.20 * pow(lum, 1.08) + 0.18 * spot * lum) * vis;
  gl_FragColor = vec4(col, alpha);
}
`;

// GPU-Instanced 3D Kinetic Word Shaders (~4,200 independent floating 3D word quads!)
const WORD_VS = `
attribute vec2 aCorner;     // per-vertex [-0.5 .. +0.5]
attribute vec4 aHomeRect;   // per-instance: (homeU, homeV, wUV, hUV)
attribute vec4 aSpriteRect; // per-instance: (sU0, sV0, sUW, sVH)
attribute vec3 aKinetic;    // per-instance: (phase, rowNorm, macroDepth)

uniform vec2 uResCss;
uniform vec2 uPortSize;
uniform float uCenterY;
uniform float uPortAspect;
uniform vec2 uCamCenter;
uniform float uZoom;
uniform float uFocal;
uniform vec2 uCursorUV;
uniform float uHover;
uniform float uPressEnergy;
uniform float uMacroAmt;
uniform float uPullPulse;
uniform float uT;
uniform float uPassBucket; // 0.0 = resting tapestry, 1.0 = outer rising ring, 2.0 = foreground popped hero words

varying vec2 vSpriteUV;
varying vec2 vSampleUV;
varying float vField;
varying float vMacroGlow;
varying float vDepthDim;

void main() {
  float homeU = aHomeRect.x;
  float homeV = aHomeRect.y;
  float wUV = aHomeRect.z;
  float hUV = aHomeRect.w;
  float phase = aKinetic.x;
  float rowNorm = aKinetic.y;
  float macroDepth = aKinetic.z;

  // Aspect-true distance from pointer in portrait world units
  vec2 deltaW = vec2((homeU - uCursorUV.x) * uPortAspect, -(homeV - uCursorUV.y));
  float dist = length(deltaW);
  float rField = mix(0.155, 0.215, uPressEnergy) / mix(1.0, sqrt(max(1.0, uZoom)), 0.55);
  float field = uHover * exp(-(dist * dist) / (rField * rField));

  // 3-Tier Z-Bucket draw order: foreground popped words always render cleanly ON TOP without depth cutouts
  bool inBucket =
    (uPassBucket < 0.5 && field < 0.08) ||
    (uPassBucket >= 0.5 && uPassBucket < 1.5 && field >= 0.08 && field < 0.46) ||
    (uPassBucket >= 1.5 && field >= 0.46);

  if (!inBucket) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    vSpriteUV = vec2(0.0);
    vSampleUV = vec2(0.0);
    vField = 0.0;
    vMacroGlow = 0.0;
    vDepthDim = 1.0;
    return;
  }

  // 1. Living organic idle breath (always softly alive, never frozen)
  float idleX = sin(uT * 1.15 + phase + rowNorm * 8.5) * 0.0014;
  float idleY = cos(uT * 0.95 + phase * 1.3 + homeU * 7.5) * 0.0011;
  float idleZ = sin(uT * 1.05 + phase + rowNorm * 6.0) * 0.004;

  // 2. Dramatic Macro Opening 3D parallax depth layers (cleanly layered without horizontal collisions)
  float isHero = 1.0 - smoothstep(0.0, 0.015, abs(macroDepth));
  float zMacro = macroDepth * 0.068 * uMacroAmt;
  vec2 macroDrift = vec2(sin(uT * 0.75 + phase), cos(uT * 0.62 + phase * 1.4)) * 0.0020 * uMacroAmt * (1.0 - isHero * 0.92);

  // 3. Interactive 3D Magnetic Pop-Out ("Ubhar Ke Aana") + Active Click-and-Hold Kinetic Float & Ripple
  vec2 radDir = dist > 0.0005 ? (deltaW / dist) : vec2(0.0, 1.0);
  float ripple = sin(dist * 42.0 - uT * 6.4 + phase * 0.45) * uPressEnergy * field;
  float zLift = field * (0.20 + 0.18 * uPressEnergy) + ripple * 0.080;

  // Airy magnetic dome parting (NO outer ring pile-up!) + unmistakable active swimming float & wave motion
  vec2 spreadW = radDir * (field * (1.0 - field * 0.45) * (0.007 + 0.011 * uPressEnergy));
  float swimAmp = field * (0.0055 + 0.016 * uPressEnergy);
  vec2 swimW = vec2(
    sin(uT * 3.8 + phase * 1.7 + rowNorm * 7.5),
    cos(uT * 3.2 + phase * 2.1 + homeU * 9.5)
  ) * swimAmp;
  vec2 wavePushW = radDir * (ripple * 0.011);

  // Mid-pullout subtle golden breath wave
  float radialFromCenter = length(vec2((homeU - 0.5) * uPortAspect, homeV - 0.44));
  float zPullWave = uPullPulse * exp(-pow((radialFromCenter - 0.34) * 5.0, 2.0)) * 0.07;

  // Word center in zoomed camera space relative to uCamCenter (+Y up)
  vec2 relWorld = vec2((homeU - uCamCenter.x) * uPortAspect, uCamCenter.y - homeV);
  vec2 dispWorld = vec2(idleX, idleY) + macroDrift + spreadW + swimW + wavePushW;
  vec2 centerW = (relWorld + dispWorld) * uZoom;

  // Clean legible scale boost on lifted 3D words + organic 3D tilt/roll
  float scaleBoost = 1.0 + field * (0.16 + 0.14 * uPressEnergy + 0.07 * sin(uT * 3.8 + phase));
  vec2 localW = vec2(aCorner.x * wUV * uPortAspect, -aCorner.y * hUV) * uZoom * scaleBoost;

  float tilt = field * sin(uT * 3.2 + phase * 1.3) * (0.060 + 0.125 * uPressEnergy);
  float ct = cos(tilt);
  float st = sin(tilt);
  localW = vec2(localW.x * ct - localW.y * st, localW.x * st + localW.y * ct);

  // Subtle 3D perspective foreshortening across word corners as it lifts/tilts
  float cornerTiltZ = (aCorner.x * sin(uT * 2.6 + phase) * 0.012 + aCorner.y * 0.008) * field * (1.0 + uPressEnergy);
  float totalZ = idleZ + zMacro + zLift + zPullWave + cornerTiltZ;
  float persp = uFocal / max(0.36, uFocal - totalZ);

  vec2 finalW = (centerW + localW) * persp;
  vec2 projRel = vec2(finalW.x / uPortAspect, finalW.y);

  float ndcX = projRel.x * (2.0 * uPortSize.x / uResCss.x);
  float ndcY = (1.0 - 2.0 * uCenterY) + projRel.y * (2.0 * uPortSize.y / uResCss.y);
  gl_Position = vec4(ndcX, ndcY, 0.0, 1.0);

  // Sprite UV (top-left origin matching Canvas 2D)
  vec2 quad01 = aCorner + 0.5;
  vSpriteUV = vec2(
    aSpriteRect.x + quad01.x * aSpriteRect.z,
    aSpriteRect.y + quad01.y * aSpriteRect.w
  );

  // Per-pixel photo UV anchored to 95% of each moving word's exact letter position for razor-sharp eyes, glasses & hand!
  vSampleUV = vec2(
    homeU + aCorner.x * wUV * 0.95,
    homeV + aCorner.y * hUV * 0.95
  );

  vField = field;
  float dFocal = length(vec2((homeU - uCamCenter.x) * uPortAspect, homeV - uCamCenter.y));
  vMacroGlow = uMacroAmt * exp(-dFocal * dFocal * 32.0);
  vDepthDim = mix(1.0, clamp(0.76 + 0.24 * (macroDepth + 1.0) * 0.5, 0.55, 1.15), uMacroAmt);
}
`;

const WORD_FS = `
precision highp float;

uniform sampler2D uSpriteTex;
uniform sampler2D uPhotoTex;
uniform float uPressEnergy;
uniform float uT;

varying vec2 vSpriteUV;
varying vec2 vSampleUV;
varying float vField;
varying float vMacroGlow;
varying float vDepthDim;

vec3 goldRamp(float v) {
  vec3 c0 = vec3(0.240, 0.133, 0.063); // #3D2210 warm bronze shadow
  vec3 c1 = vec3(0.561, 0.353, 0.169); // #8F5A2B antique amber
  vec3 c2 = vec3(0.839, 0.635, 0.369); // #D6A25E champagne gold
  vec3 c3 = vec3(0.961, 0.843, 0.620); // #F5D79E radiant gold
  vec3 c4 = vec3(1.000, 0.973, 0.902); // #FFF8E6 luminous ivory

  if (v < 0.25) return mix(c0, c1, smoothstep(0.02, 0.25, v));
  if (v < 0.54) return mix(c1, c2, smoothstep(0.25, 0.54, v));
  if (v < 0.80) return mix(c2, c3, smoothstep(0.54, 0.80, v));
  return mix(c3, c4, smoothstep(0.80, 1.00, v));
}

void main() {
  float glyph = texture2D(uSpriteTex, vSpriteUV, -0.35).r;
  float halo = texture2D(uSpriteTex, vSpriteUV, 1.45).r;
  if (glyph < 0.02 && halo < 0.04) discard;

  vec2 uv = clamp(vSampleUV, 0.0, 1.0);
  vec4 photo = texture2D(uPhotoTex, uv);
  vec3 trueRGB = photo.rgb;
  float photoLum = photo.a;

  // Macro opening luminous floor + interactive spotlight brightness lift (calibrated to avoid white blowout!)
  float macroFloor = vMacroGlow * 0.74;
  float baseLum = max(photoLum, macroFloor);
  float lum = clamp(max(baseLum, 0.22 * vField) + 0.16 * vField, 0.0, 1.0) * vDepthDim;

  // Rich luminous antique champagne-gold tapestry outside spotlight
  vec3 goldCol = goldRamp(clamp(lum * 1.10, 0.0, 1.0));

  // Vivid SATURATED true photo color + restrained rose-gold/champagne shine (ZERO white clipping!)
  float rgbLuma = dot(trueRGB, vec3(0.299, 0.587, 0.114));
  vec3 satTrue = clamp(mix(vec3(rgbLuma), trueRGB, 1.45), 0.0, 1.0);
  vec3 vividPhoto = clamp(pow(max(satTrue, vec3(0.035)), vec3(0.84)) * 1.12, 0.0, 1.0);
  vec3 roseGoldShine = mix(vec3(1.000, 0.812, 0.862), vec3(1.000, 0.945, 0.805), clamp(photoLum * 1.1, 0.0, 1.0));
  vec3 spotCol = clamp(vividPhoto * 0.92 + roseGoldShine * (0.14 + 0.07 * uPressEnergy), 0.0, 1.0);

  vec3 col = mix(goldCol, spotCol, smoothstep(0.06, 0.60, vField));

  // Subtle living shimmer across bright & lifted words
  float spark = 0.97 + 0.03 * sin(uT * 1.8 + uv.x * 26.0 + uv.y * 18.0);
  col *= spark;

  // Crisp glyph body + soft champagne/rose-gold aura around highlights & lifted 3D words
  float glyphAlpha = glyph * smoothstep(0.02, 0.84, lum) * (1.08 + 0.18 * vField);
  float auraAlpha = halo * (pow(lum, 1.75) * 0.20 + vField * (0.18 + 0.12 * uPressEnergy));
  float alpha = clamp(glyphAlpha + auraAlpha, 0.0, 1.0);

  if (alpha < 0.01) discard;
  gl_FragColor = vec4(col, alpha);
}
`;

/**
 * Real GPU-Instanced 3D Kinetic Word Portrait Engine (~4,200 independent moving 3D words).
 * Full portrait preservation (hand on shoulder + shoulders + glasses + face),
 * 14x 3D parallax macro opening -> 1.0x reveal, 3D pop-out & true-color shine on hover,
 * active click-and-hold kinetic float/ripple + zoom, and clean scroll-wheel zoom + drag-pan.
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

    // Prefer WebGL2 for native drawArraysInstanced, with automatic WebGL1 ANGLE_instanced_arrays fallback
    const glOpts = {
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    };
    let isWebGL2 = false;
    let gl = canvas.getContext('webgl2', glOpts);
    if (gl) {
      isWebGL2 = true;
    } else {
      gl = canvas.getContext('webgl', glOpts);
    }
    if (!gl) return undefined;

    const instExt = isWebGL2 ? null : gl.getExtension('ANGLE_instanced_arrays');
    if (!isWebGL2 && !instExt) {
      return undefined;
    }

    const setDivisor = (index, divisor) => {
      if (index < 0) return;
      if (isWebGL2) {
        gl.vertexAttribDivisor(index, divisor);
      } else {
        instExt.vertexAttribDivisorANGLE(index, divisor);
      }
    };

    const drawInstanced = (mode, first, count, primcount) => {
      if (isWebGL2) {
        gl.drawArraysInstanced(mode, first, count, primcount);
      } else {
        instExt.drawArraysInstancedANGLE(mode, first, count, primcount);
      }
    };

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
    const underP = createProgram(UNDERLAY_VS, UNDERLAY_FS);
    const wordP = createProgram(WORD_VS, WORD_FS);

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

    const underLoc = {
      aQuad: gl.getAttribLocation(underP.prog, 'aQuad'),
      uPhotoTex: gl.getUniformLocation(underP.prog, 'uPhotoTex'),
      uResCss: gl.getUniformLocation(underP.prog, 'uResCss'),
      uPortSize: gl.getUniformLocation(underP.prog, 'uPortSize'),
      uCenterY: gl.getUniformLocation(underP.prog, 'uCenterY'),
      uCamCenter: gl.getUniformLocation(underP.prog, 'uCamCenter'),
      uZoom: gl.getUniformLocation(underP.prog, 'uZoom'),
      uPortAspect: gl.getUniformLocation(underP.prog, 'uPortAspect'),
      uCursorUV: gl.getUniformLocation(underP.prog, 'uCursorUV'),
      uHover: gl.getUniformLocation(underP.prog, 'uHover'),
      uPressEnergy: gl.getUniformLocation(underP.prog, 'uPressEnergy'),
      uMacroAmt: gl.getUniformLocation(underP.prog, 'uMacroAmt'),
    };

    const wordLoc = {
      aCorner: gl.getAttribLocation(wordP.prog, 'aCorner'),
      aHomeRect: gl.getAttribLocation(wordP.prog, 'aHomeRect'),
      aSpriteRect: gl.getAttribLocation(wordP.prog, 'aSpriteRect'),
      aKinetic: gl.getAttribLocation(wordP.prog, 'aKinetic'),
      uSpriteTex: gl.getUniformLocation(wordP.prog, 'uSpriteTex'),
      uPhotoTex: gl.getUniformLocation(wordP.prog, 'uPhotoTex'),
      uResCss: gl.getUniformLocation(wordP.prog, 'uResCss'),
      uPortSize: gl.getUniformLocation(wordP.prog, 'uPortSize'),
      uCenterY: gl.getUniformLocation(wordP.prog, 'uCenterY'),
      uPortAspect: gl.getUniformLocation(wordP.prog, 'uPortAspect'),
      uCamCenter: gl.getUniformLocation(wordP.prog, 'uCamCenter'),
      uZoom: gl.getUniformLocation(wordP.prog, 'uZoom'),
      uFocal: gl.getUniformLocation(wordP.prog, 'uFocal'),
      uCursorUV: gl.getUniformLocation(wordP.prog, 'uCursorUV'),
      uHover: gl.getUniformLocation(wordP.prog, 'uHover'),
      uPressEnergy: gl.getUniformLocation(wordP.prog, 'uPressEnergy'),
      uMacroAmt: gl.getUniformLocation(wordP.prog, 'uMacroAmt'),
      uPullPulse: gl.getUniformLocation(wordP.prog, 'uPullPulse'),
      uT: gl.getUniformLocation(wordP.prog, 'uT'),
      uPassBucket: gl.getUniformLocation(wordP.prog, 'uPassBucket'),
    };

    const quadBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);

    // 6-vertex unit quad [-0.5..+0.5] for GPU-instanced word sprites
    const wordQuadBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, wordQuadBuf);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([
        -0.5, -0.5,
        0.5, -0.5,
        0.5, 0.5,
        -0.5, -0.5,
        0.5, 0.5,
        -0.5, 0.5,
      ]),
      gl.STATIC_DRAW
    );

    // 140 twinkling stars + 14 champagne dust motes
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

    const allAttribIndices = Array.from(
      new Set(
        [
          bgLoc.aQuad,
          starLoc.aPos,
          starLoc.aMeta,
          underLoc.aQuad,
          wordLoc.aCorner,
          wordLoc.aHomeRect,
          wordLoc.aSpriteRect,
          wordLoc.aKinetic,
        ].filter((i) => i >= 0)
      )
    );

    const disableAllAttribs = () => {
      for (let i = 0; i < allAttribIndices.length; i += 1) {
        const idx = allAttribIndices[i];
        setDivisor(idx, 0);
        gl.disableVertexAttribArray(idx);
      }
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

    let spriteTex = null;
    let photoTex = null;
    let instanceBuf = null;
    let instanceCount = 0;
    let rowGrid = null;
    let portAspect = DEFAULT_PORTRAIT_ASPECT;
    let ready = false;

    let W = window.innerWidth;
    let H = window.innerHeight;
    let DPR = Math.min(window.devicePixelRatio || 1, 2);
    let portW = 450;
    let portH = 600;

    const computePortraitBounds = () => {
      // Generous ~83.5% viewport height presence on desktop 1280x720 with luxury top/bottom breathing room
      const maxH = H * (W < 640 ? 0.72 : 0.835);
      const maxW = W * (W < 640 ? 0.92 : 0.90);
      portH = Math.min(maxH, maxW / portAspect);
      portW = portH * portAspect;
    };

    const resize = () => {
      DPR = Math.min(window.devicePixelRatio || 1, 2);
      W = window.innerWidth;
      H = window.innerHeight;
      canvas.width = Math.max(1, Math.floor(W * DPR));
      canvas.height = Math.max(1, Math.floor(H * DPR));
      gl.viewport(0, 0, canvas.width, canvas.height);
      computePortraitBounds();
    };
    resize();
    window.addEventListener('resize', resize);

    const state = {
      revealTime: lockedTimeRef.current !== null ? lockedTimeRef.current : 0,
      animTime: 0,
      phaseReported: '',
      camCenterU: HERO_FOCAL_U,
      camCenterV: HERO_FOCAL_V,
      zoom: MACRO_ZOOM,
      macroAmt: 1.0,
      userZoomTarget: 1.0,
      userZoomActive: false,
      userCenterU: 0.5,
      userCenterV: 0.5,
      holdingPress: false,
      pressEnergy: 0.0,
      pressFocalU: 0.5,
      pressFocalV: 0.45,
      lastDragX: 0,
      lastDragY: 0,
      activePointerId: null,
      pointerInside: false,
      cursorClientX: W * 0.5,
      cursorClientY: H * 0.5,
      cursorU: 0.5,
      cursorV: 0.44,
      hoverStrength: 0,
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

    const isInsidePortraitFrame = (u, v) => u >= 0.0 && u <= 1.0 && v >= 0.0 && v <= 1.0;

    const isInteractiveUiTarget = (el) =>
      Boolean(
        el &&
          typeof el.closest === 'function' &&
          el.closest('[data-ui-interactive="true"], button, a, input, textarea')
      );

    const emitHoverState = (active, clientX, clientY, word) => {
      const cb = callbacksRef.current.onHoverChange;
      if (!cb) return;
      cb({
        active: Boolean(active && word),
        language: word ? word.language : '',
        phrase: word ? word.phrase : '',
        clientX,
        clientY,
      });
    };

    const onPointerMove = (e) => {
      if (!state.holdingPress && isInteractiveUiTarget(e.target)) {
        if (state.pointerInside) {
          state.pointerInside = false;
          emitHoverState(false, e.clientX, e.clientY, null);
        }
        return;
      }

      state.cursorClientX = e.clientX;
      state.cursorClientY = e.clientY;

      // Support smooth drag-panning while holding pointer down on zoomed portrait
      if (state.holdingPress && e.pointerId === state.activePointerId) {
        const dx = e.clientX - state.lastDragX;
        const dy = e.clientY - state.lastDragY;
        state.lastDragX = e.clientX;
        state.lastDragY = e.clientY;
        if (Math.abs(dx) + Math.abs(dy) > 0.5) {
          const panScaleU = 1 / Math.max(1, portW * Math.max(1.2, state.zoom));
          const panScaleV = 1 / Math.max(1, portH * Math.max(1.2, state.zoom));
          state.pressFocalU = clamp(state.pressFocalU - dx * panScaleU, 0.12, 0.88);
          state.pressFocalV = clamp(state.pressFocalV - dy * panScaleV, 0.12, 0.88);
          if (state.userZoomActive) {
            state.userCenterU = state.pressFocalU;
            state.userCenterV = state.pressFocalV;
          }
        }
      }

      const { u, v } = screenToPortraitUV(e.clientX, e.clientY);
      const inside = isInsidePortraitFrame(u, v);
      state.pointerInside = inside || state.holdingPress;
      if (state.pointerInside) {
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
      if (!isInsidePortraitFrame(u, v)) return;
      if (state.revealTime < REVEAL_READY_SEC - 0.3) return;

      state.holdingPress = true;
      state.activePointerId = e.pointerId;
      state.lastDragX = e.clientX;
      state.lastDragY = e.clientY;
      state.pointerInside = true;
      state.cursorU = clamp(u, 0, 1);
      state.cursorV = clamp(v, 0, 1);
      state.pressFocalU = clamp(u, 0.14, 0.86);
      state.pressFocalV = clamp(v, 0.14, 0.86);
      const word = lookupWordAtUV(rowGrid, state.cursorU, state.cursorV);
      emitHoverState(true, e.clientX, e.clientY, word);
    };

    const onPointerUp = (e) => {
      if (state.activePointerId !== null && e.pointerId !== state.activePointerId) return;
      state.holdingPress = false;
      state.activePointerId = null;
    };

    const onPointerLeave = () => {
      if (!state.holdingPress) {
        state.pointerInside = false;
        emitHoverState(false, state.cursorClientX, state.cursorClientY, null);
      }
    };

    const onWheel = (e) => {
      if (isInteractiveUiTarget(e.target)) return;
      if (state.revealTime < REVEAL_READY_SEC - 0.2) return;
      e.preventDefault();

      const { u, v } = screenToPortraitUV(e.clientX, e.clientY);
      const factor = e.deltaY < 0 ? 1.18 : 1 / 1.18;
      const nextZoom = clamp(state.userZoomTarget * factor, 1.0, 4.5);
      state.userZoomTarget = nextZoom;

      if (nextZoom <= 1.03) {
        state.userZoomTarget = 1.0;
        state.userZoomActive = false;
        state.userCenterU = 0.5;
        state.userCenterV = 0.5;
      } else {
        state.userZoomActive = true;
        const clampedU = clamp(u, 0.05, 0.95);
        const clampedV = clamp(v, 0.05, 0.95);
        const relX = (e.clientX - W * 0.5) / Math.max(1, portW);
        const relY = (e.clientY - H * PORTRAIT_SCREEN_CENTER_Y) / Math.max(1, portH);
        state.userCenterU = clamp(clampedU - relX / nextZoom, 0.1, 0.9);
        state.userCenterV = clamp(clampedV - relY / nextZoom, 0.1, 0.9);
        state.pressFocalU = state.userCenterU;
        state.pressFocalV = state.userCenterV;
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
        state.holdingPress = false;
        state.pressEnergy = 0;
        state.userCenterU = 0.5;
        state.userCenterV = 0.5;
        state.zoom = MACRO_ZOOM;
        state.macroAmt = 1.0;
        state.camCenterU = HERO_FOCAL_U;
        state.camCenterV = HERO_FOCAL_V;
        state.phaseReported = 'opening';
        callbacksRef.current.onPhaseChange?.('opening');
        callbacksRef.current.onZoomChange?.(1.0);
      },
      resetZoom: () => {
        state.userZoomTarget = 1.0;
        state.userZoomActive = false;
        state.holdingPress = false;
        state.userCenterU = 0.5;
        state.userCenterV = 0.5;
      },
    };

    const fontsReadyPromise =
      document.fonts && document.fonts.ready
        ? Promise.race([
            document.fonts.ready,
            new Promise((resolve) => window.setTimeout(resolve, 1200)),
          ])
        : Promise.resolve();

    Promise.all([fontsReadyPromise, loadPrivatePortraitImage()]).then(([, img]) => {
      if (isDisposed) return;

      const photoRes = preprocessFullPortrait(img);
      portAspect = photoRes.aspect;
      computePortraitBounds();
      photoTex = uploadMipTexture(photoRes.canvas, false);

      const maxTex = gl.getParameter(gl.MAX_TEXTURE_SIZE) || 4096;
      const atlas = buildPhraseSpriteAtlas(maxTex);
      spriteTex = uploadMipTexture(atlas.canvas, true);

      const inst = buildKineticWordInstances(atlas.sprites, portAspect);
      rowGrid = inst.rowGrid;
      instanceCount = inst.count;

      instanceBuf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, instanceBuf);
      gl.bufferData(gl.ARRAY_BUFFER, inst.data, gl.STATIC_DRAW);

      ready = true;
      state.revealTime = lockedTimeRef.current !== null ? lockedTimeRef.current : 0;
    });

    let lastNow = performance.now();

    const frameLoop = (now) => {
      rafId = window.requestAnimationFrame(frameLoop);
      const rawDt = (now - lastNow) / 1000;
      const dt = Math.min(0.05, Math.max(0.001, rawDt));
      const dtSmooth = Math.min(0.22, Math.max(0.001, rawDt));
      lastNow = now;
      state.animTime += dt;

      if (ready) {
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

      // 3-phase cinematic camera choreography + smooth click-hold / wheel zoom
      let pullPulse = 0;
      if (rt < PHASE1_END) {
        const driftX = Math.sin(state.animTime * 0.72) * 0.0022;
        const driftY = Math.cos(state.animTime * 0.56) * 0.0018;
        state.zoom = MACRO_ZOOM;
        state.macroAmt = 1.0;
        state.camCenterU = HERO_FOCAL_U + driftX;
        state.camCenterV = HERO_FOCAL_V + driftY;
      } else if (rt < PHASE2_END && !state.userZoomActive && !state.holdingPress) {
        const p = clamp((rt - PHASE1_END) / (PHASE2_END - PHASE1_END), 0, 1);
        const eased = easeInOutQuart(p);
        state.zoom = MACRO_ZOOM * Math.pow(1 / MACRO_ZOOM, eased);
        state.macroAmt = 1.0 - eased;
        state.camCenterU = HERO_FOCAL_U + (0.5 - HERO_FOCAL_U) * eased;
        state.camCenterV = HERO_FOCAL_V + (0.5 - HERO_FOCAL_V) * eased;
        pullPulse = Math.sin(p * Math.PI);
      } else {
        state.macroAmt += (0.0 - state.macroAmt) * (1 - Math.exp(-dtSmooth * 7.0));
        const desiredZoom = state.holdingPress
          ? Math.max(2.6, state.userZoomTarget)
          : state.userZoomActive
            ? state.userZoomTarget
            : 1.0;
        const desiredU = state.holdingPress
          ? state.pressFocalU
          : state.userZoomActive
            ? state.userCenterU
            : 0.5;
        const desiredV = state.holdingPress
          ? state.pressFocalV
          : state.userZoomActive
            ? state.userCenterV
            : 0.5;

        const kCam = 1 - Math.exp(-dtSmooth * 6.5);
        state.zoom += (desiredZoom - state.zoom) * kCam;
        state.camCenterU += (desiredU - state.camCenterU) * kCam;
        state.camCenterV += (desiredV - state.camCenterV) * kCam;

        if (Math.abs(state.zoom - state.lastReportedZoom) > 0.04) {
          state.lastReportedZoom = state.zoom;
          callbacksRef.current.onZoomChange?.(state.zoom);
        }
      }

      // Smooth hover & press-hold kinetic energy ramps
      const targetHover = state.pointerInside || state.holdingPress ? 1.0 : 0.0;
      const targetPress = state.holdingPress ? 1.0 : 0.0;
      state.hoverStrength += (targetHover - state.hoverStrength) * (1 - Math.exp(-dtSmooth * 8.5));
      state.pressEnergy += (targetPress - state.pressEnergy) * (1 - Math.exp(-dtSmooth * 6.5));

      const asp = canvas.width / Math.max(1, canvas.height);

      gl.disable(gl.DEPTH_TEST);
      gl.depthMask(false);
      gl.clearColor(0.0196, 0.0118, 0.0431, 1.0);
      gl.clear(gl.COLOR_BUFFER_BIT);

      // Pass 0: Midnight cosmos radial velvet backdrop
      gl.disable(gl.BLEND);
      disableAllAttribs();
      gl.useProgram(bgP.prog);
      gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf);
      gl.enableVertexAttribArray(bgLoc.aQuad);
      gl.vertexAttribPointer(bgLoc.aQuad, 2, gl.FLOAT, false, 0, 0);
      gl.uniform1f(bgLoc.uAsp, asp);
      gl.uniform1f(bgLoc.uT, state.animTime);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

      // Pass 1: Twinkling distant stars + warm champagne dust motes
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

      if (ready && spriteTex && photoTex && instanceBuf && instanceCount > 0) {
        // Pass 2A: Subtle warm photographic light whisper behind the 4,200 moving words
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
        disableAllAttribs();
        gl.useProgram(underP.prog);
        gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf);
        gl.enableVertexAttribArray(underLoc.aQuad);
        gl.vertexAttribPointer(underLoc.aQuad, 2, gl.FLOAT, false, 0, 0);

        gl.activeTexture(gl.TEXTURE1);
        gl.bindTexture(gl.TEXTURE_2D, photoTex);
        gl.uniform1i(underLoc.uPhotoTex, 1);
        gl.uniform2f(underLoc.uResCss, W, H);
        gl.uniform2f(underLoc.uPortSize, portW, portH);
        gl.uniform1f(underLoc.uCenterY, PORTRAIT_SCREEN_CENTER_Y);
        gl.uniform2f(underLoc.uCamCenter, state.camCenterU, state.camCenterV);
        gl.uniform1f(underLoc.uZoom, state.zoom);
        gl.uniform1f(underLoc.uPortAspect, portAspect);
        gl.uniform2f(underLoc.uCursorUV, state.cursorU, state.cursorV);
        gl.uniform1f(underLoc.uHover, state.hoverStrength);
        gl.uniform1f(underLoc.uPressEnergy, state.pressEnergy);
        gl.uniform1f(underLoc.uMacroAmt, state.macroAmt);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

        // Pass 2B: 3-Tier Z-Bucket GPU-Instanced 3D Kinetic Words (~4,200 independent floating quads)
        disableAllAttribs();
        gl.useProgram(wordP.prog);

        gl.bindBuffer(gl.ARRAY_BUFFER, wordQuadBuf);
        gl.enableVertexAttribArray(wordLoc.aCorner);
        gl.vertexAttribPointer(wordLoc.aCorner, 2, gl.FLOAT, false, 0, 0);
        setDivisor(wordLoc.aCorner, 0);

        gl.bindBuffer(gl.ARRAY_BUFFER, instanceBuf);
        const stride = 44; // 11 floats * 4 bytes
        gl.enableVertexAttribArray(wordLoc.aHomeRect);
        gl.vertexAttribPointer(wordLoc.aHomeRect, 4, gl.FLOAT, false, stride, 0);
        setDivisor(wordLoc.aHomeRect, 1);

        gl.enableVertexAttribArray(wordLoc.aSpriteRect);
        gl.vertexAttribPointer(wordLoc.aSpriteRect, 4, gl.FLOAT, false, stride, 16);
        setDivisor(wordLoc.aSpriteRect, 1);

        gl.enableVertexAttribArray(wordLoc.aKinetic);
        gl.vertexAttribPointer(wordLoc.aKinetic, 3, gl.FLOAT, false, stride, 32);
        setDivisor(wordLoc.aKinetic, 1);

        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, spriteTex);
        gl.uniform1i(wordLoc.uSpriteTex, 0);

        gl.activeTexture(gl.TEXTURE1);
        gl.bindTexture(gl.TEXTURE_2D, photoTex);
        gl.uniform1i(wordLoc.uPhotoTex, 1);

        gl.uniform2f(wordLoc.uResCss, W, H);
        gl.uniform2f(wordLoc.uPortSize, portW, portH);
        gl.uniform1f(wordLoc.uCenterY, PORTRAIT_SCREEN_CENTER_Y);
        gl.uniform1f(wordLoc.uPortAspect, portAspect);
        gl.uniform2f(wordLoc.uCamCenter, state.camCenterU, state.camCenterV);
        gl.uniform1f(wordLoc.uZoom, state.zoom);
        gl.uniform1f(wordLoc.uFocal, CAMERA_FOCAL);
        gl.uniform2f(wordLoc.uCursorUV, state.cursorU, state.cursorV);
        gl.uniform1f(wordLoc.uHover, state.hoverStrength);
        gl.uniform1f(wordLoc.uPressEnergy, state.pressEnergy);
        gl.uniform1f(wordLoc.uMacroAmt, state.macroAmt);
        gl.uniform1f(wordLoc.uPullPulse, pullPulse);
        gl.uniform1f(wordLoc.uT, state.animTime);

        // Tier 0: Base portrait tapestry
        gl.uniform1f(wordLoc.uPassBucket, 0.0);
        drawInstanced(gl.TRIANGLES, 0, 6, instanceCount);

        // Tier 1 & Tier 2: Lifted & popped-out 3D words render strictly on top in true depth order
        if (state.hoverStrength > 0.01) {
          gl.uniform1f(wordLoc.uPassBucket, 1.0);
          drawInstanced(gl.TRIANGLES, 0, 6, instanceCount);

          gl.uniform1f(wordLoc.uPassBucket, 2.0);
          drawInstanced(gl.TRIANGLES, 0, 6, instanceCount);
        }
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

      if (spriteTex) gl.deleteTexture(spriteTex);
      if (photoTex) gl.deleteTexture(photoTex);
      if (instanceBuf) gl.deleteBuffer(instanceBuf);
      gl.deleteBuffer(quadBuf);
      gl.deleteBuffer(wordQuadBuf);
      gl.deleteBuffer(starBuf);
      gl.deleteShader(bgP.vs);
      gl.deleteShader(bgP.fs);
      gl.deleteProgram(bgP.prog);
      gl.deleteShader(starP.vs);
      gl.deleteShader(starP.fs);
      gl.deleteProgram(starP.prog);
      gl.deleteShader(underP.vs);
      gl.deleteShader(underP.fs);
      gl.deleteProgram(underP.prog);
      gl.deleteShader(wordP.vs);
      gl.deleteShader(wordP.fs);
      gl.deleteProgram(wordP.prog);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      className="fixed inset-0 z-10 block h-full w-full cursor-grab bg-[#05030B] active:cursor-grabbing"
      style={{ touchAction: 'none' }}
      aria-label="Interactive 3D kinetic 143-language golden typography portrait"
    />
  );
}
