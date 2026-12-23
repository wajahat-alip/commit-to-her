import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { STORY_CONFIG } from '../../config/storyConfig';
import { disposeSceneResources } from '../../utils/webglDispose';
import {
  EARTH_RADIUS,
  computeEarthOrientationQuaternion,
  latLonToVector3,
  pointOnSphereAtAltitude,
  slerpUnitVectors,
} from './geoMath';
import { createGhantaGharAndPlaza, createMazarEQuaid } from './Landmarks';
import {
  createMicroStardustFlecks,
  createOrigamiPlane,
  createSilkRibbonTrail,
  createTouchdownStardustSpiral,
} from './OrigamiPlaneAndTrail';

// ---------------------------------------------------------------------------
// 1. Deep Midnight Sky Dome + Crisp Pinpoint Deep-Space Starfield
// ---------------------------------------------------------------------------
const SKY_VERTEX_SHADER = /* glsl */ `
  varying vec3 vDir;
  void main() {
    vDir = normalize(position);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const SKY_FRAGMENT_SHADER = /* glsl */ `
  precision highp float;
  varying vec3 vDir;
  uniform float uTime;
  uniform float uStarBoost;

  float hash31(vec3 p) {
    p = fract(p * 0.1031);
    p += dot(p, p.yzx + 33.33);
    return fract((p.x + p.y) * p.z);
  }

  float starGrid(vec3 dir, float scale, float thresh) {
    vec3 cell = floor(dir * scale);
    vec3 f = fract(dir * scale) - 0.5;
    float rnd = hash31(cell);
    if (rnd < thresh) return 0.0;
    vec3 jit = vec3(hash31(cell + 2.1), hash31(cell + 8.7), hash31(cell + 17.3)) - 0.5;
    float d = length(f - jit * 0.5);
    float tw = 0.65 + 0.35 * sin(uTime * (1.5 + rnd * 2.5) + rnd * 62.8);
    return smoothstep(0.085, 0.0, d) * tw;
  }

  void main() {
    vec3 d = normalize(vDir);
    float elev = clamp(d.y * 0.85 + 0.25, 0.0, 1.0);

    vec3 deepInk = vec3(0.027, 0.035, 0.075);   // #070913
    vec3 zenith = vec3(0.055, 0.070, 0.135);    // #0E1222
    vec3 dusk = vec3(0.145, 0.102, 0.172);      // subtle twilight haze

    vec3 sky = mix(dusk, zenith, smoothstep(0.0, 0.35, elev));
    sky = mix(sky, deepInk, smoothstep(0.32, 0.85, elev));

    float s1 = starGrid(d, 130.0, 0.982);
    float s2 = starGrid(d, 250.0, 0.989) * 0.6;
    vec3 starTint = mix(vec3(0.98, 0.95, 0.90), vec3(0.95, 0.83, 0.65), hash31(floor(d * 130.0) + 5.0));

    vec3 col = sky + starTint * (s1 + s2) * (0.85 + uStarBoost * 0.35);
    gl_FragColor = vec4(col, 1.0);
  }
`;

// ---------------------------------------------------------------------------
// 2. Real NASA Black Marble Night-Earth Globe Shader (Night + Topology + Water)
// ---------------------------------------------------------------------------
const EARTH_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vNormalW;
  varying vec3 vWorldPos;

  void main() {
    vUv = uv;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    vNormalW = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const EARTH_FRAGMENT_SHADER = /* glsl */ `
  precision highp float;

  varying vec2 vUv;
  varying vec3 vNormalW;
  varying vec3 vWorldPos;

  uniform sampler2D uNightMap;
  uniform sampler2D uTopologyMap;
  uniform sampler2D uWaterMap;
  uniform vec3 uMoonDir;

  void main() {
    vec3 N = normalize(vNormalW);
    vec3 V = normalize(cameraPosition - vWorldPos);
    vec3 L = normalize(uMoonDir);

    // Subtle elevation bump shading from real earth-topology.png
    vec2 texel = vec2(1.0 / 2048.0, 1.0 / 1024.0);
    float hC = texture2D(uTopologyMap, vUv).r;
    float hX = texture2D(uTopologyMap, vUv + vec2(texel.x, 0.0)).r;
    float hY = texture2D(uTopologyMap, vUv + vec2(0.0, texel.y)).r;
    vec3 dPdX = dFdx(vWorldPos);
    vec3 dPdY = dFdy(vWorldPos);
    vec3 bumpGrad = (hX - hC) * normalize(dPdX + 1e-5) + (hY - hC) * normalize(dPdY + 1e-5);
    vec3 bumpedN = normalize(N - bumpGrad * 1.4);

    // Water mask from earth-water.png (oceans are bright ~1.0, land is dark ~0.0)
    float waterMask = smoothstep(0.35, 0.65, texture2D(uWaterMap, vUv).r);

    // Deep midnight-blue ocean with specular moonlight sheen vs dark shadowed continental terrain
    float diff = max(dot(bumpedN, L), 0.0);
    vec3 H = normalize(L + V);
    float spec = pow(max(dot(N, H), 0.0), 46.0) * waterMask;

    vec3 oceanBase = vec3(0.007, 0.020, 0.056) * (0.65 + 0.55 * diff);
    vec3 landBase = vec3(0.012, 0.014, 0.026) * (0.55 + 0.65 * diff) + vec3(0.014, 0.012, 0.022) * hC;
    vec3 surfaceCol = mix(landBase, oceanBase, waterMask);
    surfaceCol += vec3(0.32, 0.46, 0.78) * spec * 0.36;

    // Crisp NASA Black Marble night city lights tinted warm #FFCC7A gold, sharpened with micro street-grid sparkle
    // strictly inside real NASA satellite city footprints so low-altitude flight views stay razor-crisp
    vec3 nightSample = texture2D(uNightMap, vUv).rgb;
    float lum = max(nightSample.r, max(nightSample.g, nightSample.b));
    float crispCity = smoothstep(0.032, 0.68, lum);

    vec2 cityGrid = vUv * vec2(3200.0, 1600.0);
    vec2 cell = floor(cityGrid);
    vec2 f = fract(cityGrid) - 0.5;
    float rnd = fract(sin(dot(cell, vec2(127.1, 311.7))) * 43758.5453);
    float microPin = smoothstep(0.36, 0.05, length(f)) * (0.45 + 0.55 * rnd);
    float arterial = 0.55 + 0.95 * microPin;

    vec3 cityGold = mix(vec3(1.0, 0.74, 0.38), vec3(1.0, 0.92, 0.72), smoothstep(0.42, 0.92, crispCity));
    float coastalBoost = mix(1.0, 0.42, waterMask * (1.0 - smoothstep(0.14, 0.48, crispCity)));
    vec3 lights = cityGold * pow(crispCity, 1.02) * arterial * 2.45 * coastalBoost;

    // Subtle Rayleigh horizon scatter kissing only the very rim of the globe
    float fresnel = pow(1.0 - max(dot(N, V), 0.0), 4.6);
    vec3 limbTint = mix(vec3(0.180, 0.290, 0.561), vec3(0.851, 0.533, 0.600), smoothstep(0.25, 0.85, fresnel));

    vec3 col = surfaceCol + lights + limbTint * fresnel * 0.30;
    gl_FragColor = vec4(col, 1.0);
  }
`;

// ---------------------------------------------------------------------------
// 3. Elevated Wispy Twilight FBM Cloud Sphere (radius = 60.35, subtle opacity ~0.26)
// ---------------------------------------------------------------------------
const CLOUD_VERTEX_SHADER = /* glsl */ `
  varying vec3 vLocalPos;
  varying vec3 vNormalW;
  varying vec3 vWorldPos;

  void main() {
    vLocalPos = position;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    vNormalW = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const CLOUD_FRAGMENT_SHADER = /* glsl */ `
  precision highp float;

  varying vec3 vLocalPos;
  varying vec3 vNormalW;
  varying vec3 vWorldPos;

  uniform float uTime;
  uniform vec3 uKhiWorld;
  uniform vec3 uLypWorld;
  uniform vec3 uRimLightDir;

  float hash31(vec3 p) {
    p = fract(p * 0.1031);
    p += dot(p, p.yzx + 33.33);
    return fract((p.x + p.y) * p.z);
  }

  float noise3(vec3 p) {
    vec3 i = floor(p);
    vec3 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float n000 = hash31(i);
    float n100 = hash31(i + vec3(1, 0, 0));
    float n010 = hash31(i + vec3(0, 1, 0));
    float n110 = hash31(i + vec3(1, 1, 0));
    float n001 = hash31(i + vec3(0, 0, 1));
    float n101 = hash31(i + vec3(1, 0, 1));
    float n011 = hash31(i + vec3(0, 1, 1));
    float n111 = hash31(i + vec3(1, 1, 1));
    return mix(
      mix(mix(n000, n100, f.x), mix(n010, n110, f.x), f.y),
      mix(mix(n001, n101, f.x), mix(n011, n111, f.x), f.y),
      f.z
    );
  }

  float fbm(vec3 p) {
    float val = 0.0;
    float amp = 0.5;
    for (int i = 0; i < 4; i++) {
      val += amp * noise3(p);
      p = p * 2.05 + vec3(1.7, 9.2, 4.3);
      amp *= 0.5;
    }
    return val;
  }

  void main() {
    vec3 p = normalize(vLocalPos) * 14.0 + vec3(uTime * 0.035, 0.0, uTime * 0.018);
    float wisp = fbm(p);
    float wisps = smoothstep(0.50, 0.78, wisp);

    // Keep slight atmospheric clearing directly over Karachi & Faisalabad landmarks
    float clearKhi = smoothstep(1.2, 3.0, distance(vWorldPos, uKhiWorld));
    float clearLyp = smoothstep(1.2, 3.0, distance(vWorldPos, uLypWorld));
    float clearMask = 0.25 + 0.75 * min(clearKhi, clearLyp);

    vec3 N = normalize(vNormalW);
    vec3 V = normalize(cameraPosition - vWorldPos);
    float rim = pow(1.0 - max(dot(N, V), 0.0), 2.2);
    float lightRim = max(dot(N, normalize(uRimLightDir)), 0.0);

    vec3 twilightShadow = vec3(0.18, 0.16, 0.26);
    vec3 roseGoldRim = vec3(0.92, 0.68, 0.66);
    vec3 cloudCol = mix(twilightShadow, roseGoldRim, clamp(rim * 0.75 + lightRim * 0.55, 0.0, 1.0));

    float alpha = wisps * clearMask * 0.18;
    if (alpha < 0.008) discard;
    gl_FragColor = vec4(cloudCol, alpha);
  }
`;

// ---------------------------------------------------------------------------
// 4. Outer Rayleigh Fresnel Atmosphere Glow (radius = 62.2, BackSide)
//    Analytical ray-to-sphere limb formula works seamlessly both inside & outside R = 62.2!
// ---------------------------------------------------------------------------
const ATMO_VERTEX_SHADER = /* glsl */ `
  varying vec3 vWorldPos;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const ATMO_FRAGMENT_SHADER = /* glsl */ `
  precision highp float;
  varying vec3 vWorldPos;

  void main() {
    vec3 V = normalize(vWorldPos - cameraPosition);
    // Closest approach of camera view ray to Earth center (0, 0, 0)
    float proj = dot(-cameraPosition, V);
    // Smooth fade to zero as ray tilts upward above tangent plane (eliminates any horizontal cutoff line!)
    float forwardFade = smoothstep(0.0, 14.0, proj);
    if (forwardFade < 0.001) discard;

    vec3 closest = cameraPosition + V * proj;
    float h = length(closest) - 60.0;

    // Sleek, tight Rayleigh limb band hugging Earth's curved horizon (zero milky sky washout)
    if (h < -0.10 || h > 2.2) discard;
    float normalizedH = clamp(h / 2.2, 0.0, 1.0);
    float limbTight = exp(-max(h, 0.0) * 3.6) * smoothstep(-0.08, 0.03, h);
    float density = limbTight * (1.0 - smoothstep(0.58, 1.0, normalizedH)) * forwardFade;

    // Blend soft sunset-rose (#D98899) right along the horizon into twilight indigo (#2E4A8F) aloft
    vec3 sunsetRose = vec3(0.851, 0.533, 0.600);     // #D98899
    vec3 twilightIndigo = vec3(0.180, 0.290, 0.561); // #2E4A8F
    vec3 col = mix(sunsetRose, twilightIndigo, smoothstep(0.04, 0.42, normalizedH));

    float alpha = clamp(density * 0.72, 0.0, 0.78);
    if (alpha < 0.004) discard;
    gl_FragColor = vec4(col * 1.05, alpha);
  }
`;

function smoothstep(edge0, edge1, x) {
  const t = THREE.MathUtils.clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function smootherstep(edge0, edge1, x) {
  const t = THREE.MathUtils.clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * t * (t * (t * 6 - 15) + 10);
}

export default function FlightCanvas({ onTimeUpdate, lockedTime = null }) {
  const containerRef = useRef(null);
  const onTimeUpdateRef = useRef(onTimeUpdate);
  onTimeUpdateRef.current = onTimeUpdate;

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return undefined;

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#070913');

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.05, 600);

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    });
    renderer.setPixelRatio(dpr);
    renderer.setSize(width, height);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.06;
    container.appendChild(renderer.domElement);

    // Subtle cinema bloom (warm city lights, silk ribbon, clock dials — never blown out)
    const composer = new EffectComposer(renderer);
    composer.setPixelRatio(dpr);
    composer.setSize(width, height);

    const renderPass = new RenderPass(scene, camera);
    const bloomPass = new UnrealBloomPass(new THREE.Vector2(width, height), 0.24, 0.42, 0.74);
    const outputPass = new OutputPass();
    composer.addPass(renderPass);
    composer.addPass(bloomPass);
    composer.addPass(outputPass);

    // -----------------------------------------------------------------------
    // Cinema Midnight-Twilight Lighting Rig (restrained for authentic dark night contrast)
    // -----------------------------------------------------------------------
    const hemiLight = new THREE.HemisphereLight('#6B8AD4', '#221626', 0.34);
    scene.add(hemiLight);

    const twilightSun = new THREE.DirectionalLight('#F2CFA0', 0.78);
    twilightSun.position.set(16, 72, -32);
    scene.add(twilightSun);

    const roseRimLight = new THREE.DirectionalLight('#E68A99', 0.52);
    roseRimLight.position.set(-22, 66, 18);
    scene.add(roseRimLight);

    // -----------------------------------------------------------------------
    // 1. Sky Dome + Pinpoint Starfield
    // -----------------------------------------------------------------------
    const skyGeo = new THREE.SphereGeometry(260, 48, 32);
    const skyMat = new THREE.ShaderMaterial({
      vertexShader: SKY_VERTEX_SHADER,
      fragmentShader: SKY_FRAGMENT_SHADER,
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uTime: { value: 0 },
        uStarBoost: { value: 0 },
      },
    });
    const skyDome = new THREE.Mesh(skyGeo, skyMat);
    scene.add(skyDome);

    // -----------------------------------------------------------------------
    // 2. Real NASA Night-Earth Globe + Exact Geographic Alignment
    // -----------------------------------------------------------------------
    const { karachiCoords, faisalabadCoords, textures, touchdownSec, flightDurationSec } = STORY_CONFIG;
    const earthQuat = computeEarthOrientationQuaternion(karachiCoords, faisalabadCoords);

    const earthGroup = new THREE.Group();
    earthGroup.quaternion.copy(earthQuat);
    scene.add(earthGroup);

    // Exact world positions & outward surface normals for Karachi & Faisalabad
    const khiUnit = latLonToVector3(karachiCoords.lat, karachiCoords.lon, 1.0)
      .applyQuaternion(earthQuat)
      .normalize();
    const lypUnit = latLonToVector3(faisalabadCoords.lat, faisalabadCoords.lon, 1.0)
      .applyQuaternion(earthQuat)
      .normalize();

    const khiSurfacePos = khiUnit.clone().multiplyScalar(EARTH_RADIUS);
    const lypSurfacePos = lypUnit.clone().multiplyScalar(EARTH_RADIUS);

    // Local horizontal tangent vectors at Karachi & Faisalabad
    const routeChord = lypSurfacePos.clone().sub(khiSurfacePos);
    const khiForward = routeChord
      .clone()
      .addScaledVector(khiUnit, -routeChord.dot(khiUnit))
      .normalize();
    const khiSide = new THREE.Vector3().crossVectors(khiForward, khiUnit).normalize(); // camera-facing +Z side

    const lypForward = routeChord
      .clone()
      .addScaledVector(lypUnit, -routeChord.dot(lypUnit))
      .normalize();
    const lypSide = new THREE.Vector3().crossVectors(lypForward, lypUnit).normalize();

    // Faisalabad golden landing beacon right beside Ghanta Ghar within the 8-bazaar radial plaza
    const lypBeaconUnit = lypSurfacePos
      .clone()
      .addScaledVector(lypSide, 0.72)
      .addScaledVector(lypForward, 0.14)
      .normalize();
    const lypBeaconPos = lypBeaconUnit.clone().multiplyScalar(EARTH_RADIUS);

    // Load local NASA Black Marble, Topology, and Water textures with max anisotropy
    const loader = new THREE.TextureLoader();
    const maxAniso = Math.min(renderer.capabilities.getMaxAnisotropy(), 8);
    let loadedCount = 0;
    let texturesReady = false;
    const onTexLoaded = () => {
      loadedCount += 1;
      if (loadedCount >= 3) {
        texturesReady = true;
      }
    };

    const earthNightTex = loader.load(textures.earthNight, onTexLoaded, undefined, onTexLoaded);
    earthNightTex.colorSpace = THREE.SRGBColorSpace;
    earthNightTex.anisotropy = maxAniso;

    const earthTopoTex = loader.load(textures.earthTopology, onTexLoaded, undefined, onTexLoaded);
    earthTopoTex.anisotropy = maxAniso;

    const earthWaterTex = loader.load(textures.earthWater, onTexLoaded, undefined, onTexLoaded);
    earthWaterTex.anisotropy = maxAniso;

    const earthGeo = new THREE.SphereGeometry(EARTH_RADIUS, 160, 160);
    const earthMat = new THREE.ShaderMaterial({
      vertexShader: EARTH_VERTEX_SHADER,
      fragmentShader: EARTH_FRAGMENT_SHADER,
      uniforms: {
        uNightMap: { value: earthNightTex },
        uTopologyMap: { value: earthTopoTex },
        uWaterMap: { value: earthWaterTex },
        uMoonDir: { value: new THREE.Vector3(0.35, 0.78, 0.52).normalize() },
      },
    });
    earthGroup.add(new THREE.Mesh(earthGeo, earthMat));

    // Elevated wispy twilight cloud sphere (radius = 60.35)
    const cloudGeo = new THREE.SphereGeometry(EARTH_RADIUS + 0.35, 128, 128);
    const cloudMat = new THREE.ShaderMaterial({
      vertexShader: CLOUD_VERTEX_SHADER,
      fragmentShader: CLOUD_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      uniforms: {
        uTime: { value: 0 },
        uKhiWorld: { value: khiSurfacePos.clone() },
        uLypWorld: { value: lypSurfacePos.clone() },
        uRimLightDir: { value: new THREE.Vector3(0.2, 0.55, -0.8).normalize() },
      },
    });
    earthGroup.add(new THREE.Mesh(cloudGeo, cloudMat));

    // Outer Rayleigh Fresnel atmosphere glow sphere (radius = 62.2, BackSide)
    const atmoGeo = new THREE.SphereGeometry(EARTH_RADIUS + 2.2, 128, 96);
    const atmoMat = new THREE.ShaderMaterial({
      vertexShader: ATMO_VERTEX_SHADER,
      fragmentShader: ATMO_FRAGMENT_SHADER,
      side: THREE.BackSide,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    scene.add(new THREE.Mesh(atmoGeo, atmoMat));

    // -----------------------------------------------------------------------
    // 3. Solid Architectural Miniatures (ZERO wireframes!)
    // -----------------------------------------------------------------------
    const mazar = createMazarEQuaid(khiSurfacePos, khiUnit);
    scene.add(mazar.group);

    const ghanta = createGhantaGharAndPlaza(lypSurfacePos, lypUnit, lypBeaconPos);
    scene.add(ghanta.group);
    scene.add(ghanta.beaconGroup);

    // -----------------------------------------------------------------------
    // 4. Sweeping 3D Flight Curve (Karachi -> Mazar Pass -> Indus Cruise -> Ghanta Pass -> Touchdown!)
    // -----------------------------------------------------------------------
    const makeWayPoint = (arcFrac, sideOffset, altitude) => {
      const unit = slerpUnitVectors(khiUnit, lypUnit, arcFrac);
      const fwd = routeChord.clone().addScaledVector(unit, -routeChord.dot(unit)).normalize();
      const side = new THREE.Vector3().crossVectors(fwd, unit).normalize();
      const shifted = unit.clone().multiplyScalar(EARTH_RADIUS).addScaledVector(side, sideOffset);
      return pointOnSphereAtAltitude(shifted, altitude);
    };

    const w0 = makeWayPoint(-0.15, 0.90, 0.42); // Coastal launch approaching Mazar-e-Quaid
    const w1 = pointOnSphereAtAltitude(
      khiSurfacePos.clone().addScaledVector(khiSide, 0.75).addScaledVector(khiForward, 0.14),
      0.74
    ); // Passes cleanly beside Mazar-e-Quaid marble dome (~t=1.5s)
    const w2 = makeWayPoint(0.28, 0.36, 1.98); // Climb over Sindh / Indus valley
    const w3 = makeWayPoint(0.53, -0.14, 2.60); // Majestic high-altitude cruise apex (~t=4.8s)
    const w4 = makeWayPoint(0.77, 0.46, 1.42); // Sweeping bank descent toward Punjab
    const w5 = pointOnSphereAtAltitude(
      lypSurfacePos.clone().addScaledVector(lypForward, -0.52).addScaledVector(lypSide, 0.74),
      0.42
    ); // Sweeps gracefully past Ghanta Ghar glowing clock dials (~t=8.0s)
    const w6 = pointOnSphereAtAltitude(
      lypBeaconPos.clone().addScaledVector(lypForward, -0.32).addScaledVector(lypSide, 0.04),
      0.12
    ); // Level landing flare approach
    const w7 = pointOnSphereAtAltitude(lypBeaconPos, 0.06); // Clean touchdown right onto Faisalabad beacon (t=8.6s!)

    const flightCurve = new THREE.CatmullRomCurve3(
      [w0, w1, w2, w3, w4, w5, w6, w7],
      false,
      'centripetal',
      0.5
    );

    // -----------------------------------------------------------------------
    // 5. Sleek Origami Letter-Plane + Continuous Silk Ribbon + Micro-Stardust + Touchdown Spiral
    // -----------------------------------------------------------------------
    const plane = createOrigamiPlane();
    scene.add(plane.group);

    // Subtle plane companion warm key light so paper creases & wax seal read crisply in flight
    const planeKeyLight = new THREE.PointLight('#FFF0D6', 1.4, 3.2, 1.8);
    scene.add(planeKeyLight);

    const silkRibbon = createSilkRibbonTrail(96);
    scene.add(silkRibbon.mesh);

    const microDust = createMicroStardustFlecks(150, dpr);
    scene.add(microDust.points);

    const touchdownSpiral = createTouchdownStardustSpiral(lypBeaconPos, lypBeaconUnit, 340, dpr);
    scene.add(touchdownSpiral.points);

    // Pre-allocated math helpers for zero-GC 60fps loop
    const planePos = new THREE.Vector3();
    const tangent = new THREE.Vector3();
    const tangentPrev = new THREE.Vector3();
    const tangentNext = new THREE.Vector3();
    const localUp = new THREE.Vector3();
    const vLeft = new THREE.Vector3();
    const trueUp = new THREE.Vector3();
    const rotMatrix = new THREE.Matrix4();
    const baseQuat = new THREE.Quaternion();
    const rollQuat = new THREE.Quaternion();
    const zAxis = new THREE.Vector3(0, 0, 1);

    const camPos1 = new THREE.Vector3();
    const camPos2 = new THREE.Vector3();
    const camPos3 = new THREE.Vector3();
    const camPos4 = new THREE.Vector3();
    const look1 = new THREE.Vector3();
    const look2 = new THREE.Vector3();
    const look3 = new THREE.Vector3();
    const look4 = new THREE.Vector3();
    const finalCamPos = new THREE.Vector3();
    const finalLookAt = new THREE.Vector3();
    const sideVec = new THREE.Vector3();
    const mazarMid = khiSurfacePos.clone().addScaledVector(khiUnit, 0.56);
    const ghantaMid = lypSurfacePos.clone().addScaledVector(lypUnit, 0.56);

    let clockStart = null;
    let rafId = 0;

    const handleResize = () => {
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      const nextDpr = Math.min(window.devicePixelRatio || 1, 2);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setPixelRatio(nextDpr);
      renderer.setSize(w, h);
      composer.setPixelRatio(nextDpr);
      composer.setSize(w, h);
      bloomPass.resolution.set(w, h);
      microDust.mat.uniforms.uPixelRatio.value = nextDpr;
      touchdownSpiral.mat.uniforms.uPixelRatio.value = nextDpr;
    };
    window.addEventListener('resize', handleResize);

    const renderAtTime = (t) => {
      const clampedT = THREE.MathUtils.clamp(t, 0, flightDurationSec);

      if (onTimeUpdateRef.current) {
        onTimeUpdateRef.current(clampedT);
      }

      // Flight progress u in [0 .. 1] reaching exact touchdown at t = 8.6s
      const u = THREE.MathUtils.clamp(clampedT / touchdownSec, 0, 1);

      // Evaluate plane position & exact forward velocity tangent
      flightCurve.getPointAt(u, planePos);
      flightCurve.getTangentAt(u, tangent).normalize();
      localUp.copy(planePos).normalize();

      // Exact orthonormal basis: vLeft = cross(localUp, tangent), trueUp = cross(tangent, vLeft)
      // Local +Z (plane nose) points strictly forward along tangent; local +Y (wax seal) points outward along trueUp
      vLeft.crossVectors(localUp, tangent).normalize();
      trueUp.crossVectors(tangent, vLeft).normalize();
      rotMatrix.makeBasis(vLeft, trueUp, tangent);
      baseQuat.setFromRotationMatrix(rotMatrix);

      // Compute smooth physical banking roll (+/-18 deg max) from local path curvature, leveling cleanly for touchdown
      const du = 0.018;
      flightCurve.getTangentAt(Math.max(0, u - du), tangentPrev).normalize();
      flightCurve.getTangentAt(Math.min(1, u + du), tangentNext).normalize();
      const turnCross = new THREE.Vector3().crossVectors(tangentPrev, tangentNext);
      const signedTurn = turnCross.dot(localUp);
      const levelOut = 1.0 - smoothstep(0.88, 0.985, u);
      const bankRad = THREE.MathUtils.clamp(signedTurn * 2.8, -0.314, 0.314) * levelOut;
      rollQuat.setFromAxisAngle(zAxis, bankRad);

      plane.group.position.copy(planePos);
      plane.group.quaternion.copy(baseQuat).multiply(rollQuat);

      // Dissolve stationary landed plane gracefully during Phase 4 (8.68s -> 9.08s)
      const dissolveT = smoothstep(8.68, 9.08, clampedT);
      const planeAlpha = 1.0 - dissolveT;
      for (const m of plane.materials) {
        m.opacity = planeAlpha;
      }
      plane.group.visible = planeAlpha > 0.01;

      planeKeyLight.position.copy(planePos).addScaledVector(localUp, 0.55).addScaledVector(vLeft, 0.35);
      planeKeyLight.intensity = 0.85 * planeAlpha;

      // Update continuous silk ribbon & fine micro-stardust flecks
      const ribbonOpacity = 1.0 - smoothstep(8.55, 9.15, clampedT);
      const activeSpan = Math.min(0.24, u * 0.92);
      silkRibbon.update(flightCurve, u, activeSpan, ribbonOpacity, clampedT);
      microDust.update(flightCurve, u, activeSpan, ribbonOpacity * 0.85, clampedT);

      // Update Faisalabad plaza pulse, touchdown concentric shockwave ripple & rising fine stardust spiral
      ghanta.plazaMat.uniforms.uTime.value = clampedT;
      ghanta.beaconMat.uniforms.uTime.value = clampedT;
      const rippleProgress = THREE.MathUtils.clamp((clampedT - touchdownSec) / 0.88, 0, 1);
      ghanta.beaconMat.uniforms.uRippleProgress.value = rippleProgress;

      const spiralProgress = THREE.MathUtils.clamp((clampedT - 8.62) / 0.88, 0, 1);
      touchdownSpiral.update(spiralProgress, clampedT);

      // Update sky & cloud shaders
      skyMat.uniforms.uTime.value = clampedT;
      skyMat.uniforms.uStarBoost.value = smoothstep(8.75, 9.45, clampedT);
      cloudMat.uniforms.uTime.value = clampedT;

      // ---------------------------------------------------------------------
      // 4-Shot Continuous Cinema Camera Choreography (Smooth Bezier Blends)
      // ---------------------------------------------------------------------
      const w12 = smootherstep(2.15, 3.25, clampedT); // Phase 1 -> Phase 2
      const w23 = smootherstep(5.95, 7.25, clampedT); // Phase 2 -> Phase 3
      const w34 = smootherstep(8.80, 9.50, clampedT); // Phase 3 -> Phase 4 zenith sky tilt

      // Phase 1 (0.0s - 2.6s): Low-angle 3/4 orbital shot framing Mazar-e-Quaid + plane cleanly above bottom caption
      const orbitP1 = (clampedT / 2.6) * 0.45;
      camPos1
        .copy(khiSurfacePos)
        .addScaledVector(khiForward, -2.05 + orbitP1 * 1.25)
        .addScaledVector(khiSide, 3.05 - orbitP1 * 0.30)
        .addScaledVector(khiUnit, 1.38 + orbitP1 * 0.32);
      look1.copy(mazarMid).lerp(planePos, 0.52).addScaledVector(khiUnit, -0.18);

      // Phase 2 (2.6s - 6.2s): Medium 3/4 side-rear high-altitude chase over glowing Pakistan night lights
      sideVec.crossVectors(tangent, localUp).normalize(); // camera side (+Z side of flight path)
      camPos2
        .copy(planePos)
        .addScaledVector(tangent, -2.15)
        .addScaledVector(sideVec, 1.95)
        .addScaledVector(localUp, 0.96);
      look2
        .copy(planePos)
        .addScaledVector(tangent, 0.55)
        .addScaledVector(localUp, -0.34);

      // Phase 3 (6.2s - 8.6s + 8.7s touchdown): Sweeping 3/4 arrival framing Ghanta Ghar + entire 8-bazaar radial plaza below HUD
      const arriveSweep = smoothstep(6.2, 8.6, clampedT);
      camPos3
        .copy(lypBeaconPos)
        .addScaledVector(lypForward, -2.35 + arriveSweep * 0.45)
        .addScaledVector(lypSide, 3.15 - arriveSweep * 0.12)
        .addScaledVector(lypUnit, 1.68 - arriveSweep * 0.14);
      const beaconFocus = lypBeaconPos.clone().addScaledVector(lypUnit, 0.18);
      look3
        .copy(ghantaMid)
        .lerp(planePos, 0.42)
        .lerp(beaconFocus, smoothstep(8.1, 8.65, clampedT) * 0.42)
        .addScaledVector(lypUnit, -0.08);

      // Phase 4 (8.80s - 9.5s): Gentle tilt upward following rising fine stardust spiral into deep #070913 starry sky
      camPos4
        .copy(camPos3)
        .addScaledVector(lypUnit, 0.35)
        .addScaledVector(lypSide, -0.25);
      look4
        .copy(lypBeaconPos)
        .addScaledVector(lypUnit, 5.2);

      // Blend continuously across all 4 cinema shots
      finalCamPos.copy(camPos1).lerp(camPos2, w12).lerp(camPos3, w23).lerp(camPos4, w34);
      finalLookAt.copy(look1).lerp(look2, w12).lerp(look3, w23).lerp(look4, w34);

      camera.position.copy(finalCamPos);
      camera.up.copy(finalCamPos).normalize();
      camera.lookAt(finalLookAt);

      // Keep skyDome centered on camera so stars are infinitely distant
      skyDome.position.copy(camera.position);

      composer.render();
    };

    const animate = (now) => {
      rafId = window.requestAnimationFrame(animate);

      if (lockedTime !== null) {
        renderAtTime(lockedTime);
        return;
      }

      if (clockStart === null) {
        // Hold smoothly at t = 0 while local textures decode (< 40ms) so opening frame is crisp
        if (!texturesReady) {
          renderAtTime(0);
          return;
        }
        clockStart = now;
      }

      const elapsedSec = (now - clockStart) / 1000;
      renderAtTime(elapsedSec);
    };

    rafId = window.requestAnimationFrame(animate);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', handleResize);
      earthNightTex.dispose();
      earthTopoTex.dispose();
      earthWaterTex.dispose();
      disposeSceneResources(scene, renderer, composer, [renderPass, bloomPass, outputPass]);
    };
  }, [lockedTime]);

  return (
    <div
      ref={containerRef}
      className="h-full w-full"
      aria-label="Real-time 3D flight from Karachi to Faisalabad"
    />
  );
}
