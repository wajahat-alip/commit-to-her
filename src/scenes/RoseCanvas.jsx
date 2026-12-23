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

// ---------------------------------------------------------------------------
// 1. Deep Velvety Midnight-Black Cosmic Sky (#040208 + faint #12061E whisper)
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

    // True deep velvety midnight-black (#040208 linear) with ultra-faint dark plum nebula whisper (#12061E)
    vec3 deepCosmic = vec3(0.0012, 0.0005, 0.0028);
    vec3 plumWhisper = vec3(0.0062, 0.0016, 0.0125);

    float diag = exp(-pow((p.x * 0.72 + p.y * 0.68 - 0.22) * 2.8, 2.0));
    float diag2 = exp(-pow((p.x * 0.65 - p.y * 0.75 + 0.26) * 3.4, 2.0)) * 0.45;

    vec3 col = deepCosmic + plumWhisper * (diag * 0.36 + diag2 * 0.24);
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
    vTwinkle = 0.54 + 0.46 * sin(uTime * (1.35 + aSeed * 2.3) + aSeed * 62.83);
    float ptSize = aSize * uPixelRatio * (6.4 / max(-mvPos.z, 1.0));
    gl_PointSize = clamp(ptSize, 2.0, 28.0 * uPixelRatio);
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
    float crossX = exp(-abs(uv.y) * 9.8) * exp(-abs(uv.x) * 2.35);
    float crossY = exp(-abs(uv.x) * 9.8) * exp(-abs(uv.y) * 2.35);
    float core = exp(-r * r * 16.0);
    float star = clamp((crossX + crossY) * 0.80 + core * 0.96, 0.0, 1.0) * (1.0 - smoothstep(0.72, 1.0, r));

    if (star < 0.01) discard;
    gl_FragColor = vec4(vColor * (0.98 + 0.38 * core), star * vTwinkle * 0.95);
  }
`;

// ---------------------------------------------------------------------------
// 3. Dense Luminous Mint-Emerald Particle Cloud Shader (11,800+ Particles:
//    Stem, Solid Calyx Cup, 5 Hugging Sepals & 3 Veined Leaves)
// ---------------------------------------------------------------------------
const EMERALD_PARTICLE_VERTEX = /* glsl */ `
  attribute vec3 aDisperse;
  attribute float aSeed;
  attribute float aSize;
  attribute float aEdge; // 1 = bright glowing leaf border/vein/calyx rim, 0.45..0.7 = lamina fill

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

    // Helical cosmic swirl converging smoothly into solid botanical form (0.0s -> 2.4s)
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

    float depthScale = 5.4 / max(-mvPos.z, 0.8);
    float sizePx = aSize * uPixelRatio * depthScale * (1.0 + (1.0 - ease) * 0.52);
    gl_PointSize = clamp(sizePx, 1.35, 8.8 * uPixelRatio);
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
    float dotGlow = exp(-d * d * 4.8) * (1.0 - smoothstep(0.68, 1.0, d));

    // Luminous mint-emerald palette (#22D39A -> #5CFFC8 -> #A8FFE4 linear-calibrated)
    vec3 deepEmerald = vec3(0.016, 0.62, 0.32);
    vec3 mintGlow    = vec3(0.105, 0.95, 0.58);
    vec3 brightMint  = vec3(0.420, 1.00, 0.78);

    vec3 col = mix(deepEmerald, mintGlow, smoothstep(0.32, 0.85, vEdge));
    col = mix(col, brightMint, smoothstep(0.82, 1.0, vEdge) * 0.68);

    float alpha = dotGlow * mix(0.24, 0.58, vEdge) * vTwinkle * (0.42 + 0.58 * vCoalesce);
    if (alpha < 0.004) discard;
    gl_FragColor = vec4(col * (0.86 + 0.36 * vEdge), alpha);
  }
`;

// ---------------------------------------------------------------------------
// 4. Dedicated Rose-Petal Stardust Coalescence Layer (9,600+ Particles)
//    Swirls & crystallizes simultaneously with emerald stem/leaves (0.0s -> 2.4s),
//    crossfades interior smoothly under dark velvet typography petals (1.95s -> 2.95s),
//    and retains a subtle shimmering pink-gold highlight tracing petal rims.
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
  uniform float uInteriorFade; // 1.0 during bud assembly -> 0.0 once velvet meshes settle
  uniform float uRimScale;     // ~0.24 shimmer at bloom -> ~0.04 on macro zoom
  uniform float uPixelRatio;

  varying float vTone;
  varying float vAlpha;
  varying float vIsRim;

  void main() {
    vTone = aTone;
    vIsRim = aIsRim;

    float ease = 1.0 - pow(1.0 - clamp(uCoalesce, 0.0, 1.0), 3.0);

    // Local petal bloom progression so rim stardust tracks unfurling petal lips cleanly
    float localB = clamp((uBloomGlobal - aDelay) / max(1.0 - aDelay, 0.01), 0.0, 1.0);
    float bEase = 1.0 - pow(1.0 - localB, 3.0);
    vec3 targetPos = mix(position, aBloomPos, bEase);

    // Helical cosmic stardust vortex converging into the tall upright rosebud
    float swirlAng = (1.0 - ease) * (2.8 + aSeed * 1.9);
    float cs = cos(swirlAng);
    float sn = sin(swirlAng);
    vec3 disp = vec3(
      aDisperse.x * cs - aDisperse.z * sn,
      aDisperse.y,
      aDisperse.x * sn + aDisperse.z * cs
    );
    vec3 pos = mix(targetPos + disp, targetPos, ease);

    // Delicate living stardust shimmer drift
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

    // Luminous blush-pink, sakura & ivory-gold stardust (#FF4D8D -> #FF85B8 -> #FFF0F6 / #FFE5C8)
    vec3 deepRose  = vec3(0.96, 0.09, 0.32);
    vec3 sakura    = vec3(1.00, 0.28, 0.54);
    vec3 blushIvory = vec3(1.00, 0.84, 0.91);
    vec3 ivoryGold = vec3(1.00, 0.78, 0.58);

    vec3 col = mix(deepRose, sakura, smoothstep(0.0, 0.55, vTone));
    col = mix(col, mix(blushIvory, ivoryGold, 0.35), smoothstep(0.55, 1.0, vTone));
    col = mix(col, blushIvory, vIsRim * 0.35);

    float alpha = bokeh * vAlpha * mix(0.32, 0.56, vIsRim);
    if (alpha < 0.004) discard;
    gl_FragColor = vec4(col * (0.95 + 0.30 * vIsRim), alpha);
  }
`;

// ---------------------------------------------------------------------------
// 5. Spiraling Rose-Gold Stardust Trail Shader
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
    float drift = sin(uTime * 0.9 + aPhase * 6.283) * 0.030;
    pos.x += drift;
    pos.y += cos(uTime * 0.7 + aSeed * 31.0) * 0.022;
    pos.z += sin(uTime * 0.8 + aSeed * 19.0) * 0.030;

    vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
    vAlpha = 0.35 + 0.65 * (0.5 + 0.5 * sin(uTime * (2.4 + aSeed * 3.0) + aSeed * 62.0));
    gl_PointSize = clamp(aSize * uPixelRatio * (5.5 / max(-mvPos.z, 0.8)), 1.2, 8.2 * uPixelRatio);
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
    vec3 rosePink = vec3(0.95, 0.22, 0.48);
    vec3 champagne = vec3(1.00, 0.72, 0.44);
    vec3 blushWhite = vec3(1.00, 0.84, 0.91);
    vec3 col = mix(rosePink, mix(champagne, blushWhite, 0.5), vTone);
    gl_FragColor = vec4(col * 1.12, bokeh * vAlpha * uOpacity);
  }
`;

// ---------------------------------------------------------------------------
// 6. Dark Velvet Center Receptacle Blocker Shader (ZERO Hollow Center Hole!)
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
    vec3 deepVelvet = vec3(0.0055, 0.0005, 0.0032); // #090207 linear
    vec3 roseHeart  = vec3(0.045, 0.003, 0.018);    // deep dark crimson core
    vec3 col = mix(deepVelvet, roseHeart, smoothstep(0.2, 1.0, vUv.y));
    col += vec3(0.55, 0.09, 0.24) * uCoreGlow * 0.55;
    gl_FragColor = vec4(col, clamp(uMeshReveal, 0.0, 1.0));
  }
`;

// ---------------------------------------------------------------------------
// 7. Typography-Textured Curved Rose Petal Shader (THE HERO VISUAL)
//    - Inward bud cupping when closed (height > width upright bud at t = 2.5s)
//    - Deep dark velvet burgundy-black base (#090207 -> #180410, ~94% opaque)
//    - ZERO harsh wireframe/white border lines; soft rosy inner rim glow (#D64278)
//    - Upright text on BOTH outer convex face AND inner concave bowl (!gl_FrontFacing)
// ---------------------------------------------------------------------------
const TYPO_PETAL_VERTEX = /* glsl */ `
  uniform float uTime;
  uniform float uBloom;
  uniform float uTier;
  uniform float uPetalSeed;

  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying vec3 vNormalW;

  void main() {
    vUv = uv;
    vec3 pos = position;
    vec3 norm = normal;

    // 1. Inward bud cupping when closed (uBloom = 0) -> tall upright tulip-rosebud silhouette!
    float budCupMask = smoothstep(0.38, 1.0, uv.y);
    float inwardBudCup = (1.0 - uBloom) * budCupMask * budCupMask * (0.11 + uTier * 0.10);
    pos.z -= inwardBudCup;

    // 2. Graceful reflexed lip curl as the rose blooms open (deep chalice, NEVER flat saucer!)
    float lipMask = smoothstep(0.58, 1.0, uv.y);
    float edgeMask = 0.60 + 0.40 * abs(uv.x * 2.0 - 1.0);
    float curlStrength = uBloom * (0.024 + uTier * 0.115);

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
  uniform float uTime;
  uniform float uCoreGlow;

  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying vec3 vNormalW;

  void main() {
    if (uMeshReveal < 0.01) discard;

    vec3 N = normalize(vNormalW);
    if (!gl_FrontFacing) N = -N;
    vec3 V = normalize(cameraPosition - vWorldPos);

    // 1. Deep velvet burgundy-black base (#070105 -> #16030E) — opaque Z-buffered once revealed!
    vec3 velvetBlack = vec3(0.0040, 0.0004, 0.0024); // #070105 linear
    vec3 velvetBody  = vec3(0.0200, 0.0014, 0.0090); // #16030E linear
    vec3 rosyRimTint = vec3(0.6600, 0.0480, 0.1850); // #D64278 linear subtle velvet edge warmth

    float topGrad = smoothstep(0.10, 0.96, vUv.y);
    float sideEdge = abs(vUv.x * 2.0 - 1.0);
    float fresnel = pow(1.0 - max(dot(N, V), 0.0), 4.2);

    // Subtle velvety rosy warmth near petal crown & grazing angle — ZERO bright pink bands or grid edges!
    float softLipWarmth = smoothstep(0.78, 1.0, vUv.y) * 0.26 + smoothstep(0.86, 1.0, sideEdge) * topGrad * 0.14;
    vec3 petalBase = mix(velvetBlack, velvetBody, topGrad);
    petalBase = mix(petalBase, rosyRimTint, clamp(softLipWarmth * 0.42 + fresnel * 0.14 * topGrad, 0.0, 0.34));

    // 2. Concave-bowl upright UV mapping:
    //    - Outer convex face (gl_FrontFacing): vUv.y = 1 is up, vUv.x = 0->1 is L->R
    //    - Inner concave bowl (!gl_FrontFacing): vUv.y = 0 (rose heart) is higher on screen than vUv.y = 1 (front lip),
    //      while vUv.x = 0->1 stays L->R! Flipping Y on !gl_FrontFacing keeps all front bowl calligraphy right-side-up!
    vec2 textUv = gl_FrontFacing ? vUv : vec2(vUv.x, 1.0 - vUv.y);

    vec4 textSample = texture2D(uTextMap, textUv);
    float textMask = textSample.a;

    // Crisp luminous blush-white & sakura-pink calligraphy (#FF9EC7 -> #FFF2F8)
    vec3 sakuraText = vec3(0.98, 0.32, 0.58);
    vec3 blushText  = vec3(1.00, 0.88, 0.94);

    float subtleShimmer = 0.93 + 0.07 * sin(vUv.x * 16.0 + vUv.y * 14.0 + uTime * 1.5);
    vec3 textTint = mix(sakuraText, blushText, 0.35 + 0.45 * topGrad);
    vec3 textGlow = mix(textTint, textSample.rgb * 1.10, 0.62) * subtleShimmer;

    // Gentle deep velvet inner rose ember (warms during Step Inside dive)
    float coreProx = exp(-length(vWorldPos - vec3(0.0, 0.68, 0.0)) * 2.8);
    vec3 innerEmber = vec3(0.78, 0.14, 0.34) * coreProx * (0.07 + uCoreGlow * 0.72);

    // Subtle soft velvet sheen at grazing angle (never turns grazing petals into bright pink bands)
    vec3 velvetSheen = rosyRimTint * fresnel * 0.10;

    vec3 finalCol = mix(petalBase, textGlow, clamp(textMask * 1.12, 0.0, 1.0)) + velvetSheen + innerEmber;

    // 100% opaque velvet once uMeshReveal = 1.0 — zero back-petal text ghosting!
    float alpha = clamp(uMeshReveal, 0.0, 1.0);
    if (alpha < 0.01) discard;

    gl_FragColor = vec4(finalCol, alpha);
  }
`;

/**
 * Evaluates a point on a sculpted obovate rose petal surface at (uNorm in [0,1], v in [0,1]).
 * Shared by both mesh construction and the 9,600-particle rose-petal coalescence sampler!
 */
function evalPetalSurfacePoint(uNorm, v, tierFrac, widthScale, heightScale, cupSpan) {
  const u = uNorm * 2.0 - 1.0;

  // Tall obovate rose petal profile (compact conical calyx base -> lush rounded crown)
  const baseTaper = Math.pow(Math.sin(Math.pow(v, 0.60) * Math.PI * 0.95), 0.68);
  const upperFull = 0.24 + 0.80 * THREE.MathUtils.smoothstep(v, 0.0, 0.56);
  const halfWidth = widthScale * baseTaper * upperFull;

  const y = v * heightScale * (1.0 - 0.055 * v * v);
  const bellyBow = Math.sin(v * Math.PI * 0.88) * (0.10 + tierFrac * 0.13);
  const wrapRadius = Math.max(0.11, halfWidth / Math.max(0.32, cupSpan));

  const theta = u * cupSpan * (0.44 + 0.56 * baseTaper);
  const x = Math.sin(theta) * wrapRadius;
  const cupZ = (Math.cos(theta) - 1.0) * wrapRadius * (0.86 - tierFrac * 0.22);

  // Delicate rose crown wave
  const crownWave =
    Math.pow(v, 2.8) * (0.022 * Math.cos(u * Math.PI) - 0.010 * Math.cos(u * Math.PI * 2.0));
  const z = bellyBow + cupZ + Math.pow(v, 2.2) * (0.026 + tierFrac * 0.04) * (u * u);

  return [x, y + crownWave, z];
}

/**
 * Generates an organically cupped, tall upright sculpted rose petal BufferGeometry.
 */
function createTypographyPetalGeometry(tierFrac, widthScale, heightScale, cupSpan) {
  const segU = 22;
  const segV = 24;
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

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Generates 8 distinct high-DPI 2048x2048 aspect-matched petal typography CanvasTextures:
 * - Partitions all 143 languages cleanly across 8 textures (~18 languages per texture)
 * - Draws 15 generously spaced rows at large, magazine-sharp 52-68px font size
 * - Applies horizontal UV aspect pre-compensation (scaleX = 0.82) so glyphs NEVER stretch horizontally
 * - ZERO canvas grid/stroke lines; hero variants (0, 1, 2) spotlight Urdu, Japanese, I love you,
 *   Je t'aime, Arabic, Te amo, and Ich liebe dich prominently!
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

  // Partition all 143 languages across 8 textures (~18 unique languages per texture)
  const chunkSize = Math.ceil(LOVE_LANGUAGES.length / TEXTURE_VARIANT_COUNT);
  const startIdx = variantIdx * chunkSize;
  const bucket = [];
  for (let k = 0; k < chunkSize; k += 1) {
    bucket.push(LOVE_LANGUAGES[(startIdx + k) % LOVE_LANGUAGES.length]);
  }

  const isHeroVariant = variantIdx < 3;

  // Horizontal aspect pre-compensation: petal crown physical width/height is ~1.22:1 on UV square,
  // so pre-scaling canvas X by 0.82 yields true 1:1 unstretched character proportions in 3D!
  const aspectComp = 0.82;
  const virtualW = Math.ceil(size / aspectComp);

  ctx.save();
  ctx.scale(aspectComp, 1.0);

  const rowCount = 15;
  const padTop = 74;
  const rowStep = (size - padTop * 2) / (rowCount - 1);
  let bucketCursor = 0;

  for (let row = 0; row < rowCount; row += 1) {
    const y = padTop + row * rowStep;
    const isCentralBand = row >= 2 && row <= 12;

    // Stagger horizontal starting phase cleanly across rows
    let x = 28 - ((row * 163 + variantIdx * 239) % 140);
    let slotIdx = 0;

    while (x < virtualW - 20) {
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

      // Luminous blush-white & sakura-pink contrast with soft calligraphic glow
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
 * Builds the dense 11,800-particle luminous mint-emerald botanical cloud:
 * - ~2,400 particles along the slender S-curved stem
 * - ~1,050 particles forming a solid sculpted cupped calyx receptacle beneath the bud
 * - ~1,100 particles forming 5 hugging pointed sepals curving out from the calyx rim
 * - ~7,250 particles forming 3 angled pointed rose leaves + petioles with glowing midrib
 *   & 5 pinnate lateral veins per side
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
    const rad = 0.72 + rand() * 1.65;
    disperses.push(Math.cos(th) * rad, (rand() - 0.45) * 1.85, Math.sin(th) * rad);
    seeds.push(rand());
    sizes.push(sizeVal);
    edges.push(edgeVal);
  };

  // 1. Slender S-curved rose stem (y: -2.20 -> -0.04) — 2,400 dense particles
  const stemCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.0, -0.04, 0.0),
    new THREE.Vector3(-0.042, -0.58, 0.018),
    new THREE.Vector3(-0.052, -1.16, -0.018),
    new THREE.Vector3(0.038, -1.72, 0.012),
    new THREE.Vector3(0.01, -2.20, 0.0),
  ]);

  const stemCount = 2400;
  for (let i = 0; i < stemCount; i += 1) {
    const u = i / (stemCount - 1);
    const pt = stemCurve.getPoint(u);
    const neckFlare = THREE.MathUtils.smoothstep(0.14 - u, 0.0, 0.14) * 0.036;
    const rTube = THREE.MathUtils.lerp(0.038, 0.016, u) + neckFlare;
    const ang = rand() * Math.PI * 2;
    const radial = Math.pow(rand(), 0.40) * rTube;
    const isRim = radial > rTube * 0.62 ? 0.96 : 0.54;
    pushPoint(
      pt.x + Math.cos(ang) * radial,
      pt.y + (rand() - 0.5) * 0.012,
      pt.z + Math.sin(ang) * radial,
      isRim,
      1.35 + rand() * 1.65
    );
  }

  // 2. Solid sculpted conical calyx receptacle cup beneath the bud (y: -0.17 -> +0.06) — 1,050 particles
  const calyxCupCount = 1050;
  for (let i = 0; i < calyxCupCount; i += 1) {
    const v = Math.pow(rand(), 0.78); // 0 = lower neck -> 1 = upper calyx rim hugging rosebud
    const y = THREE.MathUtils.lerp(-0.17, 0.06, v);
    const maxR = THREE.MathUtils.lerp(0.042, 0.195, Math.pow(v, 0.75));
    const ang = rand() * Math.PI * 2;
    // Dense solid core + bright sculpted outer cup shell
    const radial = rand() < 0.65 ? maxR * (0.78 + rand() * 0.22) : maxR * Math.sqrt(rand()) * 0.80;
    const isRim = v > 0.72 || radial > maxR * 0.82 ? 0.98 : 0.62;
    pushPoint(
      Math.cos(ang) * radial,
      y,
      Math.sin(ang) * radial,
      isRim,
      1.45 + rand() * 1.85
    );
  }

  // 3. 5 hugging pointed sepals emerging from calyx rim — 1,100 particles (220 each)
  for (let s = 0; s < 5; s += 1) {
    const az = (s / 5) * Math.PI * 2 + 0.34;
    const cosA = Math.cos(az);
    const sinA = Math.sin(az);
    for (let j = 0; j < 220; j += 1) {
      const v = Math.pow(rand(), 0.85);
      const spread = 0.12 + v * 0.44;
      const archY = 0.03 + Math.sin(v * Math.PI * 0.82) * 0.078 - Math.pow(v, 1.55) * 0.21;
      const halfW = 0.072 * (1.0 - v * 0.92) * Math.sin(Math.pow(v, 0.42) * Math.PI * 0.92);
      const uFrac = rand() < 0.34 ? (rand() < 0.5 ? -1 : 1) * (0.82 + rand() * 0.18) : rand() * 2 - 1;
      const u = uFrac * halfW;
      const px = cosA * spread - sinA * u;
      const pz = sinA * spread + cosA * u;
      const edge = Math.abs(uFrac) > 0.76 || v > 0.76 ? 1.0 : 0.62;
      pushPoint(px, archY, pz, edge, 1.35 + rand() * 1.65);
    }
  }

  // 4. Three distinct sculpted pointed rose leaves with glowing midrib + 5 lateral veins + petioles — 7,250 particles
  const leaves = [
    { uStem: 0.28, dirX: 1, len: 0.96, maxW: 0.29, pitch: 0.22, yaw: -0.18, count: 2800 }, // larger upper-right
    { uStem: 0.52, dirX: -1, len: 0.84, maxW: 0.25, pitch: 0.05, yaw: 0.22, count: 2500 }, // medium mid-left
    { uStem: 0.76, dirX: 1, len: 0.58, maxW: 0.17, pitch: 0.46, yaw: -0.12, count: 1800 }, // smaller lower-right
  ];

  leaves.forEach((leaf) => {
    const origin = stemCurve.getPoint(leaf.uStem);
    const cosY = Math.cos(leaf.yaw);
    const sinY = Math.sin(leaf.yaw);
    const petioleLen = 0.085;

    // Short slender petiole connecting stem cleanly to leaf base (50 particles each)
    for (let p = 0; p < 50; p += 1) {
      const t = p / 49;
      const lx = t * petioleLen * leaf.dirX;
      const ly = t * 0.025;
      const lz = (rand() - 0.5) * 0.012;
      pushPoint(
        origin.x + lx * cosY - lz * sinY,
        origin.y + ly + (rand() - 0.5) * 0.012,
        origin.z + lx * sinY + lz * cosY,
        0.90,
        1.3 + rand() * 1.4
      );
    }

    for (let i = 0; i < leaf.count; i += 1) {
      let v = Math.pow(rand(), 0.88);
      const roll = rand();
      let uFrac;
      let edgeVal;

      if (roll < 0.20) {
        // Crisp luminous pointed leaf border
        uFrac = (rand() < 0.5 ? -1 : 1) * (0.88 + rand() * 0.12);
        edgeVal = 1.0;
      } else if (roll < 0.34) {
        // Bright dense central midrib vein
        uFrac = (rand() - 0.5) * 0.10;
        edgeVal = 0.96;
      } else if (roll < 0.54) {
        // 5 angled pinnate lateral veins branching smoothly from midrib toward margins
        const veinIdx = Math.floor(rand() * 5);
        const side = rand() < 0.5 ? -1 : 1;
        const alongVein = 0.06 + rand() * 0.86;
        uFrac = side * alongVein;
        v = THREE.MathUtils.clamp(0.14 + veinIdx * 0.145 + alongVein * 0.24 + (rand() - 0.5) * 0.018, 0.04, 0.96);
        edgeVal = 0.86;
      } else {
        // Dense lush interior lamina fill
        uFrac = (rand() * 2 - 1) * 0.90;
        edgeVal = 0.48 + Math.abs(uFrac) * 0.24;
      }

      const widthEnv = Math.sin(Math.pow(v, 0.66) * Math.PI) * leaf.maxW;
      const localX = petioleLen + v * leaf.len;
      const archY =
        0.02 + Math.sin(v * Math.PI * 0.85) * 0.14 + v * leaf.pitch * leaf.len * 0.48 - v * v * 0.08;
      const bladeW = uFrac * widthEnv;

      // Tilt leaf surface normal upward & forward so broad veined emerald leaves read lush from BOTH side & 3/4 views
      const bladeRoll = -0.44;
      const tiltedY = bladeW * Math.sin(bladeRoll) + (1.0 - uFrac * uFrac) * -0.022;
      const tiltedZ = bladeW * Math.cos(bladeRoll);

      const rx = localX * leaf.dirX;
      const wx = origin.x + rx * cosY - tiltedZ * sinY;
      const wz = origin.z + rx * sinY + tiltedZ * cosY;
      const wy = origin.y + archY + tiltedY;

      pushPoint(wx, wy, wz, edgeVal, 1.30 + rand() * 1.75);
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
 * Transforms a local petal vertex (px, py, pz) into roseRoot space for a given tilt angle & bloom state.
 */
function transformPetalPoint(px, py, pz, cfg, uBloom, tiltAngle) {
  let x = px * cfg.scale;
  let y = py * cfg.scale;
  let z = pz * cfg.scale;

  // Match vertex shader inward bud cupping & bloom lip curl
  const v = cfg.vSample;
  const uNorm = cfg.uSample;
  const budCupMask = THREE.MathUtils.smoothstep(v, 0.38, 1.0);
  const inwardBudCup = (1.0 - uBloom) * budCupMask * budCupMask * (0.11 + cfg.f * 0.10) * cfg.scale;
  z -= inwardBudCup;

  const lipMask = THREE.MathUtils.smoothstep(v, 0.58, 1.0);
  const edgeMask = 0.60 + 0.40 * Math.abs(uNorm * 2.0 - 1.0);
  const curlStrength = uBloom * (0.024 + cfg.f * 0.115) * cfg.scale;
  z += lipMask * lipMask * curlStrength * edgeMask;
  y -= lipMask * lipMask * lipMask * curlStrength * 0.30;

  // Mesh Z roll
  const cz = Math.cos(cfg.rotZ);
  const sz = Math.sin(cfg.rotZ);
  const rx = x * cz - y * sz;
  const ry = x * sz + y * cz;
  const rz = z;

  // Pivot X tilt
  const cx = Math.cos(tiltAngle);
  const sx = Math.sin(tiltAngle);
  const tx = rx;
  const ty = cfg.baseY + (ry * cx - rz * sx);
  const tz = cfg.baseRadius + (ry * sx + rz * cx);

  // Azimuth Y rotation
  const ca = Math.cos(cfg.azimuth);
  const sa = Math.sin(cfg.azimuth);
  return [tx * ca + tz * sa, ty, -tx * sa + tz * ca];
}

/**
 * Builds the dedicated 9,600+ luminous pink & ivory-gold rose-petal stardust cloud
 * mapped directly onto the sculpted 3D surfaces of all 54 petals (~68% body, ~32% rim).
 */
function buildRosePetalParticleGeometry(petalConfigs, tierSpecs) {
  const perPetal = 178; // 54 * 178 = 9,612 luminous rose-petal stardust particles!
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
        // Concentrate 32% along upper petal lip and glowing outer edges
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
 * Builds the graceful spiraling rose-gold stardust trail curving up around stem & rose.
 */
function buildSpiralStardustGeometry(count = 560) {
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
    const radius = 0.88 + Math.sin(t * Math.PI) * 0.65;
    const y = -1.95 + t * 3.0;
    const spread = 0.04 + (1.0 - Math.abs(t - 0.5) * 1.4) * 0.14;

    positions[i * 3] = Math.cos(angle) * radius + (rand() - 0.5) * spread;
    positions[i * 3 + 1] = y + (rand() - 0.5) * spread;
    positions[i * 3 + 2] = Math.sin(angle) * radius + (rand() - 0.5) * spread;

    seeds[i] = rand();
    sizes[i] = 1.2 + Math.pow(rand(), 1.6) * 2.7;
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
 * Builds ~190 crisp 4-pointed diamond cosmic star sprites scattered in depth.
 */
function buildDiamondStarfieldGeometry(count = 190) {
  const positions = new Float32Array(count * 3);
  const seeds = new Float32Array(count);
  const sizes = new Float32Array(count);
  const colors = new Float32Array(count * 3);

  const palette = [
    [1.0, 0.97, 0.99], // crisp star white
    [1.0, 0.84, 0.62], // warm champagne
    [0.74, 0.88, 1.0], // pale starlight blue
    [1.0, 0.64, 0.82], // soft rose
  ];

  let rng = 445566;
  const rand = () => {
    rng = (rng * 1664525 + 1013904223) >>> 0;
    return rng / 4294967296;
  };

  for (let i = 0; i < count; i += 1) {
    const r = 4.5 + rand() * 10.5;
    const th = rand() * Math.PI * 2;
    const phi = Math.acos(2 * rand() - 1);
    positions[i * 3] = r * Math.sin(phi) * Math.cos(th);
    positions[i * 3 + 1] = r * Math.cos(phi) * 0.78;
    positions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(th) - 2.4;

    seeds[i] = rand();
    sizes[i] = rand() < 0.25 ? 6.0 + rand() * 6.8 : 1.9 + rand() * 2.8;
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
    scene.background = new THREE.Color('#040208');

    const camera = new THREE.PerspectiveCamera(40, aspect, 0.06, 80);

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

    // Tasteful calibrated bloom: crisp luminous calligraphy & stardust on dark velvet, zero white blowout
    const composer = new EffectComposer(renderer);
    composer.setPixelRatio(dpr);
    composer.setSize(width, height);

    const renderPass = new RenderPass(scene, camera);
    const bloomPass = new UnrealBloomPass(new THREE.Vector2(width, height), 0.40, 0.48, 0.44);
    const outputPass = new OutputPass();
    composer.addPass(renderPass);
    composer.addPass(bloomPass);
    composer.addPass(outputPass);

    // -----------------------------------------------------------------------
    // 1. Deep Cosmic Midnight-Black Backdrop + 190 4-Pointed Diamond Stars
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

    const starGeo = buildDiamondStarfieldGeometry(190);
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
    // 2. Master Interactive Rose Assembly (Emerald Foliage + 54 Petals + Rose Stardust)
    // -----------------------------------------------------------------------
    const roseRoot = new THREE.Group();
    roseRoot.position.set(0, 0.56, 0);
    scene.add(roseRoot);

    // 11,800+ luminous mint-emerald particle stem, solid calyx cup, 5 sepals & 3 veined leaves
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
    const spiralGeo = buildSpiralStardustGeometry(560);
    const spiralMat = new THREE.ShaderMaterial({
      vertexShader: SPIRAL_DUST_VERTEX,
      fragmentShader: SPIRAL_DUST_FRAGMENT,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: dpr },
        uOpacity: { value: 0.72 },
      },
    });
    const spiralTrail = new THREE.Points(spiralGeo, spiralMat);
    roseRoot.add(spiralTrail);

    // -----------------------------------------------------------------------
    // 3. 54 Upright-to-Chalice Typography Petals across 7 Tiers + Dark Core Blocker
    // -----------------------------------------------------------------------
    const petalGroup = new THREE.Group();
    roseRoot.add(petalGroup);

    // Absolute dark velvet center core blocker (ZERO hollow hole from top-down!)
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

    const coreConeGeo = new THREE.CylinderGeometry(0.015, 0.16, 0.42, 24);
    coreConeGeo.translate(0, 0.21, 0);
    const coreConeMesh = new THREE.Mesh(coreConeGeo, coreBlockerMat);
    coreConeMesh.position.set(0, 0.02, 0);
    petalGroup.add(coreConeMesh);

    const coreFloorGeo = new THREE.CylinderGeometry(0.19, 0.13, 0.08, 24);
    const coreFloorMesh = new THREE.Mesh(coreFloorGeo, coreBlockerMat);
    coreFloorMesh.position.set(0, 0.02, 0);
    petalGroup.add(coreFloorMesh);

    const tierSpecs = [
      { tierFrac: 0.0, widthScale: 0.20, heightScale: 0.72, cupSpan: 1.38 }, // Tier 0: tightest inner heart spiral
      { tierFrac: 0.14, widthScale: 0.26, heightScale: 0.78, cupSpan: 1.24 }, // Tier 1: closed inner spiral core
      { tierFrac: 0.30, widthScale: 0.34, heightScale: 0.85, cupSpan: 1.06 }, // Tier 2: inner-mid cup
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
        // 12 tightly rolled vertical spiral core petals directly over (x=0, z=0) — ZERO empty gap even straight top-down!
        if (i < 6) {
          const fi6 = i / 5;
          tierIdx = 0;
          baseRadius = -0.026 + fi6 * 0.034;
          baseY = 0.13 - fi6 * 0.02;
          closedTilt = -0.06 + fi6 * 0.06;
          openTilt = -0.04 + fi6 * 0.08;
        } else {
          const fi = (i - 6) / 5;
          tierIdx = 1;
          baseRadius = 0.012 + fi * 0.040;
          baseY = 0.11 - fi * 0.02;
          closedTilt = 0.0 + fi * 0.04;
          openTilt = 0.05 + fi * 0.14;
        }
      } else {
        // 42 tall mid-to-outer chalice petals emerging cleanly from the green calyx cup
        const fOuter = (i - INNER_CORE_COUNT) / (PETAL_COUNT - INNER_CORE_COUNT - 1);
        tierIdx = Math.min(6, 2 + Math.floor(fOuter * 5));
        baseRadius = 0.052 + Math.pow(fOuter, 1.12) * 0.135;
        baseY = 0.09 - Math.pow(fOuter, 0.95) * 0.14;
        closedTilt = 0.04 + fOuter * 0.17;
        openTilt = 0.22 + Math.pow(fOuter, 0.88) * 0.66; // max ~0.88 rad (~50 deg), rich deep chalice
      }

      // Assign Hero Variants (0, 1, 2) preferentially to front-facing inner-mid hero petals
      // so macro zoom guarantees instant readability of I love you, Urdu, Japanese, Je t'aime, Arabic, Te amo!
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

    // Preload Google Fonts explicitly (including Urdu & Japanese sample glyphs) before drawing 8x 2048x2048 textures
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
    // 4. 360° Inertial Orbit Drag + Spherical Polar Floor Clamp + Wheel/Pinch Zoom
    // -----------------------------------------------------------------------
    const orbit = {
      isDragging: false,
      lastX: 0,
      lastY: 0,
      rotY: 0.0,
      polarOffset: 0.0, // modifies camera polar angle (strictly clamped <= Math.PI * 0.56!)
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
      // Dragging downward increases polar angle slightly toward horizon (hard-clamped <= Math.PI * 0.56);
      // dragging upward orbits higher over the top of the rose spiral.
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
      starMat.uniforms.uPixelRatio.value = nextDpr;
      emeraldMat.uniforms.uPixelRatio.value = nextDpr;
      roseParticleMat.uniforms.uPixelRatio.value = nextDpr;
      spiralMat.uniforms.uPixelRatio.value = nextDpr;
    };
    window.addEventListener('resize', handleResize);

    // -----------------------------------------------------------------------
    // 5. Animation Loop: Dual Coalesce (0-2.4s) -> Mesh Crossfade -> Bloom -> Macro Dolly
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

      // Phase A (0.0s -> 2.4s): Simultaneous dual stardust coalescence (emerald foliage + rose petals)
      const coalesceP = THREE.MathUtils.clamp(simTime / COALESCE_END_SEC, 0, 1);
      emeraldMat.uniforms.uTime.value = simTime;
      emeraldMat.uniforms.uCoalesce.value = coalesceP;

      // Crossfade dark velvet typography petal meshes smoothly under settling stardust (1.85s -> 2.85s),
      // then switch to hardware Z-buffered opaque rendering once revealed for zero back-petal text bleed!
      const meshReveal = THREE.MathUtils.smoothstep(simTime, 1.85, 2.85);
      const interiorFade = 1.0 - THREE.MathUtils.smoothstep(simTime, 1.95, 2.95);
      const shouldBeTransparent = meshReveal < 0.999;

      coreBlockerMat.uniforms.uMeshReveal.value = meshReveal;
      if (coreBlockerMat.transparent !== shouldBeTransparent) {
        coreBlockerMat.transparent = shouldBeTransparent;
        coreBlockerMat.needsUpdate = true;
      }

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
        item.mat.uniforms.uTime.value = simTime;
        if (item.mat.transparent !== shouldBeTransparent) {
          item.mat.transparent = shouldBeTransparent;
          item.mat.needsUpdate = true;
        }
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

      // Update rose-petal stardust uniforms (rim highlight dims gracefully on macro zoom)
      roseParticleMat.uniforms.uTime.value = simTime;
      roseParticleMat.uniforms.uCoalesce.value = coalesceP;
      roseParticleMat.uniforms.uBloomGlobal.value = bloomGlobal;
      roseParticleMat.uniforms.uInteriorFade.value = interiorFade;
      roseParticleMat.uniforms.uRimScale.value = THREE.MathUtils.lerp(0.24, 0.04, zoomEase);

      starMat.uniforms.uTime.value = simTime;
      spiralMat.uniforms.uTime.value = simTime;

      // Camera arc: side-profile tall bud (t <= 2.4s) -> lush 3/4 chalice bloom (t = 7.5s)
      const arcRaw = THREE.MathUtils.clamp((simTime - 2.6) / 4.9, 0, 1);
      const arcEase = arcRaw * arcRaw * (3 - 2 * arcRaw);

      camSidePos.set(0, 0.12, 6.15 * portraitScale);
      camTopPos.set(0, 2.36 * portraitScale, 3.32 * portraitScale);
      camArcCtrl.set(0.10, 2.18 * portraitScale, 1.95);

      camBase.lerpVectors(camSidePos, camTopPos, arcEase);
      lookBase.lerpVectors(lookSide, lookTop, arcEase);

      // Silky quadratic Bezier curved macro dolly into the front hero petals (never clips outer tips!)
      const omt = 1.0 - zoomEase;
      camCurrent.set(
        omt * omt * camBase.x + 2 * omt * zoomEase * camArcCtrl.x + zoomEase * zoomEase * camZoomPos.x,
        omt * omt * camBase.y + 2 * omt * zoomEase * camArcCtrl.y + zoomEase * zoomEase * camZoomPos.y,
        omt * omt * camBase.z + 2 * omt * zoomEase * camArcCtrl.z + zoomEase * zoomEase * camZoomPos.z
      );
      lookCurrent.lerpVectors(lookBase, lookZoom, zoomEase);

      // When transitioning into Zoom Into Petals, gently relax user offsets so hero framing is centered
      if (targetZoom > 0.5 && !orbit.isDragging && zoomMix < 0.99) {
        const relax = Math.pow(0.88, dt * 60);
        orbit.polarOffset *= relax;
        orbit.userZoomOffset *= relax;
      }

      // Apply strict canopy-safe spherical orbit polar floor clamp & radius clamp (NEVER dips below petals!)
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
      const closeMaxPolar = 0.62; // ~35.5 deg from vertical -> stays strictly above petal canopy rim!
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
        // Prevent dead overshoot accumulation against the floor clamp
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

      // Fade spiral stardust gently when zoomed tightly inside petals
      spiralMat.uniforms.uOpacity.value = 0.72 * (1.0 - zoomEase * 0.75);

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

      // Keep rose upright (rotX = 0); horizontal 360° orbit rotates roseRoot cleanly around Y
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
