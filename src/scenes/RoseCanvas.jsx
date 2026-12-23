import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { LOVE_LANGUAGES } from '../data/loveLanguages';
import { disposeSceneResources } from '../utils/webglDispose';

const GOLDEN_ANGLE = 2.399963229728653; // 137.50776 deg
const PETAL_COUNT = 44;
const BLOOM_DURATION_SEC = 4.2;
const DIVE_DURATION_SEC = 1.35;

// ---------------------------------------------------------------------------
// 1. Sculpted Velvet Rose Petal Shader (Linear-calibrated velvet + Fresnel gold rim)
// ---------------------------------------------------------------------------
const PETAL_VERTEX_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uBloom;        // per-petal unfurl factor 0..1
  uniform float uTier;         // 0 = inner spiral core, 1 = outer reflexed petal
  uniform float uPetalSeed;

  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying vec3 vNormalW;

  void main() {
    vUv = uv;
    vec3 pos = position;
    vec3 norm = normal;

    // Progressive outward lip-reflex curl as each petal blooms open (0 -> 1)
    float lipMask = smoothstep(0.54, 1.0, uv.y);
    float edgeMask = 0.55 + 0.45 * abs(uv.x * 2.0 - 1.0);
    float curlStrength = uBloom * (0.045 + uTier * 0.145);

    // Roll upper petal lip gracefully outward (+Z in local petal space) and slightly down (-Y)
    float curlOut = lipMask * lipMask * curlStrength * edgeMask;
    pos.z += curlOut;
    pos.y -= lipMask * lipMask * lipMask * curlStrength * 0.42;

    // Gentle living petal breath
    float breath = sin(uTime * 1.15 + uPetalSeed * 6.283 + uv.x * 2.1) * 0.009 * uv.y * uBloom;
    pos.z += breath;

    // Subtle analytical normal tilt matching the outward lip curl
    norm = normalize(norm + vec3(0.0, lipMask * curlStrength * 2.4, -lipMask * curlStrength * 1.1));

    vec4 wp = modelMatrix * vec4(pos, 1.0);
    vWorldPos = wp.xyz;
    vNormalW = normalize(mat3(modelMatrix) * norm);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const PETAL_FRAGMENT_SHADER = /* glsl */ `
  precision highp float;

  uniform float uTier;
  uniform float uTime;
  uniform float uCoreGlow;

  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying vec3 vNormalW;

  float hash21(vec2 p) {
    p = fract(p * vec2(234.34, 435.345));
    p += dot(p, p + 34.23);
    return fract(p.x * p.y);
  }

  void main() {
    vec3 N = normalize(vNormalW);
    if (!gl_FrontFacing) N = -N;
    vec3 V = normalize(cameraPosition - vWorldPos);

    // Twilight key & warm champagne rim lighting directions
    vec3 keyDir = normalize(vec3(0.55, 0.85, 0.65));
    vec3 rimDir = normalize(vec3(-0.65, 0.55, -0.55));
    vec3 coreDir = normalize(vec3(0.0, 0.25, 0.0) - vWorldPos);

    // Linear-space velvety rose palette (deep rich crimson folds inside -> dusty sakura rose lip)
    vec3 deepCoreCrimson = vec3(0.055, 0.003, 0.011); // deep velvet shadow #420818
    vec3 velvetCrimson   = vec3(0.175, 0.011, 0.032); // rich #7A1B32
    vec3 damaskRose      = vec3(0.460, 0.044, 0.112); // damask #B53657
    vec3 dustySakura     = vec3(0.720, 0.165, 0.255); // soft #D96B84
    vec3 champagneRim    = vec3(0.940, 0.660, 0.360); // luminous #F2CFA0

    // Organic radial color gradient from deep burgundy base -> dusty sakura lip
    float edgeDist = abs(vUv.x * 2.0 - 1.0);
    float tipBlend = smoothstep(0.16, 0.95, vUv.y);
    vec3 baseTint = mix(deepCoreCrimson, velvetCrimson, smoothstep(0.0, 0.52, vUv.y));
    vec3 midTint = mix(velvetCrimson, damaskRose, smoothstep(0.18, 0.85, uTier * 0.65 + tipBlend * 0.42));
    vec3 albedo = mix(baseTint, midTint, smoothstep(0.18, 0.76, vUv.y));
    albedo = mix(albedo, dustySakura, smoothstep(0.62, 1.0, vUv.y) * (0.28 + 0.52 * uTier));

    // Delicate botanical petal veins + ultra-subtle silk micro-grain
    float veinCoord = (vUv.x - 0.5) * 44.0 / (0.45 + vUv.y * 0.85);
    float veins = sin(veinCoord + sin(vUv.y * 9.0) * 0.6) * 0.5 + 0.5;
    float grain = hash21(floor(vUv * vec2(180.0, 220.0)));
    albedo *= 0.92 + 0.09 * veins + (grain - 0.5) * 0.035;

    // Soft velvety wrap diffuse (deep shadowed petal cups, zero chalky washout)
    float NdotL = dot(N, keyDir);
    float wrapDiff = clamp((NdotL + 0.35) / 1.35, 0.0, 1.0);
    float rimDiff = clamp((dot(N, rimDir) + 0.28) / 1.28, 0.0, 1.0);
    float velvetSoft = pow(max(dot(N, V), 0.0), 0.42);

    // Warm translucent subsurface backscatter through overlapping velvet petals
    float sss = pow(clamp(dot(-keyDir, V) * 0.5 + 0.5, 0.0, 1.0), 2.4) * (0.22 + 0.36 * vUv.y);
    vec3 sssCol = vec3(0.62, 0.08, 0.19) * sss * 0.32;

    // Refined champagne-gold Fresnel edge lighting kissing curled petal lips (never overexposed)
    float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.4);
    float lipHighlight = smoothstep(0.45, 1.0, vUv.y) * 0.78 + edgeDist * 0.22;
    vec3 goldFresnel = champagneRim * fresnel * (0.24 + 0.38 * lipHighlight);

    // Subtle warm heart-of-the-rose ember illumination (intensifies gracefully during Step Inside dive)
    float coreProx = exp(-length(vWorldPos - vec3(0.0, 0.16, 0.0)) * 3.2);
    float coreFace = max(dot(N, coreDir), 0.0) * 0.55 + 0.45;
    vec3 innerEmber = vec3(0.96, 0.54, 0.30) * coreProx * coreFace * (0.11 + uCoreGlow * 0.92);

    vec3 lit = albedo * (0.18 + 0.84 * wrapDiff * velvetSoft + 0.22 * rimDiff);
    vec3 finalCol = lit + sssCol + goldFresnel + innerEmber;

    gl_FragColor = vec4(finalCol, 1.0);
  }
`;

// ---------------------------------------------------------------------------
// 2. Dark-Emerald Stem & Sepal Shader (Fades smoothly to transparent ink at base)
// ---------------------------------------------------------------------------
const STEM_VERTEX_SHADER = /* glsl */ `
  varying vec3 vWorldPos;
  varying vec3 vNormalW;
  varying vec2 vUv;
  void main() {
    vUv = uv;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    vNormalW = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const STEM_FRAGMENT_SHADER = /* glsl */ `
  precision highp float;
  uniform float uFadeBottom;
  varying vec3 vWorldPos;
  varying vec3 vNormalW;
  varying vec2 vUv;

  void main() {
    vec3 N = normalize(vNormalW);
    if (!gl_FrontFacing) N = -N;
    vec3 V = normalize(cameraPosition - vWorldPos);
    vec3 L = normalize(vec3(0.5, 0.8, 0.6));

    float diff = clamp((dot(N, L) + 0.4) / 1.4, 0.0, 1.0);
    float fres = pow(1.0 - max(dot(N, V), 0.0), 3.0);

    vec3 darkEmerald = vec3(0.015, 0.048, 0.028);
    vec3 mossHighlight = vec3(0.045, 0.125, 0.068);
    vec3 goldRim = vec3(0.85, 0.60, 0.35);

    vec3 col = mix(darkEmerald, mossHighlight, diff * 0.8) + goldRim * fres * 0.22;
    float alpha = uFadeBottom > 0.5 ? smoothstep(-1.55, -0.45, vWorldPos.y) : 1.0;
    if (alpha < 0.01) discard;
    gl_FragColor = vec4(col, alpha);
  }
`;

// ---------------------------------------------------------------------------
// 3. 143-Language Orbiting Silk Calligraphy Ribbon Shader
//    Crisp full opacity on foreground front arc; soft atmospheric veil on rear arc behind rose
// ---------------------------------------------------------------------------
const RIBBON_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vWorldPos;
  void main() {
    vUv = uv;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const RIBBON_FRAGMENT_SHADER = /* glsl */ `
  precision highp float;

  uniform sampler2D uMap;
  uniform float uOpacity;
  uniform float uTime;
  uniform float uScrollOffset;

  varying vec2 vUv;
  varying vec3 vWorldPos;

  void main() {
    vec2 sampleUv = vec2(fract(vUv.x + uScrollOffset), vUv.y);
    // Keep far-side arc unobtrusive so foreground Urdu & Japanese calligraphy stays razor-sharp
    float sideFade = gl_FrontFacing ? 1.0 : 0.16;

    vec4 tex = texture2D(uMap, sampleUv);

    // Subtle silk band sheen + hairline champagne borders along top & bottom edges
    float edgeV = abs(vUv.y - 0.5) * 2.0;
    float topBottomLine = exp(-pow((edgeV - 0.90) / 0.032, 2.0)) * 0.26;
    float silkBackdrop = (1.0 - smoothstep(0.75, 1.0, edgeV)) * 0.065;

    // Gentle distance-to-camera shimmer
    float shimmer = 0.92 + 0.08 * sin(vUv.x * 18.0 + uTime * 1.4);

    vec3 silkCol = vec3(0.88, 0.56, 0.62) * silkBackdrop + vec3(0.95, 0.72, 0.42) * topBottomLine;
    vec3 textCol = tex.rgb * 1.18 * shimmer;

    float alpha = clamp((tex.a * 0.96 + topBottomLine + silkBackdrop) * sideFade * uOpacity, 0.0, 0.96);
    if (alpha < 0.005) discard;

    vec3 finalCol = mix(silkCol, textCol, clamp(tex.a * 1.35, 0.0, 1.0));
    gl_FragColor = vec4(finalCol, alpha);
  }
`;

// ---------------------------------------------------------------------------
// 4. Ambient Bokeh Stardust Shader
// ---------------------------------------------------------------------------
const DUST_VERTEX_SHADER = /* glsl */ `
  attribute float aSeed;
  attribute float aSize;
  attribute float aTone;
  uniform float uTime;
  uniform float uPixelRatio;
  varying float vTone;
  varying float vAlpha;

  void main() {
    vTone = aTone;
    vec3 pos = position;
    pos.y += sin(uTime * (0.45 + aSeed * 0.4) + aSeed * 40.0) * 0.12;
    pos.x += cos(uTime * (0.35 + aSeed * 0.3) + aSeed * 25.0) * 0.09;

    vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
    vAlpha = 0.28 + 0.45 * (0.5 + 0.5 * sin(uTime * (1.8 + aSeed * 2.2) + aSeed * 62.0));
    gl_PointSize = clamp(aSize * uPixelRatio * (5.6 / max(-mvPos.z, 1.0)), 1.3, 9.0 * uPixelRatio);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const DUST_FRAGMENT_SHADER = /* glsl */ `
  precision highp float;
  varying float vTone;
  varying float vAlpha;
  uniform float uOpacity;

  void main() {
    float d = length((gl_PointCoord - 0.5) * 2.0);
    if (d > 1.0) discard;
    float bokeh = exp(-d * d * 4.4) * (1.0 - smoothstep(0.68, 1.0, d));
    vec3 gold = vec3(1.00, 0.69, 0.36);
    vec3 blush = vec3(0.95, 0.36, 0.50);
    vec3 col = mix(gold, blush, vTone);
    gl_FragColor = vec4(col, bokeh * vAlpha * uOpacity);
  }
`;

/**
 * Generates an organically cupped, obovate sculpted rose petal BufferGeometry
 * tailored to its concentric tier (0 = inner spiral core, 1 = outer sweeping petal).
 */
function createSculptedRosePetalGeometry(tierFrac, widthScale, heightScale, cupSpan) {
  const segU = 20;
  const segV = 22;
  const positions = [];
  const uvs = [];
  const indices = [];

  for (let iv = 0; iv <= segV; iv += 1) {
    const v = iv / segV; // 0 = base stem attachment, 1 = upper velvet lip

    // Lush obovate rose petal silhouette: narrow base -> full rounded upper belly -> gentle cleft curve
    const baseTaper = Math.pow(Math.sin(Math.pow(v, 0.64) * Math.PI * 0.94), 0.72);
    const upperFullness = 0.28 + 0.78 * THREE.MathUtils.smoothstep(v, 0.0, 0.58);
    const halfWidth = widthScale * baseTaper * upperFullness;

    // Natural vertical rise with slight outward belly bow
    const y = v * heightScale * (1.0 - 0.08 * v * v);
    const bellyBow = Math.sin(v * Math.PI * 0.88) * (0.14 + tierFrac * 0.16);

    // Transverse cylindrical cupping wrapping around the rose core
    const wrapRadius = Math.max(0.14, halfWidth / Math.max(0.32, cupSpan));

    for (let iu = 0; iu <= segU; iu += 1) {
      const uNorm = iu / segU; // 0..1
      const u = uNorm * 2.0 - 1.0; // -1..+1

      const theta = u * cupSpan * (0.45 + 0.55 * baseTaper);
      const x = Math.sin(theta) * wrapRadius;
      const cupZ = (Math.cos(theta) - 1.0) * wrapRadius * (0.72 - tierFrac * 0.16);

      // Delicate rose petal heart-notch & slight organic ruffle at very top edge
      const lipNotch = Math.pow(v, 3.0) * (0.028 * Math.cos(u * Math.PI) - 0.014 * Math.cos(u * Math.PI * 2.0));
      const z = bellyBow + cupZ + Math.pow(v, 2.2) * (0.04 + tierFrac * 0.06) * (u * u);

      positions.push(x, y + lipNotch, z);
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
 * Creates a slender arched pointed sepal geometry cupping beneath the outer rose petals.
 */
function createSepalGeometry() {
  const segU = 8;
  const segV = 14;
  const positions = [];
  const uvs = [];
  const indices = [];

  for (let iv = 0; iv <= segV; iv += 1) {
    const v = iv / segV;
    const width = 0.13 * Math.sin(Math.pow(v, 0.55) * Math.PI) * (1.0 - v * 0.52);
    const y = -0.05 - Math.pow(v, 1.55) * 0.24 + Math.sin(v * Math.PI) * 0.06;
    const z = 0.16 + v * 0.62;
    for (let iu = 0; iu <= segU; iu += 1) {
      const uNorm = iu / segU;
      const u = uNorm * 2.0 - 1.0;
      const x = u * width;
      const cup = (1.0 - u * u) * 0.025 * (1.0 - v);
      positions.push(x, y + cup, z);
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
 * Paints a high-DPI 4096x256 anti-aliased calligraphy canvas for one orbiting ribbon band.
 * Splits entries across 2 airy horizontal rows (~24 phrases/row = 170px per phrase) and gives
 * Urdu & Japanese hero entries luminous golden halos & larger authentic typography.
 */
function createCalligraphyRibbonTexture(entries, maxAniso) {
  const width = 4096;
  const height = 256;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');

  ctx.clearRect(0, 0, width, height);
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'center';

  const half = Math.ceil(entries.length / 2);
  const rows = [
    { items: entries.slice(0, half), y: 78 },
    { items: entries.slice(half), y: 180 },
  ];

  rows.forEach((row, rowIdx) => {
    const count = Math.max(1, row.items.length);
    const slotW = width / count;

    row.items.forEach((item, idx) => {
      const cx = (idx + 0.5) * slotW + (rowIdx === 1 ? slotW * 0.35 : 0);
      const drawX = cx > width ? cx - width : cx;
      const isPrimary = item.highlight === 'primary';
      const isFeatured = Boolean(item.featured);

      // Font family matched cleanly to script (Nastaliq for Urdu, Mincho for Japanese, Garamond for Latin/editorial)
      let fontSpec = 'italic 400 26px "Cormorant Garamond", Georgia, serif';
      let drawY = row.y;

      if (item.script === 'urdu') {
        fontSpec = isPrimary
          ? '600 36px "Noto Nastaliq Urdu", serif'
          : '400 24px "Noto Nastaliq Urdu", serif';
        drawY = row.y - 4; // optical alignment for Nastaliq baseline
      } else if (item.script === 'jp') {
        fontSpec = isPrimary
          ? '500 44px "Noto Serif JP", serif'
          : '400 28px "Noto Serif JP", serif';
      } else if (item.script === 'arabic') {
        fontSpec = isFeatured
          ? '600 32px "Noto Nastaliq Urdu", "Segoe UI", serif'
          : '400 25px "Segoe UI", serif';
      } else if (isFeatured) {
        fontSpec = 'italic 500 30px "Cormorant Garamond", Georgia, serif';
      }

      ctx.save();

      // Luminous golden aura behind Urdu & Japanese primary highlights
      if (isPrimary) {
        const halo = ctx.createRadialGradient(drawX, row.y, 4, drawX, row.y, 130);
        halo.addColorStop(0, 'rgba(242, 207, 160, 0.34)');
        halo.addColorStop(0.55, 'rgba(230, 138, 153, 0.12)');
        halo.addColorStop(1, 'rgba(242, 207, 160, 0)');
        ctx.fillStyle = halo;
        ctx.fillRect(drawX - 140, row.y - 46, 280, 92);

        // Micro language label subtly beneath primary hero calligraphy
        ctx.font = '500 11px "JetBrains Mono", monospace';
        ctx.fillStyle = 'rgba(242, 207, 160, 0.85)';
        ctx.fillText(item.language.toUpperCase(), drawX, row.y + 38);
      }

      ctx.font = fontSpec;
      ctx.shadowColor = isPrimary
        ? 'rgba(242, 207, 160, 0.92)'
        : isFeatured
          ? 'rgba(242, 207, 160, 0.55)'
          : 'rgba(230, 138, 153, 0.30)';
      ctx.shadowBlur = isPrimary ? 18 : isFeatured ? 10 : 5;
      ctx.fillStyle = isPrimary
        ? '#FFF4DE'
        : isFeatured
          ? '#F2CFA0'
          : '#F9D5DC';

      // Constrain very long phrases gently so neighboring slots never collide
      const maxTextW = isPrimary ? slotW * 1.45 : slotW * 0.86;
      ctx.fillText(item.phrase, drawX, drawY, maxTextW);

      // Delicate champagne diamond separator between languages
      const sepX = drawX + slotW * 0.5;
      if (sepX < width - 8) {
        ctx.shadowBlur = 0;
        ctx.fillStyle = 'rgba(242, 207, 160, 0.42)';
        ctx.beginPath();
        ctx.moveTo(sepX, row.y - 3.5);
        ctx.lineTo(sepX + 3.5, row.y);
        ctx.lineTo(sepX, row.y + 3.5);
        ctx.lineTo(sepX - 3.5, row.y);
        ctx.closePath();
        ctx.fill();
      }

      ctx.restore();
    });
  });

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = maxAniso;
  tex.needsUpdate = true;
  return tex;
}

export default function RoseCanvas({
  isPaused,
  isDiving,
  instantBloom = false,
  onTogglePause,
  onBloomReady,
}) {
  const containerRef = useRef(null);
  const pausedRef = useRef(isPaused);
  const divingRef = useRef(isDiving);
  const togglePauseRef = useRef(onTogglePause);
  const bloomReadyRef = useRef(onBloomReady);

  pausedRef.current = isPaused;
  divingRef.current = isDiving;
  togglePauseRef.current = onTogglePause;
  bloomReadyRef.current = onBloomReady;

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return undefined;

    let disposed = false;
    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;
    const aspect = width / height;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    const calcCameraZ = (a) => Math.min(Math.max(a < 1.15 ? 5.9 / Math.max(a, 0.72) : 4.75, 4.75), 7.2);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#070913');

    const camera = new THREE.PerspectiveCamera(40, aspect, 0.08, 80);
    const baseCamZ = calcCameraZ(aspect);
    const baseCamPos = new THREE.Vector3(0, 0.88, baseCamZ);
    const baseLookTarget = new THREE.Vector3(0, 0.05, 0);
    camera.position.copy(baseCamPos);
    camera.lookAt(baseLookTarget);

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

    const maxAniso = Math.min(renderer.capabilities.getMaxAnisotropy(), 8);

    // Tactile luxury bloom (exact calibrated params: strength 0.45, radius 0.55, threshold 0.38)
    const composer = new EffectComposer(renderer);
    composer.setPixelRatio(dpr);
    composer.setSize(width, height);

    const renderPass = new RenderPass(scene, camera);
    const bloomPass = new UnrealBloomPass(new THREE.Vector2(width, height), 0.45, 0.55, 0.38);
    const outputPass = new OutputPass();
    composer.addPass(renderPass);
    composer.addPass(bloomPass);
    composer.addPass(outputPass);

    // -----------------------------------------------------------------------
    // Master Interactive Orbit Group (Rose + Sepals + Stem + Orbiting Ribbons)
    // -----------------------------------------------------------------------
    const stageGroup = new THREE.Group();
    stageGroup.position.set(0, 0.14, 0);
    scene.add(stageGroup);

    const roseGroup = new THREE.Group();
    stageGroup.add(roseGroup);

    // -----------------------------------------------------------------------
    // 1. Sculpted 44-Petal Golden-Angle Phyllotaxis 3D Rose (5 Concentric Tiers)
    // -----------------------------------------------------------------------
    const petalItems = [];
    // Share 5 tier geometries cleanly (reduces GPU buffer allocations while preserving sculptural variety)
    const tierGeos = [
      createSculptedRosePetalGeometry(0.0, 0.24, 0.48, 0.96),
      createSculptedRosePetalGeometry(0.25, 0.33, 0.58, 0.84),
      createSculptedRosePetalGeometry(0.50, 0.43, 0.67, 0.72),
      createSculptedRosePetalGeometry(0.75, 0.54, 0.76, 0.62),
      createSculptedRosePetalGeometry(1.0, 0.65, 0.84, 0.54),
    ];

    for (let i = 0; i < PETAL_COUNT; i += 1) {
      const f = i / (PETAL_COUNT - 1); // 0 = innermost bud heart, 1 = outermost petal
      const tierIdx = Math.min(4, Math.floor(f * 5));
      const azimuth = i * GOLDEN_ANGLE;

      // Radial & vertical phyllotaxis placement across 5 nested tiers
      const baseRadius = 0.045 + Math.pow(f, 1.12) * 0.28;
      const baseY = 0.16 - Math.pow(f, 0.92) * 0.26;

      // Hinge pitch from tightly furled bud -> full sweeping rose blossom
      const closedTilt = 0.06 + f * 0.20;
      const openTilt = 0.16 + Math.pow(f, 0.88) * 1.12;

      const petalMat = new THREE.ShaderMaterial({
        vertexShader: PETAL_VERTEX_SHADER,
        fragmentShader: PETAL_FRAGMENT_SHADER,
        side: THREE.DoubleSide,
        uniforms: {
          uTime: { value: 0 },
          uBloom: { value: instantBloom ? 1.0 : 0.0 },
          uTier: { value: f },
          uPetalSeed: { value: (i * 0.37) % 1.0 },
          uCoreGlow: { value: 0.0 },
        },
      });

      // Azimuth holder -> Hinge pivot -> Sculpted petal mesh
      const azHolder = new THREE.Group();
      azHolder.rotation.y = azimuth;

      const pivot = new THREE.Group();
      pivot.position.set(0, baseY, baseRadius);
      pivot.rotation.x = instantBloom ? openTilt : closedTilt;

      const petalMesh = new THREE.Mesh(tierGeos[tierIdx], petalMat);
      // Slight organic per-petal scale & roll variation
      const s = 0.92 + ((i * 19) % 7) * 0.025;
      petalMesh.scale.set(s, s, s);
      petalMesh.rotation.z = (((i * 13) % 9) - 4) * 0.014;
      pivot.add(petalMesh);
      azHolder.add(pivot);
      roseGroup.add(azHolder);

      petalItems.push({
        pivot,
        mat: petalMat,
        f,
        closedTilt,
        openTilt,
        // Staggered unfurling: outer petals start slightly earlier, inner spiral opens gracefully behind
        delay: (1.0 - f) * 0.34,
      });
    }

    // Warm glowing heart-of-the-rose ember tucked deep inside the spiral center
    const coreEmberGeo = new THREE.SphereGeometry(0.085, 20, 16);
    const coreEmberMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#FFD9A0'),
      transparent: true,
      opacity: 0.48,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const coreEmber = new THREE.Mesh(coreEmberGeo, coreEmberMat);
    coreEmber.position.set(0, 0.22, 0);
    roseGroup.add(coreEmber);

    // -----------------------------------------------------------------------
    // 2. Calyx Receptacle, 5 Curved Dark-Emerald Sepals & Slender Fading Stem
    // -----------------------------------------------------------------------
    const sepalMat = new THREE.ShaderMaterial({
      vertexShader: STEM_VERTEX_SHADER,
      fragmentShader: STEM_FRAGMENT_SHADER,
      side: THREE.DoubleSide,
      uniforms: { uFadeBottom: { value: 0.0 } },
    });

    const stemMat = new THREE.ShaderMaterial({
      vertexShader: STEM_VERTEX_SHADER,
      fragmentShader: STEM_FRAGMENT_SHADER,
      transparent: true,
      uniforms: { uFadeBottom: { value: 1.0 } },
    });

    // Smooth calyx bulb
    const calyxPts = [
      new THREE.Vector2(0.032, -0.34),
      new THREE.Vector2(0.085, -0.25),
      new THREE.Vector2(0.19, -0.15),
      new THREE.Vector2(0.24, -0.07),
      new THREE.Vector2(0.16, -0.02),
    ];
    const calyxMesh = new THREE.Mesh(new THREE.LatheGeometry(calyxPts, 24), sepalMat);
    roseGroup.add(calyxMesh);

    const sepalGeo = createSepalGeometry();
    for (let sIdx = 0; sIdx < 5; sIdx += 1) {
      const sepalHolder = new THREE.Group();
      sepalHolder.rotation.y = (sIdx / 5) * Math.PI * 2 + 0.3;
      const sepalMesh = new THREE.Mesh(sepalGeo, sepalMat);
      sepalMesh.position.y = -0.08;
      sepalHolder.add(sepalMesh);
      roseGroup.add(sepalHolder);
    }

    // Slender gently curved fading stem
    const stemCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.0, -0.26, 0.0),
      new THREE.Vector3(0.03, -0.68, -0.02),
      new THREE.Vector3(-0.02, -1.16, 0.03),
      new THREE.Vector3(0.01, -1.62, 0.0),
    ]);
    const stemMesh = new THREE.Mesh(new THREE.TubeGeometry(stemCurve, 28, 0.032, 12, false), stemMat);
    roseGroup.add(stemMesh);

    // -----------------------------------------------------------------------
    // 3. 3 Tilted Orbiting 143-Language Luminous Calligraphy Ribbons
    // -----------------------------------------------------------------------
    const ribbonGroup = new THREE.Group();
    stageGroup.add(ribbonGroup);

    // Partition all 143 languages across 3 ribbons, ensuring Urdu & Japanese sit prominently in front slots
    const urduEntry = LOVE_LANGUAGES.find((e) => e.code === 'ur');
    const jpEntry = LOVE_LANGUAGES.find((e) => e.code === 'ja');
    const rest = LOVE_LANGUAGES.filter((e) => e.code !== 'ur' && e.code !== 'ja');

    const sliceA = rest.slice(0, 46);
    const sliceB = rest.slice(46, 93);
    const sliceC = rest.slice(93); // remaining 48 -> 46 + 47 + 48 + 2 = 143 total!

    // Position Urdu & Japanese right on the front-facing arc (+Z corresponds to u ~ 0.0 in Three.js CylinderGeometry!)
    const ribbonEntries = [
      [urduEntry, ...sliceA],
      [jpEntry, ...sliceB],
      [urduEntry, ...sliceC.slice(0, 14), jpEntry, ...sliceC.slice(14)],
    ];

    const ribbonConfigs = [
      { radius: 1.72, height: 0.44, y: 0.38, tiltX: 0.22, tiltZ: -0.14, speed: 0.022, initScroll: 0.96 },
      { radius: 2.12, height: 0.50, y: 0.06, tiltX: -0.18, tiltZ: 0.16, speed: -0.018, initScroll: 0.02 },
      { radius: 2.52, height: 0.54, y: -0.26, tiltX: 0.14, tiltZ: 0.22, speed: 0.015, initScroll: 0.94 },
    ];

    const ribbonMats = [];
    const ribbonTextures = [];

    ribbonConfigs.forEach((cfg) => {
      // Open-ended cylinder band (outer surface front-facing)
      const cylGeo = new THREE.CylinderGeometry(cfg.radius, cfg.radius, cfg.height, 96, 1, true);
      const mat = new THREE.ShaderMaterial({
        vertexShader: RIBBON_VERTEX_SHADER,
        fragmentShader: RIBBON_FRAGMENT_SHADER,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        uniforms: {
          uMap: { value: null },
          uOpacity: { value: 0.0 },
          uTime: { value: 0.0 },
          uScrollOffset: { value: cfg.initScroll },
        },
      });
      const mesh = new THREE.Mesh(cylGeo, mat);
      mesh.position.y = cfg.y;
      mesh.rotation.x = cfg.tiltX;
      mesh.rotation.z = cfg.tiltZ;
      ribbonGroup.add(mesh);
      ribbonMats.push({ mat, cfg });
    });

    // Explicitly preload Urdu Nastaliq & Japanese Serif fonts BEFORE painting high-DPI ribbon canvases!
    let ribbonsReady = false;
    (async () => {
      try {
        if (document.fonts && typeof document.fonts.load === 'function') {
          await Promise.allSettled([
            document.fonts.load('italic 400 28px "Cormorant Garamond"'),
            document.fonts.load('600 36px "Noto Nastaliq Urdu"', '\u0645\u06CC\u06BA \u062A\u0645 \u0633\u06D2 \u0645\u062D\u0628\u062A \u06A9\u0631\u062A\u0627 \u06C1\u0648\u06BA'),
            document.fonts.load('500 44px "Noto Serif JP"', '\u611B\u3057\u3066\u308B'),
            document.fonts.ready,
          ]);
        }
      } catch {
        // continue with available fallback fonts
      }
      if (disposed) return;

      ribbonMats.forEach((entry, idx) => {
        const tex = createCalligraphyRibbonTexture(ribbonEntries[idx], maxAniso);
        ribbonTextures.push(tex);
        entry.mat.uniforms.uMap.value = tex;
      });
      ribbonsReady = true;
    })();

    // -----------------------------------------------------------------------
    // 4. ~220 Fine Bokeh Stardust Flecks + 42 Softly Tumbling Micro Sakura Petals
    // -----------------------------------------------------------------------
    const DUST_COUNT = 220;
    const dustPos = new Float32Array(DUST_COUNT * 3);
    const dustSeeds = new Float32Array(DUST_COUNT);
    const dustSizes = new Float32Array(DUST_COUNT);
    const dustTones = new Float32Array(DUST_COUNT);

    for (let i = 0; i < DUST_COUNT; i += 1) {
      const r = 1.1 + Math.random() * 4.8;
      const th = Math.random() * Math.PI * 2;
      const y = (Math.random() - 0.45) * 3.8;
      dustPos[i * 3] = Math.cos(th) * r;
      dustPos[i * 3 + 1] = y;
      dustPos[i * 3 + 2] = Math.sin(th) * r;
      dustSeeds[i] = Math.random();
      dustSizes[i] = 1.6 + Math.random() * 3.4;
      dustTones[i] = Math.random() > 0.45 ? 1.0 : 0.0;
    }

    const dustGeo = new THREE.BufferGeometry();
    dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
    dustGeo.setAttribute('aSeed', new THREE.BufferAttribute(dustSeeds, 1));
    dustGeo.setAttribute('aSize', new THREE.BufferAttribute(dustSizes, 1));
    dustGeo.setAttribute('aTone', new THREE.BufferAttribute(dustTones, 1));

    const dustMat = new THREE.ShaderMaterial({
      vertexShader: DUST_VERTEX_SHADER,
      fragmentShader: DUST_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: dpr },
        uOpacity: { value: 0.85 },
      },
    });
    const dustPoints = new THREE.Points(dustGeo, dustMat);
    scene.add(dustPoints);

    // 32 delicate drifting 3D micro sakura petals kept cleanly in the mid-background (never clipping near camera lens!)
    const MICRO_PETAL_COUNT = 32;
    const microPetalGeo = createSculptedRosePetalGeometry(0.8, 0.024, 0.034, 0.45);
    const microPetalMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#D96B84'),
      transparent: true,
      opacity: 0.46,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const microPetals = new THREE.InstancedMesh(microPetalGeo, microPetalMat, MICRO_PETAL_COUNT);
    const microData = Array.from({ length: MICRO_PETAL_COUNT }, () => ({
      radius: 1.65 + Math.random() * 1.45,
      angle: Math.random() * Math.PI * 2,
      yBase: (Math.random() - 0.42) * 2.2,
      orbitSpeed: (0.045 + Math.random() * 0.06) * (Math.random() < 0.5 ? 1 : -1),
      tumbleX: Math.random() * Math.PI * 2,
      tumbleY: Math.random() * Math.PI * 2,
      tumbleSpeed: 0.5 + Math.random() * 0.85,
      scale: 0.65 + Math.random() * 0.55,
    }));
    scene.add(microPetals);

    // -----------------------------------------------------------------------
    // 5. Inertial 360-Degree Drag + Tap-to-Pause Interaction
    // -----------------------------------------------------------------------
    const orbit = {
      isDragging: false,
      downX: 0,
      downY: 0,
      downTime: 0,
      totalTravel: 0,
      lastX: 0,
      lastY: 0,
      rotY: 0.0,
      rotX: 0.14,
      velY: 0,
      velX: 0,
    };

    const onPointerDown = (e) => {
      if (divingRef.current) return;
      orbit.isDragging = true;
      orbit.downX = e.clientX;
      orbit.downY = e.clientY;
      orbit.lastX = e.clientX;
      orbit.lastY = e.clientY;
      orbit.downTime = performance.now();
      orbit.totalTravel = 0;
      orbit.velY = 0;
      orbit.velX = 0;
      renderer.domElement.style.cursor = 'grabbing';
      renderer.domElement.setPointerCapture?.(e.pointerId);
    };

    const onPointerMove = (e) => {
      if (!orbit.isDragging || divingRef.current) return;
      const dx = e.clientX - orbit.lastX;
      const dy = e.clientY - orbit.lastY;
      orbit.lastX = e.clientX;
      orbit.lastY = e.clientY;
      orbit.totalTravel += Math.hypot(dx, dy);

      orbit.velY = dx * 0.0065;
      orbit.velX = dy * 0.0048;
      orbit.rotY += orbit.velY;
      orbit.rotX = THREE.MathUtils.clamp(orbit.rotX + orbit.velX, -0.58, 0.72);
    };

    const onPointerUp = (e) => {
      if (!orbit.isDragging) return;
      orbit.isDragging = false;
      renderer.domElement.style.cursor = 'grab';
      renderer.domElement.releasePointerCapture?.(e.pointerId);

      // Clean click/tap (travel < 6px) toggles pause/play so Dilawaiz can inspect individual languages
      const heldMs = performance.now() - orbit.downTime;
      if (orbit.totalTravel < 6 && heldMs < 320 && !divingRef.current && togglePauseRef.current) {
        togglePauseRef.current();
      }
    };

    const domEl = renderer.domElement;
    domEl.addEventListener('pointerdown', onPointerDown);
    domEl.addEventListener('pointermove', onPointerMove);
    domEl.addEventListener('pointerup', onPointerUp);
    domEl.addEventListener('pointercancel', onPointerUp);

    const handleResize = () => {
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      const nextAspect = w / h;
      const nextDpr = Math.min(window.devicePixelRatio || 1, 2);
      camera.aspect = nextAspect;
      baseCamPos.z = calcCameraZ(nextAspect);
      camera.updateProjectionMatrix();
      renderer.setPixelRatio(nextDpr);
      renderer.setSize(w, h);
      composer.setPixelRatio(nextDpr);
      composer.setSize(w, h);
      bloomPass.resolution.set(w, h);
      dustMat.uniforms.uPixelRatio.value = nextDpr;
    };
    window.addEventListener('resize', handleResize);

    // -----------------------------------------------------------------------
    // 6. Animation Loop: Blooming + Orbiting Ribbons + Step Inside Camera Dive
    // -----------------------------------------------------------------------
    const mountTime = performance.now();
    let prevNow = mountTime;
    let simTime = instantBloom ? BLOOM_DURATION_SEC : 0;
    let ribbonScrollTime = 0;
    let bloomNotified = instantBloom;
    let diveElapsed = 0;
    let rafId = 0;

    const dummy = new THREE.Object3D();
    const diveCamPos = new THREE.Vector3();
    const diveLookAt = new THREE.Vector3();

    if (instantBloom && bloomReadyRef.current) {
      bloomReadyRef.current();
    }

    const animate = (now) => {
      rafId = window.requestAnimationFrame(animate);
      const dt = Math.min((now - prevNow) / 1000, 0.05);
      prevNow = now;

      const isPausedNow = pausedRef.current && !divingRef.current;
      if (!isPausedNow) {
        simTime += dt;
        ribbonScrollTime += dt;
      }

      if (!bloomNotified && simTime >= 3.6) {
        bloomNotified = true;
        if (bloomReadyRef.current) bloomReadyRef.current();
      }

      // 1. Petal-by-petal silky blooming progression (0 -> 4.2s)
      const globalBloom = Math.min(1.0, simTime / BLOOM_DURATION_SEC);
      for (let i = 0; i < petalItems.length; i += 1) {
        const item = petalItems[i];
        const localP = THREE.MathUtils.clamp((globalBloom - item.delay) / (1.0 - item.delay), 0, 1);
        const eased = 1.0 - Math.pow(1.0 - localP, 3.0);

        const breathPitch = Math.sin(simTime * 1.05 + i * 0.35) * 0.012 * eased;
        item.pivot.rotation.x = THREE.MathUtils.lerp(item.closedTilt, item.openTilt, eased) + breathPitch;
        item.mat.uniforms.uBloom.value = eased;
        item.mat.uniforms.uTime.value = simTime;
      }

      // 2. Orbiting 143-language ribbons fade in softly as rose opens
      const ribbonBaseFade = ribbonsReady ? THREE.MathUtils.smoothstep(simTime, 0.35, 2.0) : 0;
      const diveFadeOut = divingRef.current
        ? 1.0 - THREE.MathUtils.smoothstep(diveElapsed, 0.05, 0.65)
        : 1.0;

      for (let i = 0; i < ribbonMats.length; i += 1) {
        const { mat, cfg } = ribbonMats[i];
        mat.uniforms.uTime.value = simTime;
        mat.uniforms.uOpacity.value = ribbonBaseFade * diveFadeOut;
        mat.uniforms.uScrollOffset.value = cfg.initScroll + ribbonScrollTime * cfg.speed;
      }

      // 3. Ambient bokeh stardust & tumbling micro sakura petals
      dustMat.uniforms.uTime.value = simTime;
      dustMat.uniforms.uOpacity.value = 0.85 * (0.4 + 0.6 * diveFadeOut);

      for (let i = 0; i < MICRO_PETAL_COUNT; i += 1) {
        const m = microData[i];
        const a = m.angle + ribbonScrollTime * m.orbitSpeed;
        const zPos = Math.min(1.6, Math.sin(a) * m.radius);
        dummy.position.set(
          Math.cos(a) * m.radius,
          m.yBase + Math.sin(simTime * 0.6 + i) * 0.16,
          zPos
        );
        dummy.rotation.set(
          m.tumbleX + simTime * m.tumbleSpeed,
          m.tumbleY + simTime * m.tumbleSpeed * 0.7,
          simTime * 0.4
        );
        dummy.scale.setScalar(m.scale);
        dummy.updateMatrix();
        microPetals.setMatrixAt(i, dummy.matrix);
      }
      microPetals.instanceMatrix.needsUpdate = true;

      // 4. Stage inertial rotation OR accelerating "Step Inside" camera dive into glowing rose heart
      if (divingRef.current) {
        diveElapsed = Math.min(DIVE_DURATION_SEC, diveElapsed + dt);
        const diveNorm = diveElapsed / DIVE_DURATION_SEC;
        // Accelerating cubic-in-out dolly dive
        const diveEase =
          diveNorm < 0.5
            ? 4 * diveNorm * diveNorm * diveNorm
            : 1 - Math.pow(-2 * diveNorm + 2, 3) / 2;

        // Smoothly tilt rose face-on toward the descending camera
        orbit.rotX = THREE.MathUtils.lerp(orbit.rotX, 0.62, Math.min(1, dt * 4.5));
        stageGroup.rotation.y = orbit.rotY;
        stageGroup.rotation.x = orbit.rotX;

        // Glow core ember warmly as we step inside the petals
        coreEmberMat.opacity = 0.48 + diveEase * 0.52;
        coreEmber.scale.setScalar(1.0 + diveEase * 2.4);
        for (let i = 0; i < petalItems.length; i += 1) {
          petalItems[i].mat.uniforms.uCoreGlow.value = diveEase;
        }

        diveCamPos.lerpVectors(baseCamPos, new THREE.Vector3(0, 0.42, 0.34), diveEase);
        diveLookAt.lerpVectors(baseLookTarget, new THREE.Vector3(0, 0.24, 0), diveEase);
        camera.position.copy(diveCamPos);
        camera.fov = THREE.MathUtils.lerp(40, 56, diveEase);
        camera.updateProjectionMatrix();
        camera.lookAt(diveLookAt);
      } else {
        if (!orbit.isDragging) {
          const damping = Math.pow(0.92, dt * 60);
          orbit.velY *= damping;
          orbit.velX *= damping;
          if (!isPausedNow) {
            orbit.rotY += orbit.velY + dt * 0.14;
          } else {
            orbit.rotY += orbit.velY;
          }
          orbit.rotX = THREE.MathUtils.clamp(orbit.rotX + orbit.velX, -0.58, 0.72);
        }
        stageGroup.rotation.y = orbit.rotY;
        stageGroup.rotation.x = orbit.rotX;
        camera.position.copy(baseCamPos);
        camera.lookAt(baseLookTarget);
      }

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
      ribbonTextures.forEach((t) => t.dispose());
      disposeSceneResources(scene, renderer, composer, [renderPass, bloomPass, outputPass]);
    };
  }, [instantBloom]);

  return (
    <div
      ref={containerRef}
      className="h-full w-full"
      aria-label="Interactive 3D blooming rose with 143 languages of love"
    />
  );
}
