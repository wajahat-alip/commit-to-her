import React, { useEffect, useRef } from 'react';
import { LOVE_LANGUAGES } from '../../data/loveLanguages';

const DEFAULT_PORTRAIT_ASPECT = 0.75; // Full natural 3:4 portrait preserving face, hair, hand on shoulder & torso
const NUM_ROWS = 176; // Ultra-fine crisp typography rows (eliminates chunky horizontal brick look)
const HERO_FOCAL_U = 0.5;
const HERO_FOCAL_V = 0.38;
const PORTRAIT_SCREEN_CENTER_Y = 0.478;
const PHOTO_SIZE = 1024;
const PHASE1_END = 1.1;
const PHASE2_END = 4.8;
const REVEAL_READY_SEC = 4.5;
const MACRO_ZOOM = 8.5;
const HOLD_ZOOM = 2.4;
const CAMERA_FOCAL = 1.25;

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

function easeInOutCubic(x) {
  const t = clamp(x, 0, 1);
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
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
      const lum = clamp(0.025 + inside * (0.34 + 0.62 * coreGlow) + rim * 0.7, 0, 1);

      const i = (y * PHOTO_SIZE + x) * 4;
      data[i] = Math.round(clamp(0.92 * (0.45 + 0.55 * coreGlow), 0, 1) * 255);
      data[i + 1] = Math.round(clamp(0.56 + 0.34 * coreGlow, 0, 1) * 255);
      data[i + 2] = Math.round(clamp(0.64 + 0.22 * coreGlow, 0, 1) * 255);
      data[i + 3] = Math.round(lum * 255);
    }
  }
  ctx.putImageData(imgData, 0, 0);
  return { canvas, aspect: DEFAULT_PORTRAIT_ASPECT };
}

/**
 * Computes a clean border-seeded BFS background matte on a 256x256 downsampled grid
 * with a smooth 16px (equivalent on 1024x1024) separable Gaussian-like feather.
 * Removes edge-connected bright walls/curtains/shelves flanking her hair while strictly
 * protecting her dark hair, face, glasses, hand resting on her shoulder, and navy sweater.
 */
function computeBorderBackgroundMatte(rgbR, rgbG, rgbB, size) {
  const bgS = 256;
  const step = size / bgS; // 4
  const count = bgS * bgS;
  const dr = new Float32Array(count);
  const dg = new Float32Array(count);
  const db = new Float32Array(count);
  const dl = new Float32Array(count);

  // Box-downsample 1024 -> 256
  for (let by = 0; by < bgS; by += 1) {
    const sy0 = by * step;
    for (let bx = 0; bx < bgS; bx += 1) {
      const sx0 = bx * step;
      let sr = 0;
      let sg = 0;
      let sb = 0;
      for (let dy = 0; dy < step; dy += 1) {
        const rowOff = (sy0 + dy) * size + sx0;
        for (let dx = 0; dx < step; dx += 1) {
          const i = rowOff + dx;
          sr += rgbR[i];
          sg += rgbG[i];
          sb += rgbB[i];
        }
      }
      const inv = 1 / (step * step);
      const r = sr * inv;
      const g = sg * inv;
      const b = sb * inv;
      const bi = by * bgS + bx;
      dr[bi] = r;
      dg[bi] = g;
      db[bi] = b;
      dl[bi] = 0.34 * r + 0.53 * g + 0.13 * b;
    }
  }

  // Hard foreground protection barriers (never enter background matte)
  const isProtectedForeground = (bi, bx, by) => {
    const u = bx / (bgS - 1);
    const v = by / (bgS - 1);

    // 1. Central face sanctuary oval (double-locks protection for face, glasses & smile)
    const fx = (u - 0.5) / 0.23;
    const fy = (v - 0.38) / 0.23;
    if (fx * fx + fy * fy < 1.0) return true;

    const r = dr[bi];
    const g = dg[bi];
    const b = db[bi];
    const l = dl[bi];

    // 2. Dark hair & dark navy sweatshirt silhouette barrier (stops wall flood-fill cleanly at hair & shoulders)
    // Relax dark-shadow cutoff in far upper-left wall & far upper-right curtain corners so wall shadows/objects clear cleanly
    const inFarUpperWall =
      ((u < 0.26 || u > 0.78) && v < 0.34) || (u < 0.305 && v < 0.25);
    if (l < (inFarUpperWall ? 0.08 : 0.305)) return true;

    // 3. Warm rosy-peach skin barrier (protects her hand resting on her left shoulder at y=48..58%)
    const rg = r - g;
    const gb = g - b;
    if (r > 0.56 && g > 0.40 && rg > 0.068 && rg < 0.22 && gb < 0.115) return true;

    return false;
  };

  const visited = new Uint8Array(count);
  const seedR = new Float32Array(count);
  const seedG = new Float32Array(count);
  const seedB = new Float32Array(count);
  const queue = new Int32Array(count);
  let qHead = 0;
  let qTail = 0;

  const trySeed = (bx, by) => {
    const bi = by * bgS + bx;
    if (visited[bi] || isProtectedForeground(bi, bx, by)) return;
    visited[bi] = 1;
    seedR[bi] = dr[bi];
    seedG[bi] = dg[bi];
    seedB[bi] = db[bi];
    queue[qTail++] = bi;
  };

  // Seed along top margin, upper-left margin ABOVE her hand (y <= 49%), and right margin
  for (let bx = 0; bx < bgS; bx += 1) {
    trySeed(bx, 0);
    trySeed(bx, 1);
    trySeed(bx, 2);
  }
  const leftStopY = Math.floor(bgS * 0.49);
  for (let by = 0; by <= leftStopY; by += 1) {
    trySeed(0, by);
    trySeed(1, by);
    trySeed(2, by);
  }
  for (let by = 0; by < bgS; by += 1) {
    trySeed(bgS - 1, by);
    trySeed(bgS - 2, by);
    trySeed(bgS - 3, by);
  }

  const dirs = [-1, 1, -bgS, bgS];

  while (qHead < qTail) {
    const cur = queue[qHead++];
    const cx = cur % bgS;
    const cy = (cur / bgS) | 0;
    const cr = dr[cur];
    const cg = dg[cur];
    const cb = db[cur];
    const sr = seedR[cur];
    const sg = seedG[cur];
    const sb = seedB[cur];

    for (let d = 0; d < 4; d += 1) {
      const next = cur + dirs[d];
      if (next < 0 || next >= count || visited[next]) continue;
      const nx = next % bgS;
      const ny = (next / bgS) | 0;
      if (Math.abs(nx - cx) + Math.abs(ny - cy) !== 1) continue;
      if (isProtectedForeground(next, nx, ny)) continue;

      const nr = dr[next];
      const ng = dg[next];
      const nb = db[next];

      const localDist = Math.hypot(nr - cr, ng - cg, nb - cb);
      const seedDist = Math.hypot(nr - sr, ng - sg, nb - sb);
      const isRightCyanBasket = nx > bgS * 0.78 && ny > bgS * 0.56 && nb - nr > 0.22 && ng > 0.36;
      const isRightNeutralShelf =
        nx > bgS * 0.79 &&
        ny > bgS * 0.34 &&
        ny < bgS * 0.72 &&
        Math.abs(nr - ng) < 0.09 &&
        nb >= nr - 0.07 &&
        dl[next] > 0.16;
      const isUpperLeftWallArea =
        (nx < bgS * 0.26 && ny < bgS * 0.34) || (nx < bgS * 0.305 && ny < bgS * 0.25);

      if (
        (localDist < 0.165 && seedDist < 0.34) ||
        isRightCyanBasket ||
        isRightNeutralShelf ||
        isUpperLeftWallArea
      ) {
        visited[next] = 1;
        seedR[next] = sr;
        seedG[next] = sg;
        seedB[next] = sb;
        queue[qTail++] = next;
      }
    }
  }

  // Keep ONLY the main foreground silhouette connected to her face/torso (drops any isolated floating wall smudges!)
  const fgKeep = new Uint8Array(count);
  let fgHead = 0;
  let fgTail = 0;
  const seedFg = (bx, by) => {
    const bi = by * bgS + bx;
    if (visited[bi] || fgKeep[bi]) return;
    fgKeep[bi] = 1;
    queue[fgTail++] = bi;
  };
  seedFg(Math.floor(bgS * 0.5), Math.floor(bgS * 0.42));
  seedFg(Math.floor(bgS * 0.5), Math.floor(bgS * 0.72));
  while (fgHead < fgTail) {
    const cur = queue[fgHead++];
    const cx = cur % bgS;
    const cy = (cur / bgS) | 0;
    for (let d = 0; d < 4; d += 1) {
      const next = cur + dirs[d];
      if (next < 0 || next >= count || visited[next] || fgKeep[next]) continue;
      const nx = next % bgS;
      const ny = (next / bgS) | 0;
      if (Math.abs(nx - cx) + Math.abs(ny - cy) !== 1) continue;
      fgKeep[next] = 1;
      queue[fgTail++] = next;
    }
  }
  for (let i = 0; i < count; i += 1) {
    if (!fgKeep[i]) visited[i] = 1;
  }

  // Softly catch 1px bright neutral fringe pixels directly touching the wall matte (zero bright hair-outline halo)
  const matte = new Float32Array(count);
  for (let i = 0; i < count; i += 1) {
    matte[i] = visited[i] ? 1.0 : 0.0;
  }
  const dilated = new Float32Array(matte);
  for (let by = 1; by < bgS - 1; by += 1) {
    for (let bx = 1; bx < bgS - 1; bx += 1) {
      const bi = by * bgS + bx;
      if (matte[bi] > 0.5 || isProtectedForeground(bi, bx, by)) continue;
      if (
        matte[bi - 1] > 0.5 ||
        matte[bi + 1] > 0.5 ||
        matte[bi - bgS] > 0.5 ||
        matte[bi + bgS] > 0.5
      ) {
        if (dl[bi] > 0.44) {
          dilated[bi] = 0.85;
        }
      }
    }
  }

  // 2-pass separable box blur (radius = 5 on 256x256 => smooth ~42px Gaussian feather on 1024x1024)
  const blurPass = (src, rad) => {
    const tmp = new Float32Array(count);
    const out = new Float32Array(count);
    const win = rad * 2 + 1;
    for (let y = 0; y < bgS; y += 1) {
      const row = y * bgS;
      let sum = src[row] * (rad + 1);
      for (let k = 1; k <= rad; k += 1) sum += src[row + k];
      for (let x = 0; x < bgS; x += 1) {
        tmp[row + x] = sum / win;
        sum += src[row + Math.min(bgS - 1, x + rad + 1)] - src[row + Math.max(0, x - rad)];
      }
    }
    for (let x = 0; x < bgS; x += 1) {
      let sum = tmp[x] * (rad + 1);
      for (let k = 1; k <= rad; k += 1) sum += tmp[k * bgS + x];
      for (let y = 0; y < bgS; y += 1) {
        out[y * bgS + x] = sum / win;
        sum += tmp[Math.min(bgS - 1, y + rad + 1) * bgS + x] - tmp[Math.max(0, y - rad) * bgS + x];
      }
    }
    return out;
  };

  const feathered = blurPass(blurPass(dilated, 5), 5);
  return { matte: feathered, size: bgS };
}

/**
 * Preprocesses her-portrait.* onto a 1024x1024 RGBA8 POT texture with sculptural portrait grading:
 * - Clean Rec.601 luminance (0.299R + 0.587G + 0.114B) + subtle local unsharp mask (r=4px, strength=0.70)
 *   to carve crisp micro-contrast into eyes, eyebrows, glasses rim, nose shadow, lips & fingers
 * - Sculptural tonal curve (gamma = 1.38) anchoring dark features at 0.06-0.24, skin midtones at 0.30-0.68,
 *   98th percentile face luminance at ~0.78, and specular catchlights at 0.80-0.90 (zero flat white!)
 * - Wide ~42px border flood-fill matte + smooth bottom 14% & outer left/right 10% edge feather
 *   preserving her head, glasses, hair, hand resting on her shoulder & upper sweater.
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

  const sy = sh * 0.015;
  const sHeight = sh * 0.97;
  ctx.drawImage(img, 0, sy, sw, sHeight, 0, 0, PHOTO_SIZE, PHOTO_SIZE);

  const imgData = ctx.getImageData(0, 0, PHOTO_SIZE, PHOTO_SIZE);
  const data = imgData.data;
  const total = PHOTO_SIZE * PHOTO_SIZE;

  const rgbR = new Float32Array(total);
  const rgbG = new Float32Array(total);
  const rgbB = new Float32Array(total);
  const rawL = new Float32Array(total);

  for (let i = 0; i < total; i += 1) {
    const p = i * 4;
    const r = data[p] / 255;
    const g = data[p + 1] / 255;
    const b = data[p + 2] / 255;
    rgbR[i] = r;
    rgbG[i] = g;
    rgbB[i] = b;
    rawL[i] = 0.299 * r + 0.587 * g + 0.114 * b;
  }

  // Border-seeded background matte with wide ~42px Gaussian feather
  const { matte: bgMatteSmall, size: bgS } = computeBorderBackgroundMatte(rgbR, rgbG, rgbB, PHOTO_SIZE);

  const sampleBgMatte = (u, v) => {
    const fx = clamp(u * (bgS - 1), 0, bgS - 1.001);
    const fy = clamp(v * (bgS - 1), 0, bgS - 1.001);
    const x0 = fx | 0;
    const y0 = fy | 0;
    const tx = fx - x0;
    const ty = fy - y0;
    const i00 = y0 * bgS + x0;
    const i10 = i00 + 1;
    const i01 = i00 + bgS;
    const i11 = i01 + 1;
    const top = bgMatteSmall[i00] + (bgMatteSmall[i10] - bgMatteSmall[i00]) * tx;
    const bot = bgMatteSmall[i01] + (bgMatteSmall[i11] - bgMatteSmall[i01]) * tx;
    return top + (bot - top) * ty;
  };

  // Gentle percentile calibration on foreground (no highlight-clipping auto-levels!)
  // Anchors dark features deeply and calibrates 98th percentile of face luminance to ~0.78 after gamma 1.38
  const fgHist = new Uint32Array(256);
  let fgCount = 0;
  const faceHist = new Uint32Array(256);
  let faceCount = 0;
  for (let y = 0; y < PHOTO_SIZE; y += 2) {
    const v = y / (PHOTO_SIZE - 1);
    for (let x = 0; x < PHOTO_SIZE; x += 2) {
      const u = x / (PHOTO_SIZE - 1);
      if (sampleBgMatte(u, v) < 0.25) {
        const bin = Math.min(255, (rawL[y * PHOTO_SIZE + x] * 255) | 0);
        fgHist[bin] += 1;
        fgCount += 1;
        const fx = (u - 0.5) / 0.22;
        const fy = (v - 0.38) / 0.22;
        if (fx * fx + fy * fy < 1.0) {
          faceHist[bin] += 1;
          faceCount += 1;
        }
      }
    }
  }

  let pLow = 0.05;
  let pFace98 = 0.92;
  if (fgCount > 0) {
    const lowT = fgCount * 0.025;
    let acc = 0;
    for (let i = 0; i < 256; i += 1) {
      acc += fgHist[i];
      if (acc >= lowT) {
        pLow = i / 255;
        break;
      }
    }
  }
  const refHist = faceCount > 200 ? faceHist : fgHist;
  const refTotal = faceCount > 200 ? faceCount : fgCount;
  if (refTotal > 0) {
    const highT = refTotal * 0.98;
    let acc = 0;
    for (let i = 0; i < 256; i += 1) {
      acc += refHist[i];
      if (acc >= highT) {
        pFace98 = i / 255;
        break;
      }
    }
  }

  // Softly anchor blacks without crushing, and map 98th percentile face luminance cleanly to 1.0 pre-gamma
  const blackFloor = Math.min(0.10, pLow * 0.85);
  const invSpan = 1 / Math.max(0.42, pFace98 - blackFloor);

  const normL = new Float32Array(total);
  for (let i = 0; i < total; i += 1) {
    normL[i] = clamp((rawL[i] - blackFloor) * invSpan, 0, 1.15);
  }

  // Local unsharp mask (radius = 4px, strength = 0.70) to carve crisp eyes, eyebrows, glasses rim, nose & lips
  const radius = 4;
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
    // Smooth bottom 14% fade to 0.0 (eliminates straight horizontal cutoff completely!)
    const bottomFade = Math.pow(smoothstep(0.0, 0.145, 1 - v), 1.3);
    const edgeV = smoothstep(0.0, 0.045, v) * bottomFade;
    for (let x = 0; x < PHOTO_SIZE; x += 1) {
      const u = x / (PHOTO_SIZE - 1);
      const idx = y * PHOTO_SIZE + x;

      const bgMask = sampleBgMatte(u, v);
      const fgMask = 1 - bgMask;

      const detail = normL[idx] - blurL[idx];
      const sharp = clamp(normL[idx] + detail * 0.70, 0, 1.15);

      // Sculptural tonal curve (gamma = 1.20):
      // - Pupils, eyebrows, glasses rim, lip crease, hair shadows stay deep at 0.06 - 0.22
      // - 98th percentile face luminance lands cleanly at ~0.88; specular catchlights reach 0.90 - 0.96
      const curved = Math.pow(sharp, 1.20);
      const subjectLum = clamp(0.06 + 0.82 * curved, 0.06, 0.96);

      // Soft outer left/right 10% edge feather (melts far-left doorway/desk block while keeping her hand intact)
      const edgeU = smoothstep(0.0, 0.10, u) * smoothstep(0.0, 0.10, 1 - u);
      const edgeFade = edgeU * edgeV;

      // Attenuate edge-connected background walls down to 0.015 whisper darkness
      const finalLum = (subjectLum * fgMask + 0.015 * bgMask) * edgeFade;

      const rgbScale = (0.04 + 0.96 * fgMask) * edgeFade;
      const p = idx * 4;
      data[p] = Math.round(clamp(rgbR[idx] * rgbScale, 0, 1) * 255);
      data[p + 1] = Math.round(clamp(rgbG[idx] * rgbScale, 0, 1) * 255);
      data[p + 2] = Math.round(clamp(rgbB[idx] * rgbScale, 0, 1) * 255);
      data[p + 3] = Math.round(clamp(finalLum, 0, 1) * 255);
    }
  }

  ctx.putImageData(imgData, 0, 0);
  return { canvas, aspect };
}

/**
 * Builds a high-resolution Phrase Sprite Atlas (4096x2048 or 2048x2048 POT)
 * with refined, crisp lighter-weight editorial serif strokes (Cormorant Garamond + Unicode fallbacks)
 * and generous transparent gutters so neighboring sprites never bleed.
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

  const fontSize = Math.round(54 * scale);
  const boxH = Math.round(52 * scale);
  const padX = Math.round(18 * scale);
  const padY = Math.round(24 * scale);
  const shelfH = boxH + padY;

  ctx.fillStyle = '#FFFFFF';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';

  const sprites = [];
  let cursorX = padX;
  let cursorY = padY;

  const fontForEntry = (entry, idx) => {
    if (entry.script === 'urdu' || entry.script === 'arabic') {
      return `500 ${Math.round(fontSize * 0.66)}px "Noto Nastaliq Urdu", "Segoe UI", Tahoma, serif`;
    }
    if (entry.script === 'jp' || entry.code === 'ko') {
      return `400 ${Math.round(fontSize * 0.72)}px "Noto Serif JP", "Plus Jakarta Sans", sans-serif`;
    }
    const italic = entry.code === 'en' || idx % 3 === 0;
    return `${italic ? 'italic 500' : '500'} ${fontSize}px "Cormorant Garamond", Georgia, serif`;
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
    const drawY = cursorY + boxH * 0.53;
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
 * Generates ~5,600+ strictly non-overlapping ultra-fine 3D word quads across 176 rows:
 * - >= 20% vertical gap between rows (wordH = rowPitchV * 0.80)
 * - >= 16% horizontal gap between adjacent phrases
 * - Guarantees zero touching/overlapping even when hovered (1.10x max scale) or pressed!
 */
function buildKineticWordInstances(sprites, portraitAspect) {
  const byCode = new Map(sprites.map((sp) => [sp.code, sp]));
  const heroEnglish = byCode.get('en') || sprites[0];
  const heroSurround = HERO_SURROUND_CODES.map((c) => byCode.get(c)).filter(Boolean);
  const compactSprites = sprites.filter((sp) => sp.aspect <= 4.3);

  const allCount = sprites.length;
  const compactCount = Math.max(1, compactSprites.length);

  let rngSeed = 4092026;
  const rand = () => {
    rngSeed = (rngSeed * 1664525 + 1013904223) >>> 0;
    return rngSeed / 4294967296;
  };

  const rowPitchV = 0.984 / NUM_ROWS;
  const baseWordH = rowPitchV * 0.80; // Strictly >= 20% clean vertical gap between rows
  const heroRow = Math.round(HERO_FOCAL_V * NUM_ROWS);

  const instances = [];
  const rowGrid = Array.from({ length: NUM_ROWS }, () => []);
  let allSeq = 0;

  const pickSprite = (r, col, isNearHero) => {
    if (isNearHero) {
      return heroSurround[(Math.abs(r - heroRow) * 5 + col * 3) % heroSurround.length];
    }
    if ((r + col) % 3 === 0) {
      const sp = sprites[(allSeq * 17 + r * 23 + col * 7) % allCount];
      allSeq += 1;
      return sp;
    }
    return compactSprites[(r * 31 + col * 13 + allSeq * 5) % compactCount];
  };

  const computeDimensions = (sp, isHeroCenter = false) => {
    let hUV = baseWordH * (isHeroCenter ? 1.08 : 1.0);
    let wUV = (hUV * sp.aspect) / portraitAspect;
    const maxW = isHeroCenter ? 0.052 : 0.038;
    if (wUV > maxW) {
      const shrink = maxW / wUV;
      wUV = maxW;
      hUV *= shrink;
    }
    return { wUV, hUV };
  };

  // Guarantee >= 16% horizontal spacing between adjacent phrases (strictly > 14% requirement)
  const horizontalGap = (wUV) => Math.max(0.0044, wUV * 0.165);

  const pushWord = (r, uStart, vCenter, sp, isHeroCenter = false) => {
    const { wUV, hUV } = computeDimensions(sp, isHeroCenter);
    const centerU = uStart + wUV * 0.5;
    const phase = isHeroCenter ? 0.0 : rand() * Math.PI * 2;
    const rowNorm = r / Math.max(1, NUM_ROWS - 1);
    const macroDepth = isHeroCenter ? 0.0 : Math.sin(r * 1.1) * 0.45 + (rand() - 0.5) * 0.15;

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

      let rx = heroStart + heroW + horizontalGap(heroW);
      let rc = 0;
      while (rx < 0.992) {
        const sp = rc < heroSurround.length ? heroSurround[rc] : pickSprite(r, rc + 2, false);
        const w = pushWord(r, rx, vCenter, sp, false);
        rx += w + horizontalGap(w);
        rc += 1;
      }

      let lx = heroStart - horizontalGap(heroW);
      let lc = 0;
      while (lx > 0.008) {
        const sp =
          lc < heroSurround.length
            ? heroSurround[heroSurround.length - 1 - lc]
            : pickSprite(r + 7, lc + 4, false);
        const { wUV: w } = computeDimensions(sp, false);
        const start = lx - w;
        if (start < 0.002) break;
        pushWord(r, start, vCenter, sp, false);
        lx = start - horizontalGap(w);
        lc += 1;
      }
      rowGrid[r].sort((a, b) => a.u0 - b.u0);
      continue;
    }

    const isNearHero = Math.abs(r - heroRow) <= 4;
    let x = 0.006 + ((r * 0.0097) % 0.018);
    let col = 0;
    while (x < 0.99) {
      const sp = pickSprite(r, col, isNearHero && x > 0.28 && x < 0.72);
      const { wUV: estW } = computeDimensions(sp, false);
      if (x + estW > 0.996) break;
      const w = pushWord(r, x, vCenter, sp, false);
      x += w + horizontalGap(w);
      col += 1;
    }
  }

  return {
    data: new Float32Array(instances),
    count: instances.length / 11,
    rowGrid,
    rowPitchV,
  };
}

function lookupWordAtUV(rowGrid, u, v) {
  if (!rowGrid || u < 0 || u > 1 || v < 0 || v > 1) return null;
  const r = clamp(Math.floor(((v - 0.008) / 0.984) * NUM_ROWS), 0, NUM_ROWS - 1);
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
uniform float uPortalProgress;
varying vec2 vNdc;

void main() {
  vec2 d = vNdc;
  d.x *= min(uAsp * 0.56, 0.95);
  float dist = length(d);
  float breath = 0.95 + 0.05 * sin(uT * 0.38);
  float glow = pow(max(0.0, 1.0 - dist * 0.80), 3.0) * breath;

  // Wide, ultra-subtle #0D0612 fading seamlessly into #05030B (zero visible oval ring)
  vec3 outerCol = vec3(0.0196, 0.0118, 0.0431);  // #05030B
  vec3 centerCol = vec3(0.0510, 0.0235, 0.0706); // #0D0612
  float bgAlpha = uPortalProgress <= 0.0001
    ? 1.0
    : (1.0 - smoothstep(0.24, 0.44, uPortalProgress));
  gl_FragColor = vec4(mix(outerCol, centerCol, clamp(glow, 0.0, 1.0)), bgAlpha);
}
`;

const STAR_VS = `
attribute vec3 aPos;
attribute vec3 aMeta;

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
    pos.x += sin(uT * 0.14 + ph) * 0.04;
    pos.y += fract(uT * 0.015 + ph * 0.159) * 0.24 - 0.12;
  } else {
    pos.x += sin(uT * 0.06 + ph) * 0.004;
    pos.y += cos(uT * 0.05 + ph * 1.3) * 0.004;
  }
  gl_Position = vec4(pos, 0.0, 1.0);

  if (vKind > 0.5) {
    float pulse = 0.65 + 0.35 * sin(uT * 0.8 + ph * 2.0);
    gl_PointSize = aMeta.x * uDpr * pulse;
    vAlpha = 0.18 + 0.24 * pulse;
    vCol = vec3(0.957, 0.816, 0.620);
  } else {
    float tw = 0.5 + 0.5 * sin(uT * (0.7 + 0.35 * sin(ph)) + ph * 3.7);
    gl_PointSize = aMeta.x * uDpr * (0.85 + 0.22 * tw);
    vAlpha = 0.20 + 0.44 * tw * tw;
    vCol = mix(vec3(0.980, 0.949, 0.902), vec3(0.950, 0.835, 0.680), fract(ph * 2.13));
  }
}
`;

const STAR_FS = `
precision mediump float;
uniform float uStarFade;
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
  gl_FragColor = vec4(vCol, vAlpha * falloff * uStarFade);
}
`;

// Calibrated Collision-Free GPU-Instanced 3D Kinetic Typography Shaders (with Click Ripple, Row Counter-Glide & Gated Silk Portal)
const WORD_VS = `
attribute vec2 aCorner;     // per-vertex [-0.5 .. +0.5]
attribute vec4 aHomeRect;   // per-instance: (homeU, homeV, wUV, hUV)
attribute vec4 aSpriteRect; // per-instance: (sU0, sV0, sUW, sVH)
attribute vec3 aKinetic;    // per-instance: (phase, rowNorm, macroDepth)

uniform vec2 uResCss;
uniform vec2 uPortSize;
uniform float uCenterY;
uniform float uPortraitAspect;
uniform vec2 uCamCenter;
uniform float uZoom;
uniform float uFocal;
uniform vec2 uCursorUV;
uniform float uCursorActive;
uniform float uPressEnergy;
uniform vec2 uClickUV;
uniform float uClickAge;
uniform float uClickActive;
uniform float uPortalProgress;
uniform float uMacroAmt;
uniform float uTime;
uniform float uPassBucket; // 0.0 = resting tapestry, 1.0 = mid lift tier, 2.0 = foreground lifted words

varying vec2 vSpriteUV;
varying vec2 vSampleUV;
varying float vHoverField;
varying float vHoldField;
varying float vRippleAmp;
varying float vMacroGlow;
varying float vDepthDim;
varying float vPortalFade;
varying float vPortalDist;

void main() {
  vec2 homeUV = aHomeRect.xy;
  vec2 wordSizeUV = aHomeRect.zw;
  float rowNorm = aKinetic.y;
  float macroDepth = aKinetic.z;
  float aRow = floor(rowNorm * 175.0 + 0.5);

  // --- VERTEX MOTION START ---
  vec2 aspect = vec2(uPortraitAspect, 1.0);
  vec2 toCursor = (homeUV - uCursorUV) * aspect;
  float cursorDist = length(toCursor);
  vec2 cursorDir = cursorDist > 0.0001 ? (toCursor / cursorDist) : vec2(0.0);

  // Smooth hover & press-hold influence fields
  float hoverField = uCursorActive * exp(-(cursorDist * cursorDist) / (2.0 * 0.16 * 0.16));
  float holdField  = uPressEnergy  * exp(-(cursorDist * cursorDist) / (2.0 * 0.30 * 0.30));

  // 1. Gentle collision-free magnetic silk parting around cursor (max compression <= 8.6%)
  float sigma = 0.135;
  float rNorm = cursorDist / sigma;
  float magPush = (0.013 * uCursorActive + 0.013 * uPressEnergy) * rNorm * exp(-0.5 * rNorm * rNorm);
  vec2 magneticOffset = (cursorDir * magPush) / aspect;

  // 2. Instant soft 3D Click Ripple Ring (triggers immediately on every click)
  vec2 toClick = (homeUV - uClickUV) * aspect;
  float clickDist = length(toClick);
  vec2 clickDir = clickDist > 0.0001 ? (toClick / clickDist) : vec2(0.0);
  float waveRadius = uClickAge * 0.36;
  float waveBand = exp(-pow((clickDist - waveRadius) / 0.065, 2.0));
  float waveFade = smoothstep(1.80, 0.0, uClickAge) * smoothstep(0.0, 0.06, uClickAge);
  float rippleAmp = uClickActive * waveBand * waveFade;
  vec2 rippleOffset = (clickDir * (0.014 * rippleAmp)) / aspect;

  // --- PORTAL VERTEX MATH PREP (GATED BY uPortalProgress) ---
  float p = clamp(uPortalProgress, 0.0, 1.0);
  float curtainP = smoothstep(0.04, 0.94, p);
  float curtainEase = curtainP * curtainP * (3.0 - 2.0 * curtainP);

  vec2 portalDelta = homeUV - vec2(0.50, 0.46);
  float portalDist = length(portalDelta * aspect);
  float portalSide = portalDelta.x >= 0.0 ? 1.0 : -1.0;

  // Calibrated with camera zoom + 3D perspective so parting golden curtains frame the rising envelope at t=0.5s-1.2s
  float partX = portalSide * (0.24 + 0.11 * exp(-abs(portalDelta.x) * 2.6)) * curtainEase;
  float partY = portalDelta.y * 0.16 * curtainEase;
  float portalZ = (0.22 + 0.30 * exp(-portalDist * portalDist * 4.2)) * curtainEase;
  float portalScale = 1.0 + 0.16 * curtainEase * exp(-portalDist * 1.4);
  float portalTilt = portalSide * 0.075 * curtainEase;

  // Clean 3-tier Z-bucket draw order with standard alpha blending (supports hover, hold, ripple & portal!)
  float liftMetric = clamp(max(max(hoverField, holdField), max(rippleAmp, portalZ * 0.9)), 0.0, 1.0);
  bool inBucket =
    (uPassBucket < 0.5 && liftMetric < 0.08) ||
    (uPassBucket >= 0.5 && uPassBucket < 1.5 && liftMetric >= 0.08 && liftMetric < 0.45) ||
    (uPassBucket >= 1.5 && liftMetric >= 0.45);

  if (!inBucket) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    vSpriteUV = vec2(0.0);
    vSampleUV = vec2(0.0);
    vHoverField = 0.0;
    vHoldField = 0.0;
    vRippleAmp = 0.0;
    vMacroGlow = 0.0;
    vDepthDim = 1.0;
    vPortalFade = 0.0;
    vPortalDist = 0.0;
    return;
  }

  // 3. Silky Row-Coherent Counter-Glide (same X shift per row => ZERO horizontal collision)
  // Calibrated for calm visible motion: ~6.6px swing on 1.0x hover, ~25px smooth glide on 2.4x hold
  float rowDir = mod(aRow, 2.0) < 0.5 ? 1.0 : -1.0;
  float rowPhase = aRow * 0.78;
  float ribbonAmp = 0.0018 + 0.0055 * hoverField + 0.0045 * holdField;
  float ribbonX = sin(uTime * 1.15 + rowPhase) * rowDir * ribbonAmp;

  // 4. Slow Ocean-Silk Vertical Wave (max row compression <= 3.5% => ZERO vertical collision)
  float waveY = sin(uTime * 1.10 + homeUV.x * 5.5 + homeUV.y * 3.8)
              * (0.0012 + 0.0038 * hoverField + 0.0042 * holdField);

  vec2 movedCenterUV = homeUV + magneticOffset + rippleOffset + vec2(ribbonX, waveY);

  // 5. Graceful 3D Pop-Out (+Z), Strictly Capped Scale (<= 1.15x < 16.5% gap) & Soft Tilt
  float zLift = 0.055 * hoverField + 0.065 * holdField + 0.075 * rippleAmp;
  float wordScale = min(1.15, 1.0 + 0.08 * hoverField + 0.04 * holdField + 0.05 * rippleAmp);
  float tilt = sin(uTime * 1.15 + rowPhase) * (0.022 * hoverField + 0.028 * holdField)
             + 0.035 * rippleAmp * rowDir;

  float baseCt = cos(tilt);
  float baseSt = sin(tilt);
  vec2 baseLocalAspect = vec2(aCorner.x * wordSizeUV.x * uPortraitAspect, aCorner.y * wordSizeUV.y) * wordScale;
  vec2 baseRotAspect = vec2(baseLocalAspect.x * baseCt - baseLocalAspect.y * baseSt, baseLocalAspect.x * baseSt + baseLocalAspect.y * baseCt);
  vec2 baseRotatedLocal = vec2(baseRotAspect.x / uPortraitAspect, baseRotAspect.y);

  // Sample photo luminance/color before portal parting so parting words carry their molten-gold glow outward!
  // (When p == 0.0, this is 100% identical to movedCenterUV + rotatedLocal!)
  vec2 samplePortraitUV = movedCenterUV + baseRotatedLocal;
  vSampleUV = clamp(samplePortraitUV, vec2(0.001), vec2(0.999));

  // Apply gated portal silk-curtain split ONLY when p > 0.0 (strictly 0.0 / 1.0 identity when p == 0.0!)
  movedCenterUV += vec2(partX, partY);
  zLift += portalZ;
  wordScale *= portalScale;
  tilt += portalTilt;
  vPortalFade = p;
  vPortalDist = portalDist;

  float ct = cos(tilt);
  float st = sin(tilt);
  vec2 localAspect = vec2(aCorner.x * wordSizeUV.x * uPortraitAspect, aCorner.y * wordSizeUV.y) * wordScale;
  vec2 rotatedAspect = vec2(localAspect.x * ct - localAspect.y * st, localAspect.x * st + localAspect.y * ct);
  vec2 rotatedLocal = vec2(rotatedAspect.x / uPortraitAspect, rotatedAspect.y);

  vec2 pixelPortraitUV = movedCenterUV + rotatedLocal;
  vHoverField = hoverField;
  vHoldField = holdField;
  vRippleAmp = rippleAmp;
  // --- VERTEX MOTION END ---

  // Preserve smooth 8.5x -> 1.0x macro opening parallax + feed zLift cleanly into 3D perspective
  float isHero = 1.0 - smoothstep(0.0, 0.015, abs(macroDepth));
  float zMacro = macroDepth * 0.036 * uMacroAmt;
  vec2 macroDrift = vec2(sin(uTime * 0.50 + rowNorm * 6.0), cos(uTime * 0.42 + rowNorm * 5.0))
                  * 0.0014 * uMacroAmt * (1.0 - isHero * 0.9);

  vec2 relUV = (pixelPortraitUV + macroDrift) - uCamCenter;
  vec2 screenRel = vec2(relUV.x, -relUV.y) * uZoom;
  float totalZ = zMacro + zLift;
  float persp = uFocal / max(0.36, uFocal - totalZ);
  vec2 projRel = screenRel * persp;

  float ndcX = projRel.x * (2.0 * uPortSize.x / uResCss.x);
  float ndcY = (1.0 - 2.0 * uCenterY) + projRel.y * (2.0 * uPortSize.y / uResCss.y);
  gl_Position = vec4(ndcX, ndcY, 0.0, 1.0);

  vec2 quad01 = aCorner + 0.5;
  vSpriteUV = vec2(
    aSpriteRect.x + quad01.x * aSpriteRect.z,
    aSpriteRect.y + quad01.y * aSpriteRect.w
  );

  float dFocal = length(vec2((homeUV.x - uCamCenter.x) * uPortraitAspect, homeUV.y - uCamCenter.y));
  vMacroGlow = uMacroAmt * exp(-dFocal * dFocal * 28.0);
  vDepthDim = mix(1.0, clamp(0.84 + 0.16 * (macroDepth + 1.0) * 0.5, 0.72, 1.05), uMacroAmt);
}
`;

// Pure Crisp Glyph Strokes ONLY — Radiant Molten Antique-Gold & Rose-Gold Spotlight (ZERO photo bleed!)
const WORD_FS = `
precision highp float;

uniform sampler2D uSpriteTex;
uniform sampler2D uPhotoTex;

varying vec2 vSpriteUV;
varying vec2 vSampleUV;
varying float vHoverField;
varying float vHoldField;
varying float vRippleAmp;
varying float vMacroGlow;
varying float vDepthDim;
varying float vPortalFade;
varying float vPortalDist;

void main() {
  // ABSOLUTE HARD RULE: final pixel alpha comes EXCLUSIVELY from the crisp glyph stroke mask!
  float glyphAlpha = texture2D(uSpriteTex, vSpriteUV, -0.35).r;
  if (glyphAlpha < 0.08) discard;

  // Preserve exact existing uPhotoTex channel layout (.rgb = natural photo RGB, .a = sculpted luminance)
  vec4 photo = texture2D(uPhotoTex, vSampleUV);
  vec3 rawRGB = photo.rgb;
  float photoLum = max(photo.a, vMacroGlow * 0.68) * vDepthDim;

  // --- FRAGMENT GRADING START ---
  float lum = clamp(pow(photoLum, 0.96) * 1.22, 0.0, 1.0);

  vec3 c0 = vec3(0.020, 0.012, 0.043); // #05030B midnight void
  vec3 c1 = vec3(0.240, 0.115, 0.035); // deep espresso-bronze shadow (eyes, glasses, lips)
  vec3 c2 = vec3(0.620, 0.365, 0.125); // rich antique bronze-gold
  vec3 c3 = vec3(0.890, 0.655, 0.315); // luminous champagne-gold
  vec3 c4 = vec3(0.980, 0.865, 0.615); // radiant warm ivory-gold specular peak

  vec3 goldCol = mix(c0, c1, smoothstep(0.03, 0.18, lum));
  goldCol = mix(goldCol, c2, smoothstep(0.18, 0.44, lum));
  goldCol = mix(goldCol, c3, smoothstep(0.44, 0.76, lum));
  goldCol = mix(goldCol, c4, smoothstep(0.76, 1.00, lum));

  // Warm Rose-Gold Hover + Press-Hold + Click-Ripple Shimmer (strictly on glyph strokes!)
  float spot = clamp(vHoverField * 0.85 + vHoldField * 0.45 + vRippleAmp * 0.95, 0.0, 1.0);
  vec3 roseChampagne = mix(vec3(1.00, 0.76, 0.80), vec3(1.00, 0.90, 0.68), lum);
  vec3 warmPhoto = clamp(rawRGB * vec3(1.06, 0.98, 0.86), 0.0, 1.0);
  vec3 spotTint = mix(roseChampagne, warmPhoto, 0.28);

  vec3 finalCol = mix(goldCol, spotTint * (0.48 + 0.72 * lum), spot * 0.76);
  finalCol += vec3(0.14, 0.10, 0.05) * vRippleAmp * (0.35 + 0.65 * lum);
  finalCol = min(finalCol, vec3(0.97, 0.86, 0.68)); // hard warmth clamp: ZERO cold white/blue washout

  float inkVisibility = smoothstep(0.035, 0.13, photoLum + spot * 0.08);
  float outAlpha = glyphAlpha * inkVisibility;

  if (vPortalFade > 0.001) {
    float shimmer = smoothstep(0.02, 0.38, vPortalFade) * (1.0 - smoothstep(0.62, 0.96, vPortalFade));
    float subjectMask = smoothstep(0.025, 0.09, photoLum);
    vec3 moltenCurtain = vec3(0.95, 0.75, 0.42);
    finalCol = mix(finalCol, max(finalCol, moltenCurtain * (0.62 + 0.38 * lum)), shimmer * 0.72 * subjectMask);
    finalCol = min(finalCol + vec3(0.20, 0.14, 0.07) * shimmer * subjectMask, vec3(0.99, 0.89, 0.70));
    outAlpha = max(outAlpha, glyphAlpha * subjectMask * 0.82 * shimmer);

    // Center words clear early so "For Dilawaiz" on the rising envelope is 100% unobstructed, while side curtains sweep past!
    float centerDissolve = 1.0 - smoothstep(0.20, 0.48, vPortalFade - vPortalDist * 0.52);
    float globalDissolve = 1.0 - smoothstep(0.72, 0.96, vPortalFade);
    outAlpha *= centerDissolve * globalDissolve;
  }

  if (outAlpha < 0.015) discard;
  gl_FragColor = vec4(finalCol, outAlpha);
  // --- FRAGMENT GRADING END ---
}
`;

/**
 * Pure Typography GPU-Instanced 3D Portrait Canvas:
 * - ZERO real photo underlay / ZERO glow fog behind strokes (pure #05030B between every glyph)
 * - Border-seeded flood-fill matte removes bright walls flanking her hair while preserving face, glasses, hair, hand & shoulders
 * - 176 ultra-fine non-overlapping rows with slow, calm, spatially coherent 3D buoyancy float
 * - Refined 45% photo + 55% #FFE2D4 rose-gold stroke tint capped <= 0.90 under hover/press spotlight
 */
export default function PortraitCanvas({
  lockedTime = null,
  replayKey = 0,
  resetZoomKey = 0,
  portalExiting = false,
  onPhaseChange,
  onHoverChange,
  onZoomChange,
}) {
  const canvasRef = useRef(null);
  const lockedTimeRef = useRef(lockedTime);
  const portalExitingRef = useRef(portalExiting);
  const callbacksRef = useRef({ onPhaseChange, onHoverChange, onZoomChange });
  const controlApiRef = useRef({ replay: null, resetZoom: null });

  lockedTimeRef.current = lockedTime;
  portalExitingRef.current = portalExiting;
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

    const glOpts = {
      antialias: true,
      alpha: true,
      premultipliedAlpha: false,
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
    if (!isWebGL2 && !instExt) return undefined;

    const setDivisor = (index, divisor) => {
      if (index < 0) return;
      if (isWebGL2) gl.vertexAttribDivisor(index, divisor);
      else instExt.vertexAttribDivisorANGLE(index, divisor);
    };

    const drawInstanced = (mode, first, count, primcount) => {
      if (isWebGL2) gl.drawArraysInstanced(mode, first, count, primcount);
      else instExt.drawArraysInstancedANGLE(mode, first, count, primcount);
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
    const wordP = createProgram(WORD_VS, WORD_FS);

    const bgLoc = {
      aQuad: gl.getAttribLocation(bgP.prog, 'aQuad'),
      uAsp: gl.getUniformLocation(bgP.prog, 'uAsp'),
      uT: gl.getUniformLocation(bgP.prog, 'uT'),
      uPortalProgress: gl.getUniformLocation(bgP.prog, 'uPortalProgress'),
    };

    const starLoc = {
      aPos: gl.getAttribLocation(starP.prog, 'aPos'),
      aMeta: gl.getAttribLocation(starP.prog, 'aMeta'),
      uT: gl.getUniformLocation(starP.prog, 'uT'),
      uDpr: gl.getUniformLocation(starP.prog, 'uDpr'),
      uStarFade: gl.getUniformLocation(starP.prog, 'uStarFade'),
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
      uPortraitAspect: gl.getUniformLocation(wordP.prog, 'uPortraitAspect'),
      uCamCenter: gl.getUniformLocation(wordP.prog, 'uCamCenter'),
      uZoom: gl.getUniformLocation(wordP.prog, 'uZoom'),
      uFocal: gl.getUniformLocation(wordP.prog, 'uFocal'),
      uCursorUV: gl.getUniformLocation(wordP.prog, 'uCursorUV'),
      uCursorActive: gl.getUniformLocation(wordP.prog, 'uCursorActive'),
      uPressEnergy: gl.getUniformLocation(wordP.prog, 'uPressEnergy'),
      uClickUV: gl.getUniformLocation(wordP.prog, 'uClickUV'),
      uClickAge: gl.getUniformLocation(wordP.prog, 'uClickAge'),
      uClickActive: gl.getUniformLocation(wordP.prog, 'uClickActive'),
      uPortalProgress: gl.getUniformLocation(wordP.prog, 'uPortalProgress'),
      uMacroAmt: gl.getUniformLocation(wordP.prog, 'uMacroAmt'),
      uTime: gl.getUniformLocation(wordP.prog, 'uTime'),
      uPassBucket: gl.getUniformLocation(wordP.prog, 'uPassBucket'),
    };

    const quadBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);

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
      starArr[idx + 3] = isDust ? 2.2 + rand() * 2.0 : 1.1 + rand() * 1.3;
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
    let rowPitchV = 0.984 / NUM_ROWS;
    let portAspect = DEFAULT_PORTRAIT_ASPECT;
    let ready = false;

    let W = window.innerWidth;
    let H = window.innerHeight;
    let DPR = Math.min(window.devicePixelRatio || 1, 2);
    let portW = 450;
    let portH = 600;

    const computePortraitBounds = () => {
      // Full natural portrait framing (~84% viewport height on 1280x720)
      const maxH = H * (W < 640 ? 0.72 : 0.84);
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

    const initRt = lockedTimeRef.current !== null ? lockedTimeRef.current : 0;
    const initReady = initRt >= PHASE2_END;
    const state = {
      revealTime: initRt,
      animTime: 0,
      phaseReported: '',
      camCenterU: initReady ? 0.5 : HERO_FOCAL_U,
      camCenterV: initReady ? 0.5 : HERO_FOCAL_V,
      zoom: initReady ? 1.0 : MACRO_ZOOM,
      macroAmt: initReady ? 0.0 : 1.0,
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
      cursorActive: 0.0,
      clickUV: [0.5, 0.5],
      clickAge: 10.0,
      clickActive: 0.0,
      portalProgress: 0.0,
      portalCapturedStart: false,
      portalStartNow: 0,
      portalStartZoom: 1.0,
      portalStartU: 0.5,
      portalStartV: 0.5,
      lastReportedZoom: initReady ? 1.0 : MACRO_ZOOM,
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
      if (portalExitingRef.current) return;
      if (!state.holdingPress && isInteractiveUiTarget(e.target)) {
        if (state.pointerInside) {
          state.pointerInside = false;
          emitHoverState(false, e.clientX, e.clientY, null);
        }
        return;
      }

      state.cursorClientX = e.clientX;
      state.cursorClientY = e.clientY;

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
      if (portalExitingRef.current) return;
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
      state.clickUV = [state.cursorU, state.cursorV];
      state.clickAge = 0.0;
      state.clickActive = 1.0;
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
      if (portalExitingRef.current) return;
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
      rowPitchV = inst.rowPitchV;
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

      if (portalExitingRef.current) {
        if (!state.portalCapturedStart) {
          state.portalCapturedStart = true;
          state.portalStartNow = now;
          state.portalStartZoom = state.zoom;
          state.portalStartU = state.camCenterU;
          state.portalStartV = state.camCenterV;
          state.holdingPress = false;
          state.pointerInside = false;
        }
        // Strict wall-clock sync with App.jsx 480ms / 1580ms timers regardless of device FPS
        state.portalProgress = clamp((now - state.portalStartNow) / 1500, 0.0, 1.0);
        const portalEase = easeInOutCubic(state.portalProgress);
        state.macroAmt = 0.0;
        state.camCenterU = state.portalStartU + (0.50 - state.portalStartU) * portalEase;
        state.camCenterV = state.portalStartV + (0.46 - state.portalStartV) * portalEase;
        state.zoom = state.portalStartZoom + (2.15 - state.portalStartZoom) * portalEase;
      } else {
        if (state.portalCapturedStart || state.portalProgress > 0) {
          state.portalCapturedStart = false;
          state.portalProgress = 0.0;
        }
        if (rt < PHASE1_END) {
          const driftX = Math.sin(state.animTime * 0.55) * 0.0018;
          const driftY = Math.cos(state.animTime * 0.45) * 0.0014;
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
        } else {
          state.macroAmt += (0.0 - state.macroAmt) * (1 - Math.exp(-dtSmooth * 6.0));
          const desiredZoom = state.holdingPress
            ? Math.max(HOLD_ZOOM, state.userZoomTarget)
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

          const kCam = 1 - Math.exp(-dtSmooth * 5.2);
          state.zoom += (desiredZoom - state.zoom) * kCam;
          state.camCenterU += (desiredU - state.camCenterU) * kCam;
          state.camCenterV += (desiredV - state.camCenterV) * kCam;

          if (Math.abs(state.zoom - state.lastReportedZoom) > 0.03) {
            state.lastReportedZoom = state.zoom;
            callbacksRef.current.onZoomChange?.(state.zoom);
          }
        }
      }

      const targetCursor =
        !portalExitingRef.current && (state.pointerInside || state.holdingPress) ? 1.0 : 0.0;
      const targetPress = !portalExitingRef.current && state.holdingPress ? 1.0 : 0.0;
      state.cursorActive += (targetCursor - state.cursorActive) * (1 - Math.exp(-dt * 8));
      state.pressEnergy += (targetPress - state.pressEnergy) * (1 - Math.exp(-dt * 6));
      if (state.clickActive > 0.5) {
        state.clickAge += dt;
        if (state.clickAge > 1.85) {
          state.clickActive = 0.0;
        }
      }

      const asp = canvas.width / Math.max(1, canvas.height);
      const pProg = state.portalProgress;
      const isPortalActive = pProg > 0.0001;

      gl.disable(gl.DEPTH_TEST);
      gl.depthMask(false);
      if (isPortalActive) {
        gl.clearColor(0.0, 0.0, 0.0, 0.0);
      } else {
        gl.clearColor(0.0196, 0.0118, 0.0431, 1.0);
      }
      gl.clear(gl.COLOR_BUFFER_BIT);

      // Pass 0 & Pass 1: Midnight cosmos backdrop + stars (fades out cleanly across 0.24..0.44 during portal)
      if (pProg < 0.45) {
        gl.disable(gl.BLEND);
        disableAllAttribs();
        gl.useProgram(bgP.prog);
        gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf);
        gl.enableVertexAttribArray(bgLoc.aQuad);
        gl.vertexAttribPointer(bgLoc.aQuad, 2, gl.FLOAT, false, 0, 0);
        gl.uniform1f(bgLoc.uAsp, asp);
        gl.uniform1f(bgLoc.uT, state.animTime);
        gl.uniform1f(bgLoc.uPortalProgress, pProg);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

        const starFade = isPortalActive ? 1.0 - smoothstep(0.24, 0.44, pProg) : 1.0;
        gl.enable(gl.BLEND);
        gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE, gl.ZERO, gl.ONE);
        disableAllAttribs();
        gl.useProgram(starP.prog);
        gl.bindBuffer(gl.ARRAY_BUFFER, starBuf);
        gl.enableVertexAttribArray(starLoc.aPos);
        gl.vertexAttribPointer(starLoc.aPos, 3, gl.FLOAT, false, 24, 0);
        gl.enableVertexAttribArray(starLoc.aMeta);
        gl.vertexAttribPointer(starLoc.aMeta, 3, gl.FLOAT, false, 24, 12);
        gl.uniform1f(starLoc.uT, state.animTime);
        gl.uniform1f(starLoc.uDpr, DPR);
        gl.uniform1f(starLoc.uStarFade, starFade);
        gl.drawArrays(gl.POINTS, 0, starCount);
      }

      // Pass 2: PURE GPU-Instanced Crisp Typography Strokes ONLY (alpha-preserving blend keeps normal mode 100% opaque & identical to f962378)
      if (ready && spriteTex && photoTex && instanceBuf && instanceCount > 0) {
        gl.enable(gl.BLEND);
        gl.blendFuncSeparate(
          gl.SRC_ALPHA,
          gl.ONE_MINUS_SRC_ALPHA,
          gl.ONE,
          gl.ONE_MINUS_SRC_ALPHA
        );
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
        gl.uniform1f(wordLoc.uPortraitAspect, portAspect);
        gl.uniform2f(wordLoc.uCamCenter, state.camCenterU, state.camCenterV);
        gl.uniform1f(wordLoc.uZoom, state.zoom);
        gl.uniform1f(wordLoc.uFocal, CAMERA_FOCAL);
        gl.uniform2f(wordLoc.uCursorUV, state.cursorU, state.cursorV);
        gl.uniform1f(wordLoc.uCursorActive, state.cursorActive);
        gl.uniform1f(wordLoc.uPressEnergy, state.pressEnergy);
        gl.uniform2f(wordLoc.uClickUV, state.clickUV[0], state.clickUV[1]);
        gl.uniform1f(wordLoc.uClickAge, state.clickAge);
        gl.uniform1f(wordLoc.uClickActive, state.clickActive);
        gl.uniform1f(wordLoc.uPortalProgress, pProg);
        gl.uniform1f(wordLoc.uMacroAmt, state.macroAmt);
        gl.uniform1f(wordLoc.uTime, state.animTime);

        gl.uniform1f(wordLoc.uPassBucket, 0.0);
        drawInstanced(gl.TRIANGLES, 0, 6, instanceCount);

        if (
          isPortalActive ||
          state.cursorActive > 0.01 ||
          state.pressEnergy > 0.01 ||
          state.clickActive > 0.5
        ) {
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
      gl.deleteShader(wordP.vs);
      gl.deleteShader(wordP.fs);
      gl.deleteProgram(wordP.prog);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      className={`fixed inset-0 z-10 block h-full w-full bg-transparent ${
        portalExiting ? 'pointer-events-none' : 'cursor-grab active:cursor-grabbing'
      }`}
      style={{ touchAction: 'none' }}
      aria-label="Interactive pure typography 143-language golden portrait"
    />
  );
}
