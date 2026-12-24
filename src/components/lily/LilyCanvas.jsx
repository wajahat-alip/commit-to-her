import React, { useEffect, useRef } from 'react';

const TAU = Math.PI * 2;

const MOOD_TARGETS = {
  waiting: { royalMix: 0.0, friendsMix: 0.0, wilt: 0.0 },
  yes: { royalMix: 1.0, friendsMix: 0.0, wilt: 0.0 },
  booking: { royalMix: 1.0, friendsMix: 0.0, wilt: 0.0 },
  friends: { royalMix: 0.0, friendsMix: 1.0, wilt: 1.0 },
};

// Module-level geometry cache so navigating between Question <-> Booking or remounting takes 0ms
let cachedGeometry = null;

/**
 * Generates the authentic Kenzamn/lily glowing point-lines botanical bouquet
 * with semantic botanical sub-part zones, exact base colors (preserving the locked 'friends' look),
 * edge-faded local gossamer threads, and 180 subtle distant stardust motes.
 *
 * Zone map (aSFZ.z):
 *   0.00 = Main lily petals PTS
 *   0.20 = Main lily petals HAIR cilia
 *   0.40 = Stamens / anthers / pistil PTS
 *   0.60 = Drooping blossom (wilt) PTS
 *   0.65 = Drooping blossom (wilt) HAIR cilia
 *   0.80 = Top bud PTS
 *   0.85 = Top bud HAIR cilia
 *   1.00 = Stems & leaves PTS
 *   1.10 = Leaf HAIR cilia
 *   2.00 = Gossamer connecting lines (CONN)
 */
function getOrBuildLilyGeometry(isCompactDevice) {
  const tierKey = isCompactDevice ? 'compact-v4' : 'full-v4';
  if (cachedGeometry && cachedGeometry.tierKey === tierKey) {
    return cachedGeometry;
  }

  let _s = 20261110;
  const rand = () => {
    _s = (_s * 1664525 + 1013904223) >>> 0;
    return _s / 4294967296;
  };
  const rnd = (a, b) => a + rand() * (b - a);
  const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
  const smooth = (a, b, x) => {
    const t = clamp((x - a) / (b - a));
    return t * t * (3 - 2 * t);
  };
  const mix3 = (a, b, t) => [
    a[0] + (b[0] - a[0]) * t,
    a[1] + (b[1] - a[1]) * t,
    a[2] + (b[2] - a[2]) * t,
  ];
  const norm = (v) => {
    const l = Math.hypot(v[0], v[1], v[2]) || 1;
    return [v[0] / l, v[1] / l, v[2] / l];
  };
  const cross = (a, b) => [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];

  const LIGHT = norm([-0.35, 0.55, 0.78]);
  const PTS = [];
  const HAIR = [];
  const CONN = [];
  const surfSamples = [];

  // 12 floats per vertex: pos(3), col(3), vec(3), seed(1), tipFlag(1), zone(1)
  const put = (arr, p, c, v, seed, flag, zone) => {
    arr.push(p[0], p[1], p[2], c[0], c[1], c[2], v[0], v[1], v[2], seed, flag, zone);
  };

  const frame = (center, axis) => {
    const Z = norm(axis);
    let X = cross([0, 1, 0], Z);
    if (Math.hypot(X[0], X[1], X[2]) < 1e-3) X = [1, 0, 0];
    X = norm(X);
    const Y = cross(Z, X);
    return {
      pt: (p) => [
        center[0] + X[0] * p[0] + Y[0] * p[1] + Z[0] * p[2],
        center[1] + X[1] * p[0] + Y[1] * p[1] + Z[1] * p[2],
        center[2] + X[2] * p[0] + Y[2] * p[1] + Z[2] * p[2],
      ],
      dir: (p) => [
        X[0] * p[0] + Y[0] * p[1] + Z[0] * p[2],
        X[1] * p[0] + Y[1] * p[1] + Z[1] * p[2],
        X[2] * p[0] + Y[2] * p[1] + Z[2] * p[2],
      ],
    };
  };

  const petalSurface = (o) => {
    const N = 140;
    const R = new Float32Array(N + 1);
    const Zt = new Float32Array(N + 1);
    const PH = new Float32Array(N + 1);
    let r = 0.03 * o.L;
    let z = 0;
    for (let i = 0; i <= N; i += 1) {
      const u = i / N;
      const ph = o.phi0 + o.a1 * u + o.a2 * u * u * u;
      R[i] = r;
      Zt[i] = z;
      PH[i] = ph;
      r += (Math.sin(ph) * o.L) / N;
      z += (Math.cos(ph) * o.L) / N;
    }
    const ca = Math.cos(o.az);
    const sa = Math.sin(o.az);
    const width = (u) => o.W * Math.pow(Math.sin(Math.PI * Math.pow(clamp(u, 0, 1), 0.78)), 0.72);
    const pos = (u, v) => {
      const uc = clamp(u, 0, 1);
      const f = uc * N;
      const i = Math.min(N - 1, f | 0);
      const t = f - i;
      const rr = R[i] + (R[i + 1] - R[i]) * t;
      const zz = Zt[i] + (Zt[i + 1] - Zt[i]) * t;
      const ph = PH[i] + (PH[i + 1] - PH[i]) * t;
      const w = width(uc);
      const nr = -Math.cos(ph);
      const nz = Math.sin(ph);
      const tw = o.tw * uc;
      const ct = Math.cos(tw);
      const st = Math.sin(tw);
      const off =
        w *
        (-o.k * v * v +
          o.ruf * Math.sin(uc * o.fr + o.ph + v * 1.3) * v * v * smooth(0.15, 0.6, uc) +
          o.ruf * 0.5 * Math.sin(uc * o.fr * 2.3 + o.ph * 2 - v * 2.0) * Math.abs(v) * v * v * uc -
          0.1 * Math.exp(-(v * v) / 0.02));
      const sv = v * w;
      const sideAmt = sv * ct - off * st;
      const nAmt = sv * st + off * ct;
      const rad = rr + nr * nAmt;
      const zloc = zz + nz * nAmt;
      const tang = sideAmt + o.bend * uc * uc * o.L;
      return [ca * rad - sa * tang, sa * rad + ca * tang, zloc];
    };
    const inner = (u) => {
      const i = Math.round(clamp(u, 0, 1) * N);
      const ph = PH[i];
      return [-Math.cos(ph) * ca, -Math.cos(ph) * sa, Math.sin(ph)];
    };
    return { pos, width, inner };
  };

  // Base palette kept exact so 'friends' (moonlight lavender-silver) stays 100% locked
  const C = {
    crimson: [0.86, 0.24, 0.42],
    pink: [0.96, 0.58, 0.70],
    pale: [1.0, 0.92, 0.95],
    deep: [0.54, 0.06, 0.20],
    nectar: [0.94, 0.84, 0.40],
    backPink: [0.88, 0.58, 0.68],
    backGreen: [0.46, 0.76, 0.48],
    wiltY: [0.94, 0.82, 0.44],
    wiltP: [0.84, 0.54, 0.64],
    leafD: [0.06, 0.34, 0.18],
    leafL: [0.22, 0.68, 0.40],
  };

  const addPetal = (fr, o, mode, nPts, nHair) => {
    const S = petalSurface(o);
    const ptsZone = mode === 'leaf' ? 1.0 : mode === 'wilt' ? 0.6 : 0.0;
    const hairZone = mode === 'leaf' ? 1.1 : mode === 'wilt' ? 0.65 : 0.2;
    const spots = [];
    if (mode !== 'leaf') {
      for (let i = 0; i < (mode === 'lily' ? 110 : 40); i += 1) {
        spots.push([0.07 + 0.62 * Math.pow(rand(), 1.25), rnd(-0.8, 0.8), rnd(0.004, 0.011) * o.L]);
      }
    }
    for (let i = 0; i < nPts; i += 1) {
      const u = Math.pow(rand(), 0.85);
      const v = rnd(-1, 1);
      const av = Math.abs(v);
      const P = S.pos(u, v);
      const e = 0.004;
      const Pu = S.pos(u + e, v);
      const Pv = S.pos(u, v + e);
      let nl = norm(
        cross(
          [Pu[0] - P[0], Pu[1] - P[1], Pu[2] - P[2]],
          [Pv[0] - P[0], Pv[1] - P[1], Pv[2] - P[2]]
        )
      );
      const ni = S.inner(u);
      if (nl[0] * ni[0] + nl[1] * ni[1] + nl[2] * ni[2] < 0) nl = [-nl[0], -nl[1], -nl[2]];
      let n = fr.dir(nl);
      const W = fr.pt(P);
      const front = n[2] > 0;
      if (!front) n = [-n[0], -n[1], -n[2]];

      let c;
      if (mode === 'leaf') {
        c = mix3(C.leafD, C.leafL, 0.25 + 0.55 * rand() * u);
        if (av < 0.06) c = mix3(c, C.leafL, 0.65);
      } else if (mode === 'wilt') {
        c = mix3(C.wiltY, C.wiltP, smooth(0.25, 0.9, av) * 0.8 + 0.15 * Math.sin(u * 9 + v * 3));
        c = mix3(c, C.pale, smooth(0.86, 1, av) * 0.8);
      } else if (front) {
        c = mix3(C.crimson, C.pink, smooth(0.22, 0.78, av));
        if (av < 0.12 && u > 0.25) c = mix3(c, C.deep, 0.32 * (1 - av / 0.12));
        c = mix3(c, C.pale, Math.max(smooth(0.68, 1.0, av), smooth(0.76, 1.0, u) * 0.75));
        const nect = (1 - smooth(0.12, 0.5, u)) * (1 - smooth(0.08, 0.3 + 0.2 * (1 - u), av));
        c = mix3(c, C.nectar, nect);
      } else {
        c = mix3(C.backPink, C.backGreen, (1 - smooth(0.0, 0.35, av)) * 0.62);
        c = mix3(c, C.pale, smooth(0.74, 1, av) * 0.78);
      }

      let spotHit = false;
      if (mode !== 'leaf' && (front || mode === 'wilt')) {
        const w = S.width(u);
        for (let s = 0; s < spots.length; s += 1) {
          const sp = spots[s];
          const du = (u - sp[0]) * o.L;
          const dv = (v - sp[1]) * w;
          if (du * du * 0.5 + dv * dv < sp[2] * sp[2]) {
            c = mix3(c, C.deep, mode === 'lily' ? 0.85 : 0.5);
            spotHit = true;
            break;
          }
        }
      }

      const diff = Math.max(0, n[0] * LIGHT[0] + n[1] * LIGHT[1] + n[2] * LIGHT[2]);
      let sh = (0.40 + 0.78 * diff) * (0.58 + 0.42 * smooth(0, 0.3, u)) * (0.84 + 0.3 * rand());
      if (rand() < 0.045) sh *= 1.48; // sparkle grains
      c = [Math.min(1, c[0] * sh), Math.min(1, c[1] * sh), Math.min(1, c[2] * sh)];

      let meta;
      if (mode === 'leaf') {
        meta = [u, av < 0.06 ? 1.0 : 0.0, sh];
      } else if (mode === 'wilt') {
        meta = [u, av, sh * (spotHit ? 0.52 : 1.0)];
      } else {
        meta = [u, av, sh * (spotHit ? 0.36 : 1.0) * (front ? 1.0 : 0.86)];
      }

      put(PTS, W, c, meta, rand(), 0, ptsZone);
      if (i % 14 === 0) surfSamples.push(W);
    }

    for (let i = 0; i < nHair; i += 1) {
      const u = 0.06 + 0.94 * Math.pow(rand(), 0.8);
      const v = rand() < 0.5 ? -1 : 1;
      const P = S.pos(u, v);
      const Q = S.pos(Math.min(1.02, u + 0.03 * rnd(-1, 2)), v * 1.3);
      let d = norm([Q[0] - P[0], Q[1] - P[1], Q[2] - P[2]]);
      d = norm([d[0] + rnd(-0.45, 0.45), d[1] + rnd(-0.45, 0.45), d[2] + rnd(-0.45, 0.45)]);
      const len = o.L * rnd(0.025, 0.075) * (rand() < 0.08 ? 2.2 : 1) * (mode === 'leaf' ? 0.6 : 1);
      const W = fr.pt(P);
      const V = fr.dir(d).map((x) => x * len);
      const base =
        mode === 'leaf'
          ? [0.24, 0.72, 0.44]
          : mode === 'wilt'
            ? [0.95, 0.88, 0.6]
            : [0.98, 0.86, 0.90];
      const tip = mode === 'leaf' ? [0.46, 0.92, 0.66] : [1, 0.96, 0.97];
      const seed = rand();
      put(HAIR, W, base, V, seed, 0, hairZone);
      put(HAIR, W, tip, V, seed, 1, hairZone);
    }
  };

  const petalOpts = (L, az, inner, droop) => ({
    L: L * rnd(0.9, 1.06),
    W: L * (inner ? rnd(0.2, 0.235) : rnd(0.15, 0.18)),
    az,
    phi0: droop ? rnd(0.05, 0.25) : rnd(0.7, 0.9),
    a1: droop ? rnd(0.3, 0.7) : rnd(0.9, 1.25),
    a2: droop ? rnd(0.2, 1.2) : rnd(1.2, 2.3),
    tw: rnd(-1.0, 1.0),
    bend: rnd(-0.18, 0.18),
    k: rnd(0.22, 0.4),
    ruf: rnd(0.16, 0.3),
    fr: rnd(16, 26),
    ph: rnd(0, TAU),
  });

  const addStamens = (fr, L) => {
    const base = rnd(0, TAU);
    const filCount = isCompactDevice ? 380 : 500;
    for (let i = 0; i < 7; i += 1) {
      const pist = i === 6;
      const a = pist ? rnd(0, TAU) : base + (i * TAU) / 6 + rnd(-0.25, 0.25);
      const len = L * (pist ? 0.78 : rnd(0.55, 0.68));
      const spread = pist ? 0.12 : rnd(0.28, 0.42);
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      const at = (t) => {
        const r = spread * len * t * t;
        const z = len * t * (1 - 0.15 * t);
        return [ca * r, sa * r, z];
      };
      for (let k = 0; k < filCount; k += 1) {
        const t = rand();
        const p = at(t);
        const j = 0.007 * L;
        const c = pist ? [0.68, 0.85, 0.50] : mix3([0.84, 0.88, 0.44], [0.98, 0.82, 0.30], t);
        const sh = rnd(0.72, 1.16);
        put(
          PTS,
          fr.pt([p[0] + rnd(-j, j), p[1] + rnd(-j, j), p[2] + rnd(-j, j)]),
          c.map((x) => Math.min(1, x * sh)),
          [t, pist ? 1.0 : 0.0, sh],
          rand(),
          0,
          0.4
        );
      }
      const tip = at(1);
      const t0 = at(0.96);
      const ax = norm([tip[0] - t0[0], tip[1] - t0[1], tip[2] - t0[2]]);
      const side = norm(cross(ax, [ca, sa, 0.3]));
      const headCount = pist ? 140 : 340;
      for (let k = 0; k < headCount; k += 1) {
        const s = rnd(-1, 1);
        const th = rnd(0, TAU);
        const rr = (pist ? 0.022 : 0.02) * L * Math.sqrt(1 - s * s);
        const along = pist ? ax : side;
        const o2 = cross(along, pist ? side : ax);
        const hl = (pist ? 0.02 : 0.075) * L;
        const p = [0, 1, 2].map(
          (q) =>
            tip[q] +
            along[q] * s * hl +
            (o2[q] * Math.cos(th) + (pist ? side[q] : ax[q]) * Math.sin(th)) * rr
        );
        const c = pist ? [0.46, 0.62, 0.30] : mix3([0.65, 0.28, 0.08], [0.96, 0.62, 0.22], rand());
        const headShade = 0.92 + 0.16 * ((s + 1.0) * 0.5);
        put(PTS, fr.pt(p), c, [1.0, pist ? 1.0 : 0.5, headShade], rand(), 0, 0.4);
      }
    }
  };

  const mainN = isCompactDevice ? 9200 : 12800;
  const wiltN = isCompactDevice ? 6200 : 8200;
  const leafN = isCompactDevice ? 4600 : 6200;
  const budN = isCompactDevice ? 6200 : 8200;
  const stemN = isCompactDevice ? 3000 : 4000;
  const connTarget = isCompactDevice ? 1500 : 2100;

  const addLily = (center, axis, L, opts = {}) => {
    const fr = frame(center, axis);
    const base = rnd(0, TAU);
    const droop = !!opts.wilt;
    const n = opts.n || mainN;
    for (let k = 0; k < 2; k += 1) {
      for (let i = 0; i < 3; i += 1) {
        const az = base + (i * TAU) / 3 + (k ? TAU / 6 : 0) + rnd(-0.12, 0.12);
        addPetal(
          fr,
          petalOpts(L, az, k === 1, droop),
          droop ? 'wilt' : 'lily',
          k ? n : (n * 0.8) | 0,
          droop ? 340 : 620
        );
      }
    }
    if (!droop) addStamens(fr, L);
  };

  const addLeaf = (origin, axis, az, L) => {
    const fr = frame(origin, axis);
    addPetal(
      fr,
      {
        L,
        W: L * 0.13,
        az,
        phi0: rnd(0.9, 1.3),
        a1: rnd(0.2, 0.6),
        a2: rnd(0, 0.5),
        tw: rnd(-0.5, 0.5),
        bend: rnd(-0.1, 0.1),
        k: 0.5,
        ruf: 0.05,
        fr: 9,
        ph: rnd(0, TAU),
      },
      'leaf',
      leafN,
      150
    );
  };

  const addBud = (center, axis, L) => {
    const fr = frame(center, axis);
    for (let i = 0; i < budN; i += 1) {
      const s = rand();
      const th = rnd(0, TAU);
      const rib = Math.cos(3 * th);
      const rad = 0.17 * L * Math.pow(Math.sin(Math.PI * Math.pow(s, 0.72)), 0.8) * (1 + 0.1 * rib);
      const p = fr.pt([rad * Math.cos(th), rad * Math.sin(th), s * L]);
      let n = fr.dir(norm([Math.cos(th), Math.sin(th), 0.25 - s * 0.5]));
      if (n[2] < 0) n = n.map((x) => -x);
      let c = mix3([0.16, 0.56, 0.28], [0.94, 0.88, 0.54], smooth(0.05, 0.55, s));
      if (rib < -0.75) c = mix3(c, [0.18, 0.44, 0.20], 0.55);
      const sh = (0.34 + 0.8 * Math.max(0, n[0] * LIGHT[0] + n[1] * LIGHT[1] + n[2] * LIGHT[2])) * rnd(0.85, 1.15);
      put(PTS, p, c.map((x) => Math.min(1, x * sh)), [s, rib < -0.75 ? 1.0 : 0.0, sh], rand(), 0, 0.8);
      if (i % 14 === 0) surfSamples.push(p);
      if (i % 24 === 0) {
        const d = fr
          .dir(norm([Math.cos(th) + rnd(-0.4, 0.4), Math.sin(th) + rnd(-0.4, 0.4), rnd(-0.3, 0.5)]))
          .map((x) => x * L * rnd(0.02, 0.05));
        const seed = rand();
        put(HAIR, p, [0.92, 0.88, 0.62], d, seed, 0, 0.85);
        put(HAIR, p, [1, 0.98, 0.88], d, seed, 1, 0.85);
      }
    }
  };

  const addStem = (a, ctrl, b, rad) => {
    for (let i = 0; i < stemN; i += 1) {
      const t = rand();
      const m = 1 - t;
      const th = rnd(0, TAU);
      const c = [0, 1, 2].map((q) => m * m * a[q] + 2 * m * t * ctrl[q] + t * t * b[q]);
      const n = [Math.cos(th), 0, Math.sin(th)];
      const p = [c[0] + n[0] * rad, c[1], c[2] + n[2] * rad];
      const sh = (0.30 + 0.74 * Math.max(0, n[0] * LIGHT[0] + Math.abs(n[2]) * LIGHT[2])) * rnd(0.82, 1.15);
      put(PTS, p, [0.14 * sh, 0.52 * sh, 0.26 * sh], [t, 0.0, sh], rand(), 0, 1.0);
      if (i % 40 === 0) surfSamples.push(p);
    }
  };

  // Assemble the full Kenzamn/lily bouquet (exact geometry preserved)
  const root = [0.12, -2.5, -0.35];
  const F = [
    { c: [-0.52, 0.80, 0.0], a: [-0.72, 0.28, 0.63], L: 1.15 },
    { c: [0.52, 0.18, 0.28], a: [0.30, 0.02, 0.95], L: 1.2 },
    { c: [-0.60, -0.85, 0.12], a: [-0.42, -0.5, 0.75], L: 1.18 },
  ];
  const wilt = { c: [0.78, -0.8, -0.1], a: [0.22, -0.95, 0.2], L: 0.95 };
  const bud = { c: [0.34, 1.2, -0.3], a: [0.25, 0.95, 0.15], L: 0.72 };

  for (const f of [...F, wilt, bud]) {
    const ax = norm(f.a);
    const back = [f.c[0] - ax[0] * 0.7, f.c[1] - ax[1] * 0.7 - 0.3, f.c[2] - ax[2] * 0.7];
    addStem(f.c, back, root, 0.032);
  }

  addLeaf([0.05, 0.75, -0.3], [0.2, 0.9, 0.3], 0.3, 0.9);
  addLeaf([0.1, -0.2, -0.3], [-0.1, 0.9, 0.3], 2.6, 0.85);
  addLeaf([0.2, -0.5, -0.35], [0.5, 0.7, 0.3], 0.0, 0.95);
  addLeaf([0.1, -1.4, -0.3], [-0.5, 0.6, 0.4], 3.3, 0.8);
  addLeaf([0.55, 0.9, -0.4], [0.6, 0.6, 0.2], 0.4, 0.7);
  addBud(bud.c, bud.a, bud.L);
  addLily(wilt.c, wilt.a, wilt.L, { wilt: true, n: wiltN });
  for (const f of F) addLily(f.c, f.a, f.L);

  // Strictly horizontal, airy edge-fading gossamer silk lines
  const bins = new Map();
  const bh = 0.022;
  surfSamples.forEach((p, i) => {
    const k = Math.floor(p[1] / bh);
    if (!bins.has(k)) bins.set(k, []);
    bins.get(k).push(i);
  });
  let made = 0;
  let guard = 0;
  while (made < connTarget && guard < 350000) {
    guard += 1;
    const a = surfSamples[(rand() * surfSamples.length) | 0];
    const row = bins.get(Math.floor(a[1] / bh) + ((rand() * 3) | 0) - 1);
    if (!row) continue;
    const b = surfSamples[row[(rand() * row.length) | 0]];
    const dx = Math.abs(a[0] - b[0]);
    if (dx < 0.14 || dx > 0.72) continue;
    if (Math.abs(a[1] - b[1]) > 0.036) continue;
    if (Math.abs(a[2] - b[2]) > 0.42) continue;

    const yHoriz = 0.5 * (a[1] + b[1]);
    const z = Math.min(a[2], b[2]) - rnd(0.04, 0.16);
    const midX = 0.5 * (a[0] + b[0]);
    const midRad = Math.hypot((midX - 0.02) * 0.92, (yHoriz + 0.15) * 0.48);
    const g = rnd(0.60, 1.0);
    const col = [g, g * 0.95, g * 0.93];
    const seedA = rand();
    const seedB = rand();
    put(CONN, [a[0], yHoriz, z], col, [-1.0, midRad, g], seedA, 0, 2.0);
    put(CONN, [b[0], yHoriz, z], col, [1.0, midRad, g], seedB, 0, 2.0);
    made += 1;
  }

  // 180 distant twinkling champagne-gold & warm ivory stardust motes for midnight continuity
  const starCount = 180;
  const starArr = new Float32Array(starCount * 6);
  for (let i = 0; i < starCount; i += 1) {
    const idx = i * 6;
    starArr[idx] = rnd(-3.8, 3.8);
    starArr[idx + 1] = rnd(-2.6, 2.6);
    starArr[idx + 2] = rnd(-2.6, -0.5);
    starArr[idx + 3] = rnd(1.3, 3.2);
    starArr[idx + 4] = rnd(0, TAU);
    starArr[idx + 5] = rand() < 0.7 ? rnd(0.68, 1.0) : rnd(0.0, 0.25);
  }

  // 72 tiny slow-falling silver-lavender motes descending gently from wilted petals ('friends')
  const fallCount = 72;
  const fallArr = new Float32Array(fallCount * 6);
  for (let i = 0; i < fallCount; i += 1) {
    const idx = i * 6;
    fallArr[idx] = rnd(-1.15, 1.15);
    fallArr[idx + 1] = rnd(-0.15, 0.95);
    fallArr[idx + 2] = rnd(-0.2, 0.3);
    fallArr[idx + 3] = rnd(1.3, 2.6);
    fallArr[idx + 4] = rnd(0, TAU);
    fallArr[idx + 5] = rnd(0.0, 1.0);
  }

  cachedGeometry = {
    tierKey,
    ptsArr: new Float32Array(PTS),
    ptsCount: PTS.length / 12,
    hairArr: new Float32Array(HAIR),
    hairCount: HAIR.length / 12,
    connArr: new Float32Array(CONN),
    connCount: CONN.length / 12,
    starArr,
    starCount,
    fallArr,
    fallCount,
  };
  return cachedGeometry;
}

const BG_VERTEX_SHADER_SRC = `
attribute vec2 aQuad;
varying vec2 vUv;
void main() {
  vUv = aQuad;
  gl_Position = vec4(aQuad, 0.0, 1.0);
}
`;

const BG_FRAGMENT_SHADER_SRC = `
precision mediump float;
uniform vec2 uCenter;
uniform float uAsp;
uniform float uT;
uniform float uRoyalMix;
uniform float uFriendsMix;
varying vec2 vUv;

void main() {
  vec2 d = vUv - uCenter;
  d.x *= max(uAsp * 0.62, 0.75);
  float dist = length(d);
  float breath = 0.94 + 0.06 * sin(uT * 0.45);
  float glow = exp(-dist * dist * 1.45) * breath;

  // Outer edges: #05030B -> Subtle center breath: #0C0616
  vec3 outerCol = vec3(0.0196, 0.0118, 0.0431);
  vec3 centerBase = vec3(0.0471, 0.0235, 0.0863);
  vec3 royalTint = vec3(0.008, 0.001, 0.002) * uRoyalMix;
  vec3 friendTint = vec3(-0.003, 0.001, 0.007) * uFriendsMix;
  vec3 centerCol = centerBase + royalTint + friendTint;

  vec3 col = mix(outerCol, centerCol, clamp(glow, 0.0, 1.0));
  gl_FragColor = vec4(col, 1.0);
}
`;

const STAR_VERTEX_SHADER_SRC = `
attribute vec3 aStarPos;
attribute vec3 aStarMeta; // x = size, y = phase, z = goldMix

uniform float uT;
uniform float uAsp;
uniform float uDpr;
uniform float uParallaxX;
uniform float uParallaxY;
uniform float uFall;
uniform float uWilt;
uniform float uShiftX;
uniform float uShiftY;

varying float vAlpha;
varying float vGoldMix;
varying float vFall;

void main() {
  float ph = aStarMeta.y;
  vFall = uFall;
  if (uFall > 0.5) {
    if (uWilt < 0.02) {
      gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      gl_PointSize = 0.0;
      vAlpha = 0.0;
      vGoldMix = 0.0;
      return;
    }
    float speed = 0.045 + 0.018 * aStarMeta.x;
    float cyc = fract(uT * speed + ph * 0.159155);
    float driftX = sin(uT * 0.35 + ph * 2.1) * 0.025;
    float ndcX = uShiftX + (aStarPos.x * 0.24) / max(uAsp * 0.58, 0.65) + driftX;
    float ndcY = uShiftY + aStarPos.y * 0.45 + 0.28 - cyc * 1.15;
    gl_Position = vec4(ndcX, ndcY, 0.0, 1.0);
    gl_PointSize = aStarMeta.x * uDpr * (0.85 + 0.2 * sin(uT * 1.4 + ph));
    vAlpha = uWilt * 0.52 * sin(cyc * 3.14159265);
    vGoldMix = aStarMeta.z;
    return;
  }

  vec3 p = aStarPos;
  p.x += sin(uT * 0.14 + ph) * 0.08 + uParallaxX * (0.28 + 0.08 * p.z);
  p.y += cos(uT * 0.11 + ph * 1.3) * 0.07 + uParallaxY * (0.22 + 0.06 * p.z);

  float depth = 4.6 - p.z;
  float ndcX = (p.x * 1.15) / (depth * max(uAsp * 0.56, 0.62));
  float ndcY = (p.y * 1.15) / depth;

  gl_Position = vec4(ndcX, ndcY, 0.0, 1.0);
  float twinkle = 0.5 + 0.5 * sin(uT * (0.75 + 0.35 * sin(ph)) + ph * 3.1);
  gl_PointSize = aStarMeta.x * uDpr * (0.85 + 0.28 * twinkle);
  vAlpha = 0.12 + 0.34 * twinkle * twinkle;
  vGoldMix = aStarMeta.z;
}
`;

const STAR_FRAGMENT_SHADER_SRC = `
precision mediump float;
varying float vAlpha;
varying float vGoldMix;
varying float vFall;

void main() {
  vec2 d = gl_PointCoord - 0.5;
  float r2 = dot(d, d);
  if (r2 > 0.25) discard;
  float falloff = exp(-r2 * 15.0) * (1.0 - smoothstep(0.16, 0.25, r2));

  // Soft ivory #FAF2E6 mixed with champagne-gold #F2CFA0 (or pale silver-lavender for falling wilt motes)
  vec3 ivory = vec3(0.980, 0.949, 0.902);
  vec3 gold = vec3(0.949, 0.812, 0.627);
  vec3 col = mix(ivory, gold, vGoldMix);
  if (vFall > 0.5) {
    col = mix(vec3(0.84, 0.82, 1.00), vec3(0.95, 0.93, 1.00), vGoldMix);
  }

  gl_FragColor = vec4(col, vAlpha * falloff);
}
`;

const VERTEX_SHADER_SRC = `
attribute vec3 aPos;
attribute vec3 aCol;
attribute vec3 aVec;
attribute vec3 aSFZ; // x = seed, y = tipFlag, z = semantic botanical zone

uniform mat3 uR;
uniform float uT;
uniform float uF;
uniform float uAsp;
uniform float uPs;
uniform float uAlpha;
uniform float uBias;
uniform float uHair;
uniform float uOffsetX;
uniform float uOffsetY;
uniform float uRoyalMix;
uniform float uFriendsMix;
uniform float uWilt;
uniform float uGlowPass;

varying vec4 vC;
varying float vGlow;
varying float vLineEnd;
varying float vLineRad;
varying float vIsConn;

vec3 flow(vec3 p, float t) {
  return vec3(
    sin(p.y * 1.9 + t * 0.55) + 0.6 * sin(p.z * 3.1 + p.x * 1.3 + t * 0.37),
    sin(p.x * 2.2 + t * 0.47 + 1.7) + 0.6 * sin(p.z * 2.7 - t * 0.41 + p.y * 0.9),
    sin(p.x * 2.9 + p.y * 1.1 + t * 0.43) + 0.6 * sin(p.y * 2.5 - t * 0.52)
  );
}

void main() {
  float s = aSFZ.x;
  float tip = aSFZ.y;
  float zone = aSFZ.z;

  vec3 p = aPos;
  if (zone > 1.5) {
    // Strictly horizontal silk lines: uniform Y/Z breathing so left/right endpoints never tilt diagonally
    vec3 fHoriz = flow(vec3(0.0, aPos.y, aPos.z), uT);
    p.x += 0.032 * fHoriz.x;
    p.y += 0.032 * fHoriz.y;
    p.z += 0.032 * fHoriz.z;
    if (uWilt > 0.001) {
      float dyH = max(0.0, p.y + 2.40);
      float hH = clamp(dyH / 3.90, 0.0, 1.0);
      float qH = hH * hH;
      float pitchH = uWilt * qH * 0.34;
      float cpH = cos(pitchH);
      float spH = sin(pitchH);
      float dzH = p.z + 0.35;
      p.y = -2.40 + (dyH * cpH - dzH * spH) - uWilt * qH * 0.40;
      p.z = -0.35 + (dyH * spH + dzH * cpH);
    }
  } else {
    p += 0.042 * flow(p, uT);                                                                // slow breathing wobble
    p += 0.011 * flow(p * 3.7 + 4.0, uT * 1.9);                                              // surface ripple
    p += 0.0032 * vec3(sin(uT * 2.3 + s * 90.0), cos(uT * 2.9 + s * 70.0), sin(uT * 1.7 + s * 50.0)); // grain shimmer

    if (tip > 0.01) {
      vec3 hv = aVec * uHair * (0.7 + 0.5 * sin(uT * 1.4 + s * 40.0));
      hv += length(aVec) * 0.4 * vec3(sin(uT * 2.1 + s * 61.0), cos(uT * 1.7 + s * 47.0), sin(uT * 1.3 + s * 29.0));
      p += tip * hv;
    }

    // True downward gravity wilt on 'friends' (ZERO sideways X lean!)
    if (uWilt > 0.001) {
      // 1. Gently curl outer petal tips inward toward each flower's heart and downward along -Y
      if (zone < 0.5) {
        vec3 fc0 = vec3(-0.52, 0.80, 0.0);
        vec3 fc1 = vec3(0.52, 0.18, 0.28);
        vec3 fc2 = vec3(-0.60, -0.85, 0.12);
        vec3 fc = fc0;
        float bestD = length(aPos - fc0);
        float d1 = length(aPos - fc1);
        if (d1 < bestD) { bestD = d1; fc = fc1; }
        float d2 = length(aPos - fc2);
        if (d2 < bestD) { bestD = d2; fc = fc2; }
        float tipRad = clamp(bestD / 1.15, 0.0, 1.0);
        float tipCurl = tipRad * tipRad;
        if (zone < 0.3) {
          p += (fc - aPos) * (0.20 * tipCurl * uWilt);
          p.y -= 0.26 * tipCurl * uWilt;
          p.z += 0.10 * tipCurl * uWilt;
        } else {
          p.y -= 0.14 * tipCurl * uWilt;
        }
      }

      // 2. Bend upper stems & flower heads forward (+Z) and straight downward (-Y) anchored at roots
      float dyRoot = max(0.0, p.y + 2.40);
      float hNorm = clamp(dyRoot / 3.90, 0.0, 1.0);
      float hQuad = hNorm * hNorm;
      float pitch = uWilt * hQuad * 0.34;
      float cp = cos(pitch);
      float sp = sin(pitch);
      float dzRoot = p.z + 0.35;
      p.y = -2.40 + (dyRoot * cp - dzRoot * sp) - uWilt * hQuad * 0.40;
      p.z = -0.35 + (dyRoot * sp + dzRoot * cp);
    }
  }

  vec3 q = uR * p;
  float w = 6.0 - q.z;

  float ndcX = (q.x * uF / uAsp) + uOffsetX * w;
  float ndcY = ((q.y + 0.20) * uF) + uOffsetY * w;
  gl_Position = vec4(ndcX, ndcY, (-q.z * 0.15 - uBias) * w, w);
  gl_PointSize = uPs * 6.0 / w;

  // 1. Locked 'friends' palette (exact 184c794 moonlight lavender-silver & muted sage-emerald)
  float luma = dot(aCol, vec3(0.299, 0.587, 0.114));
  vec3 friendsCol;
  if (zone < 0.95) {
    vec3 fc = mix(aCol, vec3(luma), 0.72);
    friendsCol = clamp((fc * vec3(0.96, 0.98, 1.12) + vec3(0.10, 0.12, 0.18)) * 1.04, 0.0, 1.0);
  } else if (zone < 1.5) {
    vec3 fc = mix(aCol, vec3(luma), 0.72 * 0.65);
    friendsCol = clamp(fc * vec3(0.68, 1.04, 1.04) + vec3(0.04, 0.08, 0.10), 0.0, 1.0);
  } else {
    friendsCol = clamp(aCol * vec3(0.80, 0.86, 1.0) * 1.04, 0.0, 1.0);
  }

  // 2. Bespoke 'waiting' (Midnight Rose-Quartz & Pearl Blush) & 'royal' ('yes'/'booking': Royal Ruby-Crimson & Liquid Champagne-Gold)
  vec3 waitingCol = aCol;
  vec3 royalCol = aCol;
  vLineEnd = 0.0;
  vLineRad = 0.0;
  vIsConn = 0.0;

  if (zone < 0.1) {
    // Main lily petals PTS: aVec = (u, av, shadeWithSpots)
    float u = aVec.x;
    float av = aVec.y;
    float sh = aVec.z;

    // Waiting: #5A183D -> #9E3268 -> #DC6E9E -> #F6C0D6 -> #FFF2F7
    vec3 wCore = mix(vec3(0.353, 0.094, 0.239), vec3(0.620, 0.196, 0.408), smoothstep(0.0, 0.34, u));
    vec3 wMid = mix(vec3(0.863, 0.431, 0.620), vec3(0.965, 0.753, 0.839), smoothstep(0.28, 0.85, max(u, av)));
    float wMidMix = max(smoothstep(0.22, 0.76, u), smoothstep(0.18, 0.74, av) * 0.85);
    vec3 wPetal = mix(wCore, wMid, wMidMix);
    float wRim = max(smoothstep(0.72, 1.0, av), smoothstep(0.80, 1.0, u) * 0.82);
    wPetal = mix(wPetal, vec3(1.000, 0.949, 0.969), wRim);
    waitingCol = clamp(wPetal * clamp(sh * 1.06, 0.22, 1.38), 0.0, 1.0);

    // Royal ('yes' / 'booking'): #680820 -> #B3123A -> #DF2450 -> #FF547E + liquid champagne-gold tips #FFE2B5 -> #FFF6E8
    vec3 rCore = mix(vec3(0.408, 0.031, 0.125), vec3(0.702, 0.071, 0.227), smoothstep(0.0, 0.34, u));
    vec3 rMid = mix(vec3(0.875, 0.141, 0.314), vec3(1.000, 0.329, 0.494), smoothstep(0.28, 0.86, max(u, av)));
    float rMidMix = max(smoothstep(0.20, 0.76, u), smoothstep(0.20, 0.76, av) * 0.85);
    vec3 rCrimson = mix(rCore, rMid, rMidMix) * clamp(sh * 1.12, 0.22, 1.42);
    float goldRim = max(smoothstep(0.82, 1.0, av), smoothstep(0.86, 1.0, u) * 0.88);
    vec3 goldTip = mix(vec3(1.000, 0.886, 0.710), vec3(1.000, 0.965, 0.910), smoothstep(0.88, 1.0, max(av, u)));
    royalCol = mix(rCrimson, goldTip * clamp(sh * 0.55 + 0.62, 0.72, 1.25), goldRim * 0.88);
    if (s > 0.965) {
      royalCol = mix(royalCol, vec3(1.000, 0.950, 0.860), 0.58);
    }
    royalCol = clamp(royalCol, 0.0, 1.0);
  } else if (zone < 0.3) {
    // Main lily petal HAIR cilia
    waitingCol = mix(vec3(0.965, 0.753, 0.839), vec3(1.000, 0.949, 0.969), tip);
    royalCol = mix(vec3(1.000, 0.886, 0.710), vec3(1.000, 0.965, 0.910), tip);
  } else if (zone < 0.5) {
    // Stamens / anthers / pistil PTS: aVec = (tAlong, kindFlag 0=fil 0.5=anther 1=pistil, sh)
    float tAlong = aVec.x;
    float kind = aVec.y;
    float sh = aVec.z;

    // Waiting: soft warm champagne-peach #F4CCA4 -> #FFE6CC (zero neon yellow)
    vec3 wStam = mix(vec3(0.957, 0.800, 0.643), vec3(1.000, 0.902, 0.800), tAlong);
    if (kind > 0.75) {
      wStam = vec3(0.796, 0.902, 0.831); // subtle pearl-sage pistil
    } else if (kind > 0.25) {
      wStam = vec3(0.886, 0.663, 0.494); // warm soft peach-amber anther
    }
    waitingCol = clamp(wStam * clamp(sh, 0.68, 1.18), 0.0, 1.0);

    // Royal: refined warm Tangled-lantern gold #F2C272 -> #FFE4B0 (zero neon #FFFF00)
    vec3 rStam = mix(vec3(0.949, 0.761, 0.447), vec3(1.000, 0.894, 0.690), tAlong);
    if (kind > 0.75) {
      rStam = vec3(0.875, 0.745, 0.520);
    } else if (kind > 0.25) {
      rStam = vec3(0.875, 0.608, 0.282);
    }
    royalCol = clamp(rStam * clamp(sh, 0.72, 1.22), 0.0, 1.0);
  } else if (zone < 0.7) {
    // Drooping blossom (wilt) PTS (0.6) & HAIR (0.65)
    if (zone < 0.62) {
      float u = aVec.x;
      float av = aVec.y;
      float sh = aVec.z;

      // Waiting: dusty rose-pearl #B86B8E -> #EBD0DC -> #FFF2F7 (zero muddy yellow)
      vec3 wWilt = mix(vec3(0.722, 0.420, 0.557), vec3(0.922, 0.816, 0.863), smoothstep(0.15, 0.85, max(av, u * 0.85)));
      wWilt = mix(wWilt, vec3(1.000, 0.949, 0.969), smoothstep(0.84, 1.0, av) * 0.78);
      waitingCol = clamp(wWilt * clamp(sh * 1.04, 0.28, 1.28), 0.0, 1.0);

      // Royal: deep velvet wine-rose #7E1636 -> #C43C61 -> #E5A2B5 with soft champagne-gold rim #FFE2B5
      vec3 rWilt = mix(vec3(0.494, 0.086, 0.212), vec3(0.769, 0.235, 0.380), smoothstep(0.10, 0.65, max(u, av)));
      rWilt = mix(rWilt, vec3(0.898, 0.635, 0.710), smoothstep(0.58, 0.92, av) * 0.75);
      rWilt *= clamp(sh * 1.08, 0.26, 1.32);
      rWilt = mix(rWilt, vec3(1.000, 0.886, 0.710), smoothstep(0.84, 1.0, av) * 0.72);
      royalCol = clamp(rWilt, 0.0, 1.0);
    } else {
      waitingCol = mix(vec3(0.922, 0.816, 0.863), vec3(1.000, 0.949, 0.969), tip);
      royalCol = mix(vec3(0.898, 0.635, 0.710), vec3(1.000, 0.886, 0.710), tip);
    }
  } else if (zone < 0.95) {
    // Top bud PTS (0.8) & HAIR (0.85)
    if (zone < 0.82) {
      float sAlong = aVec.x;
      float isRib = aVec.y;
      float sh = aVec.z;

      // Waiting: luminous emerald calyx (#10A868 -> #38FFA8) -> dusty rose-pearl tip (zero muddy yellow)
      vec3 wBud = mix(vec3(0.063, 0.659, 0.408), vec3(0.851, 0.655, 0.737), smoothstep(0.14, 0.76, sAlong));
      wBud = mix(wBud, vec3(0.922, 0.816, 0.863), smoothstep(0.68, 1.0, sAlong) * 0.65);
      if (isRib > 0.5) wBud = mix(wBud, vec3(0.043, 0.420, 0.270), 0.42);
      waitingCol = clamp(wBud * clamp(sh * 1.12, 0.34, 1.32), 0.0, 1.0);

      // Royal: luminous royal emerald base -> wine-rose mid -> champagne-gold tip
      vec3 rBud = mix(vec3(0.063, 0.659, 0.408), vec3(0.561, 0.114, 0.251), smoothstep(0.16, 0.64, sAlong));
      rBud = mix(rBud, vec3(1.000, 0.886, 0.710), smoothstep(0.60, 1.0, sAlong) * 0.78);
      if (isRib > 0.5) rBud = mix(rBud, vec3(0.039, 0.390, 0.245), 0.40);
      royalCol = clamp(rBud * clamp(sh * 1.12, 0.34, 1.32), 0.0, 1.0);
    } else {
      waitingCol = mix(vec3(0.851, 0.655, 0.737), vec3(1.000, 0.949, 0.969), tip);
      royalCol = mix(vec3(0.898, 0.635, 0.710), vec3(1.000, 0.886, 0.710), tip);
    }
  } else if (zone < 1.5) {
    // Stems & leaves PTS (1.0) & HAIR (1.1)
    if (zone < 1.05) {
      float uAlong = aVec.x;
      float isMidrib = aVec.y;
      float sh = aVec.z;

      // Waiting: luminous emerald foliage (#10A868 -> #38FFA8)
      vec3 wLeaf = mix(vec3(0.063, 0.659, 0.408), vec3(0.220, 1.000, 0.659), 0.24 + 0.68 * uAlong);
      if (isMidrib > 0.5) wLeaf = mix(wLeaf, vec3(0.420, 1.000, 0.760), 0.55);
      waitingCol = clamp(wLeaf * clamp(sh * 1.16, 0.38, 1.38), 0.0, 1.0);

      // Royal: luminous emerald velvet (#10A868 -> #38FFA8) + subtle champagne-gold sparkle accents
      vec3 rLeaf = mix(vec3(0.063, 0.659, 0.408), vec3(0.220, 1.000, 0.659), 0.24 + 0.68 * uAlong);
      if (isMidrib > 0.5) rLeaf = mix(rLeaf, vec3(0.420, 1.000, 0.760), 0.52);
      rLeaf = clamp(rLeaf * clamp(sh * 1.16, 0.38, 1.38), 0.0, 1.0);
      if (s > 0.962) {
        rLeaf = mix(rLeaf, vec3(1.000, 0.886, 0.710), 0.65);
      }
      royalCol = rLeaf;
    } else {
      waitingCol = mix(vec3(0.110, 0.780, 0.500), vec3(0.360, 1.000, 0.720), tip);
      royalCol = mix(vec3(0.100, 0.740, 0.480), vec3(0.550, 0.960, 0.720), tip);
    }
  } else {
    // Gossamer connecting lines (zone == 2.0): aVec = (lineEndSign, midRadialXY, bright)
    waitingCol = vec3(0.965, 0.780, 0.855) * aVec.z;
    royalCol = vec3(1.000, 0.886, 0.710) * aVec.z;
    vLineEnd = aVec.x;
    vLineRad = aVec.y;
    vIsConn = 1.0;
  }

  vec3 col = mix(mix(waitingCol, royalCol, uRoyalMix), friendsCol, uFriendsMix);
  if (zone < 1.5) {
    col *= (1.0 - 0.20 * uWilt);
  }
  vC = vec4(col, uAlpha * (1.0 - 0.45 * tip));
  vGlow = 0.0;

  // Soft additive emerald glow pass exclusively for stems, leaves & green bud calyx
  if (uGlowPass > 0.5) {
    float gw = 0.0;
    if (zone >= 0.95 && zone < 1.05) {
      gw = 1.0;
    } else if (zone >= 0.78 && zone < 0.82) {
      gw = (1.0 - smoothstep(0.35, 0.85, aVec.x)) * 0.9;
    }
    if (gw < 0.01) {
      gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      gl_PointSize = 0.0;
    } else {
      vec3 emeraldHalo = mix(vec3(0.063, 0.720, 0.440), vec3(0.240, 1.000, 0.680), 0.55);
      vec3 friendHalo = vec3(0.280, 0.680, 0.600) * (1.0 - 0.28 * uWilt);
      vec3 haloCol = mix(emeraldHalo, friendHalo, uFriendsMix);
      gl_PointSize = (uPs * 6.0 / w) * 3.1;
      vC = vec4(haloCol, uAlpha * gw);
      vGlow = 1.0;
    }
  }
}
`;

const FRAGMENT_SHADER_SRC = `
precision mediump float;
uniform float uIsPoint;
varying vec4 vC;
varying float vGlow;
varying float vLineEnd;
varying float vLineRad;
varying float vIsConn;

void main() {
  if (uIsPoint > 0.5) {
    vec2 d = gl_PointCoord - 0.5;
    float r2 = dot(d, d);
    if (r2 > 0.25) discard;
    float soft = 1.0 - smoothstep(0.14, 0.25, r2);
    if (vGlow > 0.5) {
      soft = exp(-r2 * 14.0) * (1.0 - smoothstep(0.18, 0.25, r2));
    }
    gl_FragColor = vec4(vC.rgb, vC.a * soft);
  } else if (vIsConn > 0.5) {
    // Strictly horizontal silk lines fading smoothly to 0.0 at both left and right edges
    float endFade = 1.0 - smoothstep(0.18, 1.0, abs(vLineEnd));
    float outerFade = 1.0 - smoothstep(0.92, 1.52, vLineRad);
    float centerSoft = mix(0.68, 1.0, smoothstep(0.08, 0.42, vLineRad));
    float a = vC.a * endFade * outerFade * centerSoft;
    if (a < 0.002) discard;
    gl_FragColor = vec4(vC.rgb, a);
  } else {
    gl_FragColor = vC;
  }
}
`;

/**
 * Interactive WebGL Point-Lines Lily Backdrop adapted from Kenzamn/lily.
 * Supports smooth mood color transitions, edge-faded gossamer lines, midnight-velvet
 * stardust continuity, responsive split-stage framing, inertial drag rotation,
 * and strict WebGL resource cleanup on unmount.
 */
export default function LilyCanvas({ mood = 'waiting', layout = 'question' }) {
  const canvasRef = useRef(null);
  const moodRef = useRef(mood);
  const layoutRef = useRef(layout);

  moodRef.current = mood;
  layoutRef.current = layout;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;

    const gl = canvas.getContext('webgl', {
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    });
    if (!gl) return undefined;

    const compileShader = (type, src) => {
      const sh = gl.createShader(type);
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
        const err = gl.getShaderInfoLog(sh);
        gl.deleteShader(sh);
        throw new Error(`LilyCanvas shader error: ${err}`);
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
        throw new Error(`LilyCanvas link error: ${err}`);
      }
      return { prog, vs, fs };
    };

    const bgP = createProgram(BG_VERTEX_SHADER_SRC, BG_FRAGMENT_SHADER_SRC);
    const starP = createProgram(STAR_VERTEX_SHADER_SRC, STAR_FRAGMENT_SHADER_SRC);
    const lilyP = createProgram(VERTEX_SHADER_SRC, FRAGMENT_SHADER_SRC);

    const bgLoc = {
      aQuad: gl.getAttribLocation(bgP.prog, 'aQuad'),
      uCenter: gl.getUniformLocation(bgP.prog, 'uCenter'),
      uAsp: gl.getUniformLocation(bgP.prog, 'uAsp'),
      uT: gl.getUniformLocation(bgP.prog, 'uT'),
      uRoyalMix: gl.getUniformLocation(bgP.prog, 'uRoyalMix'),
      uFriendsMix: gl.getUniformLocation(bgP.prog, 'uFriendsMix'),
    };

    const starLoc = {
      aStarPos: gl.getAttribLocation(starP.prog, 'aStarPos'),
      aStarMeta: gl.getAttribLocation(starP.prog, 'aStarMeta'),
      uT: gl.getUniformLocation(starP.prog, 'uT'),
      uAsp: gl.getUniformLocation(starP.prog, 'uAsp'),
      uDpr: gl.getUniformLocation(starP.prog, 'uDpr'),
      uParallaxX: gl.getUniformLocation(starP.prog, 'uParallaxX'),
      uParallaxY: gl.getUniformLocation(starP.prog, 'uParallaxY'),
      uFall: gl.getUniformLocation(starP.prog, 'uFall'),
      uWilt: gl.getUniformLocation(starP.prog, 'uWilt'),
      uShiftX: gl.getUniformLocation(starP.prog, 'uShiftX'),
      uShiftY: gl.getUniformLocation(starP.prog, 'uShiftY'),
    };

    const loc = {
      aPos: gl.getAttribLocation(lilyP.prog, 'aPos'),
      aCol: gl.getAttribLocation(lilyP.prog, 'aCol'),
      aVec: gl.getAttribLocation(lilyP.prog, 'aVec'),
      aSFZ: gl.getAttribLocation(lilyP.prog, 'aSFZ'),
    };

    const U = {};
    [
      'uR',
      'uT',
      'uF',
      'uAsp',
      'uPs',
      'uAlpha',
      'uBias',
      'uHair',
      'uOffsetX',
      'uOffsetY',
      'uRoyalMix',
      'uFriendsMix',
      'uWilt',
      'uGlowPass',
      'uIsPoint',
    ].forEach((name) => {
      U[name] = gl.getUniformLocation(lilyP.prog, name);
    });

    const isCompact = window.innerWidth < 768;
    const geom = getOrBuildLilyGeometry(isCompact);

    const makeBuf = (typedArr, count) => {
      const b = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, b);
      gl.bufferData(gl.ARRAY_BUFFER, typedArr, gl.STATIC_DRAW);
      return { b, n: count };
    };

    const bgBuf = makeBuf(new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), 4);
    const starBuf = makeBuf(geom.starArr, geom.starCount);
    const fallBuf = makeBuf(geom.fallArr, geom.fallCount);
    const B = {
      pts: makeBuf(geom.ptsArr, geom.ptsCount),
      hair: makeBuf(geom.hairArr, geom.hairCount),
      conn: makeBuf(geom.connArr, geom.connCount),
    };

    const disableAllAttribs = () => {
      const indices = new Set(
        [bgLoc.aQuad, starLoc.aStarPos, starLoc.aStarMeta, loc.aPos, loc.aCol, loc.aVec, loc.aSFZ].filter(
          (i) => i >= 0
        )
      );
      indices.forEach((i) => gl.disableVertexAttribArray(i));
    };

    const bindLilyBuf = (o) => {
      gl.bindBuffer(gl.ARRAY_BUFFER, o.b);
      const stride = 48; // 12 floats * 4 bytes
      gl.enableVertexAttribArray(loc.aPos);
      gl.vertexAttribPointer(loc.aPos, 3, gl.FLOAT, false, stride, 0);
      gl.enableVertexAttribArray(loc.aCol);
      gl.vertexAttribPointer(loc.aCol, 3, gl.FLOAT, false, stride, 12);
      gl.enableVertexAttribArray(loc.aVec);
      gl.vertexAttribPointer(loc.aVec, 3, gl.FLOAT, false, stride, 24);
      gl.enableVertexAttribArray(loc.aSFZ);
      gl.vertexAttribPointer(loc.aSFZ, 3, gl.FLOAT, false, stride, 36);
    };

    let W = window.innerWidth;
    let H = window.innerHeight;
    let DPR = Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      DPR = Math.min(window.devicePixelRatio || 1, 2);
      W = window.innerWidth;
      H = window.innerHeight;
      canvas.width = Math.max(1, Math.floor(W * DPR));
      canvas.height = Math.max(1, Math.floor(H * DPR));
      gl.viewport(0, 0, canvas.width, canvas.height);
    };
    resize();
    window.addEventListener('resize', resize);

    // Smooth mouse/touch drag rotation + gentle pointer parallax
    const ctrl = {
      hoverX: 0,
      hoverY: 0,
      targetHoverX: 0,
      targetHoverY: 0,
      dragging: false,
      lastX: 0,
      lastY: 0,
      dragYaw: 0,
      dragPitch: 0,
      velYaw: 0,
      velPitch: 0,
      activePointerId: null,
    };

    const isInteractiveUiTarget = (el) =>
      Boolean(
        el &&
          typeof el.closest === 'function' &&
          el.closest('[data-ui-interactive="true"], button, textarea, input, a, label')
      );

    const onPointerDown = (e) => {
      if (isInteractiveUiTarget(e.target)) return;
      ctrl.dragging = true;
      ctrl.activePointerId = e.pointerId;
      ctrl.lastX = e.clientX;
      ctrl.lastY = e.clientY;
      ctrl.velYaw = 0;
      ctrl.velPitch = 0;
      canvas.style.cursor = 'grabbing';
    };

    const onPointerMove = (e) => {
      ctrl.targetHoverX = (e.clientX / Math.max(W, 1)) * 2 - 1;
      ctrl.targetHoverY = (e.clientY / Math.max(H, 1)) * 2 - 1;
      if (!ctrl.dragging || e.pointerId !== ctrl.activePointerId) return;
      const dx = e.clientX - ctrl.lastX;
      const dy = e.clientY - ctrl.lastY;
      ctrl.lastX = e.clientX;
      ctrl.lastY = e.clientY;
      ctrl.velYaw = dx * 0.0052;
      ctrl.velPitch = dy * 0.0042;
      ctrl.dragYaw = Math.max(-0.95, Math.min(0.95, ctrl.dragYaw + ctrl.velYaw));
      ctrl.dragPitch = Math.max(-0.42, Math.min(0.42, ctrl.dragPitch + ctrl.velPitch));
    };

    const onPointerUp = (e) => {
      if (e.pointerId !== ctrl.activePointerId) return;
      ctrl.dragging = false;
      ctrl.activePointerId = null;
      canvas.style.cursor = 'grab';
    };

    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);

    // Smoothly interpolated mood & layout uniforms
    const initTarget = MOOD_TARGETS[moodRef.current] || MOOD_TARGETS.waiting;
    const cur = {
      royalMix: initTarget.royalMix,
      friendsMix: initTarget.friendsMix,
      wilt: initTarget.wilt,
      offsetX: W >= 1024 ? (layoutRef.current === 'booking' ? -0.34 : -0.38) : 0.0,
      offsetY: W >= 1024 ? 0.0 : layoutRef.current === 'booking' ? 0.24 : 0.34,
    };

    let t = 0;
    let tw = 0;
    let last = performance.now();
    let rafId = 0;

    const frameLoop = (now) => {
      rafId = window.requestAnimationFrame(frameLoop);
      const rawDt = (now - last) / 1000;
      const dt = Math.min(0.05, rawDt);
      const dtMood = Math.min(0.25, rawDt);
      last = now;
      t += dt;

      ctrl.hoverX += (ctrl.targetHoverX - ctrl.hoverX) * 0.05;
      ctrl.hoverY += (ctrl.targetHoverY - ctrl.hoverY) * 0.05;

      if (!ctrl.dragging) {
        const damp = Math.pow(0.92, dt * 60);
        ctrl.velYaw *= damp;
        ctrl.velPitch *= damp;
        ctrl.dragYaw = Math.max(-0.95, Math.min(0.95, ctrl.dragYaw + ctrl.velYaw));
        ctrl.dragPitch = Math.max(-0.42, Math.min(0.42, ctrl.dragPitch + ctrl.velPitch));
      }

      const targetMood = MOOD_TARGETS[moodRef.current] || MOOD_TARGETS.waiting;
      const kMood = 1 - Math.exp(-dtMood * 3.4);
      const kWilt = 1 - Math.exp(-dtMood * 2.5); // ~1.4s smooth downward wilt & revive
      cur.royalMix += (targetMood.royalMix - cur.royalMix) * kMood;
      cur.friendsMix += (targetMood.friendsMix - cur.friendsMix) * kMood;
      cur.wilt += (targetMood.wilt - cur.wilt) * kWilt;
      tw += dt * (1 - 0.45 * cur.wilt); // slow wobble cadence by 45% when wilted

      const isDesktop = W >= 1024;
      const targetOffX = isDesktop ? (layoutRef.current === 'booking' ? -0.34 : -0.38) : 0.0;
      const targetOffY = isDesktop ? 0.0 : layoutRef.current === 'booking' ? 0.24 : 0.34;
      cur.offsetX += (targetOffX - cur.offsetX) * kMood;
      cur.offsetY += (targetOffY - cur.offsetY) * kMood;

      const ay = Math.sin(tw * 0.23) * 0.10 + ctrl.hoverX * 0.20 + ctrl.dragYaw;
      const ax = Math.sin(tw * 0.17 + 1) * 0.04 + ctrl.hoverY * 0.12 + ctrl.dragPitch;
      const cy = Math.cos(ay);
      const sy = Math.sin(ay);
      const cx = Math.cos(ax);
      const sx = Math.sin(ax);
      const R = [cy, sx * sy, -cx * sy, 0, cx, sx, sy, -sx * cy, cx * cy];

      const asp = canvas.width / Math.max(canvas.height, 1);

      gl.depthMask(true);
      gl.clearColor(0.0196, 0.0118, 0.0431, 1.0);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

      // Pass 0: Ultra-subtle midnight-velvet radial vignette (#05030B edges -> #0C0616 breath behind lily)
      gl.disable(gl.DEPTH_TEST);
      gl.depthMask(false);
      gl.disable(gl.BLEND);
      disableAllAttribs();
      gl.useProgram(bgP.prog);
      gl.bindBuffer(gl.ARRAY_BUFFER, bgBuf.b);
      gl.enableVertexAttribArray(bgLoc.aQuad);
      gl.vertexAttribPointer(bgLoc.aQuad, 2, gl.FLOAT, false, 0, 0);
      gl.uniform2f(bgLoc.uCenter, cur.offsetX * 0.55, cur.offsetY * 0.40);
      gl.uniform1f(bgLoc.uAsp, asp);
      gl.uniform1f(bgLoc.uT, t);
      gl.uniform1f(bgLoc.uRoyalMix, cur.royalMix);
      gl.uniform1f(bgLoc.uFriendsMix, cur.friendsMix);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

      // Pass 1: 180 subtle slow-twinkling champagne-gold & warm ivory stardust motes
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
      disableAllAttribs();
      gl.useProgram(starP.prog);
      gl.bindBuffer(gl.ARRAY_BUFFER, starBuf.b);
      gl.enableVertexAttribArray(starLoc.aStarPos);
      gl.vertexAttribPointer(starLoc.aStarPos, 3, gl.FLOAT, false, 24, 0);
      gl.enableVertexAttribArray(starLoc.aStarMeta);
      gl.vertexAttribPointer(starLoc.aStarMeta, 3, gl.FLOAT, false, 24, 12);
      gl.uniform1f(starLoc.uT, t);
      gl.uniform1f(starLoc.uAsp, asp);
      gl.uniform1f(starLoc.uDpr, DPR);
      gl.uniform1f(starLoc.uParallaxX, -ay * 0.32);
      gl.uniform1f(starLoc.uParallaxY, ax * 0.28);
      gl.uniform1f(starLoc.uFall, 0.0);
      gl.uniform1f(starLoc.uWilt, cur.wilt);
      gl.uniform1f(starLoc.uShiftX, cur.offsetX);
      gl.uniform1f(starLoc.uShiftY, cur.offsetY);
      gl.drawArrays(gl.POINTS, 0, starBuf.n);

      // Slow-falling silver-lavender stardust motes during 'friends' wilt
      if (cur.wilt > 0.02) {
        gl.bindBuffer(gl.ARRAY_BUFFER, fallBuf.b);
        gl.vertexAttribPointer(starLoc.aStarPos, 3, gl.FLOAT, false, 24, 0);
        gl.vertexAttribPointer(starLoc.aStarMeta, 3, gl.FLOAT, false, 24, 12);
        gl.uniform1f(starLoc.uFall, 1.0);
        gl.drawArrays(gl.POINTS, 0, fallBuf.n);
      }

      // Pass 2: 3D Point-Lines Lily Bouquet
      disableAllAttribs();
      gl.useProgram(lilyP.prog);
      gl.enable(gl.DEPTH_TEST);
      gl.depthFunc(gl.LEQUAL);

      gl.uniformMatrix3fv(U.uR, false, R);
      gl.uniform1f(U.uT, tw);
      gl.uniform1f(U.uAsp, asp);
      const baseF = Math.min(6 / 2.08, (6 * asp) / 1.85);
      gl.uniform1f(U.uF, isDesktop ? baseF * 0.94 : baseF * 0.88);
      gl.uniform1f(U.uPs, Math.max(1.8, (Math.min(canvas.height, canvas.width * 1.2) / 900) * 2.65));
      gl.uniform1f(U.uHair, 1.0 + 0.45 * Math.sin(tw * 0.55));
      gl.uniform1f(U.uOffsetX, cur.offsetX);
      gl.uniform1f(U.uOffsetY, cur.offsetY);
      gl.uniform1f(U.uRoyalMix, cur.royalMix);
      gl.uniform1f(U.uFriendsMix, cur.friendsMix);
      gl.uniform1f(U.uWilt, cur.wilt);
      gl.uniform1f(U.uGlowPass, 0.0);

      // 2A. Glowing circular point-cloud petals, stamens, stems & leaves
      gl.disable(gl.BLEND);
      gl.depthMask(true);
      gl.uniform1f(U.uIsPoint, 1.0);
      gl.uniform1f(U.uAlpha, 1.0);
      gl.uniform1f(U.uBias, 0.0);
      bindLilyBuf(B.pts);
      gl.drawArrays(gl.POINTS, 0, B.pts.n);

      // 2A'. Soft additive emerald luminous halo on stems, leaves & green bud calyx
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
      gl.depthMask(false);
      gl.uniform1f(U.uGlowPass, 1.0);
      gl.uniform1f(U.uAlpha, 0.055);
      gl.drawArrays(gl.POINTS, 0, B.pts.n);
      gl.uniform1f(U.uGlowPass, 0.0);

      // 2B. Strictly horizontal airy edge-faded gossamer silk lines + shimmering petal cilia
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.depthMask(false);
      gl.uniform1f(U.uIsPoint, 0.0);
      gl.uniform1f(U.uAlpha, 0.20);
      bindLilyBuf(B.conn);
      gl.drawArrays(gl.LINES, 0, B.conn.n);

      gl.uniform1f(U.uAlpha, 0.72);
      gl.uniform1f(U.uBias, 0.004);
      bindLilyBuf(B.hair);
      gl.drawArrays(gl.LINES, 0, B.hair.n);
    };

    rafId = window.requestAnimationFrame(frameLoop);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
      gl.deleteBuffer(bgBuf.b);
      gl.deleteBuffer(starBuf.b);
      gl.deleteBuffer(fallBuf.b);
      gl.deleteBuffer(B.pts.b);
      gl.deleteBuffer(B.hair.b);
      gl.deleteBuffer(B.conn.b);
      gl.deleteShader(bgP.vs);
      gl.deleteShader(bgP.fs);
      gl.deleteProgram(bgP.prog);
      gl.deleteShader(starP.vs);
      gl.deleteShader(starP.fs);
      gl.deleteProgram(starP.prog);
      gl.deleteShader(lilyP.vs);
      gl.deleteShader(lilyP.fs);
      gl.deleteProgram(lilyP.prog);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      className="fixed inset-0 z-10 block h-full w-full cursor-grab bg-[#05030B]"
      style={{ touchAction: 'none' }}
      aria-hidden="true"
    />
  );
}
