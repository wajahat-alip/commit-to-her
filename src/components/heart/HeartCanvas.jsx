import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { disposeSceneResources } from '../../utils/webglDispose';

const HEART_PARTICLE_COUNT = 6800;
const AMBIENT_STAR_COUNT = 420;
const BIRTH_DURATION_SEC = 1.8;

const HEART_VERTEX_SHADER = /* glsl */ `
  attribute vec3 aBurstDir;
  attribute float aCoreFactor;   // 1 = warm champagne inner heart, 0 = rich rose-pink outer shell
  attribute float aTier;         // 0 = fine stardust (40%), 1 = medium bokeh orb (50%), 2 = hero star-twinkle (10%)
  attribute float aSeed;
  attribute float aSize;

  uniform float uTime;
  uniform float uProgress;
  uniform float uPixelRatio;
  uniform vec3 uPointerLocal;
  uniform float uPointerActive;

  varying float vCoreFactor;
  varying float vTier;
  varying float vTwinkle;
  varying float vHoverGlow;
  varying float vBirthFade;
  varying float vCenterDensity;

  // Compact 3D trigonometric curl-like organic drift
  vec3 curlField(vec3 p, float t) {
    float x = sin(p.y * 1.4 + t * 0.85) * cos(p.z * 1.3 - t * 0.65);
    float y = sin(p.z * 1.4 + t * 0.72) * cos(p.x * 1.3 + t * 0.60);
    float z = sin(p.x * 1.4 - t * 0.78) * cos(p.y * 1.3 + t * 0.68);
    return vec3(x, y, z);
  }

  void main() {
    vCoreFactor = aCoreFactor;
    vTier = aTier;

    float p = clamp(uProgress, 0.0, 1.0);
    float ease = 1.0 - pow(1.0 - p, 3.0);

    // Graceful 1.8s swirl-in burst assembly from [0, 0, 0]
    float burstArc = sin(p * 3.14159265);
    float swirlAngle = (1.0 - ease) * (2.8 + aSeed * 1.6);
    float cs = cos(swirlAngle);
    float sn = sin(swirlAngle);

    vec3 targetPos = position;
    vec3 swirled = vec3(
      targetPos.x * cs - targetPos.z * sn,
      targetPos.y,
      targetPos.x * sn + targetPos.z * cs
    );
    vec3 pos = swirled * ease + aBurstDir * burstArc * 1.25;

    // Gentle organic breathing + subtle realistic "lub-dub" heartbeat shimmer
    float breath = 1.0 + 0.015 * sin(uTime * 1.35);
    float beatPhase = mod(uTime, 1.55) / 1.55;
    float lub = exp(-pow((beatPhase - 0.11) / 0.044, 2.0)) * 0.028;
    float dub = exp(-pow((beatPhase - 0.25) / 0.055, 2.0)) * 0.016;
    pos *= mix(1.0, breath + lub + dub, ease);

    vec3 curl = curlField(targetPos * 0.72 + aSeed * 3.1, uTime + aSeed * 6.283);
    pos += curl * (0.026 + (1.0 - aCoreFactor) * 0.022) * ease;

    // Subtle cursor sparkle parallax & gentle repulsion
    vec3 toPt = pos - uPointerLocal;
    float ptrDist = length(toPt);
    float hover = smoothstep(1.05, 0.0, ptrDist) * uPointerActive * ease;
    vec3 pushDir = ptrDist > 0.0001 ? normalize(toPt) : vec3(0.0, 1.0, 0.0);
    pos += pushDir * hover * 0.22;
    vHoverGlow = hover;

    vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);

    // Track screen-space proximity to heart spine/center to gently prevent additive white pile-up on 60 deg rotation
    vec4 centerMv = modelViewMatrix * vec4(0.0, 0.05, 0.0, 1.0);
    float radialScreenDist = length(mvPos.xy - centerMv.xy);
    vCenterDensity = smoothstep(0.0, 0.92, radialScreenDist);

    // Sparkling twinkle cadence (hero star-twinkles pulse more vibrantly)
    float twSpeed = aTier > 1.5 ? (3.0 + aSeed * 3.2) : (1.5 + aSeed * 2.0);
    vTwinkle = 0.65 + 0.35 * sin(uTime * twSpeed + aSeed * 52.0);
    vBirthFade = smoothstep(0.0, 0.16, p);

    // Varied circular Gaussian bokeh sizing with smooth depth attenuation
    float depthScale = 6.2 / max(-mvPos.z, 1.0);
    float sizeBoost = 1.0 + hover * 0.35 + (aTier > 1.5 ? 0.28 * vTwinkle : 0.0) + burstArc * 0.16;
    float maxPx = aTier > 1.5 ? 20.0 : (aTier > 0.5 ? 12.5 : 6.5);
    gl_PointSize = clamp(aSize * sizeBoost * uPixelRatio * depthScale, 1.5, maxPx * uPixelRatio);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const HEART_FRAGMENT_SHADER = /* glsl */ `
  precision highp float;

  varying float vCoreFactor;
  varying float vTier;
  varying float vTwinkle;
  varying float vHoverGlow;
  varying float vBirthFade;
  varying float vCenterDensity;

  void main() {
    vec2 uv = (gl_PointCoord - 0.5) * 2.0;
    float d = length(uv);
    if (d > 1.0) discard;

    // Linear-space vibrant warm palette (ACESFilmic + OutputPass keep these saturated & glowing, never dull grey!):
    // #F27490 rich rose-pink        -> linear approx (0.95, 0.14, 0.30)
    // #FFB6C8 luminous sakura blush -> linear approx (1.00, 0.42, 0.56)
    // #FFD59E warm champagne-gold   -> linear approx (1.00, 0.65, 0.32)
    // #FFF3DC golden-ivory twinkle  -> linear approx (1.00, 0.90, 0.72)
    vec3 rosePink      = vec3(0.95, 0.14, 0.30);
    vec3 sakuraBlush   = vec3(1.00, 0.42, 0.56);
    vec3 champagneGold = vec3(1.00, 0.65, 0.32);
    vec3 ivoryPeak     = vec3(1.00, 0.90, 0.72);

    vec3 col = mix(rosePink, sakuraBlush, smoothstep(0.12, 0.62, vCoreFactor));
    col = mix(col, champagneGold, smoothstep(0.55, 0.96, vCoreFactor));

    // Radial Gaussian bokeh profile per tier
    float bokeh = 0.0;
    float baseAlpha = 0.30;

    if (vTier > 1.5) {
      // 10% Hero sparkling star-twinkles: bright golden-ivory center peak + delicate warm halo
      float halo = exp(-d * d * 4.2) * (1.0 - smoothstep(0.68, 1.0, d));
      float core = exp(-d * d * 18.0);
      float flareX = exp(-abs(uv.y) * 14.0) * exp(-abs(uv.x) * 3.8) * 0.42;
      float flareY = exp(-abs(uv.x) * 14.0) * exp(-abs(uv.y) * 3.8) * 0.42;
      bokeh = halo * 0.68 + core * 0.82 + (flareX + flareY) * vTwinkle;
      col = mix(mix(sakuraBlush, champagneGold, 0.68), ivoryPeak, clamp(core * 0.9 + vTwinkle * 0.25, 0.0, 1.0));
      baseAlpha = mix(0.36, 0.44, vTwinkle);
    } else if (vTier > 0.5) {
      // 50% Lush medium glowing bokeh orbs
      bokeh = exp(-d * d * 3.6) * (1.0 - smoothstep(0.72, 1.0, d));
      float innerWarm = exp(-d * d * 10.5) * 0.32;
      col = mix(col, champagneGold, innerWarm * (0.35 + 0.65 * vCoreFactor));
      baseAlpha = mix(0.22, 0.31, vCoreFactor);
    } else {
      // 40% Fine shimmering stardust filler
      bokeh = exp(-d * d * 5.2) * (1.0 - smoothstep(0.68, 1.0, d));
      baseAlpha = mix(0.23, 0.33, vCoreFactor);
    }

    // Subtle cursor shimmer lifts color warmly toward golden-ivory
    col = mix(col, ivoryPeak, vHoverGlow * 0.55);

    // Gentle central pile-up attenuation so both 0 deg and 60 deg stay lush pink-gold (ZERO white blowout!)
    float antiBlowout = mix(0.72, 1.0, vCenterDensity);
    float energy = (vTier > 1.5 ? 1.12 : 0.90) + vHoverGlow * 0.38;

    float finalAlpha = bokeh * baseAlpha * antiBlowout * vTwinkle * vBirthFade;
    if (finalAlpha < 0.004) discard;
    gl_FragColor = vec4(col * energy, finalAlpha);
  }
`;

const STAR_VERTEX_SHADER = /* glsl */ `
  attribute float aSeed;
  attribute float aSize;
  uniform float uTime;
  uniform float uPixelRatio;
  varying float vAlpha;
  varying float vGold;

  void main() {
    vGold = step(0.72, aSeed);
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    vAlpha = 0.16 + 0.28 * (0.5 + 0.5 * sin(uTime * (0.9 + aSeed * 1.4) + aSeed * 50.0));
    gl_PointSize = clamp(aSize * uPixelRatio * (5.2 / max(-mvPos.z, 1.0)), 1.0, 3.6 * uPixelRatio);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const STAR_FRAGMENT_SHADER = /* glsl */ `
  precision highp float;
  varying float vAlpha;
  varying float vGold;
  void main() {
    float d = length((gl_PointCoord - 0.5) * 2.0);
    if (d > 1.0) discard;
    float soft = exp(-d * d * 4.6);
    vec3 col = mix(vec3(0.95, 0.88, 0.82), vec3(1.0, 0.72, 0.38), vGold);
    gl_FragColor = vec4(col, soft * vAlpha);
  }
`;

/**
 * Precomputes an arc-length CDF table for the parametric heart curve so sampling `t`
 * produces 100% uniform particle density across lobes, cleft, and tip (ZERO vertical seam pile-up!).
 */
function buildHeartArcLengthTable(samples = 1024) {
  const ts = new Float32Array(samples + 1);
  const cdf = new Float32Array(samples + 1);
  const evalXY = (t) => {
    const s = Math.sin(t);
    return [
      16 * s * s * s,
      13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t),
    ];
  };

  let [prevX, prevY] = evalXY(0);
  ts[0] = 0;
  cdf[0] = 0;
  for (let i = 1; i <= samples; i += 1) {
    const t = (i / samples) * Math.PI * 2;
    const [x, y] = evalXY(t);
    const segLen = Math.hypot(x - prevX, y - prevY);
    ts[i] = t;
    cdf[i] = cdf[i - 1] + segLen;
    prevX = x;
    prevY = y;
  }
  const totalLen = cdf[samples];
  for (let i = 0; i <= samples; i += 1) {
    cdf[i] /= totalLen;
  }
  return { ts, cdf, samples };
}

function sampleUniformHeartT(table, u) {
  let lo = 0;
  let hi = table.samples;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (table.cdf[mid] < u) lo = mid + 1;
    else hi = mid;
  }
  const idx = Math.max(1, lo);
  const c0 = table.cdf[idx - 1];
  const c1 = table.cdf[idx];
  const frac = c1 > c0 ? (u - c0) / (c1 - c0) : 0;
  return table.ts[idx - 1] + frac * (table.ts[idx] - table.ts[idx - 1]);
}

/**
 * Generates a lush, full-volume sculpted 3D parametric heart:
 * x(t) = 16 sin^3(t)
 * y(t) = 13 cos(t) - 5 cos(2t) - 2 cos(3t) - cos(4t)
 * with arc-length uniform angular sampling and rich smooth 3D Z-thickness.
 */
function buildVolumetricParametricHeart() {
  const positions = new Float32Array(HEART_PARTICLE_COUNT * 3);
  const burstDirs = new Float32Array(HEART_PARTICLE_COUNT * 3);
  const coreFactors = new Float32Array(HEART_PARTICLE_COUNT);
  const tiers = new Float32Array(HEART_PARTICLE_COUNT);
  const seeds = new Float32Array(HEART_PARTICLE_COUNT);
  const sizes = new Float32Array(HEART_PARTICLE_COUNT);

  const scale = 0.072;
  const arcTable = buildHeartArcLengthTable(1024);

  // Deterministic PRNG for consistent balanced stardust distribution
  let rng = 20261223;
  const rand = () => {
    rng = (rng * 1664525 + 1013904223) >>> 0;
    return rng / 4294967296;
  };

  for (let i = 0; i < HEART_PARTICLE_COUNT; i += 1) {
    // Arc-length uniform sampling eliminates vertical cleft/tip pile-up seams completely!
    const t = sampleUniformHeartT(arcTable, rand());
    const sinT = Math.sin(t);
    const hx = 16 * sinT * sinT * sinT;
    const hy =
      13 * Math.cos(t) -
      5 * Math.cos(2 * t) -
      2 * Math.cos(3 * t) -
      Math.cos(4 * t);

    // Rich area-weighted volumetric fill (54% sculpted outer/mid shell, 46% velvety glowing interior)
    const isShell = rand() < 0.54;
    const radial = isShell
      ? 0.72 + Math.pow(rand(), 0.72) * 0.29
      : Math.sqrt(rand()) * 0.78;

    // Smooth pillowed 3D Z-volume so the heart looks full and luminous from both 0° front and 60° side angles
    const lobeBulge = Math.pow(Math.abs(sinT), 0.58);
    const domeCurve = Math.sqrt(Math.max(0.08, 1.0 - radial * radial * 0.58));
    const maxZ = (4.8 + 4.8 * lobeBulge) * domeCurve;
    const zSign = rand() < 0.5 ? -1 : 1;
    const zVal = isShell
      ? zSign * Math.pow(rand(), 0.48) * maxZ
      : (rand() * 2 - 1) * maxZ * 0.88;

    // Slight velvety micro-scatter so shell & interior fuse seamlessly
    const scatter = (1.0 - radial * 0.25) * 0.045;
    const px = hx * radial * scale + (rand() - 0.5) * scatter;
    const py = (hy * radial + 1.9) * scale + (rand() - 0.5) * scatter;
    const pz = zVal * scale + (rand() - 0.5) * scatter;

    positions[i * 3] = px;
    positions[i * 3 + 1] = py;
    positions[i * 3 + 2] = pz;

    // Outward spherical burst vector from [0, 0, 0]
    const theta = rand() * Math.PI * 2;
    const phi = Math.acos(2 * rand() - 1);
    const burstMag = 0.5 + rand() * 1.4;
    burstDirs[i * 3] = Math.sin(phi) * Math.cos(theta) * burstMag;
    burstDirs[i * 3 + 1] = Math.sin(phi) * Math.sin(theta) * burstMag;
    burstDirs[i * 3 + 2] = Math.cos(phi) * burstMag;

    // Smooth gradient from rich rose-pink outer edge (0.0) to warm champagne-gold interior (1.0)
    coreFactors[i] = Math.max(0, Math.min(1, 1.0 - Math.pow(radial, 1.35) + (rand() - 0.5) * 0.16));

    // Tier distribution: 10% hero star-twinkles, 50% medium bokeh orbs, 40% fine shimmering stardust
    const tierRoll = rand();
    if (tierRoll < 0.10) {
      tiers[i] = 2.0;
      sizes[i] = 6.8 + rand() * 5.2;
    } else if (tierRoll < 0.60) {
      tiers[i] = 1.0;
      sizes[i] = 4.0 + rand() * 3.6;
    } else {
      tiers[i] = 0.0;
      sizes[i] = 1.8 + rand() * 1.9;
    }

    seeds[i] = rand();
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('aBurstDir', new THREE.BufferAttribute(burstDirs, 3));
  geo.setAttribute('aCoreFactor', new THREE.BufferAttribute(coreFactors, 1));
  geo.setAttribute('aTier', new THREE.BufferAttribute(tiers, 1));
  geo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));
  geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
  return geo;
}

function buildAmbientStarGeometry() {
  const positions = new Float32Array(AMBIENT_STAR_COUNT * 3);
  const seeds = new Float32Array(AMBIENT_STAR_COUNT);
  const sizes = new Float32Array(AMBIENT_STAR_COUNT);

  for (let i = 0; i < AMBIENT_STAR_COUNT; i += 1) {
    const r = 7.0 + Math.random() * 14.0;
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(2 * Math.random() - 1);
    positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
    positions[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta);
    positions[i * 3 + 2] = r * Math.cos(phi) - 2.0;
    seeds[i] = Math.random();
    sizes[i] = 1.1 + Math.random() * 2.3;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));
  geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
  return geo;
}

export default function HeartCanvas({ initialRotDeg = null }) {
  const containerRef = useRef(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return undefined;

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;
    const aspect = width / height;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    const calcCameraZ = (a) => Math.min(Math.max(a < 1.15 ? 6.8 / Math.max(a, 0.72) : 6.0, 6.0), 8.6);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#070913');

    const camera = new THREE.PerspectiveCamera(40, aspect, 0.1, 100);
    camera.position.set(0, -0.14, calcCameraZ(aspect));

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

    // Radiant, warm rose-gold bloom calibrated with linear colors (zero washed-out grey, zero white smear)
    const composer = new EffectComposer(renderer);
    composer.setPixelRatio(dpr);
    composer.setSize(width, height);

    const renderPass = new RenderPass(scene, camera);
    const bloomPass = new UnrealBloomPass(new THREE.Vector2(width, height), 0.58, 0.65, 0.28);
    const outputPass = new OutputPass();
    composer.addPass(renderPass);
    composer.addPass(bloomPass);
    composer.addPass(outputPass);

    // Quiet deep-space ambient starfield
    const starGeo = buildAmbientStarGeometry();
    const starMat = new THREE.ShaderMaterial({
      vertexShader: STAR_VERTEX_SHADER,
      fragmentShader: STAR_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: dpr },
      },
    });
    const ambientStars = new THREE.Points(starGeo, starMat);
    scene.add(ambientStars);

    // Lush volumetric parametric 3D Heart positioned cleanly above single-line editorial UI
    const heartGroup = new THREE.Group();
    heartGroup.position.set(0, 0.42, 0);
    scene.add(heartGroup);

    const heartGeo = buildVolumetricParametricHeart();
    const heartMat = new THREE.ShaderMaterial({
      vertexShader: HEART_VERTEX_SHADER,
      fragmentShader: HEART_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uProgress: { value: initialRotDeg !== null ? 1.0 : 0.0 },
        uPixelRatio: { value: dpr },
        uPointerLocal: { value: new THREE.Vector3(999, 999, 999) },
        uPointerActive: { value: 0 },
      },
    });
    const heartPoints = new THREE.Points(heartGeo, heartMat);
    heartGroup.add(heartPoints);

    // Silky damped 360-degree drag rotation + gentle idle rotation + hover shimmer
    const isLockedInspection = initialRotDeg !== null;
    const state = {
      isDragging: false,
      lastX: 0,
      lastY: 0,
      rotY: isLockedInspection ? initialRotDeg * THREE.MathUtils.DEG2RAD : 0.0,
      rotX: 0.05,
      velY: 0,
      velX: 0,
      pointerActive: 0,
      pointerTarget: 0,
    };

    const raycaster = new THREE.Raycaster();
    const ndc = new THREE.Vector2();
    const hitPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
    const worldHit = new THREE.Vector3();
    const localHit = new THREE.Vector3();
    const invMatrix = new THREE.Matrix4();

    const updatePointer3D = (clientX, clientY) => {
      const rect = renderer.domElement.getBoundingClientRect();
      ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(ndc, camera);
      if (raycaster.ray.intersectPlane(hitPlane, worldHit)) {
        invMatrix.copy(heartGroup.matrixWorld).invert();
        localHit.copy(worldHit).applyMatrix4(invMatrix);
        heartMat.uniforms.uPointerLocal.value.lerp(localHit, 0.35);
      }
    };

    const onPointerDown = (e) => {
      state.isDragging = true;
      state.lastX = e.clientX;
      state.lastY = e.clientY;
      state.velY = 0;
      state.velX = 0;
      renderer.domElement.style.cursor = 'grabbing';
      renderer.domElement.setPointerCapture?.(e.pointerId);
    };

    const onPointerMove = (e) => {
      state.pointerTarget = 1;
      updatePointer3D(e.clientX, e.clientY);
      if (!state.isDragging) return;
      const dx = e.clientX - state.lastX;
      const dy = e.clientY - state.lastY;
      state.lastX = e.clientX;
      state.lastY = e.clientY;

      state.velY = dx * 0.0068;
      state.velX = dy * 0.0052;
      state.rotY += state.velY;
      state.rotX = Math.max(-0.92, Math.min(0.92, state.rotX + state.velX));
    };

    const onPointerUp = (e) => {
      if (!state.isDragging) return;
      state.isDragging = false;
      renderer.domElement.style.cursor = 'grab';
      renderer.domElement.releasePointerCapture?.(e.pointerId);
    };

    const onPointerLeave = () => {
      state.pointerTarget = 0;
      state.isDragging = false;
      renderer.domElement.style.cursor = 'grab';
    };

    const domEl = renderer.domElement;
    domEl.addEventListener('pointerdown', onPointerDown);
    domEl.addEventListener('pointermove', onPointerMove);
    domEl.addEventListener('pointerup', onPointerUp);
    domEl.addEventListener('pointercancel', onPointerUp);
    domEl.addEventListener('pointerleave', onPointerLeave);

    const handleResize = () => {
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      const nextAspect = w / h;
      const nextDpr = Math.min(window.devicePixelRatio || 1, 2);
      camera.aspect = nextAspect;
      camera.position.z = calcCameraZ(nextAspect);
      camera.updateProjectionMatrix();
      renderer.setPixelRatio(nextDpr);
      renderer.setSize(w, h);
      composer.setPixelRatio(nextDpr);
      composer.setSize(w, h);
      bloomPass.resolution.set(w, h);
      heartMat.uniforms.uPixelRatio.value = nextDpr;
      starMat.uniforms.uPixelRatio.value = nextDpr;
    };
    window.addEventListener('resize', handleResize);

    const mountTime = performance.now();
    let prevTime = mountTime;
    let rafId = 0;

    const animate = (now) => {
      rafId = window.requestAnimationFrame(animate);
      const dt = Math.min((now - prevTime) / 1000, 0.05);
      prevTime = now;
      const elapsedSec = (now - mountTime) / 1000;

      heartMat.uniforms.uTime.value = elapsedSec;
      heartMat.uniforms.uProgress.value = isLockedInspection
        ? 1.0
        : Math.min(1.0, elapsedSec / BIRTH_DURATION_SEC);
      starMat.uniforms.uTime.value = elapsedSec;

      state.pointerActive += (state.pointerTarget - state.pointerActive) * Math.min(1, dt * 6);
      heartMat.uniforms.uPointerActive.value = state.pointerActive;

      if (!state.isDragging) {
        const damping = Math.pow(0.92, dt * 60);
        state.velY *= damping;
        state.velX *= damping;
        if (!isLockedInspection) {
          state.rotY += state.velY + dt * 0.16;
        } else {
          state.rotY += state.velY;
        }
        state.rotX = Math.max(-0.92, Math.min(0.92, state.rotX + state.velX));
        state.rotX += (0.05 - state.rotX) * dt * 0.35;
      }

      heartGroup.rotation.y = state.rotY;
      heartGroup.rotation.x = state.rotX;
      ambientStars.rotation.y = elapsedSec * 0.012;

      composer.render();
    };

    rafId = window.requestAnimationFrame(animate);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', handleResize);
      domEl.removeEventListener('pointerdown', onPointerDown);
      domEl.removeEventListener('pointermove', onPointerMove);
      domEl.removeEventListener('pointerup', onPointerUp);
      domEl.removeEventListener('pointercancel', onPointerUp);
      domEl.removeEventListener('pointerleave', onPointerLeave);
      disposeSceneResources(scene, renderer, composer, [renderPass, bloomPass, outputPass]);
    };
  }, [initialRotDeg]);

  return (
    <div
      ref={containerRef}
      className="h-full w-full"
      aria-label="Interactive luminous 3D particle heart"
    />
  );
}
