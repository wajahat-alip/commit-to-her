import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { disposeSceneResources } from '../../utils/webglDispose';

const HEART_PARTICLE_COUNT = 7500;
const AMBIENT_STAR_COUNT = 380;
const BIRTH_DURATION_SEC = 1.65;

const HEART_VERTEX_SHADER = /* glsl */ `
  attribute vec3 aNormal;
  attribute vec3 aSwirlDir;
  attribute float aLayer; // 0 = sculpted outer shell (80%), 1 = soft inner sparkle (15%), 2 = outer halo (5%)
  attribute float aGoldFlag; // 1 = champagne-gold starlight twinkle, 0 = dusty rose / sakura blush
  attribute float aSeed;
  attribute float aSize;

  uniform float uTime;
  uniform float uProgress;
  uniform float uPixelRatio;
  uniform vec3 uPointerLocal;
  uniform float uPointerActive;

  varying float vLayer;
  varying float vGoldFlag;
  varying float vRim;
  varying float vHoverGlow;
  varying float vTwinkle;
  varying float vBirthFade;

  void main() {
    vLayer = aLayer;
    vGoldFlag = aGoldFlag;

    float p = clamp(uProgress, 0.0, 1.0);
    float ease = 1.0 - pow(1.0 - p, 3.0);

    // Graceful rising spiral assembly matching Phase 4's stardust ascent from Faisalabad
    float swirlArc = (1.0 - ease);
    float angle = swirlArc * (3.2 + aSeed * 1.4);
    float cs = cos(angle);
    float sn = sin(angle);

    vec3 targetPos = position;
    vec3 swirled = vec3(
      targetPos.x * cs - targetPos.z * sn,
      targetPos.y - swirlArc * 1.15,
      targetPos.x * sn + targetPos.z * cs
    );
    vec3 pos = mix(swirled + aSwirlDir * swirlArc * 0.55, targetPos, ease);

    // Realistic subtle double-beat ("lub-dub") heartbeat micro-pulse every ~1.5s
    float beatPhase = mod(uTime, 1.5) / 1.5;
    float lub = exp(-pow((beatPhase - 0.10) / 0.042, 2.0)) * 0.026;
    float dub = exp(-pow((beatPhase - 0.24) / 0.052, 2.0)) * 0.015;
    float pulseScale = 1.0 + (lub + dub) * ease;
    pos *= pulseScale;

    // Gentle organic micro-drift (stronger on outer 5% halo dust, razor-tight on 80% sculpted shell)
    float driftAmp = aLayer > 1.5 ? 0.055 : (aLayer > 0.5 ? 0.022 : 0.008);
    pos.x += sin(uTime * 0.9 + aSeed * 37.0) * driftAmp * ease;
    pos.y += cos(uTime * 0.8 + aSeed * 29.0) * driftAmp * ease;
    pos.z += sin(uTime * 0.7 + aSeed * 43.0) * driftAmp * ease;

    // Subtle cursor sparkle shimmer & gentle repulsion on hover
    vec3 toPt = pos - uPointerLocal;
    float dist = length(toPt);
    float hover = smoothstep(0.85, 0.0, dist) * uPointerActive * ease;
    vec3 pushDir = dist > 0.0001 ? normalize(toPt) : vec3(0.0, 1.0, 0.0);
    pos += pushDir * hover * 0.12;
    vHoverGlow = hover;

    // View-space silhouette Fresnel rim to sharpen sculpted 3D volume from front & 60 deg side angles
    vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
    vec3 viewN = normalize(normalMatrix * aNormal);
    vec3 viewDir = normalize(-mvPos.xyz);
    vRim = 1.0 - abs(dot(viewN, viewDir));

    // Individual twinkling starlight rhythm
    float speed = aGoldFlag > 0.5 ? (2.6 + aSeed * 2.8) : (1.5 + aSeed * 1.8);
    vTwinkle = 0.62 + 0.38 * sin(uTime * speed + aSeed * 62.83);
    vBirthFade = smoothstep(0.0, 0.18, p);

    // Fine delicate twinkling star points (NEVER giant blurry snowballs)
    float depthScale = 6.2 / max(-mvPos.z, 1.0);
    float sizeBoost = 1.0 + hover * 0.45 + (aGoldFlag > 0.5 ? 0.22 * vTwinkle : 0.0);
    gl_PointSize = clamp(aSize * sizeBoost * uPixelRatio * depthScale, 1.5, 7.2 * uPixelRatio);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const HEART_FRAGMENT_SHADER = /* glsl */ `
  precision highp float;

  varying float vLayer;
  varying float vGoldFlag;
  varying float vRim;
  varying float vHoverGlow;
  varying float vTwinkle;
  varying float vBirthFade;

  void main() {
    vec2 uv = (gl_PointCoord - 0.5) * 2.0;
    float d = length(uv);
    if (d > 1.0) discard;

    // Crisp pinpoint starlight Gaussian falloff (zero square corners, zero cloudy center smear)
    float star = exp(-d * d * 5.6) * (1.0 - smoothstep(0.66, 1.0, d));

    // Refined velvet jewelry palette:
    // Rich dusty crimson-rose outer rim (#D95D7E), soft sakura blush mid-shell (#F6B3C2), champagne-gold starlight (#F7D9A8)
    vec3 crimsonRose = vec3(0.851, 0.365, 0.494);   // #D95D7E
    vec3 sakuraBlush = vec3(0.965, 0.702, 0.761);   // #F6B3C2
    vec3 champagneGold = vec3(0.969, 0.851, 0.659); // #F7D9A8

    // Sculpted rim shading: deeper velvet rose near edge silhouette, soft sakura blush across facing contours
    vec3 shellCol = mix(sakuraBlush, crimsonRose, smoothstep(0.15, 0.85, vRim));
    vec3 baseCol = mix(shellCol, champagneGold, vGoldFlag);

    // Subtle champagne sparkle when pointer hovers nearby
    baseCol = mix(baseCol, champagneGold, vHoverGlow * 0.72);

    // Calibrated pre-bloom luminance & opacity (0.35 - 0.65) so overlapping particles stay velvety & NEVER smudge white
    float baseAlpha = vLayer < 0.5
      ? mix(0.48, 0.65, vRim * 0.65 + vGoldFlag * 0.35)   // 80% sculpted outer shell
      : (vLayer < 1.5 ? 0.30 : 0.42);                     // 15% soft inner sparkle / 5% drifting halo

    // Lush crimson-rose & sakura blush shell with champagne-gold starlight twinkles glinting cleanly above bloom threshold
    float energy = vGoldFlag > 0.5
      ? mix(0.92, 1.32, vTwinkle)
      : mix(0.64, 0.86, vRim * 0.55 + 0.45);
    energy += vHoverGlow * 0.45;

    float finalAlpha = star * baseAlpha * vTwinkle * vBirthFade;
    if (finalAlpha < 0.004) discard;
    gl_FragColor = vec4(baseCol * energy, finalAlpha);
  }
`;

const STAR_VERTEX_SHADER = /* glsl */ `
  attribute float aSeed;
  attribute float aSize;
  uniform float uTime;
  uniform float uPixelRatio;
  varying float vAlpha;

  void main() {
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    vAlpha = 0.18 + 0.24 * (0.5 + 0.5 * sin(uTime * (0.85 + aSeed * 1.3) + aSeed * 50.0));
    gl_PointSize = clamp(aSize * uPixelRatio * (5.0 / max(-mvPos.z, 1.0)), 1.0, 3.2 * uPixelRatio);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const STAR_FRAGMENT_SHADER = /* glsl */ `
  precision highp float;
  varying float vAlpha;
  void main() {
    float d = length((gl_PointCoord - 0.5) * 2.0);
    if (d > 1.0) discard;
    float soft = exp(-d * d * 5.0);
    gl_FragColor = vec4(0.96, 0.91, 0.85, soft * vAlpha);
  }
`;

/**
 * Exact 3D Taubin Implicit Heart Equation:
 * F(x, y, z) = (x^2 + 2.25*y^2 + z^2 - 1)^3 - x^2*z^3 - (9/80)*y^2*z^3
 * Note: In Taubin's coordinates, x is horizontal width, z is vertical height (lobes +z, tip -z), y is front-back thickness.
 * Mapped upright into Three.js as: ThreeX = x, ThreeY = z, ThreeZ = y.
 */
function evalHeartF(x, y, z) {
  const a = x * x + 2.25 * y * y + z * z - 1.0;
  const z3 = z * z * z;
  return a * a * a - x * x * z3 - 0.1125 * y * y * z3;
}

/**
 * Solves exact surface intersection along ray C + t*dir where F = 0 via 14-step bisection
 * (guarantees |F| < 1e-4 << 0.06 uniformly across lobes, cleft, waist, and bottom apex!).
 */
function solveHeartSurfaceRadius(dx, dy, dz) {
  const cx = 0.0;
  const cy = 0.0;
  const cz = 0.14; // strictly inside heart: F(0, 0, 0.14) = -0.94 < 0
  let lo = 0.0;
  let hi = 1.65;
  for (let step = 0; step < 14; step += 1) {
    const mid = (lo + hi) * 0.5;
    if (evalHeartF(cx + dx * mid, cy + dy * mid, cz + dz * mid) < 0.0) {
      lo = mid;
    } else {
      hi = mid;
    }
  }
  return (lo + hi) * 0.5;
}

function buildSculptedHeartGeometry() {
  const positions = new Float32Array(HEART_PARTICLE_COUNT * 3);
  const normals = new Float32Array(HEART_PARTICLE_COUNT * 3);
  const swirlDirs = new Float32Array(HEART_PARTICLE_COUNT * 3);
  const layers = new Float32Array(HEART_PARTICLE_COUNT);
  const goldFlags = new Float32Array(HEART_PARTICLE_COUNT);
  const seeds = new Float32Array(HEART_PARTICLE_COUNT);
  const sizes = new Float32Array(HEART_PARTICLE_COUNT);

  const shellCount = Math.floor(HEART_PARTICLE_COUNT * 0.80); // 80% razor-crisp outer shell
  const innerCount = Math.floor(HEART_PARTICLE_COUNT * 0.15); // 15% soft inner sparkle
  const haloCount = HEART_PARTICLE_COUNT - shellCount - innerCount; // 5% outer halo
  const scale = 0.90;
  const centerZ = 0.14;

  // Deterministic pseudo-random generator for museum-consistent balanced stardust distribution
  let rngState = 24860731;
  const rand = () => {
    rngState = (rngState * 1664525 + 1013904223) >>> 0;
    return rngState / 4294967296;
  };

  for (let i = 0; i < HEART_PARTICLE_COUNT; i += 1) {
    // Independently stratify Fibonacci sampling inside EACH layer so all 3 layers cover 100% of the heart (lobes to V-tip!)
    let layer = 0;
    let layerIdx = i;
    let layerTotal = shellCount;
    let radialMult = 1.0;

    if (i < shellCount) {
      // 80% Tightly sculpted outer shell (|F| << 0.06)
      layer = 0;
      layerIdx = i;
      layerTotal = shellCount;
      radialMult = 0.986 + rand() * 0.024;
    } else if (i < shellCount + innerCount) {
      // 15% Soft inner sparkle (sparse so rotating 60 deg never smears white in center)
      layer = 1;
      layerIdx = i - shellCount;
      layerTotal = innerCount;
      radialMult = 0.34 + Math.pow(rand(), 0.45) * 0.58;
    } else {
      // 5% Outer drifting stardust halo
      layer = 2;
      layerIdx = i - shellCount - innerCount;
      layerTotal = haloCount;
      radialMult = 1.05 + Math.pow(rand(), 1.4) * 0.24;
    }

    const golden = (layerIdx + 0.5) / layerTotal;
    const cosPhi = 1.0 - 2.0 * golden + (rand() - 0.5) * 0.04;
    const clampedCos = Math.max(-0.999, Math.min(0.999, cosPhi));
    const sinPhi = Math.sqrt(1.0 - clampedCos * clampedCos);
    const theta = layerIdx * 2.399963229728653 + (rand() - 0.5) * 0.16;

    // Slight Y-stretch in direction space to compensate for Taubin's narrower front-back y-axis
    let dx = sinPhi * Math.cos(theta);
    let dy = sinPhi * Math.sin(theta) * 0.72;
    let dz = clampedCos;
    const invLen = 1.0 / Math.hypot(dx, dy, dz);
    dx *= invLen;
    dy *= invLen;
    dz *= invLen;

    const rSurf = solveHeartSurfaceRadius(dx, dy, dz);

    const r = rSurf * radialMult;
    const hx = dx * r;
    const hy = dy * r;
    const hz = centerZ + dz * r;

    // Compute true implicit gradient grad(F) for accurate 3D surface normal shading
    const a = hx * hx + 2.25 * hy * hy + hz * hz - 1.0;
    const a2 = 3.0 * a * a;
    const z2 = hz * hz;
    const z3 = z2 * hz;
    let gx = a2 * 2.0 * hx - 2.0 * hx * z3;
    let gy = a2 * 4.5 * hy - 0.225 * hy * z3;
    let gz = a2 * 2.0 * hz - 3.0 * hx * hx * z2 - 0.3375 * hy * hy * z2;
    const gLen = Math.hypot(gx, gy, gz);
    if (gLen > 1e-4) {
      gx /= gLen;
      gy /= gLen;
      gz /= gLen;
    } else {
      gx = dx;
      gy = dy;
      gz = dz;
    }

    // Upright Three.js mapping: X = hx, Y = hz (lobes up, tip down), Z = hy (front-back 3D thickness)
    positions[i * 3] = hx * scale;
    positions[i * 3 + 1] = (hz - 0.08) * scale;
    positions[i * 3 + 2] = hy * scale;

    normals[i * 3] = gx;
    normals[i * 3 + 1] = gz;
    normals[i * 3 + 2] = gy;

    // Gentle outward spiral scatter vector for birth assembly
    const sTheta = rand() * Math.PI * 2;
    const sRad = 0.35 + rand() * 0.95;
    swirlDirs[i * 3] = Math.cos(sTheta) * sRad;
    swirlDirs[i * 3 + 1] = (rand() - 0.5) * 0.8;
    swirlDirs[i * 3 + 2] = Math.sin(sTheta) * sRad;

    layers[i] = layer;
    // ~18% organic champagne-gold starlight twinkles distributed naturally across shell & halo
    goldFlags[i] = rand() < (layer === 2 ? 0.42 : 0.17) ? 1.0 : 0.0;
    seeds[i] = rand();
    sizes[i] =
      layer === 0
        ? (goldFlags[i] > 0.5 ? 2.5 + rand() * 2.1 : 1.7 + rand() * 1.6)
        : layer === 1
          ? 1.4 + rand() * 1.3
          : 1.6 + rand() * 1.7;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('aNormal', new THREE.BufferAttribute(normals, 3));
  geo.setAttribute('aSwirlDir', new THREE.BufferAttribute(swirlDirs, 3));
  geo.setAttribute('aLayer', new THREE.BufferAttribute(layers, 1));
  geo.setAttribute('aGoldFlag', new THREE.BufferAttribute(goldFlags, 1));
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
    sizes[i] = 1.1 + Math.random() * 2.1;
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

    const calcCameraZ = (a) => Math.min(Math.max(a < 1.15 ? 6.7 / Math.max(a, 0.72) : 5.9, 5.9), 8.6);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#070913');

    const camera = new THREE.PerspectiveCamera(40, aspect, 0.1, 100);
    camera.position.set(0, -0.16, calcCameraZ(aspect));

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    });
    renderer.setPixelRatio(dpr);
    renderer.setSize(width, height);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.02;
    renderer.domElement.style.touchAction = 'none';
    renderer.domElement.style.cursor = 'grab';
    container.appendChild(renderer.domElement);

    // Subtle luxury jewelry bloom (exact calibrated params: strength 0.42, radius 0.55, threshold 0.45)
    const composer = new EffectComposer(renderer);
    composer.setPixelRatio(dpr);
    composer.setSize(width, height);

    const renderPass = new RenderPass(scene, camera);
    const bloomPass = new UnrealBloomPass(new THREE.Vector2(width, height), 0.42, 0.55, 0.45);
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

    // Sculpted 3D Heart positioned cleanly in upper-center optical space above single-line editorial UI
    const heartGroup = new THREE.Group();
    heartGroup.position.set(0, 0.38, 0);
    scene.add(heartGroup);

    const heartGeo = buildSculptedHeartGeometry();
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
      aria-label="Interactive sculpted 3D particle heart"
    />
  );
}
