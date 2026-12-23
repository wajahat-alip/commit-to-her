import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { LOVE_LANGUAGES } from '../data/loveLanguages';
import { disposeSceneResources } from '../utils/webglDispose';

const GOLDEN_ANGLE = 2.399963229728653; // 137.50776 deg
const PETAL_COUNT = 54;
const INNER_CORE_COUNT = 12;
const TEXTURE_VARIANT_COUNT = 8;
const COALESCE_END_SEC = 2.4;
const BLOOM_START_SEC = 2.4;
const BLOOM_END_SEC = 7.5;
const ZOOM_TRANSITION_SEC = 3.2;
const DIVE_DURATION_SEC = 1.35;
const SHOOTING_STAR_PERIOD = 7.0;

// ---------------------------------------------------------------------------
// 1. Dreamy Makoto Shinkai Twilight-Cosmic Sky + Painterly Diagonal Milky Way Veil
//    Deep indigo zenith (#060718) -> midnight violet (#100B24) -> plum-rose horizon (#1F0E24)
//    + softly feathered diagonal cosmic dust band (#2A1842, #3B1A3A, #4A2B45)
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
  uniform float uTime;
  uniform float uAspect;
  varying vec2 vUv;

  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  float vnoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash21(i + vec2(0.0, 0.0)), hash21(i + vec2(1.0, 0.0)), u.x),
      mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }

  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.52;
    mat2 rot = mat2(0.80, 0.60, -0.60, 0.80);
    for (int i = 0; i < 4; i++) {
      v += a * vnoise(p);
      p = rot * p * 2.04 + vec2(1.7, 9.2);
      a *= 0.5;
    }
    return v;
  }

  void main() {
    vec2 p = vUv - 0.5;
    vec2 pa = vec2(p.x * max(uAspect, 0.85), p.y);

    // Vertical midnight-to-twilight sky gradient (linear-calibrated for ACES Filmic)
    vec3 zenithIndigo   = vec3(0.0022, 0.0026, 0.0098); // #060718
    vec3 midViolet      = vec3(0.0068, 0.0038, 0.0205); // #100B24
    vec3 horizonPlum    = vec3(0.0165, 0.0048, 0.0205); // #1F0E24

    float y = clamp(vUv.y, 0.0, 1.0);
    vec3 sky = mix(horizonPlum, midViolet, smoothstep(0.0, 0.48, y));
    sky = mix(sky, zenithIndigo, smoothstep(0.42, 0.98, y));

    // Painterly diagonal Milky Way stardust veil sweeping from lower-left to upper-right
    float bandCoord = pa.x * 0.52 - pa.y * 0.85 + 0.04;
    float alongCoord = pa.x * 0.85 + pa.y * 0.52;

    float slowDrift = uTime * 0.006;
    float nBroad = fbm(vec2(alongCoord * 2.1 + slowDrift, bandCoord * 3.4));
    float nFine  = fbm(vec2(alongCoord * 5.2 - slowDrift * 0.8, bandCoord * 7.5 + 3.1));
    float rift   = fbm(vec2(alongCoord * 3.8 + 4.2, bandCoord * 6.0 - 1.5));

    float bandEnv = exp(-pow((bandCoord + (nBroad - 0.5) * 0.24) * 3.1, 2.0));
    float outerVeil = exp(-pow(bandCoord * 1.75, 2.0)) * 0.42;

    // Subtle organic dark cosmic dust lane carved inside the Milky Way core
    float dustRift = smoothstep(0.36, 0.68, rift);
    float veilMask = clamp((bandEnv * (0.55 + 0.65 * nFine) + outerVeil * nBroad) * (0.72 + 0.28 * dustRift), 0.0, 1.0);

    vec3 mwIndigoPlum = vec3(0.0065, 0.0027, 0.0153); // #130921 linear (deeper)
    vec3 mwVioletRose = vec3(0.0123, 0.0033, 0.0176); // #1D0B24 linear (deeper)
    vec3 mwDustyRose  = vec3(0.0194, 0.0060, 0.0242); // #26122B linear (deeper)

    vec3 mwCol = mix(mwIndigoPlum, mwVioletRose, smoothstep(0.28, 0.74, nBroad));
    mwCol = mix(mwCol, mwDustyRose, smoothstep(0.45, 0.85, nFine) * smoothstep(0.15, 0.85, 1.0 - y));

    // Faint warm horizon twilight glow hugging only the bottom 20% edge
    float horizonGlow = exp(-pow(y * 4.4, 2.0)) * (0.35 + 0.25 * nBroad);
    vec3 horizonTint = vec3(0.032, 0.009, 0.026);

    vec3 col = sky + mwCol * veilMask * 0.42 + horizonTint * horizonGlow * 0.30;
    gl_FragColor = vec4(col, 1.0);
  }
`;

// ---------------------------------------------------------------------------
// 2A. 540+ Fine Pinprick Deep-Space Stars Shader
// ---------------------------------------------------------------------------
const PINPRICK_STAR_VERTEX = /* glsl */ `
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
    vTwinkle = 0.48 + 0.52 * sin(uTime * (0.9 + aSeed * 2.1) + aSeed * 91.2);
    float ptSize = aSize * uPixelRatio * (7.5 / max(-mvPos.z, 1.5));
    gl_PointSize = clamp(ptSize, 1.1, 4.6 * uPixelRatio);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const PINPRICK_STAR_FRAGMENT = /* glsl */ `
  precision highp float;
  varying vec3 vColor;
  varying float vTwinkle;

  void main() {
    float d = length((gl_PointCoord - 0.5) * 2.0);
    if (d > 1.0) discard;
    float star = exp(-d * d * 7.2) * (1.0 - smoothstep(0.65, 1.0, d));
    if (star < 0.01) discard;
    gl_FragColor = vec4(vColor, star * vTwinkle * 0.82);
  }
`;

// ---------------------------------------------------------------------------
// 2B. 165 Crisp 4-Pointed Twinkling Diamond Star Sprites Shader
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
    vTwinkle = 0.54 + 0.46 * sin(uTime * (1.35 + aSeed * 2.3) + aSeed * 62.83);
    float ptSize = aSize * uPixelRatio * (6.4 / max(-mvPos.z, 1.0));
    gl_PointSize = clamp(ptSize, 2.2, 26.0 * uPixelRatio);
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

    float crossX = exp(-abs(uv.y) * 9.8) * exp(-abs(uv.x) * 2.35);
    float crossY = exp(-abs(uv.x) * 9.8) * exp(-abs(uv.y) * 2.35);
    float core = exp(-r * r * 16.0);
    float star = clamp((crossX + crossY) * 0.80 + core * 0.96, 0.0, 1.0) * (1.0 - smoothstep(0.72, 1.0, r));

    if (star < 0.01) discard;
    gl_FragColor = vec4(vColor * (0.98 + 0.36 * core), star * vTwinkle * 0.94);
  }
`;

// ---------------------------------------------------------------------------
// 2C. 480+ Slow-Drifting 3D Depth-of-Field Ambient Bokeh Fireflies
//     Soft glowing champagne-gold (#F2CFA0) & pale blush (#F8BBD0) orbs
// ---------------------------------------------------------------------------
const AMBIENT_BOKEH_VERTEX = /* glsl */ `
  attribute float aSeed;
  attribute float aSize;
  attribute float aTone;

  uniform float uTime;
  uniform float uPixelRatio;
  uniform float uOpacity;

  varying float vTone;
  varying float vAlpha;

  void main() {
    vTone = aTone;
    vec3 pos = position;
    // Slow dreamy 3D parallax float
    pos.x += sin(uTime * (0.22 + aSeed * 0.18) + aSeed * 37.0) * 0.24;
    pos.y += cos(uTime * (0.18 + aSeed * 0.16) + aSeed * 53.0) * 0.20;
    pos.z += sin(uTime * (0.15 + aSeed * 0.14) + aSeed * 19.0) * 0.18;

    vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
    float dist = max(-mvPos.z, 1.2);
    float pulse = 0.45 + 0.55 * (0.5 + 0.5 * sin(uTime * (0.85 + aSeed * 1.4) + aSeed * 71.0));
    vAlpha = pulse * uOpacity * smoothstep(1.1, 2.6, dist) * (1.0 - smoothstep(13.5, 19.0, dist));

    float ptSize = aSize * uPixelRatio * (5.6 / dist);
    gl_PointSize = clamp(ptSize, 2.2, 26.0 * uPixelRatio) * step(0.004, vAlpha);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const AMBIENT_BOKEH_FRAGMENT = /* glsl */ `
  precision highp float;
  varying float vTone;
  varying float vAlpha;

  void main() {
    if (vAlpha < 0.004) discard;
    float d = length((gl_PointCoord - 0.5) * 2.0);
    if (d > 1.0) discard;

    // Creamy cinematic lens bokeh disc with soft Gaussian halo
    float softDisc = (1.0 - smoothstep(0.32, 0.96, d)) * 0.55 + exp(-d * d * 3.8) * 0.55;
    vec3 champagne = vec3(0.95, 0.72, 0.42); // #F2CFA0 linear
    vec3 paleBlush = vec3(0.96, 0.56, 0.70); // #F8BBD0 linear
    vec3 col = mix(champagne, paleBlush, vTone);

    float alpha = softDisc * vAlpha * 0.24;
    if (alpha < 0.003) discard;
    gl_FragColor = vec4(col, alpha);
  }
`;

// ---------------------------------------------------------------------------
// 2D. Delicate Distant Shooting Star Shader (glides every ~7s across upper sky)
// ---------------------------------------------------------------------------
const SHOOTING_STAR_VERTEX = /* glsl */ `
  attribute float aFrac; // 0 = bright head, 1 = fading tail end
  uniform vec3 uHeadPos;
  uniform vec3 uTailDir;
  uniform float uTailLen;
  uniform float uVis;
  uniform float uPixelRatio;

  varying float vFrac;
  varying float vVis;

  void main() {
    vFrac = aFrac;
    vVis = uVis;
    vec3 pos = uHeadPos + uTailDir * (aFrac * uTailLen);
    vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
    float headBoost = mix(5.8, 1.2, pow(aFrac, 0.55));
    gl_PointSize = clamp(headBoost * uPixelRatio * (8.0 / max(-mvPos.z, 2.0)), 1.0, 12.0 * uPixelRatio) * step(0.01, uVis);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const SHOOTING_STAR_FRAGMENT = /* glsl */ `
  precision highp float;
  varying float vFrac;
  varying float vVis;

  void main() {
    if (vVis < 0.01) discard;
    float d = length((gl_PointCoord - 0.5) * 2.0);
    if (d > 1.0) discard;
    float dotGlow = exp(-d * d * 5.2) * (1.0 - smoothstep(0.65, 1.0, d));
    float tailFade = pow(1.0 - vFrac, 2.1);
    vec3 ivoryHead = vec3(1.00, 0.96, 0.86);
    vec3 goldTail  = vec3(0.95, 0.72, 0.42);
    vec3 col = mix(ivoryHead, goldTail, smoothstep(0.0, 0.55, vFrac));
    gl_FragColor = vec4(col * (1.35 - 0.45 * vFrac), dotGlow * tailFade * vVis * 0.90);
  }
`;

// ---------------------------------------------------------------------------
// 3A. Heavy Luminous Emerald Foliage Shader (18,400+ Particles:
//     Stem, Solid Calyx Cup, 5 Hugging Sepals & 3 Veined Leaves + Champagne Glints)
// ---------------------------------------------------------------------------
const EMERALD_PARTICLE_VERTEX = /* glsl */ `
  attribute vec3 aDisperse;
  attribute float aSeed;
  attribute float aSize;
  attribute float aEdge;
  attribute float aGoldGlint;

  uniform float uTime;
  uniform float uCoalesce;
  uniform float uPixelRatio;

  varying float vEdge;
  varying float vTwinkle;
  varying float vCoalesce;
  varying float vGoldGlint;

  void main() {
    vEdge = aEdge;
    vCoalesce = uCoalesce;
    vGoldGlint = aGoldGlint;

    float ease = 1.0 - pow(1.0 - clamp(uCoalesce, 0.0, 1.0), 3.0);

    // Helical cosmic swirl converging smoothly into lush botanical form (0.0s -> 2.4s)
    float swirlAng = (1.0 - ease) * (2.6 + aSeed * 1.8);
    float cs = cos(swirlAng);
    float sn = sin(swirlAng);
    vec3 disp = vec3(
      aDisperse.x * cs - aDisperse.z * sn,
      aDisperse.y,
      aDisperse.x * sn + aDisperse.z * cs
    );
    vec3 pos = mix(position + disp, position, ease);

    // Gentle living botanical micro-sway
    float sway = sin(uTime * 0.92 + pos.y * 1.45) * 0.015 * clamp((pos.y + 2.2) * 0.42, 0.0, 1.0);
    pos.x += sway;
    pos.z += cos(uTime * 0.78 + aSeed * 18.0) * 0.007 * (1.0 - ease * 0.7);

    vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
    vTwinkle = 0.74 + 0.26 * sin(uTime * (2.1 + aSeed * 2.5) + aSeed * 50.0);

    float depthScale = 5.8 / max(-mvPos.z, 0.8);
    float sizePx = aSize * 1.22 * uPixelRatio * depthScale * (1.0 + (1.0 - ease) * 0.48);
    gl_PointSize = clamp(sizePx, 1.6, 10.6 * uPixelRatio);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const EMERALD_PARTICLE_FRAGMENT = /* glsl */ `
  precision highp float;
  varying float vEdge;
  varying float vTwinkle;
  varying float vCoalesce;
  varying float vGoldGlint;

  void main() {
    float d = length((gl_PointCoord - 0.5) * 2.0);
    if (d > 1.0) discard;
    // Solid soft disc (normal blending) so overlapping particles stay SATURATED green, never clip to white
    float dotGlow = (1.0 - smoothstep(0.50, 1.0, d));

    // Rich botanical emerald palette (linear): #045D35 / #08874D -> #00C46A / #19E682 -> #52FFAD veins
    vec3 deepForest = vec3(0.0012, 0.109, 0.036); // #045D35
    vec3 emeraldBase = vec3(0.0024, 0.242, 0.074); // #08874D
    vec3 jade = vec3(0.0, 0.552, 0.144);           // #00C46A
    vec3 jadeBright = vec3(0.010, 0.791, 0.223);   // #19E682
    vec3 mintVein = vec3(0.084, 1.0, 0.418);       // #52FFAD

    vec3 col = mix(deepForest, emeraldBase, smoothstep(0.30, 0.55, vEdge));
    col = mix(col, jade, smoothstep(0.50, 0.72, vEdge));
    col = mix(col, jadeBright, smoothstep(0.72, 0.90, vEdge));
    col = mix(col, mintVein, smoothstep(0.90, 1.0, vEdge) * 0.85);
    col = clamp(col, 0.0, 1.0);

    float alpha = dotGlow * mix(0.50, 0.90, vEdge) * vTwinkle * (0.46 + 0.54 * vCoalesce);
    if (alpha < 0.004) discard;
    gl_FragColor = vec4(col, alpha);
  }
`;

// ---------------------------------------------------------------------------
// 3B. Floating Leaf-Aura & Fairy-Dust Halo Shader (2,650+ Particles)
//     Shimmering emerald-mint & warm champagne-gold dust drifting around leaves/stem/under-bud
// ---------------------------------------------------------------------------
const LEAF_AURA_VERTEX = /* glsl */ `
  attribute vec3 aDisperse;
  attribute float aSeed;
  attribute float aSize;
  attribute float aTone; // 0 = emerald-mint, 1 = champagne-gold

  uniform float uTime;
  uniform float uCoalesce;
  uniform float uOpacity;
  uniform float uPixelRatio;

  varying float vTone;
  varying float vAlpha;

  void main() {
    vTone = aTone;
    float ease = 1.0 - pow(1.0 - clamp(uCoalesce, 0.0, 1.0), 3.0);
    vec3 basePos = mix(position + aDisperse, position, ease);

    // Slow organic curl/bob motion around leaves, stem, and under-bud
    float t = uTime * (0.55 + aSeed * 0.55) + aSeed * 43.0;
    basePos.x += sin(t) * 0.075 + cos(t * 0.63 + basePos.y * 2.4) * 0.045;
    basePos.y += sin(t * 0.82 + aSeed * 19.0) * 0.065;
    basePos.z += cos(t * 0.91 + basePos.x * 2.2) * 0.075;

    vec4 mvPos = modelViewMatrix * vec4(basePos, 1.0);
    float twinkle = 0.32 + 0.68 * pow(0.5 + 0.5 * sin(uTime * (1.8 + aSeed * 2.8) + aSeed * 62.8), 1.4);
    vAlpha = twinkle * uOpacity * (0.35 + 0.65 * ease);

    float ptSize = aSize * uPixelRatio * (5.8 / max(-mvPos.z, 0.8));
    gl_PointSize = clamp(ptSize, 1.4, 9.5 * uPixelRatio) * step(0.005, vAlpha);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const LEAF_AURA_FRAGMENT = /* glsl */ `
  precision highp float;
  varying float vTone;
  varying float vAlpha;

  void main() {
    if (vAlpha < 0.005) discard;
    float d = length((gl_PointCoord - 0.5) * 2.0);
    if (d > 1.0) discard;
    float bokeh = exp(-d * d * 4.4) * (1.0 - smoothstep(0.66, 1.0, d));

    vec3 emeraldJade = vec3(0.008, 0.670, 0.195); // #16D67E
    vec3 champagne   = vec3(0.888, 0.624, 0.352); // #F2CFA0
    vec3 col = mix(emeraldJade, champagne, smoothstep(0.6, 0.9, vTone));

    float alpha = bokeh * vAlpha * 0.30;
    if (alpha < 0.004) discard;
    gl_FragColor = vec4(col, alpha);
  }
`;

// ---------------------------------------------------------------------------
// 4. Dedicated Rose-Petal Stardust Coalescence Layer (9,600+ Particles)
// ---------------------------------------------------------------------------
const ROSE_PARTICLE_VERTEX = /* glsl */ `
  attribute vec3 aBloomPos;
  attribute vec3 aDisperse;
  attribute float aSeed;
  attribute float aSize;
  attribute float aIsRim;
  attribute float aTone;
  attribute float aDelay;

  uniform float uTime;
  uniform float uCoalesce;
  uniform float uBloomGlobal;
  uniform float uInteriorFade;
  uniform float uRimScale;
  uniform float uPixelRatio;

  varying float vTone;
  varying float vAlpha;
  varying float vIsRim;

  void main() {
    vTone = aTone;
    vIsRim = aIsRim;

    float ease = 1.0 - pow(1.0 - clamp(uCoalesce, 0.0, 1.0), 3.0);

    float localB = clamp((uBloomGlobal - aDelay) / max(1.0 - aDelay, 0.01), 0.0, 1.0);
    float bEase = 1.0 - pow(1.0 - localB, 3.0);
    vec3 targetPos = mix(position, aBloomPos, bEase);

    float swirlAng = (1.0 - ease) * (2.8 + aSeed * 1.9);
    float cs = cos(swirlAng);
    float sn = sin(swirlAng);
    vec3 disp = vec3(
      aDisperse.x * cs - aDisperse.z * sn,
      aDisperse.y,
      aDisperse.x * sn + aDisperse.z * cs
    );
    vec3 pos = mix(targetPos + disp, targetPos, ease);

    float shimmerDrift = (1.0 - ease) * 0.03 + 0.004;
    pos.x += sin(uTime * 1.4 + aSeed * 41.0) * shimmerDrift;
    pos.y += cos(uTime * 1.1 + aSeed * 29.0) * shimmerDrift;

    float twinkle = 0.68 + 0.32 * sin(uTime * (2.6 + aSeed * 3.1) + aSeed * 57.0);
    float layerVis = mix(uInteriorFade, max(uInteriorFade, uRimScale), aIsRim);
    vAlpha = layerVis * twinkle * (0.48 + 0.52 * ease);

    vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
    float depthScale = 5.5 / max(-mvPos.z, 0.8);
    float sizePx = aSize * uPixelRatio * depthScale * (1.0 + (1.0 - ease) * 0.55);
    gl_PointSize = clamp(sizePx, 1.2, 8.6 * uPixelRatio) * step(0.005, vAlpha);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const ROSE_PARTICLE_FRAGMENT = /* glsl */ `
  precision highp float;
  varying float vTone;
  varying float vAlpha;
  varying float vIsRim;

  void main() {
    if (vAlpha < 0.005) discard;
    float d = length((gl_PointCoord - 0.5) * 2.0);
    if (d > 1.0) discard;
    float bokeh = exp(-d * d * 4.8) * (1.0 - smoothstep(0.66, 1.0, d));

    vec3 deepRose   = vec3(0.96, 0.09, 0.32);
    vec3 sakura     = vec3(1.00, 0.28, 0.54);
    vec3 blushIvory = vec3(1.00, 0.84, 0.91);
    vec3 ivoryGold  = vec3(1.00, 0.78, 0.58);

    vec3 col = mix(deepRose, sakura, smoothstep(0.0, 0.55, vTone));
    col = mix(col, mix(blushIvory, ivoryGold, 0.35), smoothstep(0.55, 1.0, vTone));
    col = mix(col, blushIvory, vIsRim * 0.35);

    float alpha = bokeh * vAlpha * mix(0.32, 0.56, vIsRim);
    if (alpha < 0.004) discard;
    gl_FragColor = vec4(col * (0.95 + 0.30 * vIsRim), alpha);
  }
`;

// ---------------------------------------------------------------------------
// 5. Upgraded Double-Helix Stardust Ribbon Shader (2,400+ Particles)
//    Multi-width ribbon blending champagne gold (#FFD89B), sakura blush (#FFB3D6) & ivory cores (#FFF6FA)
// ---------------------------------------------------------------------------
const SPIRAL_DUST_VERTEX = /* glsl */ `
  attribute float aSeed;
  attribute float aSize;
  attribute float aTone;
  attribute float aPhase;
  attribute float aCore;

  uniform float uTime;
  uniform float uPixelRatio;

  varying float vTone;
  varying float vCore;
  varying float vAlpha;

  void main() {
    vTone = aTone;
    vCore = aCore;
    vec3 pos = position;
    float drift = sin(uTime * 0.95 + aPhase * 8.0) * 0.036;
    pos.x += drift;
    pos.y += cos(uTime * 0.72 + aSeed * 31.0) * 0.028;
    pos.z += sin(uTime * 0.84 + aSeed * 19.0) * 0.036;

    vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
    float pulse = 0.38 + 0.62 * (0.5 + 0.5 * sin(uTime * (2.2 + aSeed * 3.1) + aSeed * 62.0));
    // Softly taper ribbon tips at bottom & top
    float endFade = smoothstep(0.0, 0.08, aPhase) * (1.0 - smoothstep(0.92, 1.0, aPhase));
    vAlpha = pulse * endFade * mix(0.52, 0.96, aCore);

    gl_PointSize = clamp(aSize * uPixelRatio * (5.8 / max(-mvPos.z, 0.8)), 1.3, 9.6 * uPixelRatio);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const SPIRAL_DUST_FRAGMENT = /* glsl */ `
  precision highp float;
  varying float vTone;
  varying float vCore;
  varying float vAlpha;
  uniform float uOpacity;

  void main() {
    float d = length((gl_PointCoord - 0.5) * 2.0);
    if (d > 1.0) discard;
    float bokeh = exp(-d * d * 4.5) * (1.0 - smoothstep(0.66, 1.0, d));

    vec3 champagne   = vec3(1.00, 0.74, 0.42); // #FFD89B
    vec3 sakuraBlush = vec3(1.00, 0.46, 0.70); // #FFB3D6
    vec3 ivorySpark  = vec3(1.00, 0.93, 0.96); // #FFF6FA

    vec3 col = mix(champagne, sakuraBlush, vTone);
    col = mix(col, ivorySpark, vCore * 0.58);

    float alpha = bokeh * vAlpha * uOpacity * mix(0.45, 0.78, vCore);
    if (alpha < 0.004) discard;
    gl_FragColor = vec4(col * (1.05 + 0.30 * vCore), alpha);
  }
`;

// ---------------------------------------------------------------------------
// 6. Soft Rounded Dark-Velvet Inner Core Vortex Blocker (#12030C — ZERO Cone Peak!)
// ---------------------------------------------------------------------------
const CORE_BLOCKER_VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const CORE_BLOCKER_FRAGMENT = /* glsl */ `
  precision highp float;
  uniform float uMeshReveal;
  uniform float uCoreGlow;
  varying vec2 vUv;

  void main() {
    if (uMeshReveal < 0.01) discard;
    vec3 deepVelvet = vec3(0.0065, 0.0006, 0.0042); // #12030C linear
    vec3 roseVortex = vec3(0.0320, 0.0022, 0.0145);
    vec3 col = mix(deepVelvet, roseVortex, smoothstep(0.15, 0.95, vUv.y));
    col += vec3(0.55, 0.09, 0.24) * uCoreGlow * 0.55;
    gl_FragColor = vec4(col, clamp(uMeshReveal, 0.0, 1.0));
  }
`;

// ---------------------------------------------------------------------------
// 7. Typography-Textured Curved Rose Petal Shader (THE HERO VISUAL)
//    - Distance-adaptive calligraphy luminance (uZoomClarity):
//      Far view: lush dark-velvet crimson-rose petals dusted with subtle shimmering starlight
//                (eliminating any harsh white-striped look!)
//      Close/macro view: razor-sharp, luminous 143-language calligraphy against deep #12030C velvet
// ---------------------------------------------------------------------------
const TYPO_PETAL_VERTEX = /* glsl */ `
  uniform float uTime;
  uniform float uBloom;
  uniform float uTier;
  uniform float uPetalSeed;

  attribute vec2 arcUv;
  varying vec2 vArcUv;
  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying vec3 vNormalW;

  void main() {
    vUv = uv;
    vArcUv = arcUv;
    vec3 pos = position;
    vec3 norm = normal;

    // 1. Inward bud cupping when closed (uBloom = 0) -> tall upright tulip-rosebud silhouette
    float budCupMask = smoothstep(0.38, 1.0, uv.y);
    float inwardBudCup = (1.0 - uBloom) * budCupMask * budCupMask * (0.10 + uTier * 0.10);
    pos.z -= inwardBudCup;

    // 2. Graceful reflexed lip curl as the rose blooms open (deep chalice, NEVER flat saucer)
    float lipMask = smoothstep(0.58, 1.0, uv.y);
    float edgeMask = 0.60 + 0.40 * abs(uv.x * 2.0 - 1.0);
    float curlStrength = uBloom * (0.022 + uTier * 0.115);

    pos.z += lipMask * lipMask * curlStrength * edgeMask;
    pos.y -= lipMask * lipMask * lipMask * curlStrength * 0.30;

    // Subtle living organic breath
    pos.z += sin(uTime * 1.02 + uPetalSeed * 6.283 + uv.x * 2.1) * 0.0055 * uv.y * uBloom;

    float normalTilt = (lipMask * curlStrength * 1.8) - (budCupMask * inwardBudCup * 1.4);
    norm = normalize(norm + vec3(0.0, normalTilt, -abs(normalTilt) * 0.45));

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
  uniform float uMeshReveal;
  uniform float uZoomClarity; // 0.0 = far velvet bloom -> 1.0 = razor-sharp macro zoom
  uniform float uTextGain;
  uniform float uTime;
  uniform float uCoreGlow;

  varying vec2 vArcUv;
  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying vec3 vNormalW;

  void main() {
    if (uMeshReveal < 0.01) discard;

    vec3 N = normalize(vNormalW);
    if (!gl_FrontFacing) N = -N;
    vec3 V = normalize(cameraPosition - vWorldPos);

    // 1. Rich dark-velvet crimson-rose base (#12030C deep vortex -> velvety rose crown)
    vec3 deepVortex   = vec3(0.0058, 0.0005, 0.0036); // #12030C linear
    vec3 velvetCrimson = vec3(0.0520, 0.0035, 0.0200); // richer dark crimson velvet for far readability
    vec3 macroVelvet  = vec3(0.0190, 0.0014, 0.0095); // deep contrast dark velvet on macro zoom
    vec3 rosyRimTint  = vec3(0.6200, 0.0480, 0.1750);

    float topGrad = smoothstep(0.08, 0.96, vUv.y);
    float sideEdge = abs(vUv.x * 2.0 - 1.0);
    float fresnel = pow(1.0 - max(dot(N, V), 0.0), 4.0);

    // Subtle soft shading from inner core outward so inner vortex stays rich deep velvet (#12030C)
    float coreDepthShade = mix(0.62, 1.0, smoothstep(0.0, 0.24, uTier));
    vec3 bodyCol = mix(velvetCrimson, macroVelvet, uZoomClarity);

    // Gentle overhead velvet lighting across curved petals (sculpted 3D depth without harsh stripes)
    vec3 keyDir = normalize(vec3(0.25, 0.88, 0.42));
    float diff = 0.55 + 0.45 * max(dot(N, keyDir), 0.0);

    float softLipWarmth = smoothstep(0.76, 1.0, vUv.y) * 0.28 + smoothstep(0.86, 1.0, sideEdge) * topGrad * 0.14;
    vec3 petalBase = mix(deepVortex, bodyCol * diff, topGrad) * coreDepthShade;
    petalBase = mix(
      petalBase,
      rosyRimTint * coreDepthShade,
      clamp(softLipWarmth * mix(0.46, 0.28, uZoomClarity) + fresnel * mix(0.20, 0.10, uZoomClarity) * topGrad, 0.0, 0.40)
    );

    // Cupped upper lips glow crimson-rose (#8E1A42 -> #C9366B)
    vec3 lipDeep = vec3(0.150, 0.0060, 0.0320);
    vec3 lipBright = vec3(0.330, 0.0200, 0.0850);
    float lipZone = smoothstep(0.74, 0.99, vUv.y);
    vec3 lipCol = mix(lipDeep, lipBright, smoothstep(0.80, 1.0, vUv.y));
    petalBase = mix(petalBase, lipCol * coreDepthShade, lipZone * mix(0.42, 0.26, uZoomClarity));

    // Basal ambient occlusion: petal roots fall to wine-black (#080106) for strong tier separation
    float aoRoot = smoothstep(0.0, 0.48, vUv.y);
    vec3 wineBlack = vec3(0.0024, 0.0003, 0.0018);
    petalBase = mix(wineBlack, petalBase, mix(0.18, 1.0, aoRoot));

    // 2. Concave-bowl upright UV mapping (both outer convex AND inner concave bowl read right-side-up!)
    // Arc-length UVs keep glyphs unstretched along curved petals
    vec2 textUv = gl_FrontFacing ? vArcUv : vec2(vArcUv.x, 1.0 - vArcUv.y);
    vec4 textSample = texture2D(uTextMap, textUv);

    // Grazing-angle anti-blur: side-facing petal text dissolves into velvet
    float facing = abs(dot(normalize(vNormalW), V));
    float grazeFade = smoothstep(0.08, 0.38, facing);

    // Safe margins: fade text before the true petal rim + elliptical feather on the text field
    float rimFeather = smoothstep(0.02, 0.12, vUv.x) * (1.0 - smoothstep(0.88, 0.98, vUv.x))
                     * smoothstep(0.03, 0.12, vUv.y) * (1.0 - smoothstep(0.90, 0.995, vUv.y));
    vec2 ep = (vArcUv - 0.5) * 2.0;
    float superE = pow(pow(abs(ep.x), 3.0) + pow(abs(ep.y), 3.0), 1.0 / 3.0);
    float ellFeather = 1.0 - smoothstep(0.90, 1.04, superE);

    float textMask = textSample.a * grazeFade * rimFeather * ellFeather * uTextGain;

    // Distance-adaptive text luminance & tint:
    // Far view (uZoomClarity = 0): soft rose-gold starlight dust woven into crimson velvet (no stark white stripes)
    // Macro zoom (uZoomClarity = 1): crisp bright blush-white & sakura calligraphy
    vec3 farStarDust = vec3(0.76, 0.22, 0.42);
    vec3 sakuraText  = vec3(0.98, 0.34, 0.58);
    vec3 blushText   = vec3(1.00, 0.90, 0.95);

    float subtleShimmer = 0.92 + 0.08 * sin(vUv.x * 16.0 + vUv.y * 14.0 + uTime * 1.5);
    vec3 closeTextTint = mix(sakuraText, blushText, 0.38 + 0.46 * topGrad);
    vec3 closeTextGlow = mix(closeTextTint, textSample.rgb * 1.12, 0.65);

    vec3 farTextGlow = mix(farStarDust, textSample.rgb * 0.72, 0.42) * (0.72 + 0.22 * topGrad);

    vec3 textCol = mix(farTextGlow, closeTextGlow, uZoomClarity) * subtleShimmer * mix(0.78, 1.0, coreDepthShade);
    float textBlend = clamp(textMask * mix(0.56, 1.14, uZoomClarity), 0.0, 1.0);

    // Gentle deep velvet inner rose ember (warms during Step Inside dive)
    float coreProx = exp(-length(vWorldPos - vec3(0.0, 0.62, 0.0)) * 2.8);
    vec3 innerEmber = vec3(0.76, 0.14, 0.34) * coreProx * (0.05 + uCoreGlow * 0.74);

    vec3 velvetSheen = rosyRimTint * fresnel * mix(0.15, 0.08, uZoomClarity) * coreDepthShade;

    vec3 finalCol = mix(petalBase, textCol * mix(0.45, 1.0, aoRoot), textBlend) + velvetSheen * aoRoot + innerEmber;

    float alpha = clamp(uMeshReveal, 0.0, 1.0);
    if (alpha < 0.01) discard;

    gl_FragColor = vec4(finalCol, alpha);
  }
`;

/**
 * Evaluates a point on a sculpted obovate rose petal surface at (uNorm in [0,1], v in [0,1]).
 */
function evalPetalSurfacePoint(uNorm, v, tierFrac, widthScale, heightScale, cupSpan) {
  const u = uNorm * 2.0 - 1.0;

  // Rounded lush obovate rose petal crown (softly rounded top even on inner vortex petals)
  // Broad rounded-lip profile: smooth rise from base, full body, then a soft elliptical crown (no sharp tips)
  const riseProfile = Math.pow(Math.sin(Math.min(1, v / 0.5) * Math.PI * 0.5), 0.72);
  const lipT = THREE.MathUtils.clamp((v - 0.7) / 0.3, 0, 1);
  const lipProfile = Math.sqrt(Math.max(0.0036, 1.0 - lipT * lipT));
  const baseTaper = riseProfile * lipProfile;
  const upperFull = 0.26 + 0.78 * THREE.MathUtils.smoothstep(v, 0.0, 0.54);
  const halfWidth = widthScale * baseTaper * upperFull;

  const y = v * heightScale * (1.0 - 0.065 * v * v);
  const bellyBow = Math.sin(v * Math.PI * 0.88) * (0.095 + tierFrac * 0.13);
  const wrapRadius = Math.max(0.11, halfWidth / Math.max(0.32, cupSpan));

  const theta = u * cupSpan * (0.44 + 0.56 * baseTaper);
  const x = Math.sin(theta) * wrapRadius;
  const cupZ = (Math.cos(theta) - 1.0) * wrapRadius * (0.86 - tierFrac * 0.22);

  // Softly rounded petal crown (zero pointy triangular apex on inner vortex)
  const crownRound = -Math.pow(v, 3.0) * 0.018 * (1.0 - u * u) * (1.0 - tierFrac);
  const crownWave =
    Math.pow(v, 2.8) * (0.020 * Math.cos(u * Math.PI) - 0.010 * Math.cos(u * Math.PI * 2.0)) * tierFrac;
  const z = bellyBow + cupZ + Math.pow(v, 2.2) * (0.026 + tierFrac * 0.04) * (u * u);

  return [x, y + crownWave + crownRound, z];
}

function createTypographyPetalGeometry(tierFrac, widthScale, heightScale, cupSpan) {
  const segU = 36;
  const segV = 28;
  const positions = [];
  const uvs = [];
  const indices = [];

  for (let iv = 0; iv <= segV; iv += 1) {
    const v = iv / segV;
    for (let iu = 0; iu <= segU; iu += 1) {
      const uNorm = iu / segU;
      const [px, py, pz] = evalPetalSurfacePoint(
        uNorm,
        v,
        tierFrac,
        widthScale,
        heightScale,
        cupSpan
      );
      positions.push(px, py, pz);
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

  // Arc-length UVs for the typography texture (centerline arc for V, signed row arc for U)
  const distAt = (ia, ib) => {
    const dx = positions[ia * 3] - positions[ib * 3];
    const dy = positions[ia * 3 + 1] - positions[ib * 3 + 1];
    const dz = positions[ia * 3 + 2] - positions[ib * 3 + 2];
    return Math.sqrt(dx * dx + dy * dy + dz * dz);
  };
  const cu = Math.floor(segU / 2);
  const centerArc = new Array(segV + 1).fill(0);
  for (let iv = 1; iv <= segV; iv += 1) {
    centerArc[iv] = centerArc[iv - 1] + distAt(iv * stride + cu, (iv - 1) * stride + cu);
  }
  const arcLen = Math.max(centerArc[segV], 0.001);
  const arcUvs = [];
  for (let iv = 0; iv <= segV; iv += 1) {
    const rowS = new Array(segU + 1).fill(0);
    for (let iu = cu + 1; iu <= segU; iu += 1) {
      rowS[iu] = rowS[iu - 1] + distAt(iv * stride + iu, iv * stride + iu - 1);
    }
    for (let iu = cu - 1; iu >= 0; iu -= 1) {
      rowS[iu] = rowS[iu + 1] - distAt(iv * stride + iu, iv * stride + iu + 1);
    }
    for (let iu = 0; iu <= segU; iu += 1) {
      arcUvs.push(0.5 + rowS[iu] / (1.22 * arcLen), centerArc[iv] / arcLen);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('arcUv', new THREE.Float32BufferAttribute(arcUvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Generates 8 distinct high-DPI 2048x2048 aspect-matched 143-language petal textures.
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

  const heroCodes = ['en', 'ur', 'ja', 'fr', 'ar', 'es', 'de'];
  const heroEntries = heroCodes
    .map((c) => LOVE_LANGUAGES.find((e) => e.code === c))
    .filter(Boolean);

  const chunkSize = Math.ceil(LOVE_LANGUAGES.length / TEXTURE_VARIANT_COUNT);
  const startIdx = variantIdx * chunkSize;
  const bucket = [];
  for (let k = 0; k < chunkSize; k += 1) {
    bucket.push(LOVE_LANGUAGES[(startIdx + k) % LOVE_LANGUAGES.length]);
  }

  const isHeroVariant = variantIdx < 3;
  const aspectComp = 0.82;
  const virtualW = Math.ceil(size / aspectComp);

  ctx.save();
  ctx.scale(aspectComp, 1.0);

  const rowCount = 15;
  const padTop = Math.round(size * 0.11); // 11% safe top/bottom margin
  const rowStep = (size - padTop * 2) / (rowCount - 1);
  const xMin = virtualW * 0.11; // 11% safe left/right margin
  const xMax = virtualW * 0.89;
  let bucketCursor = 0;

  for (let row = 0; row < rowCount; row += 1) {
    const y = padTop + row * rowStep;
    const isCentralBand = row >= 2 && row <= 12;

    let x = xMin + ((row * 163 + variantIdx * 239) % 140);
    let slotIdx = 0;

    while (x < xMax) {
      let item;
      let isHeroSpotlight = false;

      if (isHeroVariant && isCentralBand && (row + slotIdx + variantIdx) % 2 === 0) {
        item = heroEntries[(row * 2 + slotIdx + variantIdx) % heroEntries.length];
        isHeroSpotlight = true;
      } else if (!isHeroVariant && isCentralBand && (row + slotIdx + variantIdx) % 5 === 0) {
        item = heroEntries[(row + slotIdx + variantIdx) % heroEntries.length];
        isHeroSpotlight = true;
      } else {
        item = bucket[bucketCursor % bucket.length];
        bucketCursor += 1;
      }
      slotIdx += 1;

      const isUrdu = item.script === 'urdu';
      const isJp = item.script === 'jp';
      const isArabic = item.script === 'arabic';

      let fontSize = isHeroSpotlight ? 64 : 54 + ((row + slotIdx) % 3) * 3;
      let fontSpec = `600 ${fontSize}px "Cormorant Garamond", "Plus Jakarta Sans", Georgia, serif`;
      let yNudge = 0;

      if (isUrdu) {
        fontSize = isHeroSpotlight ? 56 : 50;
        fontSpec = `600 ${fontSize}px "Noto Nastaliq Urdu", serif`;
        yNudge = -6;
      } else if (isJp) {
        fontSize = isHeroSpotlight ? 64 : 56;
        fontSpec = `600 ${fontSize}px "Noto Serif JP", serif`;
      } else if (isArabic) {
        fontSize = isHeroSpotlight ? 60 : 54;
        fontSpec = `600 ${fontSize}px "Noto Nastaliq Urdu", "Segoe UI", serif`;
        yNudge = -3;
      } else if (isHeroSpotlight && (item.code === 'en' || item.code === 'fr' || item.code === 'es')) {
        fontSize = 66;
        fontSpec = `italic 600 ${fontSize}px "Cormorant Garamond", Georgia, serif`;
      } else if ((row + slotIdx) % 2 === 0) {
        fontSpec = `italic 500 ${fontSize}px "Cormorant Garamond", Georgia, serif`;
      }

      ctx.font = fontSpec;
      const metrics = ctx.measureText(item.phrase);
      const wordW = Math.max(100, metrics.width);
      if (x + wordW > xMax) break; // never slice a phrase at the margin

      if (isHeroSpotlight) {
        ctx.fillStyle = '#FFF4FA';
        ctx.shadowColor = 'rgba(255, 145, 200, 0.90)';
        ctx.shadowBlur = 12;
      } else if ((row + slotIdx) % 3 === 0) {
        ctx.fillStyle = '#FFD2E7';
        ctx.shadowColor = 'rgba(255, 114, 174, 0.60)';
        ctx.shadowBlur = 7;
      } else {
        ctx.fillStyle = '#FF94C4';
        ctx.shadowColor = 'rgba(235, 82, 148, 0.45)';
        ctx.shadowBlur = 5;
      }

      ctx.fillText(item.phrase, x, y + yNudge);
      ctx.shadowBlur = 0;

      x += wordW + 64;
    }
  }

  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Shared S-curved rose stem spine used by both emerald foliage and floating leaf-aura halo.
 */
function createRoseStemCurve() {
  return new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.0, -0.04, 0.0),
    new THREE.Vector3(-0.042, -0.58, 0.018),
    new THREE.Vector3(-0.052, -1.16, -0.018),
    new THREE.Vector3(0.038, -1.72, 0.012),
    new THREE.Vector3(0.01, -2.20, 0.0),
  ]);
}

const LEAF_SPECS = [
  { uStem: 0.28, dirX: 1, len: 0.96, maxW: 0.29, pitch: 0.22, yaw: -0.18, count: 4400 }, // larger upper-right
  { uStem: 0.52, dirX: -1, len: 0.84, maxW: 0.25, pitch: 0.05, yaw: 0.22, count: 3900 }, // medium mid-left
  { uStem: 0.76, dirX: 1, len: 0.58, maxW: 0.17, pitch: 0.46, yaw: -0.12, count: 2810 }, // smaller lower-right
];

/**
 * Builds the heavy 18,400-particle luminous emerald botanical cloud:
 * - 3,400 particles along the slender S-curved stem
 * - 1,800 particles forming a solid sculpted cupped calyx receptacle beneath the bud
 * - 1,850 particles forming 5 hugging pointed sepals curving out from the calyx rim
 * - 11,350 particles forming 3 lush veined leaves + petioles with glowing borders,
 *   midrib, 5 lateral pinnate veins per side, and warm champagne-gold glint accents (#FFE4B5)
 */
function buildEmeraldStemAndLeavesGeometry(stemCurve) {
  const positions = [];
  const disperses = [];
  const seeds = [];
  const sizes = [];
  const edges = [];
  const goldGlints = [];

  let rng = 1432026;
  const rand = () => {
    rng = (rng * 1664525 + 1013904223) >>> 0;
    return rng / 4294967296;
  };

  const pushPoint = (x, y, z, edgeVal, sizeVal, allowGold = true) => {
    positions.push(x, y, z);
    const th = rand() * Math.PI * 2;
    const rad = 0.72 + rand() * 1.65;
    disperses.push(Math.cos(th) * rad, (rand() - 0.45) * 1.85, Math.sin(th) * rad);
    seeds.push(rand());
    sizes.push(sizeVal);
    edges.push(edgeVal);
    goldGlints.push(allowGold && rand() < 0.068 ? 1.0 : 0.0);
  };

  // 1. Slender S-curved rose stem — 3,400 dense glowing particles
  const stemCount = 3400;
  for (let i = 0; i < stemCount; i += 1) {
    const u = i / (stemCount - 1);
    const pt = stemCurve.getPoint(u);
    const neckFlare = THREE.MathUtils.smoothstep(0.14 - u, 0.0, 0.14) * 0.038;
    const rTube = THREE.MathUtils.lerp(0.040, 0.017, u) + neckFlare;
    const ang = rand() * Math.PI * 2;
    const radial = Math.pow(rand(), 0.40) * rTube;
    const isRim = radial > rTube * 0.60 ? 0.96 : 0.56;
    pushPoint(
      pt.x + Math.cos(ang) * radial,
      pt.y + (rand() - 0.5) * 0.012,
      pt.z + Math.sin(ang) * radial,
      isRim,
      1.55 + rand() * 1.85
    );
  }

  // 2. Solid sculpted conical calyx receptacle cup beneath the bud — 1,800 particles
  const calyxCupCount = 1800;
  for (let i = 0; i < calyxCupCount; i += 1) {
    const v = Math.pow(rand(), 0.78);
    const y = THREE.MathUtils.lerp(-0.17, 0.06, v);
    const maxR = THREE.MathUtils.lerp(0.044, 0.20, Math.pow(v, 0.75));
    const ang = rand() * Math.PI * 2;
    const radial = rand() < 0.68 ? maxR * (0.76 + rand() * 0.24) : maxR * Math.sqrt(rand()) * 0.78;
    const isRim = v > 0.70 || radial > maxR * 0.80 ? 0.98 : 0.64;
    pushPoint(
      Math.cos(ang) * radial,
      y,
      Math.sin(ang) * radial,
      isRim,
      1.65 + rand() * 2.05
    );
  }

  // 3. 5 hugging pointed sepals emerging from calyx rim — 1,850 particles (370 each)
  for (let s = 0; s < 5; s += 1) {
    const az = (s / 5) * Math.PI * 2 + 0.34;
    const cosA = Math.cos(az);
    const sinA = Math.sin(az);
    for (let j = 0; j < 370; j += 1) {
      const v = Math.pow(rand(), 0.85);
      const spread = 0.12 + v * 0.45;
      const archY = 0.03 + Math.sin(v * Math.PI * 0.82) * 0.078 - Math.pow(v, 1.55) * 0.21;
      const halfW = 0.074 * (1.0 - v * 0.92) * Math.sin(Math.pow(v, 0.42) * Math.PI * 0.92);
      const uFrac = rand() < 0.35 ? (rand() < 0.5 ? -1 : 1) * (0.80 + rand() * 0.20) : rand() * 2 - 1;
      const u = uFrac * halfW;
      const px = cosA * spread - sinA * u;
      const pz = sinA * spread + cosA * u;
      const edge = Math.abs(uFrac) > 0.74 || v > 0.76 ? 1.0 : 0.64;
      pushPoint(px, archY, pz, edge, 1.55 + rand() * 1.85);
    }
  }

  // 4. Three lush pointed rose leaves with glowing midrib, 5 lateral veins & petioles — 11,350 particles
  LEAF_SPECS.forEach((leaf) => {
    const origin = stemCurve.getPoint(leaf.uStem);
    const cosY = Math.cos(leaf.yaw);
    const sinY = Math.sin(leaf.yaw);
    const petioleLen = 0.085;

    // Slender glowing petiole connecting stem cleanly to leaf base (80 particles each)
    for (let p = 0; p < 80; p += 1) {
      const t = p / 79;
      const lx = t * petioleLen * leaf.dirX;
      const ly = t * 0.025;
      const lz = (rand() - 0.5) * 0.013;
      pushPoint(
        origin.x + lx * cosY - lz * sinY,
        origin.y + ly + (rand() - 0.5) * 0.013,
        origin.z + lx * sinY + lz * cosY,
        0.92,
        1.50 + rand() * 1.60
      );
    }

    for (let i = 0; i < leaf.count; i += 1) {
      let v = Math.pow(rand(), 0.88);
      const roll = rand();
      let uFrac;
      let edgeVal;

      if (roll < 0.21) {
        uFrac = (rand() < 0.5 ? -1 : 1) * (0.88 + rand() * 0.12);
        edgeVal = 1.0;
      } else if (roll < 0.35) {
        uFrac = (rand() - 0.5) * 0.10;
        edgeVal = 0.97;
      } else if (roll < 0.55) {
        const veinIdx = Math.floor(rand() * 5);
        const side = rand() < 0.5 ? -1 : 1;
        const alongVein = 0.06 + rand() * 0.86;
        uFrac = side * alongVein;
        v = THREE.MathUtils.clamp(
          0.14 + veinIdx * 0.145 + alongVein * 0.24 + (rand() - 0.5) * 0.018,
          0.04,
          0.96
        );
        edgeVal = 0.88;
      } else {
        uFrac = (rand() * 2 - 1) * 0.90;
        edgeVal = 0.50 + Math.abs(uFrac) * 0.26;
      }

      const widthEnv = Math.sin(Math.pow(v, 0.66) * Math.PI) * leaf.maxW;
      const localX = petioleLen + v * leaf.len;
      const archY =
        0.02 + Math.sin(v * Math.PI * 0.85) * 0.14 + v * leaf.pitch * leaf.len * 0.48 - v * v * 0.08;
      const bladeW = uFrac * widthEnv;

      // Upward-forward leaf normal so veined emerald leaves stay broad in BOTH side & 3/4 views
      const bladeRoll = -0.44;
      const tiltedY = bladeW * Math.sin(bladeRoll) + (1.0 - uFrac * uFrac) * -0.022;
      const tiltedZ = bladeW * Math.cos(bladeRoll);

      const rx = localX * leaf.dirX;
      const wx = origin.x + rx * cosY - tiltedZ * sinY;
      const wz = origin.z + rx * sinY + tiltedZ * cosY;
      const wy = origin.y + archY + tiltedY;

      pushPoint(wx, wy, wz, edgeVal, 1.50 + rand() * 1.95);
    }
  });

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('aDisperse', new THREE.Float32BufferAttribute(disperses, 3));
  geo.setAttribute('aSeed', new THREE.Float32BufferAttribute(seeds, 1));
  geo.setAttribute('aSize', new THREE.Float32BufferAttribute(sizes, 1));
  geo.setAttribute('aEdge', new THREE.Float32BufferAttribute(edges, 1));
  geo.setAttribute('aGoldGlint', new THREE.Float32BufferAttribute(goldGlints, 1));
  return geo;
}

/**
 * Builds the dedicated 2,650-particle Floating Leaf-Aura & Fairy-Dust Halo drifting around
 * the 3 leaves, stem, and under-bud area in shimmering emerald-mint & warm champagne-gold.
 */
function buildLeafAuraGeometry(stemCurve, count = 2650) {
  const positions = new Float32Array(count * 3);
  const disperses = new Float32Array(count * 3);
  const seeds = new Float32Array(count);
  const sizes = new Float32Array(count);
  const tones = new Float32Array(count);

  let rng = 5511993;
  const rand = () => {
    rng = (rng * 1664525 + 1013904223) >>> 0;
    return rng / 4294967296;
  };

  for (let i = 0; i < count; i += 1) {
    let x;
    let y;
    let z;
    const zone = rand();

    if (zone < 0.56) {
      // Soft glowing aura enveloping the 3 veined leaves
      const leaf = LEAF_SPECS[Math.floor(rand() * LEAF_SPECS.length)];
      const origin = stemCurve.getPoint(leaf.uStem);
      const v = rand();
      const cosY = Math.cos(leaf.yaw);
      const sinY = Math.sin(leaf.yaw);
      const rx = (0.08 + v * leaf.len) * leaf.dirX;
      const archY = 0.02 + Math.sin(v * Math.PI * 0.85) * 0.14 + v * leaf.pitch * leaf.len * 0.45;
      const spreadR = 0.12 + rand() * 0.36;
      const th = rand() * Math.PI * 2;
      x = origin.x + rx * cosY + Math.cos(th) * spreadR;
      y = origin.y + archY + (rand() - 0.5) * 0.34;
      z = origin.z + rx * sinY + Math.sin(th) * spreadR;
    } else if (zone < 0.80) {
      // Fairy-dust halo hugging the curved stem
      const u = rand();
      const pt = stemCurve.getPoint(u);
      const r = 0.08 + Math.pow(rand(), 0.65) * 0.44;
      const th = rand() * Math.PI * 2;
      x = pt.x + Math.cos(th) * r;
      y = pt.y + (rand() - 0.5) * 0.18;
      z = pt.z + Math.sin(th) * r;
    } else {
      // Delicate shimmering mist right beneath the calyx & lower rosebud
      const r = 0.18 + Math.pow(rand(), 0.7) * 0.78;
      const th = rand() * Math.PI * 2;
      x = Math.cos(th) * r;
      y = -0.32 + rand() * 0.64;
      z = Math.sin(th) * r;
    }

    const i3 = i * 3;
    positions[i3] = x;
    positions[i3 + 1] = y;
    positions[i3 + 2] = z;

    const dTh = rand() * Math.PI * 2;
    const dRad = 0.65 + rand() * 1.45;
    disperses[i3] = Math.cos(dTh) * dRad;
    disperses[i3 + 1] = (rand() - 0.45) * 1.4;
    disperses[i3 + 2] = Math.sin(dTh) * dRad;

    seeds[i] = rand();
    sizes[i] = 1.25 + Math.pow(rand(), 1.5) * 2.85;
    // 55% emerald-mint fairy dust, 45% warm champagne-gold glints
    tones[i] = rand() < 0.16 ? 0.85 + rand() * 0.15 : rand() * 0.35;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('aDisperse', new THREE.BufferAttribute(disperses, 3));
  geo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));
  geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
  geo.setAttribute('aTone', new THREE.BufferAttribute(tones, 1));
  return geo;
}

/**
 * Transforms a local petal vertex into roseRoot space for a given tilt angle & bloom state.
 */
function transformPetalPoint(px, py, pz, cfg, uBloom, tiltAngle) {
  let x = px * cfg.scale;
  let y = py * cfg.scale;
  let z = pz * cfg.scale;

  const v = cfg.vSample;
  const uNorm = cfg.uSample;
  const budCupMask = THREE.MathUtils.smoothstep(v, 0.38, 1.0);
  const inwardBudCup = (1.0 - uBloom) * budCupMask * budCupMask * (0.10 + cfg.f * 0.10) * cfg.scale;
  z -= inwardBudCup;

  const lipMask = THREE.MathUtils.smoothstep(v, 0.58, 1.0);
  const edgeMask = 0.60 + 0.40 * Math.abs(uNorm * 2.0 - 1.0);
  const curlStrength = uBloom * (0.022 + cfg.f * 0.115) * cfg.scale;
  z += lipMask * lipMask * curlStrength * edgeMask;
  y -= lipMask * lipMask * lipMask * curlStrength * 0.30;

  const cz = Math.cos(cfg.rotZ);
  const sz = Math.sin(cfg.rotZ);
  const rx = x * cz - y * sz;
  const ry = x * sz + y * cz;
  const rz = z;

  const cx = Math.cos(tiltAngle);
  const sx = Math.sin(tiltAngle);
  const tx = rx;
  const ty = cfg.baseY + (ry * cx - rz * sx);
  const tz = cfg.baseRadius + (ry * sx + rz * cx);

  const ca = Math.cos(cfg.azimuth);
  const sa = Math.sin(cfg.azimuth);
  return [tx * ca + tz * sa, ty, -tx * sa + tz * ca];
}

/**
 * Builds the dedicated 9,600+ luminous pink & ivory-gold rose-petal stardust coalescence cloud.
 */
function buildRosePetalParticleGeometry(petalConfigs, tierSpecs) {
  const perPetal = 178; // 54 * 178 = 9,612 luminous rose-petal stardust particles
  const total = petalConfigs.length * perPetal;

  const budPositions = new Float32Array(total * 3);
  const bloomPositions = new Float32Array(total * 3);
  const disperses = new Float32Array(total * 3);
  const seeds = new Float32Array(total);
  const sizes = new Float32Array(total);
  const isRims = new Float32Array(total);
  const tones = new Float32Array(total);
  const delays = new Float32Array(total);

  let rng = 7733143;
  const rand = () => {
    rng = (rng * 1664525 + 1013904223) >>> 0;
    return rng / 4294967296;
  };

  let idx = 0;
  for (let p = 0; p < petalConfigs.length; p += 1) {
    const cfg = petalConfigs[p];
    const spec = tierSpecs[cfg.tierIdx];

    for (let k = 0; k < perPetal; k += 1) {
      const isRim = k < Math.floor(perPetal * 0.32);
      let uNorm;
      let v;
      if (isRim) {
        if (rand() < 0.72) {
          uNorm = 0.06 + rand() * 0.88;
          v = 0.88 + rand() * 0.12;
        } else {
          uNorm = rand() < 0.5 ? rand() * 0.11 : 0.89 + rand() * 0.11;
          v = 0.24 + rand() * 0.74;
        }
      } else {
        uNorm = 0.05 + rand() * 0.90;
        v = 0.06 + Math.pow(rand(), 0.76) * 0.90;
      }

      const [lx, ly, lz] = evalPetalSurfacePoint(
        uNorm,
        v,
        spec.tierFrac,
        spec.widthScale,
        spec.heightScale,
        spec.cupSpan
      );

      const sampleCfg = { ...cfg, uSample: uNorm, vSample: v };
      const [bx, by, bz] = transformPetalPoint(lx, ly, lz, sampleCfg, 0.0, cfg.closedTilt);
      const [fx, fy, fz] = transformPetalPoint(lx, ly, lz, sampleCfg, 1.0, cfg.openTilt);

      const i3 = idx * 3;
      budPositions[i3] = bx;
      budPositions[i3 + 1] = by;
      budPositions[i3 + 2] = bz;

      bloomPositions[i3] = fx;
      bloomPositions[i3 + 1] = fy;
      bloomPositions[i3 + 2] = fz;

      const th = rand() * Math.PI * 2;
      const rad = 0.55 + rand() * 1.75;
      disperses[i3] = Math.cos(th) * rad;
      disperses[i3 + 1] = (rand() - 0.42) * 1.95;
      disperses[i3 + 2] = Math.sin(th) * rad;

      seeds[idx] = rand();
      sizes[idx] = isRim ? 1.55 + rand() * 1.95 : 1.35 + rand() * 1.85;
      isRims[idx] = isRim ? 1.0 : 0.0;
      tones[idx] = isRim ? 0.55 + rand() * 0.45 : rand() * 0.85;
      delays[idx] = cfg.delay;
      idx += 1;
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(budPositions, 3));
  geo.setAttribute('aBloomPos', new THREE.BufferAttribute(bloomPositions, 3));
  geo.setAttribute('aDisperse', new THREE.BufferAttribute(disperses, 3));
  geo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));
  geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
  geo.setAttribute('aIsRim', new THREE.BufferAttribute(isRims, 1));
  geo.setAttribute('aTone', new THREE.BufferAttribute(tones, 1));
  geo.setAttribute('aDelay', new THREE.BufferAttribute(delays, 1));
  return geo;
}

/**
 * Builds the upgraded 2,400-particle multi-width Double-Helix Stardust Ribbon
 * weaving gracefully past the leaves and up around the blooming petals.
 */
function buildDoubleHelixStardustGeometry(count = 2400) {
  const positions = new Float32Array(count * 3);
  const seeds = new Float32Array(count);
  const sizes = new Float32Array(count);
  const tones = new Float32Array(count);
  const phases = new Float32Array(count);
  const cores = new Float32Array(count);

  let rng = 998877;
  const rand = () => {
    rng = (rng * 1664525 + 1013904223) >>> 0;
    return rng / 4294967296;
  };

  for (let i = 0; i < count; i += 1) {
    const strand = i % 2; // 0 = primary champagne-rose helix, 1 = counter-phased companion helix
    const halfCount = Math.floor(count / 2);
    const localIdx = Math.floor(i / 2);
    const t = localIdx / Math.max(halfCount - 1, 1);

    const baseAngle = strand === 0 ? -0.55 + t * Math.PI * 2.65 : -0.55 + Math.PI + t * Math.PI * 2.55;
    const radius =
      strand === 0
        ? 0.86 + Math.sin(t * Math.PI) * 0.68
        : 0.74 + Math.sin(t * Math.PI * 0.92 + 0.25) * 0.56;
    const y = -2.12 + t * 3.25;

    // Multi-width ribbon cross-section: tight sparkling core thread + wide soft bokeh wisp aura
    const roll = rand();
    let spread;
    let isCore;
    if (roll < 0.45) {
      spread = 0.042;
      isCore = 1.0;
    } else if (roll < 0.85) {
      spread = 0.14 + (1.0 - Math.abs(t - 0.5) * 1.2) * 0.08;
      isCore = 0.55;
    } else {
      spread = 0.28;
      isCore = 0.18;
    }

    const rOff = (rand() - 0.5) * spread;
    const yOff = (rand() - 0.5) * spread * 0.85;
    const zOff = (rand() - 0.5) * spread;

    positions[i * 3] = Math.cos(baseAngle) * (radius + rOff) + zOff * 0.5;
    positions[i * 3 + 1] = y + yOff;
    positions[i * 3 + 2] = Math.sin(baseAngle) * (radius + rOff) - zOff * 0.5;

    seeds[i] = rand();
    sizes[i] = isCore > 0.8 ? 1.55 + Math.pow(rand(), 1.4) * 2.9 : 1.15 + Math.pow(rand(), 1.6) * 2.3;
    tones[i] = strand === 0 ? rand() * 0.65 : 0.35 + rand() * 0.65;
    phases[i] = t;
    cores[i] = isCore;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));
  geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
  geo.setAttribute('aTone', new THREE.BufferAttribute(tones, 1));
  geo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
  geo.setAttribute('aCore', new THREE.BufferAttribute(cores, 1));
  return geo;
}

/**
 * Builds 540+ fine pinprick stars across deep space (with subtle Milky Way concentration).
 */
function buildPinprickStarfieldGeometry(count = 540) {
  const positions = new Float32Array(count * 3);
  const seeds = new Float32Array(count);
  const sizes = new Float32Array(count);
  const colors = new Float32Array(count * 3);

  const palette = [
    [1.00, 0.97, 0.95], // warm star white
    [0.78, 0.89, 1.00], // soft starlight blue
    [1.00, 0.85, 0.68], // pale champagne
    [1.00, 0.74, 0.86], // soft rose starlight
  ];

  let rng = 3141592;
  const rand = () => {
    rng = (rng * 1664525 + 1013904223) >>> 0;
    return rng / 4294967296;
  };

  for (let i = 0; i < count; i += 1) {
    let x;
    let y;
    let z;

    if (i < Math.floor(count * 0.38)) {
      // Subtle diagonal Milky Way star cluster band across far sky
      const along = (rand() - 0.5) * 18.0;
      const across = (rand() - 0.5) * 3.8 + (rand() - 0.5) * 2.2;
      x = along * 0.82 + across * 0.55;
      y = along * 0.52 - across * 0.82 + 0.4;
      z = -7.5 - rand() * 7.0;
    } else {
      const r = 6.5 + rand() * 12.0;
      const th = rand() * Math.PI * 2;
      const phi = Math.acos(2 * rand() - 1);
      x = r * Math.sin(phi) * Math.cos(th);
      y = r * Math.cos(phi) * 0.82;
      z = r * Math.sin(phi) * Math.sin(th) - 3.2;
    }

    positions[i * 3] = x;
    positions[i * 3 + 1] = y;
    positions[i * 3 + 2] = z;
    seeds[i] = rand();
    sizes[i] = 1.05 + Math.pow(rand(), 1.8) * 2.15;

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

/**
 * Builds 165 crisp 4-pointed diamond cosmic star sprites scattered in depth.
 */
function buildDiamondStarfieldGeometry(count = 165) {
  const positions = new Float32Array(count * 3);
  const seeds = new Float32Array(count);
  const sizes = new Float32Array(count);
  const colors = new Float32Array(count * 3);

  const palette = [
    [1.00, 0.97, 0.99], // crisp warm-white
    [1.00, 0.84, 0.62], // warm champagne
    [0.74, 0.88, 1.00], // pale starlight blue
    [1.00, 0.66, 0.82], // rose-gold tint
  ];

  let rng = 445566;
  const rand = () => {
    rng = (rng * 1664525 + 1013904223) >>> 0;
    return rng / 4294967296;
  };

  for (let i = 0; i < count; i += 1) {
    const r = 4.8 + rand() * 11.0;
    const th = rand() * Math.PI * 2;
    const phi = Math.acos(2 * rand() - 1);
    positions[i * 3] = r * Math.sin(phi) * Math.cos(th);
    positions[i * 3 + 1] = r * Math.cos(phi) * 0.78;
    positions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(th) - 2.6;

    seeds[i] = rand();
    sizes[i] = rand() < 0.28 ? 5.6 + rand() * 6.4 : 2.2 + rand() * 3.0;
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

/**
 * Builds 480+ slow-drifting 3D depth-of-field bokeh firefly orbs in champagne-gold & pale blush.
 */
function buildAmbientBokehGeometry(count = 480) {
  const positions = new Float32Array(count * 3);
  const seeds = new Float32Array(count);
  const sizes = new Float32Array(count);
  const tones = new Float32Array(count);

  let rng = 8822446;
  const rand = () => {
    rng = (rng * 1664525 + 1013904223) >>> 0;
    return rng / 4294967296;
  };

  for (let i = 0; i < count; i += 1) {
    const th = rand() * Math.PI * 2;
    const isForeground = i < Math.floor(count * 0.24);
    const rad = isForeground ? 1.85 + rand() * 3.2 : 2.4 + rand() * 8.5;
    const y = (rand() - 0.5) * (isForeground ? 4.8 : 9.2);
    const zShift = isForeground ? 0.6 : -2.6;

    positions[i * 3] = Math.cos(th) * rad;
    positions[i * 3 + 1] = y;
    positions[i * 3 + 2] = Math.sin(th) * rad + zShift;

    seeds[i] = rand();
    sizes[i] = isForeground ? 6.5 + Math.pow(rand(), 1.3) * 11.5 : 3.4 + Math.pow(rand(), 1.4) * 7.8;
    tones[i] = rand();
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));
  geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
  geo.setAttribute('aTone', new THREE.BufferAttribute(tones, 1));
  return geo;
}

/**
 * Builds a 48-point tapered shooting star trail geometry.
 */
function buildShootingStarGeometry(segments = 48) {
  const positions = new Float32Array(segments * 3);
  const fracs = new Float32Array(segments);
  for (let i = 0; i < segments; i += 1) {
    fracs[i] = i / (segments - 1);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('aFrac', new THREE.BufferAttribute(fracs, 1));
  return geo;
}

function readOptionalPolarOverride() {
  if (typeof window === 'undefined') return null;
  const params = new URLSearchParams(window.location.search);
  const raw = params.get('polar');
  if (raw === null || raw === '') return null;
  const val = Number(raw);
  return Number.isFinite(val) ? THREE.MathUtils.clamp(val, 0.06, Math.PI * 0.56) : null;
}

export default function RoseCanvas({
  isZoomed,
  isDiving,
  lockedTime = null,
  onBloomComplete,
  onTimeTick,
  onUserInteract,
}) {
  const containerRef = useRef(null);
  const zoomedRef = useRef(isZoomed);
  const divingRef = useRef(isDiving);
  const bloomCompleteRef = useRef(onBloomComplete);
  const timeTickRef = useRef(onTimeTick);
  const userInteractRef = useRef(onUserInteract);

  zoomedRef.current = isZoomed;
  divingRef.current = isDiving;
  bloomCompleteRef.current = onBloomComplete;
  timeTickRef.current = onTimeTick;
  userInteractRef.current = onUserInteract;

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return undefined;

    let disposed = false;
    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;
    const aspect = width / height;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const lockedPolar = readOptionalPolarOverride();

    const calcPortraitScale = (a) => (a < 0.85 ? 1.24 : 1.0);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#060718');

    const camera = new THREE.PerspectiveCamera(40, aspect, 0.06, 85);

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    });
    renderer.setPixelRatio(dpr);
    renderer.setSize(width, height);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.06;
    renderer.domElement.style.touchAction = 'none';
    renderer.domElement.style.cursor = 'grab';
    container.appendChild(renderer.domElement);

    const maxAniso = renderer.capabilities.getMaxAnisotropy();

    // Tasteful calibrated bloom: luminous foliage, bokeh & calligraphy without blown-out neon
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
    // 1. Makoto Shinkai Twilight-Cosmic Sky + Milky Way Veil + Multi-Depth Stars + Bokeh + Shooting Star
    // -----------------------------------------------------------------------
    const bgMat = new THREE.ShaderMaterial({
      vertexShader: COSMIC_BG_VERTEX,
      fragmentShader: COSMIC_BG_FRAGMENT,
      depthWrite: false,
      depthTest: false,
      uniforms: {
        uTime: { value: 0 },
        uAspect: { value: aspect },
      },
    });
    const bgQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), bgMat);
    bgQuad.frustumCulled = false;
    bgQuad.renderOrder = -10;
    scene.add(bgQuad);

    const pinprickGeo = buildPinprickStarfieldGeometry(540);
    const pinprickMat = new THREE.ShaderMaterial({
      vertexShader: PINPRICK_STAR_VERTEX,
      fragmentShader: PINPRICK_STAR_FRAGMENT,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: dpr },
      },
    });
    const pinprickStars = new THREE.Points(pinprickGeo, pinprickMat);
    scene.add(pinprickStars);

    const starGeo = buildDiamondStarfieldGeometry(165);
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

    const bokehGeo = buildAmbientBokehGeometry(480);
    const bokehMat = new THREE.ShaderMaterial({
      vertexShader: AMBIENT_BOKEH_VERTEX,
      fragmentShader: AMBIENT_BOKEH_FRAGMENT,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: dpr },
        uOpacity: { value: 1.0 },
      },
    });
    const ambientBokeh = new THREE.Points(bokehGeo, bokehMat);
    scene.add(ambientBokeh);

    const shootingGeo = buildShootingStarGeometry(48);
    const shootingMat = new THREE.ShaderMaterial({
      vertexShader: SHOOTING_STAR_VERTEX,
      fragmentShader: SHOOTING_STAR_FRAGMENT,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uHeadPos: { value: new THREE.Vector3(0, 4, -6) },
        uTailDir: { value: new THREE.Vector3(0.82, 0.57, 0).normalize() },
        uTailLen: { value: 1.65 },
        uVis: { value: 0 },
        uPixelRatio: { value: dpr },
      },
    });
    const shootingStar = new THREE.Points(shootingGeo, shootingMat);
    shootingStar.frustumCulled = false;
    scene.add(shootingStar);

    // -----------------------------------------------------------------------
    // 2. Master Interactive Rose Assembly (18,400+ Emerald Foliage + 2,650 Aura + 2,400 Double-Helix)
    // -----------------------------------------------------------------------
    const roseRoot = new THREE.Group();
    roseRoot.position.set(0, 0.56, 0);
    scene.add(roseRoot);

    const stemCurve = createRoseStemCurve();

    // 18,400+ heavy luminous emerald foliage particles
    const emeraldGeo = buildEmeraldStemAndLeavesGeometry(stemCurve);
    const emeraldMat = new THREE.ShaderMaterial({
      vertexShader: EMERALD_PARTICLE_VERTEX,
      fragmentShader: EMERALD_PARTICLE_FRAGMENT,
      transparent: true,
      depthWrite: false,
      blending: THREE.NormalBlending,
      uniforms: {
        uTime: { value: 0 },
        uCoalesce: { value: 0 },
        uPixelRatio: { value: dpr },
      },
    });
    const emeraldPoints = new THREE.Points(emeraldGeo, emeraldMat);
    roseRoot.add(emeraldPoints);

    // 2,650+ floating emerald-mint & champagne-gold leaf-aura fairy dust
    const leafAuraGeo = buildLeafAuraGeometry(stemCurve, 2650);
    const leafAuraMat = new THREE.ShaderMaterial({
      vertexShader: LEAF_AURA_VERTEX,
      fragmentShader: LEAF_AURA_FRAGMENT,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uCoalesce: { value: 0 },
        uOpacity: { value: 1.0 },
        uPixelRatio: { value: dpr },
      },
    });
    const leafAuraPoints = new THREE.Points(leafAuraGeo, leafAuraMat);
    roseRoot.add(leafAuraPoints);

    // 2,400+ multi-width double-helix stardust ribbon
    const spiralGeo = buildDoubleHelixStardustGeometry(2400);
    const spiralMat = new THREE.ShaderMaterial({
      vertexShader: SPIRAL_DUST_VERTEX,
      fragmentShader: SPIRAL_DUST_FRAGMENT,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: dpr },
        uOpacity: { value: 0.85 },
      },
    });
    const spiralTrail = new THREE.Points(spiralGeo, spiralMat);
    roseRoot.add(spiralTrail);

    // -----------------------------------------------------------------------
    // 3. 54 Upright-to-Chalice Typography Petals + Smooth Rounded Velvet Vortex Core
    // -----------------------------------------------------------------------
    const petalGroup = new THREE.Group();
    roseRoot.add(petalGroup);

    // Smooth low rounded dark-velvet dome (#12030C) — ZERO cone/pyramid peak, 100% center gap blocker!
    const coreBlockerMat = new THREE.ShaderMaterial({
      vertexShader: CORE_BLOCKER_VERTEX,
      fragmentShader: CORE_BLOCKER_FRAGMENT,
      transparent: true,
      depthWrite: true,
      uniforms: {
        uMeshReveal: { value: 0 },
        uCoreGlow: { value: 0 },
      },
    });

    const coreDomeGeo = new THREE.SphereGeometry(0.165, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.56);
    coreDomeGeo.scale(1.0, 0.58, 1.0);
    const coreDomeMesh = new THREE.Mesh(coreDomeGeo, coreBlockerMat);
    coreDomeMesh.position.set(0, 0.03, 0);
    petalGroup.add(coreDomeMesh);

    const coreFloorGeo = new THREE.CylinderGeometry(0.19, 0.13, 0.06, 24);
    const coreFloorMesh = new THREE.Mesh(coreFloorGeo, coreBlockerMat);
    coreFloorMesh.position.set(0, 0.01, 0);
    petalGroup.add(coreFloorMesh);

    const tierSpecs = [
      { tierFrac: 0.0, widthScale: 0.22, heightScale: 0.54, cupSpan: 1.46 }, // Tier 0: smooth recessed velvet vortex
      { tierFrac: 0.14, widthScale: 0.27, heightScale: 0.64, cupSpan: 1.28 }, // Tier 1: soft inner spiral cup
      { tierFrac: 0.30, widthScale: 0.34, heightScale: 0.84, cupSpan: 1.06 }, // Tier 2: inner-mid cup
      { tierFrac: 0.48, widthScale: 0.42, heightScale: 0.92, cupSpan: 0.90 }, // Tier 3: mid hero chalice
      { tierFrac: 0.66, widthScale: 0.50, heightScale: 0.99, cupSpan: 0.78 }, // Tier 4: mid-outer hero chalice
      { tierFrac: 0.84, widthScale: 0.57, heightScale: 1.05, cupSpan: 0.66 }, // Tier 5: sweeping outer chalice
      { tierFrac: 1.0, widthScale: 0.63, heightScale: 1.10, cupSpan: 0.56 }, // Tier 6: lush framing outer bowl
    ];

    const tierGeos = tierSpecs.map((spec) =>
      createTypographyPetalGeometry(spec.tierFrac, spec.widthScale, spec.heightScale, spec.cupSpan)
    );

    const petalItems = [];
    const petalConfigs = [];
    const petalTextures = [];
    let heroAssignCursor = 0;
    let otherAssignCursor = 0;

    for (let i = 0; i < PETAL_COUNT; i += 1) {
      const f = i / (PETAL_COUNT - 1);
      const isInnerCore = i < INNER_CORE_COUNT;
      const azimuth = i * GOLDEN_ANGLE;

      let tierIdx;
      let baseRadius;
      let baseY;
      let closedTilt;
      let openTilt;

      if (isInnerCore) {
        // Gently rounded, recessed spiral core — ZERO pointed pyramid peak, ZERO center hole!
        if (i < 6) {
          const fi6 = i / 5;
          tierIdx = 0;
          baseRadius = -0.012 + fi6 * 0.032;
          baseY = 0.035 - fi6 * 0.015;
          closedTilt = 0.01 + fi6 * 0.04;
          openTilt = 0.07 + fi6 * 0.11;
        } else {
          const fi = (i - 6) / 5;
          tierIdx = 1;
          baseRadius = 0.018 + fi * 0.036;
          baseY = 0.055 - fi * 0.02;
          closedTilt = 0.03 + fi * 0.04;
          openTilt = 0.14 + fi * 0.12;
        }
      } else {
        const fOuter = (i - INNER_CORE_COUNT) / (PETAL_COUNT - INNER_CORE_COUNT - 1);
        tierIdx = Math.min(6, 2 + Math.floor(fOuter * 5));
        baseRadius = 0.054 + Math.pow(fOuter, 1.12) * 0.135;
        baseY = 0.085 - Math.pow(fOuter, 0.95) * 0.135;
        closedTilt = 0.04 + fOuter * 0.17;
        openTilt = 0.23 + Math.pow(fOuter, 0.88) * 0.65;
      }

      let variant;
      if (i >= 10 && i <= 48 && Math.cos(azimuth) > 0.15) {
        variant = heroAssignCursor % 3;
        heroAssignCursor += 1;
      } else {
        variant = 3 + (otherAssignCursor % (TEXTURE_VARIANT_COUNT - 3));
        otherAssignCursor += 1;
      }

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
          uMeshReveal: { value: 0 },
          uZoomClarity: { value: 0 },
          uTextGain: { value: tierIdx <= 1 ? 0.55 * (0.86 + 0.28 * ((i * 0.61) % 1)) : 1.0 },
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

      const s = 0.95 + ((i * 17) % 5) * 0.020;
      const rotZ = (((i * 11) % 7) - 3) * 0.012;

      const mesh = new THREE.Mesh(tierGeos[tierIdx], petalMat);
      mesh.scale.set(s, s, s);
      mesh.rotation.z = rotZ;
      pivot.add(mesh);
      azHolder.add(pivot);
      petalGroup.add(azHolder);

      const delay = (1.0 - f) * 0.30;

      petalItems.push({
        pivot,
        mat: petalMat,
        variant,
        f,
        closedTilt,
        openTilt,
        delay,
      });

      petalConfigs.push({
        tierIdx,
        azimuth,
        baseRadius,
        baseY,
        closedTilt,
        openTilt,
        scale: s,
        rotZ,
        f,
        delay,
      });
    }

    // Dedicated 9,600+ luminous pink & ivory-gold rose-petal stardust coalescence layer
    const roseParticleGeo = buildRosePetalParticleGeometry(petalConfigs, tierSpecs);
    const roseParticleMat = new THREE.ShaderMaterial({
      vertexShader: ROSE_PARTICLE_VERTEX,
      fragmentShader: ROSE_PARTICLE_FRAGMENT,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uCoalesce: { value: 0 },
        uBloomGlobal: { value: 0 },
        uInteriorFade: { value: 1.0 },
        uRimScale: { value: 0.24 },
        uPixelRatio: { value: dpr },
      },
    });
    const roseParticlePoints = new THREE.Points(roseParticleGeo, roseParticleMat);
    roseRoot.add(roseParticlePoints);

    // Preload Google Fonts explicitly before painting all 8x 2048x2048 petal CanvasTextures
    (async () => {
      try {
        if (document.fonts && typeof document.fonts.load === 'function') {
          await Promise.allSettled([
            document.fonts.load('600 60px "Cormorant Garamond"'),
            document.fonts.load('italic 600 66px "Cormorant Garamond"'),
            document.fonts.load('500 56px "Plus Jakarta Sans"'),
            document.fonts.load(
              '600 56px "Noto Nastaliq Urdu"',
              '\u0645\u06CC\u06BA \u062A\u0645 \u0633\u06D2 \u0645\u062D\u0628\u062A \u06A9\u0631\u062A\u0627 \u06C1\u0648\u06BA'
            ),
            document.fonts.load('600 64px "Noto Serif JP"', '\u611B\u3057\u3066\u308B'),
            document.fonts.ready,
          ]);
        }
      } catch {
        // continue with available fallback fonts
      }
      if (disposed) return;

      for (let v = 0; v < TEXTURE_VARIANT_COUNT; v += 1) {
        petalTextures.push(createPetalTypographyTexture(v, maxAniso));
      }
      for (let i = 0; i < petalItems.length; i += 1) {
        const item = petalItems[i];
        item.mat.uniforms.uTextMap.value = petalTextures[item.variant];
      }
    })();

    // -----------------------------------------------------------------------
    // 4. 360° Inertial Orbit Drag + Canopy-Safe Polar Floor Clamp + Wheel/Pinch Zoom
    // -----------------------------------------------------------------------
    const orbit = {
      isDragging: false,
      lastX: 0,
      lastY: 0,
      rotY: 0.0,
      polarOffset: 0.0,
      velY: 0,
      velPolar: 0,
      userZoomOffset: 0,
      pinchDist: 0,
    };

    const activePointers = new Map();

    const notifyManualInteract = () => {
      if (userInteractRef.current) userInteractRef.current();
    };

    const onPointerDown = (e) => {
      if (divingRef.current) return;
      activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (activePointers.size === 1) {
        orbit.isDragging = true;
        orbit.lastX = e.clientX;
        orbit.lastY = e.clientY;
        orbit.velY = 0;
        orbit.velPolar = 0;
        renderer.domElement.style.cursor = 'grabbing';
      } else if (activePointers.size === 2) {
        orbit.isDragging = false;
        const pts = Array.from(activePointers.values());
        orbit.pinchDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
        notifyManualInteract();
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
        orbit.userZoomOffset = THREE.MathUtils.clamp(orbit.userZoomOffset + delta * 0.009, -2.8, 1.8);
        notifyManualInteract();
        return;
      }

      if (!orbit.isDragging) return;
      const dx = e.clientX - orbit.lastX;
      const dy = e.clientY - orbit.lastY;
      orbit.lastX = e.clientX;
      orbit.lastY = e.clientY;

      if (Math.abs(dx) > 1.5 || Math.abs(dy) > 1.5) {
        notifyManualInteract();
      }

      orbit.velY = dx * 0.0065;
      orbit.velPolar = dy * 0.0046;
      orbit.rotY += orbit.velY;
      orbit.polarOffset = THREE.MathUtils.clamp(orbit.polarOffset + orbit.velPolar, -1.15, 0.72);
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
      notifyManualInteract();
      orbit.userZoomOffset = THREE.MathUtils.clamp(
        orbit.userZoomOffset + e.deltaY * 0.0022,
        -2.8,
        1.8
      );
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
      bgMat.uniforms.uAspect.value = nextAspect;
      pinprickMat.uniforms.uPixelRatio.value = nextDpr;
      starMat.uniforms.uPixelRatio.value = nextDpr;
      bokehMat.uniforms.uPixelRatio.value = nextDpr;
      shootingMat.uniforms.uPixelRatio.value = nextDpr;
      emeraldMat.uniforms.uPixelRatio.value = nextDpr;
      leafAuraMat.uniforms.uPixelRatio.value = nextDpr;
      roseParticleMat.uniforms.uPixelRatio.value = nextDpr;
      spiralMat.uniforms.uPixelRatio.value = nextDpr;
    };
    window.addEventListener('resize', handleResize);

    // -----------------------------------------------------------------------
    // 5. Animation Loop: Dual Coalesce -> Velvet Bloom -> Distance-Adaptive Macro Dolly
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
    const camBase = new THREE.Vector3();
    const camArcCtrl = new THREE.Vector3();
    const camZoomPos = new THREE.Vector3(0.09, 1.78, 0.82);
    const camCurrent = new THREE.Vector3();
    const lookSide = new THREE.Vector3(0, 0.06, 0);
    const lookTop = new THREE.Vector3(0, 0.36, 0);
    const lookBase = new THREE.Vector3();
    const lookZoom = new THREE.Vector3(0.03, 0.54, 0.18);
    const lookCurrent = new THREE.Vector3();
    const camOffset = new THREE.Vector3();

    const shootStartA = new THREE.Vector3(4.2, 3.1, -6.2);
    const shootEndA = new THREE.Vector3(1.1, 1.35, -6.2);
    const shootStartB = new THREE.Vector3(-4.0, 2.95, -6.4);
    const shootEndB = new THREE.Vector3(-1.0, 1.25, -6.4);
    const shootHead = new THREE.Vector3();
    const shootDir = new THREE.Vector3();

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

      // Phase A (0.0s -> 2.4s): Simultaneous dual stardust coalescence (18,400 emerald + 9,612 rose)
      const coalesceP = THREE.MathUtils.clamp(simTime / COALESCE_END_SEC, 0, 1);
      emeraldMat.uniforms.uTime.value = simTime;
      emeraldMat.uniforms.uCoalesce.value = coalesceP;
      leafAuraMat.uniforms.uTime.value = simTime;
      leafAuraMat.uniforms.uCoalesce.value = coalesceP;

      // Crossfade velvet typography petals smoothly under settling stardust, then lock opaque Z-buffer
      const meshReveal = THREE.MathUtils.smoothstep(simTime, 1.85, 2.85);
      const interiorFade = 1.0 - THREE.MathUtils.smoothstep(simTime, 1.95, 2.95);
      const shouldBeTransparent = meshReveal < 0.999;

      coreBlockerMat.uniforms.uMeshReveal.value = meshReveal;
      if (coreBlockerMat.transparent !== shouldBeTransparent) {
        coreBlockerMat.transparent = shouldBeTransparent;
        coreBlockerMat.needsUpdate = true;
      }

      // Smooth 3.2s curved macro zoom-in toggle toward hero 143-language petals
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

      // Camera arc: side-profile tall bud (t <= 2.4s) -> lush 3/4 chalice bloom (t = 7.5s)
      const arcRaw = THREE.MathUtils.clamp((simTime - 2.6) / 4.9, 0, 1);
      const arcEase = arcRaw * arcRaw * (3 - 2 * arcRaw);

      camSidePos.set(0, 0.12, 6.15 * portraitScale);
      camTopPos.set(0, 2.36 * portraitScale, 3.32 * portraitScale);
      camArcCtrl.set(0.10, 2.18 * portraitScale, 1.95);

      camBase.lerpVectors(camSidePos, camTopPos, arcEase);
      lookBase.lerpVectors(lookSide, lookTop, arcEase);

      const omt = 1.0 - zoomEase;
      camCurrent.set(
        omt * omt * camBase.x + 2 * omt * zoomEase * camArcCtrl.x + zoomEase * zoomEase * camZoomPos.x,
        omt * omt * camBase.y + 2 * omt * zoomEase * camArcCtrl.y + zoomEase * zoomEase * camZoomPos.y,
        omt * omt * camBase.z + 2 * omt * zoomEase * camArcCtrl.z + zoomEase * zoomEase * camZoomPos.z
      );
      lookCurrent.lerpVectors(lookBase, lookZoom, zoomEase);

      if (targetZoom > 0.5 && !orbit.isDragging && zoomMix < 0.99) {
        const relax = Math.pow(0.88, dt * 60);
        orbit.polarOffset *= relax;
        orbit.userZoomOffset *= relax;
      }

      // Canopy-safe spherical orbit floor clamp & radius clamp (NEVER dips below petals!)
      camOffset.copy(camCurrent).sub(lookCurrent);
      const baseRadius = Math.max(camOffset.length(), 0.2);
      const basePolar = Math.acos(THREE.MathUtils.clamp(camOffset.y / baseRadius, -1, 1));
      const baseAz = Math.atan2(camOffset.x, camOffset.z);

      const zoomedRadius = THREE.MathUtils.clamp(
        baseRadius + orbit.userZoomOffset * (1.0 - zoomEase * 0.55),
        1.15,
        8.2
      );
      const closeness = THREE.MathUtils.smoothstep(2.8 - zoomedRadius, 0.0, 1.5);
      const farMaxPolar = THREE.MathUtils.lerp(Math.PI * 0.51, Math.PI * 0.40, arcEase);
      const closeMaxPolar = 0.62;
      const maxPolar = THREE.MathUtils.lerp(
        farMaxPolar,
        closeMaxPolar,
        Math.max(zoomEase, closeness)
      );

      let finalPolar;
      if (lockedPolar !== null) {
        finalPolar = THREE.MathUtils.clamp(lockedPolar, 0.06, Math.PI * 0.56);
      } else {
        const desiredPolar = basePolar + orbit.polarOffset;
        finalPolar = THREE.MathUtils.clamp(desiredPolar, 0.10, maxPolar);
        orbit.polarOffset = finalPolar - basePolar;
      }

      camCurrent.set(
        lookCurrent.x + zoomedRadius * Math.sin(finalPolar) * Math.sin(baseAz),
        lookCurrent.y + zoomedRadius * Math.cos(finalPolar),
        lookCurrent.z + zoomedRadius * Math.sin(finalPolar) * Math.cos(baseAz)
      );

      if (lockedPolar === null) {
        const minSafeY = THREE.MathUtils.lerp(0.05, 1.42, arcEase * Math.max(zoomEase, closeness));
        if (camCurrent.y < minSafeY) {
          camCurrent.y = minSafeY;
        }
      }

      // Distance-adaptive text clarity: soft velvet shimmer afar -> razor-sharp calligraphy up close!
      const distClarity = THREE.MathUtils.smoothstep(3.6 - zoomedRadius, 0.0, 1.9);
      const zoomClarity = Math.max(zoomEase, distClarity);

      // Phase B (2.4s -> 7.5s): Layer-by-layer rose bloom
      const bloomGlobal = THREE.MathUtils.clamp(
        (simTime - BLOOM_START_SEC) / (BLOOM_END_SEC - BLOOM_START_SEC),
        0,
        1
      );

      for (let i = 0; i < petalItems.length; i += 1) {
        const item = petalItems[i];
        const localP = THREE.MathUtils.clamp(
          (bloomGlobal - item.delay) / Math.max(1.0 - item.delay, 0.01),
          0,
          1
        );
        const eased = 1.0 - Math.pow(1.0 - localP, 3.0);
        const breath = Math.sin(simTime * 1.0 + i * 0.35) * 0.008 * eased;

        item.pivot.rotation.x = THREE.MathUtils.lerp(item.closedTilt, item.openTilt, eased) + breath;
        item.mat.uniforms.uBloom.value = eased;
        item.mat.uniforms.uMeshReveal.value = meshReveal;
        item.mat.uniforms.uZoomClarity.value = zoomClarity;
        item.mat.uniforms.uTime.value = simTime;
        if (item.mat.transparent !== shouldBeTransparent) {
          item.mat.transparent = shouldBeTransparent;
          item.mat.needsUpdate = true;
        }
      }

      // Update particle & cosmic atmosphere uniforms
      bgMat.uniforms.uTime.value = simTime;
      pinprickMat.uniforms.uTime.value = simTime;
      starMat.uniforms.uTime.value = simTime;
      bokehMat.uniforms.uTime.value = simTime;
      bokehMat.uniforms.uOpacity.value = THREE.MathUtils.lerp(1.0, 0.12, zoomEase);

      roseParticleMat.uniforms.uTime.value = simTime;
      roseParticleMat.uniforms.uCoalesce.value = coalesceP;
      roseParticleMat.uniforms.uBloomGlobal.value = bloomGlobal;
      roseParticleMat.uniforms.uInteriorFade.value = interiorFade;
      roseParticleMat.uniforms.uRimScale.value = THREE.MathUtils.lerp(0.24, 0.04, zoomEase);

      leafAuraMat.uniforms.uOpacity.value = THREE.MathUtils.lerp(1.0, 0.14, zoomEase);
      spiralMat.uniforms.uTime.value = simTime;
      spiralMat.uniforms.uOpacity.value = 0.85 * (1.0 - zoomEase * 0.78);

      // Gentle ambient 3D parallax rotation on starfield/bokeh with orbit
      const skyParallax = orbit.rotY * 0.16;
      pinprickStars.rotation.y = skyParallax;
      starField.rotation.y = skyParallax * 1.15;
      ambientBokeh.rotation.y = orbit.rotY * 0.28;

      // Occasional distant ivory-gold shooting star every ~7 seconds across upper sky
      const shootClock = simTime + 4.95; // glides cleanly across upper-right sky at t ~ 2.6s, 9.6s, 16.6s
      const shootCycleIdx = Math.floor(shootClock / SHOOTING_STAR_PERIOD);
      const shootLocalT = shootClock % SHOOTING_STAR_PERIOD;
      const shootDur = 1.15;
      if (shootLocalT < shootDur && zoomEase < 0.55) {
        const p = shootLocalT / shootDur;
        const easeP = 1.0 - Math.pow(1.0 - p, 2.2);
        const useRight = shootCycleIdx % 2 === 0;
        const s0 = useRight ? shootStartA : shootStartB;
        const s1 = useRight ? shootEndA : shootEndB;
        shootHead.lerpVectors(s0, s1, easeP);
        shootDir.subVectors(s0, s1).normalize();
        const visEnv =
          Math.sin(p * Math.PI) * (1.0 - zoomEase * 1.8) * (1.0 - Math.max(0, diveElapsed));
        shootingMat.uniforms.uHeadPos.value.copy(shootHead);
        shootingMat.uniforms.uTailDir.value.copy(shootDir);
        shootingMat.uniforms.uVis.value = Math.max(0, visEnv);
      } else {
        shootingMat.uniforms.uVis.value = 0;
      }

      if (divingRef.current) {
        diveElapsed = Math.min(DIVE_DURATION_SEC, diveElapsed + dt);
        const dn = diveElapsed / DIVE_DURATION_SEC;
        const diveEase = dn < 0.5 ? 4 * dn * dn * dn : 1 - Math.pow(-2 * dn + 2, 3) / 2;

        coreBlockerMat.uniforms.uCoreGlow.value = diveEase;
        for (let i = 0; i < petalItems.length; i += 1) {
          petalItems[i].mat.uniforms.uCoreGlow.value = diveEase;
        }
        camCurrent.lerp(new THREE.Vector3(0, 1.05, 0.24), diveEase);
        lookCurrent.lerp(new THREE.Vector3(0, 0.68, 0), diveEase);
      } else {
        if (!orbit.isDragging) {
          const damping = Math.pow(0.92, dt * 60);
          orbit.velY *= damping;
          orbit.velPolar *= damping;
          orbit.polarOffset = THREE.MathUtils.clamp(orbit.polarOffset + orbit.velPolar, -1.15, 0.72);
          if (lockedTime === null) {
            orbit.rotY += orbit.velY + dt * (zoomEase > 0.5 ? 0.022 : 0.13);
          } else {
            orbit.rotY += orbit.velY;
          }
        }
      }

      roseRoot.rotation.y = orbit.rotY;
      roseRoot.rotation.x = 0;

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
