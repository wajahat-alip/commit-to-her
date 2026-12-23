import * as THREE from 'three';

/**
 * Sleek aerodynamic folded origami letter-plane:
 * - Length ~0.55 units (nose strictly at +Z = +0.30, tail at Z = -0.25)
 * - Wingspan ~0.42 units (X in [-0.21, +0.21])
 * - Warm cotton-ivory upper wings (#FAF2E6), naturally shaded valley keel underside (#DCD1C0),
 *   metallic champagne-gold leading-edge foil strips (#F2CFA0), and a solid crimson wax-seal dot (#9E2A3B) flush on spine.
 */
export function createOrigamiPlane() {
  const group = new THREE.Group();

  const v = {
    nose: [0.0, 0.004, 0.30],
    keelFront: [0.0, -0.056, 0.02],
    keelBack: [0.0, -0.036, -0.24],
    foldFL: [0.024, 0.018, 0.14],
    foldFR: [-0.024, 0.018, 0.14],
    foldBL: [0.044, 0.024, -0.235],
    foldBR: [-0.044, 0.024, -0.235],
    wingTipL: [0.21, 0.044, -0.25],
    wingTipR: [-0.21, 0.044, -0.25],
    wingMidL: [0.135, 0.034, -0.04],
    wingMidR: [-0.135, 0.034, -0.04],
    // Subtle gold trim inner offsets along leading edge
    trimInL: [0.188, 0.042, -0.246],
    trimInR: [-0.188, 0.042, -0.246],
    trimMidL: [0.118, 0.032, -0.042],
    trimMidR: [-0.118, 0.032, -0.042],
  };

  const pushTri = (arr, a, b, c) => arr.push(...a, ...b, ...c);
  const pushQuad = (arr, a, b, c, d) => {
    pushTri(arr, a, b, c);
    pushTri(arr, a, c, d);
  };

  // Upper bright cotton-ivory delta wings
  const upperPositions = [];
  pushTri(upperPositions, v.nose, v.foldFL, v.trimMidL);
  pushQuad(upperPositions, v.foldFL, v.foldBL, v.trimInL, v.trimMidL);
  pushTri(upperPositions, v.nose, v.trimMidR, v.foldFR);
  pushQuad(upperPositions, v.foldFR, v.trimMidR, v.trimInR, v.foldBR);

  const upperGeo = new THREE.BufferGeometry();
  upperGeo.setAttribute('position', new THREE.Float32BufferAttribute(upperPositions, 3));
  upperGeo.computeVertexNormals();

  const upperPaperMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#FAF2E6'),
    emissive: new THREE.Color('#2B211A'),
    emissiveIntensity: 0.14,
    roughness: 0.56,
    metalness: 0.04,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 1.0,
  });
  group.add(new THREE.Mesh(upperGeo, upperPaperMat));

  // Center valley fold & lower keel (slightly deeper ivory-taupe for crisp folded shadow contrast)
  const keelPositions = [];
  pushTri(keelPositions, v.nose, v.keelFront, v.foldFL);
  pushQuad(keelPositions, v.foldFL, v.keelFront, v.keelBack, v.foldBL);
  pushTri(keelPositions, v.nose, v.foldFR, v.keelFront);
  pushQuad(keelPositions, v.foldFR, v.foldBR, v.keelBack, v.keelFront);
  // Subtle dorsal bridge bridging inner fold spine where the wax seal sits
  pushQuad(keelPositions, v.foldFL, v.foldFR, v.foldBR, v.foldBL);

  const keelGeo = new THREE.BufferGeometry();
  keelGeo.setAttribute('position', new THREE.Float32BufferAttribute(keelPositions, 3));
  keelGeo.computeVertexNormals();

  const keelPaperMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#DED2C0'),
    emissive: new THREE.Color('#28201B'),
    emissiveIntensity: 0.25,
    roughness: 0.68,
    metalness: 0.03,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 1.0,
  });
  group.add(new THREE.Mesh(keelGeo, keelPaperMat));

  // Solid metallic champagne-gold leading-edge trim strips (zero LineSegments!)
  const trimPositions = [];
  pushTri(trimPositions, v.nose, v.trimMidL, v.wingMidL);
  pushQuad(trimPositions, v.trimMidL, v.trimInL, v.wingTipL, v.wingMidL);
  pushTri(trimPositions, v.nose, v.wingMidR, v.trimMidR);
  pushQuad(trimPositions, v.trimMidR, v.wingMidR, v.wingTipR, v.trimInR);

  const trimGeo = new THREE.BufferGeometry();
  trimGeo.setAttribute('position', new THREE.Float32BufferAttribute(trimPositions, 3));
  trimGeo.computeVertexNormals();

  const goldTrimMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#F2CFA0'),
    emissive: new THREE.Color('#C99C5E'),
    emissiveIntensity: 0.42,
    roughness: 0.22,
    metalness: 0.88,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 1.0,
  });
  group.add(new THREE.Mesh(trimGeo, goldTrimMat));

  // Tiny sculpted solid crimson wax-seal dot (#9E2A3B) flush on upper fuselage spine
  const sealGeo = new THREE.CylinderGeometry(0.022, 0.025, 0.008, 24);
  const sealMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#9E2A3B'),
    emissive: new THREE.Color('#5A1420'),
    emissiveIntensity: 0.35,
    roughness: 0.22,
    metalness: 0.08,
    transparent: true,
    opacity: 1.0,
  });
  const sealMesh = new THREE.Mesh(sealGeo, sealMat);
  sealMesh.position.set(0, 0.023, -0.02);
  group.add(sealMesh);

  return {
    group,
    materials: [upperPaperMat, keelPaperMat, goldTrimMat, sealMat],
  };
}

/**
 * Continuous custom GLSL glowing silk ribbon trail tapering smoothly from plane tail to zero width.
 * Warm champagne-gold (#F2CFA0) near the plane fading into dusty-rose (#E68A99) with soft alpha feathering.
 */
const RIBBON_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const RIBBON_FRAGMENT_SHADER = /* glsl */ `
  precision highp float;
  varying vec2 vUv;
  uniform float uOpacity;
  uniform float uTime;

  void main() {
    // vUv.x = 0 (trailing tail tip) -> 1 (attached right behind plane tail)
    // vUv.y = 0..1 across ribbon width
    float across = sin(vUv.y * 3.14159265);
    float silkProfile = pow(max(0.0, across), 1.45);
    float coreThread = pow(max(0.0, across), 6.0) * 0.65;

    // Smooth longitudinal fade at both trailing tail and attachment point
    float alongFade = smoothstep(0.0, 0.35, vUv.x) * (1.0 - smoothstep(0.95, 1.0, vUv.x) * 0.25);

    // Subtle organic silk shimmer wave moving down the ribbon
    float shimmer = 0.88 + 0.12 * sin(vUv.x * 16.0 - uTime * 5.0);

    vec3 dustyRose = vec3(0.88, 0.42, 0.52);       // enriched #E68A99
    vec3 champagne = vec3(0.95, 0.77, 0.52);       // enriched #F2CFA0
    vec3 warmIvory = vec3(0.98, 0.92, 0.82);

    vec3 col = mix(dustyRose, champagne, smoothstep(0.18, 0.85, vUv.x));
    col = mix(col, warmIvory, coreThread * smoothstep(0.55, 1.0, vUv.x) * 0.55);

    float alpha = (silkProfile * 0.56 + coreThread * 0.32) * alongFade * shimmer * uOpacity;
    if (alpha < 0.004) discard;
    gl_FragColor = vec4(col * 0.82, alpha);
  }
`;

export function createSilkRibbonTrail(segments = 96) {
  const vertCount = segments * 2;
  const positions = new Float32Array(vertCount * 3);
  const uvs = new Float32Array(vertCount * 2);
  const indices = [];

  for (let i = 0; i < segments; i += 1) {
    const u = i / (segments - 1);
    uvs[i * 4] = u;
    uvs[i * 4 + 1] = 0;
    uvs[i * 4 + 2] = u;
    uvs[i * 4 + 3] = 1;

    if (i < segments - 1) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      indices.push(a, b, c);
      indices.push(b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);

  const mat = new THREE.ShaderMaterial({
    vertexShader: RIBBON_VERTEX_SHADER,
    fragmentShader: RIBBON_FRAGMENT_SHADER,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uOpacity: { value: 1.0 },
      uTime: { value: 0.0 },
    },
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;

  const pt = new THREE.Vector3();
  const tangent = new THREE.Vector3();
  const localUp = new THREE.Vector3();
  const side = new THREE.Vector3();

  function update(curve, uHead, trailSpan, opacity, timeSec) {
    const posAttr = geo.attributes.position;
    const arr = posAttr.array;

    for (let i = 0; i < segments; i += 1) {
      const s = i / (segments - 1); // 0 = far wake tip, 1 = plane tail
      const sampleU = Math.max(0.0, uHead - (1.0 - s) * trailSpan);
      curve.getPointAt(sampleU, pt);
      curve.getTangentAt(sampleU, tangent).normalize();
      localUp.copy(pt).normalize();
      side.crossVectors(localUp, tangent).normalize();

      // Offset ribbon head cleanly behind plane nose to plane tail
      if (s > 0.85) {
        const tailPull = (s - 0.85) / 0.15;
        pt.addScaledVector(tangent, -0.22 * tailPull);
      }

      // Smooth silk width taper: 0 at wake tip -> 0.135 mid-wake -> 0.038 at plane tail
      const widthEnvelope = Math.sin(Math.pow(s, 0.72) * Math.PI * 0.92);
      const halfWidth = 0.002 + widthEnvelope * 0.095;

      const idx = i * 6;
      arr[idx] = pt.x - side.x * halfWidth;
      arr[idx + 1] = pt.y - side.y * halfWidth;
      arr[idx + 2] = pt.z - side.z * halfWidth;

      arr[idx + 3] = pt.x + side.x * halfWidth;
      arr[idx + 4] = pt.y + side.y * halfWidth;
      arr[idx + 5] = pt.z + side.z * halfWidth;
    }

    posAttr.needsUpdate = true;
    mat.uniforms.uOpacity.value = opacity;
    mat.uniforms.uTime.value = timeSec;
  }

  return { mesh, update };
}

/**
 * Fine micro-stardust flecks (~150 tiny pinpoints trailing the silk ribbon)
 * + Phase 4 graceful rising golden-rose stardust spiral (~340 ultra-fine pinpoints, NEVER giant white circles).
 */
const MICRO_DUST_VERTEX = /* glsl */ `
  attribute float aSeed;
  attribute float aSize;
  attribute float aTone;
  uniform float uPixelRatio;
  uniform float uTime;
  varying float vTone;
  varying float vTwinkle;

  void main() {
    vTone = aTone;
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    vTwinkle = 0.55 + 0.45 * sin(uTime * (3.5 + aSeed * 4.0) + aSeed * 52.0);
    float ptSize = aSize * uPixelRatio * (11.5 / max(-mvPos.z, 1.0));
    gl_PointSize = clamp(ptSize, 1.1, 4.2 * uPixelRatio);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const MICRO_DUST_FRAGMENT = /* glsl */ `
  precision highp float;
  varying float vTone;
  varying float vTwinkle;
  uniform float uOpacity;

  void main() {
    float d = length((gl_PointCoord - 0.5) * 2.0);
    if (d > 1.0) discard;
    float star = exp(-d * d * 6.5) * (1.0 - smoothstep(0.65, 1.0, d));
    vec3 gold = vec3(0.97, 0.85, 0.66);   // #F7D9A8
    vec3 rose = vec3(0.90, 0.54, 0.60);   // #E68A99
    vec3 col = mix(gold, rose, vTone);
    gl_FragColor = vec4(col * 1.15, star * vTwinkle * uOpacity);
  }
`;

export function createMicroStardustFlecks(count = 150, dpr = 1) {
  const positions = new Float32Array(count * 3);
  const seeds = new Float32Array(count);
  const sizes = new Float32Array(count);
  const tones = new Float32Array(count);
  const offsets = new Float32Array(count * 3);

  for (let i = 0; i < count; i += 1) {
    seeds[i] = Math.random();
    sizes[i] = 1.0 + Math.random() * 1.6;
    tones[i] = Math.random() > 0.55 ? 1.0 : 0.0;
    offsets[i * 3] = (Math.random() - 0.5) * 0.28;
    offsets[i * 3 + 1] = (Math.random() - 0.5) * 0.16;
    offsets[i * 3 + 2] = (Math.random() - 0.5) * 0.28;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));
  geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
  geo.setAttribute('aTone', new THREE.BufferAttribute(tones, 1));

  const mat = new THREE.ShaderMaterial({
    vertexShader: MICRO_DUST_VERTEX,
    fragmentShader: MICRO_DUST_FRAGMENT,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uPixelRatio: { value: dpr },
      uTime: { value: 0 },
      uOpacity: { value: 0.85 },
    },
  });

  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;

  const pt = new THREE.Vector3();

  function update(curve, uHead, trailSpan, opacity, timeSec) {
    const arr = geo.attributes.position.array;
    for (let i = 0; i < count; i += 1) {
      const frac = i / count;
      const sampleU = Math.max(0.0, uHead - frac * trailSpan);
      curve.getPointAt(sampleU, pt);
      const drift = 0.25 + frac * 1.15;
      const s = seeds[i] * 6.283;
      arr[i * 3] = pt.x + offsets[i * 3] * drift + Math.sin(timeSec * 1.6 + s) * 0.04 * drift;
      arr[i * 3 + 1] = pt.y + offsets[i * 3 + 1] * drift + Math.cos(timeSec * 1.3 + s) * 0.04 * drift;
      arr[i * 3 + 2] = pt.z + offsets[i * 3 + 2] * drift;
    }
    geo.attributes.position.needsUpdate = true;
    mat.uniforms.uTime.value = timeSec;
    mat.uniforms.uOpacity.value = opacity;
  }

  return { points, mat, update };
}

export function createTouchdownStardustSpiral(anchorWorldPos, anchorNormal, count = 340, dpr = 1) {
  const positions = new Float32Array(count * 3);
  const seeds = new Float32Array(count);
  const sizes = new Float32Array(count);
  const tones = new Float32Array(count);
  const angles = new Float32Array(count);
  const speeds = new Float32Array(count);
  const radii = new Float32Array(count);

  for (let i = 0; i < count; i += 1) {
    seeds[i] = Math.random();
    sizes[i] = 1.1 + Math.random() * 1.9;
    tones[i] = Math.random() > 0.48 ? 1.0 : 0.0;
    angles[i] = (i % 2) * Math.PI + Math.random() * Math.PI * 2;
    speeds[i] = 0.65 + Math.random() * 0.95;
    radii[i] = 0.06 + Math.random() * 0.38;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));
  geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
  geo.setAttribute('aTone', new THREE.BufferAttribute(tones, 1));

  const mat = new THREE.ShaderMaterial({
    vertexShader: MICRO_DUST_VERTEX,
    fragmentShader: MICRO_DUST_FRAGMENT,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uPixelRatio: { value: dpr },
      uTime: { value: 0 },
      uOpacity: { value: 0 },
    },
  });

  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;

  // Local tangent basis around anchorNormal for clean radial spiral ascent
  const refVec = Math.abs(anchorNormal.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
  const t1 = new THREE.Vector3().crossVectors(refVec, anchorNormal).normalize();
  const t2 = new THREE.Vector3().crossVectors(anchorNormal, t1).normalize();

  function update(ascentProgress, timeSec) {
    const p = THREE.MathUtils.clamp(ascentProgress, 0, 1);
    const arr = geo.attributes.position.array;

    for (let i = 0; i < count; i += 1) {
      const localP = THREE.MathUtils.clamp(p * speeds[i] * 1.15 - seeds[i] * 0.14, 0, 1);
      const lift = Math.pow(localP, 1.15) * 2.85;
      const swirl = angles[i] + localP * 5.2;
      const r = radii[i] * (0.25 + localP * 1.65);

      const cx = Math.cos(swirl) * r;
      const cz = Math.sin(swirl) * r;

      arr[i * 3] = anchorWorldPos.x + anchorNormal.x * (0.06 + lift) + t1.x * cx + t2.x * cz;
      arr[i * 3 + 1] = anchorWorldPos.y + anchorNormal.y * (0.06 + lift) + t1.y * cx + t2.y * cz;
      arr[i * 3 + 2] = anchorWorldPos.z + anchorNormal.z * (0.06 + lift) + t1.z * cx + t2.z * cz;
    }

    geo.attributes.position.needsUpdate = true;
    mat.uniforms.uTime.value = timeSec;
    mat.uniforms.uOpacity.value = smoothstep(0.0, 0.12, p) * 0.92;
  }

  return { points, mat, update };
}

function smoothstep(edge0, edge1, x) {
  const t = THREE.MathUtils.clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}
