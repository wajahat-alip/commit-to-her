import * as THREE from 'three';
import { EARTH_RADIUS } from './geoMath';

const UP_AXIS = new THREE.Vector3(0, 1, 0);

/**
 * Creates a spherical-cap disc mesh conformed tightly to Earth's curvature (R = 60 + offset)
 * in landmark-local space (where origin is at (0, 0, 0) on surface and +Y is outward normal).
 */
function createCurvedGroundDisc(maxRadius, altitudeOffset = 0.025, radialSegs = 48, ringSegs = 12) {
  const geo = new THREE.BufferGeometry();
  const positions = [];
  const uvs = [];
  const indices = [];

  const R = EARTH_RADIUS + altitudeOffset;

  for (let rIdx = 0; rIdx <= ringSegs; rIdx += 1) {
    const fracR = rIdx / ringSegs;
    const dist = fracR * maxRadius;
    const angle = dist / R;
    const horiz = R * Math.sin(angle);
    const yDrop = R * Math.cos(angle) - EARTH_RADIUS;

    for (let sIdx = 0; sIdx <= radialSegs; sIdx += 1) {
      const fracS = sIdx / radialSegs;
      const theta = fracS * Math.PI * 2;
      const x = Math.cos(theta) * horiz;
      const z = Math.sin(theta) * horiz;
      positions.push(x, yDrop, z);
      uvs.push(0.5 + (Math.cos(theta) * fracR) * 0.5, 0.5 + (Math.sin(theta) * fracR) * 0.5);
    }
  }

  const stride = radialSegs + 1;
  for (let rIdx = 0; rIdx < ringSegs; rIdx += 1) {
    for (let sIdx = 0; sIdx < radialSegs; sIdx += 1) {
      const a = rIdx * stride + sIdx;
      const b = a + 1;
      const c = (rIdx + 1) * stride + sIdx;
      const d = c + 1;
      indices.push(a, b, c);
      indices.push(b, d, c);
    }
  }

  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

const CITY_HALO_VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const CITY_HALO_FRAGMENT = /* glsl */ `
  precision highp float;
  varying vec2 vUv;
  uniform vec3 uColor;
  uniform float uIntensity;

  void main() {
    float r = length((vUv - 0.5) * 2.0);
    if (r > 1.0) discard;
    float glow = exp(-r * r * 3.8) * (1.0 - smoothstep(0.65, 1.0, r));
    gl_FragColor = vec4(uColor * uIntensity, glow * 0.58);
  }
`;

const RADIAL_PLAZA_FRAGMENT = /* glsl */ `
  precision highp float;
  varying vec2 vUv;
  uniform float uTime;

  void main() {
    vec2 p = (vUv - 0.5) * 2.0;
    float r = length(p);
    if (r > 1.0) discard;

    float angle = atan(p.y, p.x);

    // 8 crisp radial bazaar avenues (Faisalabad's signature Union Jack / 8-Bazaar layout)
    float spokeWave = abs(sin(angle * 4.0));
    float spokeWidth = mix(0.055, 0.028, r);
    float spokes = (1.0 - smoothstep(spokeWidth * 0.4, spokeWidth, spokeWave))
      * smoothstep(0.14, 0.22, r)
      * (1.0 - smoothstep(0.76, 0.98, r));

    // Inner octagonal courtyard ring & outer Gol Bazaar circular ring
    float innerRing = exp(-pow((r - 0.24) / 0.022, 2.0));
    float midRing = exp(-pow((r - 0.54) / 0.016, 2.0)) * 0.72;
    float outerRing = exp(-pow((r - 0.80) / 0.022, 2.0)) * 0.85;

    // Warm city hearth glow under Ghanta Ghar
    float hearth = exp(-r * r * 4.5) * 0.58;

    float pulse = 0.92 + 0.08 * sin(uTime * 1.8);
    float lines = clamp(spokes * 1.1 + innerRing + midRing + outerRing, 0.0, 1.45);

    vec3 warmGold = vec3(1.0, 0.80, 0.48);    // #FFCC7A
    vec3 champagne = vec3(0.95, 0.81, 0.63);  // #F2CFA0
    vec3 col = mix(warmGold, champagne, clamp(lines * 0.6, 0.0, 1.0));

    float alpha = clamp((lines * 0.78 + hearth * 0.55) * pulse * (1.0 - smoothstep(0.88, 1.0, r)), 0.0, 0.92);
    gl_FragColor = vec4(col * (1.1 + lines * 0.35), alpha);
  }
`;

const BEACON_RIPPLE_FRAGMENT = /* glsl */ `
  precision highp float;
  varying vec2 vUv;
  uniform float uTime;
  uniform float uRippleProgress;

  void main() {
    vec2 p = (vUv - 0.5) * 2.0;
    float r = length(p);
    if (r > 1.0) discard;

    // Soft pulsing golden landing beacon pad right beside Ghanta Ghar
    float padRadius = 0.14;
    float pulseWave = fract(uTime * 0.55);
    float beaconRing = exp(-pow((r - padRadius) / 0.018, 2.0));
    float beaconPulse = exp(-pow((r - (padRadius + pulseWave * 0.16)) / 0.015, 2.0)) * (1.0 - pulseWave);
    float beaconCore = exp(-r * r * 95.0);

    // Concentric golden touchdown shockwave rings expanding crisply across the plaza (uRippleProgress: 0 -> 1)
    float rp = clamp(uRippleProgress, 0.0, 1.0);
    float easedRp = pow(rp, 0.68);
    float waveVis = smoothstep(0.0, 0.04, rp) * (1.0 - smoothstep(0.75, 1.0, rp));
    float ring1Pos = 0.14 + easedRp * 0.80;
    float ring2Pos = 0.08 + max(0.0, easedRp - 0.10) * 0.68;
    float shock1 = exp(-pow((r - ring1Pos) / 0.036, 2.0)) * waveVis * 1.85;
    float shock2 = exp(-pow((r - ring2Pos) / 0.024, 2.0)) * waveVis * 1.15;
    float flash = exp(-r * r * 22.0) * smoothstep(0.0, 0.10, rp) * (1.0 - smoothstep(0.10, 0.55, rp)) * 1.4;

    vec3 champagne = vec3(0.97, 0.84, 0.62);
    vec3 roseGold = vec3(0.94, 0.62, 0.68);
    vec3 col = mix(champagne, roseGold, smoothstep(0.35, 0.95, r) * 0.35);

    float intensity = beaconCore * 0.95 + beaconRing * 0.85 + beaconPulse * 0.55 + shock1 + shock2 + flash;
    float alpha = clamp(intensity * (1.0 - smoothstep(0.90, 1.0, r)), 0.0, 0.96);
    if (alpha < 0.005) discard;
    gl_FragColor = vec4(col * (1.15 + shock1 * 0.4), alpha);
  }
`;

/**
 * Builds a recessed Moorish pointed-arch portal frame mesh (100% solid ExtrudeGeometry, zero wireframe).
 */
function createPointedArchPortal(width, height, depth, frameMat, recessMat, glowMat) {
  const portalGroup = new THREE.Group();

  // Outer rectangular arch surround with pointed Moorish arch opening cut out
  const outer = new THREE.Shape();
  const hw = width * 0.5;
  outer.moveTo(-hw, 0);
  outer.lineTo(hw, 0);
  outer.lineTo(hw, height);
  outer.lineTo(-hw, height);
  outer.closePath();

  const aw = width * 0.32;
  const springY = height * 0.52;
  const apexY = height * 0.84;
  const hole = new THREE.Path();
  hole.moveTo(-aw, 0);
  hole.lineTo(aw, 0);
  hole.lineTo(aw, springY);
  hole.quadraticCurveTo(aw * 0.88, apexY * 0.88, 0, apexY);
  hole.quadraticCurveTo(-aw * 0.88, apexY * 0.88, -aw, springY);
  hole.closePath();
  outer.holes.push(hole);

  const frameGeo = new THREE.ExtrudeGeometry(outer, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.006,
    bevelSize: 0.005,
    bevelSegments: 2,
  });
  frameGeo.translate(0, 0, -depth * 0.5);
  const frameMesh = new THREE.Mesh(frameGeo, frameMat);
  portalGroup.add(frameMesh);

  // Recessed dark-bronze Moorish arch grille plate behind the opening
  const recessMesh = new THREE.Mesh(new THREE.BoxGeometry(aw * 2.02, apexY * 1.02, 0.012), recessMat);
  recessMesh.position.set(0, apexY * 0.5, -depth * 0.38);
  portalGroup.add(recessMesh);

  // Subtle warm amber inner sanctuary lantern slit inside the dark-bronze Moorish arch recess
  const glowMesh = new THREE.Mesh(new THREE.BoxGeometry(aw * 0.52, springY * 0.58, 0.008), glowMat);
  glowMesh.position.set(0, springY * 0.30, -depth * 0.22);
  portalGroup.add(glowMesh);

  return portalGroup;
}

/**
 * KARACHI — MAZAR-E-QUAID (Solid warm alabaster-marble architectural miniature, height ~1.15 units).
 * Strictly zero wireframes, zero LineSegments. Oriented along Karachi's exact outward surface normal.
 */
export function createMazarEQuaid(surfacePos, surfaceNormal) {
  const group = new THREE.Group();
  group.position.copy(surfacePos);
  group.quaternion.setFromUnitVectors(UP_AXIS, surfaceNormal);

  const marbleMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#EFE7DA'),
    roughness: 0.36,
    metalness: 0.04,
    emissive: new THREE.Color('#2A1F14'),
    emissiveIntensity: 0.06,
  });

  const domeMarbleMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#F5EFE4'),
    roughness: 0.28,
    metalness: 0.05,
    emissive: new THREE.Color('#2E2318'),
    emissiveIntensity: 0.07,
  });

  const darkBronzeMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#19100A'),
    roughness: 0.48,
    metalness: 0.55,
  });

  const archGlowMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#E8A652'),
    emissive: new THREE.Color('#D98E38'),
    emissiveIntensity: 0.85,
    roughness: 0.35,
  });

  const brassGoldMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#E6BE86'),
    emissive: new THREE.Color('#755324'),
    emissiveIntensity: 0.18,
    roughness: 0.24,
    metalness: 0.86,
  });

  // Ground foundation skirt seated cleanly into Earth curvature
  const skirt = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.12, 1.36), marbleMat);
  skirt.position.y = -0.04;
  group.add(skirt);

  // 3 stepped warm alabaster-marble plinth terraces (y: 0.02 .. 0.24)
  const terraces = [
    { w: 1.32, h: 0.075, y: 0.055 },
    { w: 1.08, h: 0.075, y: 0.13 },
    { w: 0.88, h: 0.07, y: 0.20 },
  ];
  for (const t of terraces) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(t.w, t.h, t.w), marbleMat);
    mesh.position.y = t.y;
    group.add(mesh);
  }

  // 4 grand axial marble staircases ascending the stepped podium
  for (let i = 0; i < 4; i += 1) {
    const ang = i * (Math.PI * 0.5);
    const stairGroup = new THREE.Group();
    stairGroup.rotation.y = ang;
    for (let s = 0; s < 4; s += 1) {
      const step = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.05, 0.12), marbleMat);
      step.position.set(0, 0.03 + s * 0.048, 0.66 - s * 0.075);
      stairGroup.add(step);
    }
    group.add(stairGroup);
  }

  // Tapered square modernist mausoleum body (y: 0.235 .. 0.725)
  const bodyGeo = new THREE.CylinderGeometry(0.39, 0.445, 0.49, 4);
  bodyGeo.rotateY(Math.PI * 0.25);
  const body = new THREE.Mesh(bodyGeo, marbleMat);
  body.position.y = 0.48;
  group.add(body);

  // Delicate brass/champagne-gold parapet cornice molding
  const cornice = new THREE.Mesh(new THREE.BoxGeometry(0.585, 0.032, 0.585), brassGoldMat);
  cornice.position.y = 0.735;
  group.add(cornice);

  // 4 recessed dark-bronze pointed Moorish arches on all 4 facades
  for (let i = 0; i < 4; i += 1) {
    const ang = i * (Math.PI * 0.5);
    const portal = createPointedArchPortal(0.38, 0.40, 0.05, marbleMat, darkBronzeMat, archGlowMat);
    portal.position.set(Math.sin(ang) * 0.295, 0.235, Math.cos(ang) * 0.295);
    portal.rotation.y = ang;
    group.add(portal);
  }

  // Sculpted dome collar drum + smooth curved white marble dome (LatheGeometry)
  const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.245, 0.258, 0.065, 32), marbleMat);
  drum.position.y = 0.78;
  group.add(drum);

  const domePoints = [];
  const domeSteps = 20;
  for (let i = 0; i <= domeSteps; i += 1) {
    const f = i / domeSteps;
    const angle = f * Math.PI * 0.5;
    const r = Math.cos(angle) * 0.258;
    const y = Math.pow(Math.sin(angle), 0.92) * 0.245;
    domePoints.push(new THREE.Vector2(Math.max(0.002, r), y));
  }
  const domeGeo = new THREE.LatheGeometry(domePoints, 36);
  const dome = new THREE.Mesh(domeGeo, domeMarbleMat);
  dome.position.y = 0.805;
  group.add(dome);

  // Brass/gold finial spire + miniature finial orb reaching y ~ 1.15
  const finialBase = new THREE.Mesh(new THREE.SphereGeometry(0.022, 14, 10), brassGoldMat);
  finialBase.position.y = 1.06;
  group.add(finialBase);

  const finialSpire = new THREE.Mesh(new THREE.ConeGeometry(0.014, 0.095, 14), brassGoldMat);
  finialSpire.position.y = 1.11;
  group.add(finialSpire);

  // Warm amber architectural PointLight illuminating arches & stepped marble terraces
  const amberLight = new THREE.PointLight('#FFB45C', 1.15, 4.2, 1.6);
  amberLight.position.set(0.15, 0.58, 0.72);
  group.add(amberLight);

  const domeRimLight = new THREE.PointLight('#F5D7A8', 0.58, 3.6, 1.6);
  domeRimLight.position.set(-0.55, 1.08, 0.42);
  group.add(domeRimLight);

  // Soft warm golden city ground halo flush with Earth curvature
  const haloGeo = createCurvedGroundDisc(2.1, 0.024);
  const haloMat = new THREE.ShaderMaterial({
    vertexShader: CITY_HALO_VERTEX,
    fragmentShader: CITY_HALO_FRAGMENT,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uColor: { value: new THREE.Color('#FFCC7A') },
      uIntensity: { value: 0.95 },
    },
  });
  group.add(new THREE.Mesh(haloGeo, haloMat));

  return { group };
}

/**
 * FAISALABAD — GHANTA GHAR (Solid warm sandstone & brushed champagne-gold Victorian Clock Tower,
 * height ~1.25 units) + 8-Bazaar Union Jack radial ground plaza + pulsing landing beacon & touchdown ripple.
 */
export function createGhantaGharAndPlaza(surfacePos, surfaceNormal, beaconWorldPos) {
  const group = new THREE.Group();
  group.position.copy(surfacePos);
  group.quaternion.setFromUnitVectors(UP_AXIS, surfaceNormal);

  const sandstoneMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#DEC092'),
    roughness: 0.42,
    metalness: 0.14,
    emissive: new THREE.Color('#302010'),
    emissiveIntensity: 0.10,
  });

  const warmTrimMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#C99D66'),
    roughness: 0.34,
    metalness: 0.36,
    emissive: new THREE.Color('#362410'),
    emissiveIntensity: 0.08,
  });

  const darkRecessMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#24160C'),
    roughness: 0.55,
    metalness: 0.2,
  });

  const brushedGoldMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#E8C48E'),
    emissive: new THREE.Color('#7C5926'),
    emissiveIntensity: 0.18,
    roughness: 0.24,
    metalness: 0.86,
  });

  const clockDialMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#FAF2E6'),
    emissive: new THREE.Color('#FFE0A3'),
    emissiveIntensity: 1.35,
    roughness: 0.25,
  });

  const clockHandMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#1B130E'),
    roughness: 0.4,
    metalness: 0.5,
  });

  // 1. Glowing 8-Spoke Union Jack / 8-Bazaar Radial Ground Plaza conformed to planet curvature
  const plazaGeo = createCurvedGroundDisc(2.25, 0.025, 64, 14);
  const plazaMat = new THREE.ShaderMaterial({
    vertexShader: CITY_HALO_VERTEX,
    fragmentShader: RADIAL_PLAZA_FRAGMENT,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
    },
  });
  group.add(new THREE.Mesh(plazaGeo, plazaMat));

  // 2. Solid Ghanta Ghar Clock Tower (total height ~1.25 units)
  // Foundation skirt seated cleanly into curvature
  const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.48, 0.1, 8), warmTrimMat);
  skirt.position.y = -0.03;
  group.add(skirt);

  // Octagonal stepped sandstone base plinth (y: 0.02 .. 0.16)
  const plinth1 = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.46, 0.08, 8), sandstoneMat);
  plinth1.position.y = 0.06;
  group.add(plinth1);

  const plinth2 = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.39, 0.07, 8), warmTrimMat);
  plinth2.position.y = 0.13;
  group.add(plinth2);

  // Arched octagonal colonnade base (y: 0.16 .. 0.40)
  const colonnadeCore = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.26, 0.24, 8), darkRecessMat);
  colonnadeCore.position.y = 0.28;
  group.add(colonnadeCore);

  for (let i = 0; i < 8; i += 1) {
    const ang = i * (Math.PI * 0.25);
    const pier = new THREE.Mesh(new THREE.BoxGeometry(0.062, 0.24, 0.062), sandstoneMat);
    pier.position.set(Math.cos(ang) * 0.265, 0.28, Math.sin(ang) * 0.265);
    pier.rotation.y = -ang;
    group.add(pier);
  }

  // First gallery cornice ledge
  const cornice1 = new THREE.Mesh(new THREE.CylinderGeometry(0.33, 0.30, 0.045, 8), brushedGoldMat);
  cornice1.position.y = 0.415;
  group.add(cornice1);

  // Tiered sandstone tower shaft (y: 0.435 .. 0.78)
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.245, 0.34, 8), sandstoneMat);
  shaft.position.y = 0.605;
  group.add(shaft);

  // Vertical corner pilasters along shaft
  for (let i = 0; i < 4; i += 1) {
    const ang = i * (Math.PI * 0.5) + Math.PI * 0.25;
    const pilaster = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.34, 0.045), warmTrimMat);
    pilaster.position.set(Math.cos(ang) * 0.20, 0.605, Math.sin(ang) * 0.20);
    group.add(pilaster);
  }

  // Balustraded clock balcony cornice (y: 0.785)
  const balcony = new THREE.Mesh(new THREE.BoxGeometry(0.39, 0.042, 0.39), warmTrimMat);
  balcony.position.y = 0.79;
  group.add(balcony);

  // Clock Chamber (y: 0.81 .. 1.01) with 4 crisp glowing circular ivory clock dials
  const clockChamber = new THREE.Mesh(new THREE.BoxGeometry(0.285, 0.20, 0.285), sandstoneMat);
  clockChamber.position.y = 0.91;
  group.add(clockChamber);

  for (let i = 0; i < 4; i += 1) {
    const ang = i * (Math.PI * 0.5);
    const dialGroup = new THREE.Group();
    dialGroup.position.set(Math.sin(ang) * 0.146, 0.91, Math.cos(ang) * 0.146);
    dialGroup.rotation.y = ang;

    // Glowing ivory circular clock dial
    const dial = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.072, 0.012, 24), clockDialMat);
    dial.rotation.x = Math.PI * 0.5;
    dialGroup.add(dial);

    // Solid brushed-gold bezel ring
    const bezel = new THREE.Mesh(new THREE.TorusGeometry(0.073, 0.011, 10, 24), brushedGoldMat);
    bezel.position.z = 0.005;
    dialGroup.add(bezel);

    // Crisp clock hands (11:55 twilight moment)
    const hourHand = new THREE.Mesh(new THREE.BoxGeometry(0.009, 0.042, 0.006), clockHandMat);
    hourHand.position.set(-0.006, 0.016, 0.011);
    hourHand.rotation.z = 0.32;
    dialGroup.add(hourHand);

    const minHand = new THREE.Mesh(new THREE.BoxGeometry(0.007, 0.056, 0.006), clockHandMat);
    minHand.position.set(0.004, 0.022, 0.012);
    minHand.rotation.z = -0.18;
    dialGroup.add(minHand);

    group.add(dialGroup);
  }

  // Upper cornice cap above clock faces
  const upperCornice = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.032, 0.32), brushedGoldMat);
  upperCornice.position.y = 1.02;
  group.add(upperCornice);

  // Domed pavilion cupola & finial spire reaching y ~ 1.25
  for (let i = 0; i < 4; i += 1) {
    const ang = i * (Math.PI * 0.5) + Math.PI * 0.25;
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.075, 10), warmTrimMat);
    col.position.set(Math.cos(ang) * 0.11, 1.068, Math.sin(ang) * 0.11);
    group.add(col);
  }

  const cupolaPoints = [];
  for (let i = 0; i <= 14; i += 1) {
    const f = i / 14;
    const a = f * Math.PI * 0.5;
    const r = Math.cos(a) * 0.135;
    const y = Math.pow(Math.sin(a), 0.85) * 0.115;
    cupolaPoints.push(new THREE.Vector2(Math.max(0.002, r), y));
  }
  const cupola = new THREE.Mesh(new THREE.LatheGeometry(cupolaPoints, 24), brushedGoldMat);
  cupola.position.y = 1.095;
  group.add(cupola);

  const spire = new THREE.Mesh(new THREE.ConeGeometry(0.013, 0.07, 12), brushedGoldMat);
  spire.position.y = 1.235;
  group.add(spire);

  // Warm golden lights illuminating Ghanta Ghar tower & surrounding radial plaza
  const towerLight = new THREE.PointLight('#FFC97A', 1.45, 4.8, 1.6);
  towerLight.position.set(0.28, 0.86, 0.78);
  group.add(towerLight);

  const plazaLight = new THREE.PointLight('#FFB45C', 0.95, 4.0, 1.6);
  plazaLight.position.set(-0.38, 0.42, 0.58);
  group.add(plazaLight);

  // 3. Pulsing Golden Landing Beacon + Concentric Touchdown Shockwave Ring (oriented at beaconWorldPos)
  const beaconGroup = new THREE.Group();
  const beaconNormal = beaconWorldPos.clone().normalize();
  beaconGroup.position.copy(beaconWorldPos);
  beaconGroup.quaternion.setFromUnitVectors(UP_AXIS, beaconNormal);

  const beaconGeo = createCurvedGroundDisc(1.85, 0.032, 56, 12);
  const beaconMat = new THREE.ShaderMaterial({
    vertexShader: CITY_HALO_VERTEX,
    fragmentShader: BEACON_RIPPLE_FRAGMENT,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uRippleProgress: { value: 0 },
    },
  });
  beaconGroup.add(new THREE.Mesh(beaconGeo, beaconMat));

  return { group, beaconGroup, plazaMat, beaconMat };
}
