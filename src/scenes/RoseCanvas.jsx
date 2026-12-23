import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { LOVE_LANGUAGES } from '../data/loveLanguages';
import { disposeSceneResources } from '../utils/webglDispose';

const GOLDEN_ANGLE = 2.399963229728653; // 137.50776 deg
const PETAL_COUNT = 46;
const COALESCE_END_SEC = 2.4;
const BLOOM_START_SEC = 2.4;
const BLOOM_END_SEC = 7.5;
const ZOOM_TRANSITION_SEC = 3.2;
const DIVE_DURATION_SEC = 1.35;

// ---------------------------------------------------------------------------
// 1. Cosmic Midnight-Plum Sky Backdrop Shader (#07030D + subtle #1A0A26 nebula)
// ---------------------------------------------------------------------------
const COSMIC_BG_VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.9999, 1.0);
  }
`;

const COSMIC_BG_FRAGMENT = /* glsl */ `
  precision highp float;
  varying vec2 vUv;

  void main() {
    vec2 p = vUv - 0.5;
    float r = length(p);

    // Deep midnight-plum cosmic sky (#07030D) with ultra-subtle diagonal violet nebula band (#1A0A26)
    vec3 deepCosmic = vec3(0.008, 0.002, 0.015);
    vec3 violetNebula = vec3(0.055, 0.012, 0.095);
    vec3 roseMist = vec3(0.070, 0.010, 0.042);

    float diag = exp(-pow((p.x * 0.72 + p.y * 0.68 - 0.14) * 3.1, 2.0));
    float diag2 = exp(-pow((p.x * 0.65 - p.y * 0.75 + 0.18) * 3.6, 2.0)) * 0.55;
    float centerGlow = exp(-r * r * 3.8) * 0.32;

    vec3 col = deepCosmic + violetNebula * (diag * 0.55 + diag2 * 0.4) + roseMist * centerGlow;
    gl_FragColor = vec4(col, 1.0);
  }
`;

// ---------------------------------------------------------------------------
// 2. 4-Pointed Twinkling Diamond Star Sprites Shader
// ---------------------------------------------------------------------------
const DIAMOND_STAR_VERTEX = /* glsl */ `
  attribute float aSeed;
  attribute float aSize;
  attribute vec3 aColor;
  uniform float uTime;
  uniform float uPixelRatio;
  varying vec3 vColor;
  varying float vTwinkle;

  void main() {
    vColor = aColor;
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    vTwinkle = 0.52 + 0.48 * sin(uTime * (1.4 + aSeed * 2.4) + aSeed * 62.83);
    float ptSize = aSize * uPixelRatio * (6.2 / max(-mvPos.z, 1.0));
    gl_PointSize = clamp(ptSize, 2.0, 26.0 * uPixelRatio);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const DIAMOND_STAR_FRAGMENT = /* glsl */ `
  precision highp float;
  varying vec3 vColor;
  varying float vTwinkle;

  void main() {
    vec2 uv = (gl_PointCoord - 0.5) * 2.0;
    float r = length(uv);
    if (r > 1.0) discard;

    // Crisp 4-pointed diamond star silhouette + pinpoint center sparkle
    float crossX = exp(-abs(uv.y) * 9.5) * exp(-abs(uv.x) * 2.4);
    float crossY = exp(-abs(uv.x) * 9.5) * exp(-abs(uv.y) * 2.4);
    float core = exp(-r * r * 16.0);
    float star = clamp((crossX + crossY) * 0.78 + core * 0.95, 0.0, 1.0) * (1.0 - smoothstep(0.72, 1.0, r));

    if (star < 0.01) discard;
    gl_FragColor = vec4(vColor * (0.95 + 0.35 * core), star * vTwinkle * 0.92);
  }
`;

// ---------------------------------------------------------------------------
// 3. Glowing Mint-Emerald Particle Cloud Shader (Stem, Calyx, 3 Leaves)
//    Coalesces smoothly from dispersed stardust mist (0.0s -> 2.4s)
// ---------------------------------------------------------------------------
const EMERALD_PARTICLE_VERTEX = /* glsl */ `
  attribute vec3 aDisperse;
  attribute float aSeed;
  attribute float aSize;
  attribute float aEdge; // 1 = bright glowing leaf/stem rim, 0 = interior lamina

  uniform float uTime;
  uniform float uCoalesce;
  uniform float uPixelRatio;

  varying float vEdge;
  varying float vTwinkle;
  varying float vCoalesce;

  void main() {
    vEdge = aEdge;
    vCoalesce = uCoalesce;

    float ease = 1.0 - pow(1.0 - clamp(uCoalesce, 0.0, 1.0), 3.0);
    vec3 pos = mix(position + aDisperse, position, ease);

    // Subtle organic botanical sway
    float sway = sin(uTime * 0.95 + pos.y * 1.4) * 0.018 * clamp((pos.y + 2.2) * 0.4, 0.0, 1.0);
    pos.x += sway;
    pos.z += cos(uTime * 0.8 + aSeed * 18.0) * 0.008 * (1.0 - ease * 0.65);

    vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
    vTwinkle = 0.68 + 0.32 * sin(uTime * (2.2 + aSeed * 2.6) + aSeed * 50.0);

    float depthScale = 5.6 / max(-mvPos.z, 0.8);
    float sizePx = aSize * uPixelRatio * depthScale * (1.0 + (1.0 - ease) * 0.45);
    gl_PointSize = clamp(sizePx, 1.4, 9.5 * uPixelRatio);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const EMERALD_PARTICLE_FRAGMENT = /* glsl */ `
  precision highp float;
  varying float vEdge;
  varying float vTwinkle;
  varying float vCoalesce;

  void main() {
    float d = length((gl_PointCoord - 0.5) * 2.0);
    if (d > 1.0) discard;
    float dotGlow = exp(-d * d * 4.5) * (1.0 - smoothstep(0.68, 1.0, d));

    // Linear-calibrated luminous mint-emerald / teal-green (#1FB88A -> #3AF2B8 -> #78FFD6)
    vec3 deepTeal = vec3(0.018, 0.44, 0.24);
    vec3 mintEmerald = vec3(0.055, 0.84, 0.48);
    vec3 brightMint = vec3(0.28, 0.98, 0.68);

    vec3 col = mix(deepTeal, mintEmerald, 0.4 + 0.6 * vEdge);
    col = mix(col, brightMint, smoothstep(0.65, 1.0, vEdge) * 0.72);

    float alpha = dotGlow * mix(0.45, 0.86, vEdge) * vTwinkle * (0.35 + 0.65 * vCoalesce);
    if (alpha < 0.005) discard;
    gl_FragColor = vec4(col * (0.85 + 0.45 * vEdge), alpha);
  }
`;

// ---------------------------------------------------------------------------
// 4. Spiraling Rose-Gold Stardust Trail & Bud Coalescing Mist Shader
// ---------------------------------------------------------------------------
const SPIRAL_DUST_VERTEX = /* glsl */ `
  attribute float aSeed;
  attribute float aSize;
  attribute float aTone;
  attribute float aPhase;

  uniform float uTime;
  uniform float uPixelRatio;

  varying float vTone;
  varying float vAlpha;

  void main() {
    vTone = aTone;
    vec3 pos = position;
    // Gentle helical drift along the trail
    float drift = sin(uTime * 0.9 + aPhase * 6.283) * 0.032;
    pos.x += drift;
    pos.y += cos(uTime * 0.7 + aSeed * 31.0) * 0.025;
    pos.z += sin(uTime * 0.8 + aSeed * 19.0) * 0.032;

    vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
    vAlpha = 0.35 + 0.65 * (0.5 + 0.5 * sin(uTime * (2.4 + aSeed * 3.0) + aSeed * 62.0));
    gl_PointSize = clamp(aSize * uPixelRatio * (5.5 / max(-mvPos.z, 0.8)), 1.2, 8.5 * uPixelRatio);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const SPIRAL_DUST_FRAGMENT = /* glsl */ `
  precision highp float;
  varying float vTone;
  varying float vAlpha;
  uniform float uOpacity;

  void main() {
    float d = length((gl_PointCoord - 0.5) * 2.0);
    if (d > 1.0) discard;
    float bokeh = exp(-d * d * 4.8) * (1.0 - smoothstep(0.66, 1.0, d));
    vec3 rosePink = vec3(0.95, 0.24, 0.50);
    vec3 champagne = vec3(1.00, 0.72, 0.44);
    vec3 blushWhite = vec3(1.00, 0.82, 0.90);
    vec3 col = mix(rosePink, mix(champagne, blushWhite, 0.5), vTone);
    gl_FragColor = vec4(col * 1.15, bokeh * vAlpha * uOpacity);
  }
`;

// ---------------------------------------------------------------------------
// 5. Typography-Textured Curved Rose Petal Shader (THE HERO VISUAL)
//    Deep dark burgundy-black base (#0D030A -> #1E0514, ~90% opaque) so back-petal text
//    NEVER bleeds through; razor-sharp glowing pink-white 143-language rows + rim sparkle!
// ---------------------------------------------------------------------------
const TYPO_PETAL_VERTEX = /* glsl */ `
  uniform float uTime;
  uniform float uBloom;
  uniform float uCoalesce;
  uniform float uTier;
  uniform float uPetalSeed;

  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying vec3 vNormalW;

  void main() {
    vUv = uv;
    vec3 pos = position;
    vec3 norm = normal;

    // Gentle reflexed lip curl as the rose blooms open (never flattens into umbrella)
    float lipMask = smoothstep(0.56, 1.0, uv.y);
    float edgeMask = 0.58 + 0.42 * abs(uv.x * 2.0 - 1.0);
    float curlStrength = uBloom * (0.032 + uTier * 0.115);

    pos.z += lipMask * lipMask * curlStrength * edgeMask;
    pos.y -= lipMask * lipMask * lipMask * curlStrength * 0.34;

    // Subtle organic breathing
    pos.z += sin(uTime * 1.05 + uPetalSeed * 6.283 + uv.x * 2.2) * 0.007 * uv.y * uBloom;

    // Slight coalesce expansion from bud mist during 0.0s -> 2.4s
    float coalEase = 1.0 - pow(1.0 - clamp(uCoalesce, 0.0, 1.0), 3.0);
    pos *= mix(0.72, 1.0, coalEase);

    norm = normalize(norm + vec3(0.0, lipMask * curlStrength * 2.0, -lipMask * curlStrength * 0.9));

    vec4 wp = modelMatrix * vec4(pos, 1.0);
    vWorldPos = wp.xyz;
    vNormalW = normalize(mat3(modelMatrix) * norm);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const TYPO_PETAL_FRAGMENT = /* glsl */ `
  precision highp float;

  uniform sampler2D uTextMap;
  uniform float uTier;
  uniform float uCoalesce;
  uniform float uTime;
  uniform float uCoreGlow;

  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying vec3 vNormalW;

  void main() {
    vec3 N = normalize(vNormalW);
    if (!gl_FrontFacing) N = -N;
    vec3 V = normalize(cameraPosition - vWorldPos);

    // 1. Deep dark burgundy-black petal velvet base (#0D030A -> #1E0514) — high opacity prevents back bleed-through!
    vec3 darkBase = vec3(0.012, 0.001, 0.007);     // #0D030A linear
    vec3 burgundyBody = vec3(0.042, 0.003, 0.018); // #1E0514 linear
    vec3 crimsonEdge = vec3(0.420, 0.030, 0.125);  // #C9386B linear soft edge tint

    float topGrad = smoothstep(0.12, 0.96, vUv.y);
    float sideEdge = abs(vUv.x * 2.0 - 1.0);
    float rimProx = max(smoothstep(0.84, 1.0, vUv.y), smoothstep(0.84, 1.0, sideEdge) * smoothstep(0.18, 0.65, vUv.y));

    vec3 petalBase = mix(darkBase, burgundyBody, topGrad);
    petalBase = mix(petalBase, crimsonEdge, rimProx * 0.42);

    // 2. Sample razor-sharp 2048x2048 143-language glowing typography texture
    vec4 textSample = texture2D(uTextMap, vUv);
    float textMask = textSample.a;

    // Luminous sakura-pink -> white-blush calligraphy gradient across petal surface
    vec3 sakuraPink = vec3(0.95, 0.16, 0.42);  // #FF6FA8 linear
    vec3 blushPink  = vec3(1.00, 0.46, 0.68);  // #FFB3D6 linear
    vec3 whiteBlush = vec3(1.00, 0.86, 0.93);  // #FFF0F6 linear

    float sparkleWave = 0.88 + 0.12 * sin(vUv.x * 28.0 + vUv.y * 22.0 + uTime * 1.8);
    vec3 textTint = mix(sakuraPink, blushPink, smoothstep(0.15, 0.78, vUv.y));
    textTint = mix(textTint, whiteBlush, smoothstep(0.72, 0.98, vUv.y) * 0.65);

    // Preserve canvas per-phrase brightness/highlight variation (Urdu, Japanese, I love you glow brightest!)
    vec3 textGlow = mix(textTint, textSample.rgb * 1.15, 0.45) * (0.95 + 0.35 * rimProx) * sparkleWave;

    // 3. Delicate glowing rose rim outline along the curved petal lip (signature beaded-starlight contour!)
    float fresnel = pow(1.0 - max(dot(N, V), 0.0), 2.8);
    float upperRimLine = smoothstep(0.93, 0.995, vUv.y) * (1.0 - smoothstep(0.995, 1.0, vUv.y) * 0.3);
    float sideRimLine = smoothstep(0.94, 0.995, sideEdge) * smoothstep(0.22, 0.72, vUv.y);
    float edgeContour = max(upperRimLine, sideRimLine * 0.72);
    vec3 rimGlow = mix(blushPink, whiteBlush, 0.55) * (edgeContour * 0.82 + fresnel * 0.32 * topGrad);

    // Subtle deep rose center ember (warms during Step Inside dive)
    float coreProx = exp(-length(vWorldPos - vec3(0.0, 0.25, 0.0)) * 3.0);
    vec3 innerEmber = vec3(0.85, 0.18, 0.38) * coreProx * (0.14 + uCoreGlow * 0.65);

    vec3 finalCol = mix(petalBase, textGlow, clamp(textMask * 1.15, 0.0, 1.0)) + rimGlow + innerEmber;

    // High base opacity (~0.90) keeps foreground petal text crystal-clear without back-petal clutter!
    float coalAlpha = smoothstep(0.05, 0.85, uCoalesce);
    float edgeFeather = 1.0 - smoothstep(0.985, 1.0, vUv.y) * 0.25;
    float baseAlpha = mix(0.86, 0.93, 1.0 - uTier * 0.35);
    float alpha = clamp(max(baseAlpha, textMask) * coalAlpha * edgeFeather, 0.0, 0.96);
    if (alpha < 0.01) discard;

    gl_FragColor = vec4(finalCol, alpha);
  }
`;

/**
 * Generates an organically cupped, upright sculpted rose petal BufferGeometry
 * with clean UV mapping (vUv.x across width, vUv.y from base to lip) so curved rows of text
 * follow the exact botanical contour of every petal!
 */
function createTypographyPetalGeometry(tierFrac, widthScale, heightScale, cupSpan) {
  const segU = 22;
  const segV = 24;
  const positions = [];
  const uvs = [];
  const indices = [];

  for (let iv = 0; iv <= segV; iv += 1) {
    const v = iv / segV;

    // Lush obovate rose petal profile (narrow base -> full rounded upper crown)
    const baseTaper = Math.pow(Math.sin(Math.pow(v, 0.62) * Math.PI * 0.94), 0.70);
    const upperFull = 0.26 + 0.80 * THREE.MathUtils.smoothstep(v, 0.0, 0.54);
    const halfWidth = widthScale * baseTaper * upperFull;

    const y = v * heightScale * (1.0 - 0.07 * v * v);
    const bellyBow = Math.sin(v * Math.PI * 0.88) * (0.13 + tierFrac * 0.15);
    const wrapRadius = Math.max(0.14, halfWidth / Math.max(0.32, cupSpan));

    for (let iu = 0; iu <= segU; iu += 1) {
      const uNorm = iu / segU;
      const u = uNorm * 2.0 - 1.0;

      const theta = u * cupSpan * (0.42 + 0.58 * baseTaper);
      const x = Math.sin(theta) * wrapRadius;
      const cupZ = (Math.cos(theta) - 1.0) * wrapRadius * (0.76 - tierFrac * 0.16);

      // Subtle rose-petal crown wave
      const crownWave = Math.pow(v, 2.8) * (0.025 * Math.cos(u * Math.PI) - 0.012 * Math.cos(u * Math.PI * 2.0));
      const z = bellyBow + cupZ + Math.pow(v, 2.1) * (0.035 + tierFrac * 0.05) * (u * u);

      positions.push(x, y + crownWave, z);
      uvs.push(uNorm, v);
    }
  }

  const stride = segU + 1;
  for (let iv = 0; iv < segV; iv += 1) {
    for (let iu = 0; iu < segU; iu += 1) {
      const a = iv * stride + iu;
      const b = a + 1;
      const c = (iv + 1) * stride + iu;
      const d = c + 1;
      indices.push(a, b, c);
      indices.push(b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Generates ultra-crisp 2048x2048 high-DPI petal typography CanvasTextures filled with
 * ~38 densely packed, neatly aligned curved rows of "I love you" across all 143 languages.
 * Hero variation 0 highlights Urdu, Japanese, I love you, Je t'aime, Arabic, Te amo, and Ich liebe dich
 * across the visible upper-mid hero petal zone!
 */
function createPetalTypographyTexture(variantIdx, maxAniso) {
  const size = 2048;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, size, size);
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';

  const heroCodes = ['ur', 'ja', 'en', 'fr', 'ar', 'es', 'de'];
  const heroEntries = heroCodes
    .map((c) => LOVE_LANGUAGES.find((e) => e.code === c))
    .filter(Boolean);

  // Rotate starting offset per texture variant so adjacent petals showcase all 143 languages organically
  const startOffset = (variantIdx * 47) % LOVE_LANGUAGES.length;
  let langCursor = startOffset;

  const rowCount = 38;
  const rowStep = (size - 56) / rowCount;

  // Fine luminous horizontal thread lines very subtly evoking woven calligraphy rows
  ctx.strokeStyle = 'rgba(255, 179, 214, 0.08)';
  ctx.lineWidth = 1;

  for (let row = 0; row < rowCount; row += 1) {
    // Remember Canvas y=0 maps to vUv.y = 1.0 (upper visible petal lip!) with flipY=true!
    const y = 34 + row * rowStep;
    const isHeroBand = row >= 4 && row <= 20;

    ctx.beginPath();
    ctx.moveTo(0, y + rowStep * 0.48);
    ctx.lineTo(size, y + rowStep * 0.48);
    ctx.stroke();

    // Gentle staggered horizontal starting phase per row
    let x = -((row * 137 + variantIdx * 211) % 180);
    let heroSlotCounter = 0;

    while (x < size + 40) {
      let item;
      let isHeroSpotlight = false;

      // Seed hero languages prominently across the upper visible half of the petal (so zoom-in shows them immediately!)
      if (isHeroBand && (row + heroSlotCounter + variantIdx) % 3 === 0) {
        item = heroEntries[(row + heroSlotCounter + variantIdx) % heroEntries.length];
        isHeroSpotlight = true;
      } else {
        item = LOVE_LANGUAGES[langCursor % LOVE_LANGUAGES.length];
        langCursor += 1;
      }
      heroSlotCounter += 1;

      const isUrdu = item.script === 'urdu';
      const isJp = item.script === 'jp';
      const isArabic = item.script === 'arabic';

      let fontSize = isHeroSpotlight ? 34 : 25 + ((row + heroSlotCounter) % 3) * 4;
      let fontSpec = `500 ${fontSize}px "Cormorant Garamond", "Plus Jakarta Sans", Georgia, serif`;
      let yNudge = 0;

      if (isUrdu) {
        fontSize = isHeroSpotlight ? 31 : 25;
        fontSpec = `600 ${fontSize}px "Noto Nastaliq Urdu", serif`;
        yNudge = -3;
      } else if (isJp) {
        fontSize = isHeroSpotlight ? 36 : 28;
        fontSpec = `500 ${fontSize}px "Noto Serif JP", serif`;
      } else if (isArabic) {
        fontSize = isHeroSpotlight ? 34 : 26;
        fontSpec = `600 ${fontSize}px "Noto Nastaliq Urdu", "Segoe UI", serif`;
      } else if ((row + heroSlotCounter) % 2 === 0) {
        fontSpec = `italic 500 ${fontSize}px "Cormorant Garamond", Georgia, serif`;
      }

      ctx.font = fontSpec;
      const metrics = ctx.measureText(item.phrase);
      const wordW = Math.max(48, metrics.width);

      // Luminous white-blush -> sakura-pink variation across phrases
      if (isHeroSpotlight) {
        ctx.fillStyle = '#FFF4F9';
        ctx.shadowColor = 'rgba(255, 145, 198, 0.92)';
        ctx.shadowBlur = 10;
      } else if ((row + heroSlotCounter) % 3 === 0) {
        ctx.fillStyle = '#FFD1E6';
        ctx.shadowColor = 'rgba(255, 111, 168, 0.65)';
        ctx.shadowBlur = 6;
      } else {
        ctx.fillStyle = '#FF8CBD';
        ctx.shadowColor = 'rgba(230, 80, 145, 0.45)';
        ctx.shadowBlur = 4;
      }

      ctx.fillText(item.phrase, x, y + yNudge);

      // Delicate glowing micro-dot separator
      const dotX = x + wordW + 18;
      ctx.shadowBlur = 0;
      ctx.fillStyle = 'rgba(255, 224, 240, 0.55)';
      ctx.beginPath();
      ctx.arc(dotX, y, 2.2, 0, Math.PI * 2);
      ctx.fill();

      x = dotX + 18;
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Builds the dense luminous mint-emerald particle cloud for:
 * - Slender S-curved stem
 * - Calyx & 5 pointed sepals right under the rosebud
 * - 3 distinct sculpted pointed rose leaves (upper-right, mid-left, lower-right)
 */
function buildEmeraldStemAndLeavesGeometry() {
  const positions = [];
  const disperses = [];
  const seeds = [];
  const sizes = [];
  const edges = [];

  let rng = 1432026;
  const rand = () => {
    rng = (rng * 1664525 + 1013904223) >>> 0;
    return rng / 4294967296;
  };

  const pushPoint = (x, y, z, edgeVal, sizeVal) => {
    positions.push(x, y, z);
    const th = rand() * Math.PI * 2;
    const rad = 0.55 + rand() * 1.45;
    disperses.push(Math.cos(th) * rad, (rand() - 0.45) * 1.6, Math.sin(th) * rad);
    seeds.push(rand());
    sizes.push(sizeVal);
    edges.push(edgeVal);
  };

  // 1. Slender S-curved rose stem (y: -2.18 -> -0.04)
  const stemCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.0, -0.04, 0.0),
    new THREE.Vector3(-0.045, -0.58, 0.02),
    new THREE.Vector3(-0.055, -1.16, -0.02),
    new THREE.Vector3(0.04, -1.72, 0.01),
    new THREE.Vector3(0.01, -2.18, 0.0),
  ]);

  const stemCount = 980;
  for (let i = 0; i < stemCount; i += 1) {
    const u = i / (stemCount - 1);
    const pt = stemCurve.getPoint(u);
    const rTube = THREE.MathUtils.lerp(0.036, 0.015, u);
    const ang = rand() * Math.PI * 2;
    const radial = Math.pow(rand(), 0.35) * rTube;
    const isRim = radial > rTube * 0.65 ? 1.0 : 0.45;
    pushPoint(
      pt.x + Math.cos(ang) * radial,
      pt.y + (rand() - 0.5) * 0.015,
      pt.z + Math.sin(ang) * radial,
      isRim,
      1.6 + rand() * 1.9
    );
  }

  // 2. Calyx bulb & 5 slender pointed sepals under the rosebud
  for (let s = 0; s < 5; s += 1) {
    const az = (s / 5) * Math.PI * 2 + 0.35;
    const cosA = Math.cos(az);
    const sinA = Math.sin(az);
    for (let j = 0; j < 90; j += 1) {
      const v = rand();
      const spread = 0.05 + v * 0.44;
      const drop = -0.04 - Math.pow(v, 1.45) * 0.16 + Math.sin(v * Math.PI) * 0.045;
      const halfW = 0.055 * (1.0 - v) * Math.sin(Math.pow(v, 0.5) * Math.PI);
      const u = (rand() * 2 - 1) * halfW;
      const px = cosA * spread - sinA * u;
      const pz = sinA * spread + cosA * u;
      const edge = Math.abs(u) > halfW * 0.65 || v > 0.78 ? 1.0 : 0.5;
      pushPoint(px, drop, pz, edge, 1.5 + rand() * 1.8);
    }
  }

  // 3. Three distinct sculpted pointed rose leaves matching reference (upper-right, mid-left, lower-right)
  const leaves = [
    { uStem: 0.28, dirX: 1, len: 0.94, maxW: 0.28, pitch: 0.24, yaw: -0.18, count: 780 }, // larger upper-right
    { uStem: 0.52, dirX: -1, len: 0.80, maxW: 0.24, pitch: 0.06, yaw: 0.22, count: 680 }, // medium mid-left
    { uStem: 0.76, dirX: 1, len: 0.56, maxW: 0.16, pitch: 0.48, yaw: -0.12, count: 520 }, // smaller lower-right
  ];

  leaves.forEach((leaf) => {
    const origin = stemCurve.getPoint(leaf.uStem);
    for (let i = 0; i < leaf.count; i += 1) {
      const v = Math.pow(rand(), 0.88); // 0 = stem attach, 1 = sharp pointed leaf tip
      const widthEnv = Math.sin(Math.pow(v, 0.68) * Math.PI) * leaf.maxW;
      // Concentrate particles nicely along leaf border & central midrib vein for razor-crisp botanical leaf look!
      const roll = rand();
      let uFrac;
      let edgeVal;
      if (roll < 0.28) {
        uFrac = (rand() < 0.5 ? -1 : 1) * (0.86 + rand() * 0.14);
        edgeVal = 1.0;
      } else if (roll < 0.42) {
        uFrac = (rand() - 0.5) * 0.14;
        edgeVal = 0.85;
      } else {
        uFrac = rand() * 2 - 1;
        edgeVal = 0.32 + Math.abs(uFrac) * 0.45;
      }

      const localX = v * leaf.len;
      const archY = Math.sin(v * Math.PI * 0.85) * 0.14 + v * leaf.pitch * leaf.len * 0.48 - v * v * 0.08;
      const bladeW = uFrac * widthEnv;
      // Tilt leaf blade ~42 deg toward camera so broad luminous emerald particle leaves read lush from side-profile AND top-down!
      const bladeRoll = 0.74;
      const tiltedY = bladeW * Math.sin(bladeRoll) + (1.0 - uFrac * uFrac) * -0.025;
      const tiltedZ = bladeW * Math.cos(bladeRoll);

      // Orient left or right + subtle 3D yaw
      const rx = localX * leaf.dirX;
      const cosY = Math.cos(leaf.yaw);
      const sinY = Math.sin(leaf.yaw);
      const wx = origin.x + rx * cosY - tiltedZ * sinY;
      const wz = origin.z + rx * sinY + tiltedZ * cosY;
      const wy = origin.y + archY + tiltedY;

      pushPoint(wx, wy, wz, edgeVal, 1.5 + rand() * 2.0);
    }
  });

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('aDisperse', new THREE.Float32BufferAttribute(disperses, 3));
  geo.setAttribute('aSeed', new THREE.Float32BufferAttribute(seeds, 1));
  geo.setAttribute('aSize', new THREE.Float32BufferAttribute(sizes, 1));
  geo.setAttribute('aEdge', new THREE.Float32BufferAttribute(edges, 1));
  return geo;
}

/**
 * Builds the single graceful spiraling rose-gold stardust trail curving up around stem & rose.
 */
function buildSpiralStardustGeometry(count = 540) {
  const positions = new Float32Array(count * 3);
  const seeds = new Float32Array(count);
  const sizes = new Float32Array(count);
  const tones = new Float32Array(count);
  const phases = new Float32Array(count);

  let rng = 998877;
  const rand = () => {
    rng = (rng * 1664525 + 1013904223) >>> 0;
    return rng / 4294967296;
  };

  for (let i = 0; i < count; i += 1) {
    const t = i / (count - 1);
    const angle = -0.6 + t * Math.PI * 2.45;
    const radius = 0.85 + Math.sin(t * Math.PI) * 0.65;
    const y = -1.95 + t * 2.95;
    const spread = 0.04 + (1.0 - Math.abs(t - 0.5) * 1.4) * 0.14;

    positions[i * 3] = Math.cos(angle) * radius + (rand() - 0.5) * spread;
    positions[i * 3 + 1] = y + (rand() - 0.5) * spread;
    positions[i * 3 + 2] = Math.sin(angle) * radius + (rand() - 0.5) * spread;

    seeds[i] = rand();
    sizes[i] = 1.2 + Math.pow(rand(), 1.6) * 2.8;
    tones[i] = rand();
    phases[i] = t;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));
  geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
  geo.setAttribute('aTone', new THREE.BufferAttribute(tones, 1));
  geo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
  return geo;
}

/**
 * Builds crisp 4-pointed diamond cosmic star sprites scattered in depth.
 */
function buildDiamondStarfieldGeometry(count = 155) {
  const positions = new Float32Array(count * 3);
  const seeds = new Float32Array(count);
  const sizes = new Float32Array(count);
  const colors = new Float32Array(count * 3);

  const palette = [
    [1.0, 0.96, 0.98], // crisp star white
    [1.0, 0.82, 0.58], // warm champagne
    [0.72, 0.86, 1.0], // pale starlight blue
    [1.0, 0.62, 0.80], // soft rose
  ];

  let rng = 445566;
  const rand = () => {
    rng = (rng * 1664525 + 1013904223) >>> 0;
    return rng / 4294967296;
  };

  for (let i = 0; i < count; i += 1) {
    const r = 4.2 + rand() * 10.0;
    const th = rand() * Math.PI * 2;
    const phi = Math.acos(2 * rand() - 1);
    positions[i * 3] = r * Math.sin(phi) * Math.cos(th);
    positions[i * 3 + 1] = r * Math.cos(phi) * 0.75;
    positions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(th) - 2.5;

    seeds[i] = rand();
    // Mix of crisp hero 4-pointed diamond stars and subtle pinpoint stars
    sizes[i] = rand() < 0.24 ? 5.8 + rand() * 6.5 : 1.8 + rand() * 2.6;
    const c = palette[Math.floor(rand() * palette.length)];
    colors[i * 3] = c[0];
    colors[i * 3 + 1] = c[1];
    colors[i * 3 + 2] = c[2];
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));
  geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
  geo.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));
  return geo;
}

export default function RoseCanvas({
  isZoomed,
  isDiving,
  lockedTime = null,
  onBloomComplete,
  onTimeTick,
}) {
  const containerRef = useRef(null);
  const zoomedRef = useRef(isZoomed);
  const divingRef = useRef(isDiving);
  const bloomCompleteRef = useRef(onBloomComplete);
  const timeTickRef = useRef(onTimeTick);

  zoomedRef.current = isZoomed;
  divingRef.current = isDiving;
  bloomCompleteRef.current = onBloomComplete;
  timeTickRef.current = onTimeTick;

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return undefined;

    let disposed = false;
    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;
    const aspect = width / height;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    const calcPortraitScale = (a) => (a < 0.85 ? 1.24 : 1.0);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#07030D');

    const camera = new THREE.PerspectiveCamera(40, aspect, 0.06, 80);

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    });
    renderer.setPixelRatio(dpr);
    renderer.setSize(width, height);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.domElement.style.touchAction = 'none';
    renderer.domElement.style.cursor = 'grab';
    container.appendChild(renderer.domElement);

    const maxAniso = Math.min(renderer.capabilities.getMaxAnisotropy(), 8);

    // Calibrated bloom: delicate pink starlight on dark velvet, ZERO white blowout!
    const composer = new EffectComposer(renderer);
    composer.setPixelRatio(dpr);
    composer.setSize(width, height);

    const renderPass = new RenderPass(scene, camera);
    const bloomPass = new UnrealBloomPass(new THREE.Vector2(width, height), 0.42, 0.50, 0.42);
    const outputPass = new OutputPass();
    composer.addPass(renderPass);
    composer.addPass(bloomPass);
    composer.addPass(outputPass);

    // -----------------------------------------------------------------------
    // 1. Cosmic Midnight-Plum Nebula Backdrop + 4-Pointed Diamond Star Sprites
    // -----------------------------------------------------------------------
    const bgQuad = new THREE.Mesh(
      new THREE.PlaneGeometry(2, 2),
      new THREE.ShaderMaterial({
        vertexShader: COSMIC_BG_VERTEX,
        fragmentShader: COSMIC_BG_FRAGMENT,
        depthWrite: false,
        depthTest: false,
      })
    );
    bgQuad.frustumCulled = false;
    bgQuad.renderOrder = -10;
    scene.add(bgQuad);

    const starGeo = buildDiamondStarfieldGeometry(155);
    const starMat = new THREE.ShaderMaterial({
      vertexShader: DIAMOND_STAR_VERTEX,
      fragmentShader: DIAMOND_STAR_FRAGMENT,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: dpr },
      },
    });
    const starField = new THREE.Points(starGeo, starMat);
    scene.add(starField);

    // -----------------------------------------------------------------------
    // 2. Master Interactive Rose Assembly (Emerald Stem/Leaves + 46 Typography Petals + Spiral Dust)
    // -----------------------------------------------------------------------
    const roseRoot = new THREE.Group();
    roseRoot.position.set(0, 0.56, 0);
    scene.add(roseRoot);

    // Luminous mint-emerald particle cloud stem, calyx & 3 sculpted leaves
    const emeraldGeo = buildEmeraldStemAndLeavesGeometry();
    const emeraldMat = new THREE.ShaderMaterial({
      vertexShader: EMERALD_PARTICLE_VERTEX,
      fragmentShader: EMERALD_PARTICLE_FRAGMENT,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uCoalesce: { value: 0 },
        uPixelRatio: { value: dpr },
      },
    });
    const emeraldPoints = new THREE.Points(emeraldGeo, emeraldMat);
    roseRoot.add(emeraldPoints);

    // Spiraling rose-gold stardust trail curling gently around stem & rose
    const spiralGeo = buildSpiralStardustGeometry(540);
    const spiralMat = new THREE.ShaderMaterial({
      vertexShader: SPIRAL_DUST_VERTEX,
      fragmentShader: SPIRAL_DUST_FRAGMENT,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: dpr },
        uOpacity: { value: 0.78 },
      },
    });
    const spiralTrail = new THREE.Points(spiralGeo, spiralMat);
    roseRoot.add(spiralTrail);

    // -----------------------------------------------------------------------
    // 3. 46 Upright-to-Blooming Typography-Textured Rose Petals across 6 Tiers
    // -----------------------------------------------------------------------
    const petalGroup = new THREE.Group();
    roseRoot.add(petalGroup);

    const tierGeos = [
      createTypographyPetalGeometry(0.0, 0.22, 0.56, 1.02), // Tier 1: tight inner spiral heart
      createTypographyPetalGeometry(0.2, 0.30, 0.62, 0.92), // Tier 2: inner cup
      createTypographyPetalGeometry(0.4, 0.39, 0.68, 0.80), // Tier 3: mid-inner
      createTypographyPetalGeometry(0.6, 0.48, 0.73, 0.70), // Tier 4: mid-outer
      createTypographyPetalGeometry(0.8, 0.56, 0.78, 0.60), // Tier 5: sweeping outer
      createTypographyPetalGeometry(1.0, 0.64, 0.82, 0.52), // Tier 6: lush framing outer bowl
    ];

    const petalItems = [];
    const petalTextures = [];

    for (let i = 0; i < PETAL_COUNT; i += 1) {
      const f = i / (PETAL_COUNT - 1); // 0 = innermost heart -> 1 = outermost petal
      const tierIdx = Math.min(5, Math.floor(f * 6));
      const azimuth = i * GOLDEN_ANGLE;

      // Compact botanical phyllotaxis core -> lush 3D rose bowl (NO umbrella!)
      const baseRadius = 0.04 + Math.pow(f, 1.15) * 0.25;
      const baseY = 0.16 - Math.pow(f, 0.95) * 0.20;

      // Upright tulip-rose bud at t=2.4s -> rich multi-layered 3D rose bowl at t=7.5s (max ~60 deg, never flat!)
      const closedTilt = 0.04 + f * 0.26;
      const openTilt = 0.10 + Math.pow(f, 0.86) * 0.94;

      const petalMat = new THREE.ShaderMaterial({
        vertexShader: TYPO_PETAL_VERTEX,
        fragmentShader: TYPO_PETAL_FRAGMENT,
        side: THREE.DoubleSide,
        transparent: true,
        depthWrite: true,
        uniforms: {
          uTextMap: { value: null },
          uTime: { value: 0 },
          uBloom: { value: 0 },
          uCoalesce: { value: 0 },
          uTier: { value: f },
          uPetalSeed: { value: (i * 0.37) % 1.0 },
          uCoreGlow: { value: 0 },
        },
      });

      const azHolder = new THREE.Group();
      azHolder.rotation.y = azimuth;

      const pivot = new THREE.Group();
      pivot.position.set(0, baseY, baseRadius);
      pivot.rotation.x = closedTilt;

      const mesh = new THREE.Mesh(tierGeos[tierIdx], petalMat);
      const s = 0.94 + ((i * 17) % 5) * 0.024;
      mesh.scale.set(s, s, s);
      mesh.rotation.z = (((i * 11) % 7) - 3) * 0.014;
      pivot.add(mesh);
      azHolder.add(pivot);
      petalGroup.add(azHolder);

      petalItems.push({
        pivot,
        mat: petalMat,
        variant: i % 3,
        f,
        closedTilt,
        openTilt,
        // Layer-by-layer bloom wave: outer tiers begin unfurling first, inner heart follows gracefully
        delay: (1.0 - f) * 0.32,
      });
    }

    // Explicitly preload Noto Nastaliq Urdu, Noto Serif JP & Cormorant Garamond BEFORE painting 2048x2048 petal textures!
    (async () => {
      try {
        if (document.fonts && typeof document.fonts.load === 'function') {
          await Promise.allSettled([
            document.fonts.load('500 32px "Cormorant Garamond"'),
            document.fonts.load('italic 500 32px "Cormorant Garamond"'),
            document.fonts.load('600 31px "Noto Nastaliq Urdu"', '\u0645\u06CC\u06BA \u062A\u0645 \u0633\u06D2 \u0645\u062D\u0628\u062A \u06A9\u0631\u062A\u0627 \u06C1\u0648\u06BA'),
            document.fonts.load('500 36px "Noto Serif JP"', '\u611B\u3057\u3066\u308B'),
            document.fonts.ready,
          ]);
        }
      } catch {
        // continue with available fallback fonts
      }
      if (disposed) return;

      for (let v = 0; v < 3; v += 1) {
        petalTextures.push(createPetalTypographyTexture(v, maxAniso));
      }
      for (let i = 0; i < petalItems.length; i += 1) {
        const item = petalItems[i];
        item.mat.uniforms.uTextMap.value = petalTextures[item.variant];
      }
    })();

    // -----------------------------------------------------------------------
    // 4. 360° Inertial Orbit Drag + Wheel/Pinch Zoom Interaction
    // -----------------------------------------------------------------------
    const orbit = {
      isDragging: false,
      lastX: 0,
      lastY: 0,
      rotY: 0.0,
      rotX: 0.0,
      velY: 0,
      velX: 0,
      userZoomOffset: 0, // wheel/pinch zoom offset (-2.5 .. +1.5)
      pinchDist: 0,
    };

    const activePointers = new Map();

    const onPointerDown = (e) => {
      if (divingRef.current) return;
      activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (activePointers.size === 1) {
        orbit.isDragging = true;
        orbit.lastX = e.clientX;
        orbit.lastY = e.clientY;
        orbit.velY = 0;
        orbit.velX = 0;
        renderer.domElement.style.cursor = 'grabbing';
      } else if (activePointers.size === 2) {
        orbit.isDragging = false;
        const pts = Array.from(activePointers.values());
        orbit.pinchDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      }
      renderer.domElement.setPointerCapture?.(e.pointerId);
    };

    const onPointerMove = (e) => {
      if (divingRef.current || !activePointers.has(e.pointerId)) return;
      activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

      if (activePointers.size === 2) {
        const pts = Array.from(activePointers.values());
        const nextDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
        const delta = orbit.pinchDist - nextDist;
        orbit.pinchDist = nextDist;
        orbit.userZoomOffset = THREE.MathUtils.clamp(orbit.userZoomOffset + delta * 0.009, -2.6, 1.4);
        return;
      }

      if (!orbit.isDragging) return;
      const dx = e.clientX - orbit.lastX;
      const dy = e.clientY - orbit.lastY;
      orbit.lastX = e.clientX;
      orbit.lastY = e.clientY;

      orbit.velY = dx * 0.0065;
      orbit.velX = dy * 0.0052;
      orbit.rotY += orbit.velY;
      orbit.rotX = THREE.MathUtils.clamp(orbit.rotX + orbit.velX, -0.55, 0.85);
    };

    const onPointerUp = (e) => {
      activePointers.delete(e.pointerId);
      if (activePointers.size < 2) orbit.pinchDist = 0;
      if (activePointers.size === 0) {
        orbit.isDragging = false;
        renderer.domElement.style.cursor = 'grab';
      }
      renderer.domElement.releasePointerCapture?.(e.pointerId);
    };

    const onWheel = (e) => {
      if (divingRef.current) return;
      e.preventDefault();
      orbit.userZoomOffset = THREE.MathUtils.clamp(orbit.userZoomOffset + e.deltaY * 0.0022, -2.6, 1.4);
    };

    const domEl = renderer.domElement;
    domEl.addEventListener('pointerdown', onPointerDown);
    domEl.addEventListener('pointermove', onPointerMove);
    domEl.addEventListener('pointerup', onPointerUp);
    domEl.addEventListener('pointercancel', onPointerUp);
    domEl.addEventListener('wheel', onWheel, { passive: false });

    let portraitScale = calcPortraitScale(aspect);

    const handleResize = () => {
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      const nextAspect = w / h;
      const nextDpr = Math.min(window.devicePixelRatio || 1, 2);
      portraitScale = calcPortraitScale(nextAspect);
      camera.aspect = nextAspect;
      camera.updateProjectionMatrix();
      renderer.setPixelRatio(nextDpr);
      renderer.setSize(w, h);
      composer.setPixelRatio(nextDpr);
      composer.setSize(w, h);
      bloomPass.resolution.set(w, h);
      starMat.uniforms.uPixelRatio.value = nextDpr;
      emeraldMat.uniforms.uPixelRatio.value = nextDpr;
      spiralMat.uniforms.uPixelRatio.value = nextDpr;
    };
    window.addEventListener('resize', handleResize);

    // -----------------------------------------------------------------------
    // 5. Animation Loop: Coalesce (0-2.4s) -> Bloom & Arc (2.4-7.5s) -> Zoom-In / Dive
    // -----------------------------------------------------------------------
    const mountNow = performance.now();
    let prevNow = mountNow;
    let simTime = lockedTime !== null ? lockedTime : 0;
    let zoomMix = zoomedRef.current ? 1.0 : 0.0;
    let diveElapsed = 0;
    let bloomNotified = simTime >= 5.2;
    let rafId = 0;

    if (bloomNotified && bloomCompleteRef.current) {
      bloomCompleteRef.current();
    }

    const camSidePos = new THREE.Vector3();
    const camTopPos = new THREE.Vector3();
    const camZoomPos = new THREE.Vector3();
    const camCurrent = new THREE.Vector3();
    const lookSide = new THREE.Vector3(0, 0.05, 0);
    const lookTop = new THREE.Vector3(0, 0.34, 0);
    const lookZoom = new THREE.Vector3(0.0, 0.64, 0.08);
    const lookCurrent = new THREE.Vector3();

    const animate = (now) => {
      rafId = window.requestAnimationFrame(animate);
      const dt = Math.min((now - prevNow) / 1000, 0.05);
      prevNow = now;

      if (lockedTime === null) {
        simTime += dt;
      }

      if (timeTickRef.current) {
        timeTickRef.current(simTime);
      }

      if (!bloomNotified && simTime >= 5.2) {
        bloomNotified = true;
        if (bloomCompleteRef.current) bloomCompleteRef.current();
      }

      // Phase A (0.0s -> 2.4s): Stardust mist coalesces into upright rosebud + emerald particle stem/leaves
      const coalesceP = THREE.MathUtils.clamp(simTime / COALESCE_END_SEC, 0, 1);
      emeraldMat.uniforms.uTime.value = simTime;
      emeraldMat.uniforms.uCoalesce.value = coalesceP;

      // Phase B (2.4s -> 7.5s): Layer-by-layer rose bloom
      const bloomGlobal = THREE.MathUtils.clamp(
        (simTime - BLOOM_START_SEC) / (BLOOM_END_SEC - BLOOM_START_SEC),
        0,
        1
      );

      for (let i = 0; i < petalItems.length; i += 1) {
        const item = petalItems[i];
        const localP = THREE.MathUtils.clamp((bloomGlobal - item.delay) / (1.0 - item.delay), 0, 1);
        const eased = 1.0 - Math.pow(1.0 - localP, 3.0);
        const breath = Math.sin(simTime * 1.0 + i * 0.35) * 0.010 * eased;

        item.pivot.rotation.x = THREE.MathUtils.lerp(item.closedTilt, item.openTilt, eased) + breath;
        item.mat.uniforms.uBloom.value = eased;
        item.mat.uniforms.uCoalesce.value = coalesceP;
        item.mat.uniforms.uTime.value = simTime;
      }

      starMat.uniforms.uTime.value = simTime;
      spiralMat.uniforms.uTime.value = simTime;

      // Smooth 3.2s cinematic zoom-in toggle toward hero 143-language petals
      const targetZoom = zoomedRef.current ? 1.0 : 0.0;
      if (lockedTime !== null && zoomedRef.current) {
        zoomMix = 1.0;
      } else {
        const zoomStep = dt / ZOOM_TRANSITION_SEC;
        if (zoomMix < targetZoom) zoomMix = Math.min(targetZoom, zoomMix + zoomStep);
        else if (zoomMix > targetZoom) zoomMix = Math.max(targetZoom, zoomMix - zoomStep);
      }
      const zoomEase =
        zoomMix < 0.5 ? 4 * zoomMix * zoomMix * zoomMix : 1 - Math.pow(-2 * zoomMix + 2, 3) / 2;

      // Camera arc from side-profile bud (t <= 2.4s, showing full emerald stem & 3 leaves!)
      // up to rich 3/4 top-down bloom angle (t = 7.5s, looking straight into the glowing rose spiral!)
      const arcRaw = THREE.MathUtils.clamp((simTime - 2.6) / 4.9, 0, 1);
      const arcEase = arcRaw * arcRaw * (3 - 2 * arcRaw);

      camSidePos.set(0, 0.08, 6.05 * portraitScale);
      camTopPos.set(0, 2.25 * portraitScale, 3.35 * portraitScale);
      // Hero close-up right over the glowing 143-language spiral petals (matches 00:18-00:22!)
      camZoomPos.set(0.0, 2.12, 0.92);

      camCurrent.lerpVectors(camSidePos, camTopPos, arcEase);
      lookCurrent.lerpVectors(lookSide, lookTop, arcEase);

      // Apply user wheel/pinch zoom when not locked into Zoom Into Petals
      if (Math.abs(orbit.userZoomOffset) > 0.001 && zoomEase < 0.99) {
        const dirToTarget = camCurrent.clone().sub(lookCurrent).normalize();
        camCurrent.addScaledVector(dirToTarget, orbit.userZoomOffset * (1.0 - zoomEase));
      }

      camCurrent.lerp(camZoomPos, zoomEase);
      lookCurrent.lerp(lookZoom, zoomEase);

      // Fade spiral stardust gently when zoomed tightly inside petals
      spiralMat.uniforms.uOpacity.value = 0.78 * (1.0 - zoomEase * 0.65);

      if (divingRef.current) {
        diveElapsed = Math.min(DIVE_DURATION_SEC, diveElapsed + dt);
        const dn = diveElapsed / DIVE_DURATION_SEC;
        const diveEase = dn < 0.5 ? 4 * dn * dn * dn : 1 - Math.pow(-2 * dn + 2, 3) / 2;

        for (let i = 0; i < petalItems.length; i += 1) {
          petalItems[i].mat.uniforms.uCoreGlow.value = diveEase;
        }
        camCurrent.lerp(new THREE.Vector3(0, 1.05, 0.25), diveEase);
        lookCurrent.lerp(new THREE.Vector3(0, 0.68, 0), diveEase);
      } else {
        if (!orbit.isDragging) {
          const damping = Math.pow(0.92, dt * 60);
          orbit.velY *= damping;
          orbit.velX *= damping;
          if (lockedTime === null) {
            orbit.rotY += orbit.velY + dt * (zoomEase > 0.5 ? 0.05 : 0.14);
          } else {
            orbit.rotY += orbit.velY;
          }
          orbit.rotX = THREE.MathUtils.clamp(orbit.rotX + orbit.velX, -0.55, 0.85);
        }
      }

      roseRoot.rotation.y = orbit.rotY;
      roseRoot.rotation.x = orbit.rotX;

      camera.position.copy(camCurrent);
      camera.lookAt(lookCurrent);

      composer.render();
    };

    rafId = window.requestAnimationFrame(animate);

    return () => {
      disposed = true;
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', handleResize);
      domEl.removeEventListener('pointerdown', onPointerDown);
      domEl.removeEventListener('pointermove', onPointerMove);
      domEl.removeEventListener('pointerup', onPointerUp);
      domEl.removeEventListener('pointercancel', onPointerUp);
      domEl.removeEventListener('wheel', onWheel);
      petalTextures.forEach((t) => t.dispose());
      disposeSceneResources(scene, renderer, composer, [renderPass, bloomPass, outputPass]);
    };
  }, [lockedTime]);

  return (
    <div
      ref={containerRef}
      className="h-full w-full"
      aria-label="Interactive 143-language glowing typography 3D rose"
    />
  );
}
