import React, { useEffect, useRef } from 'react';

const TAU = Math.PI * 2;

const MOOD_PRESETS = {
  waiting: {
    // Soft ivory-blush & rose petals + luminous emerald stems/leaves
    petalMult: [1.08, 1.04, 1.08],
    petalAdd: [0.06, 0.04, 0.05],
    leafMult: [0.55, 1.65, 1.15],
    leafAdd: [0.0, 0.14, 0.07],
    connTint: [0.96, 0.88, 0.92],
    glowBoost: 1.06,
    desat: 0.0,
  },
  yes: {
    // Radiant warm champagne-gold & rose-blush bloom shimmer
    petalMult: [1.18, 1.12, 0.94],
    petalAdd: [0.16, 0.11, 0.02],
    leafMult: [0.72, 1.52, 0.96],
    leafAdd: [0.05, 0.12, 0.04],
    connTint: [1.0, 0.86, 0.66],
    glowBoost: 1.22,
    desat: 0.0,
  },
  booking: {
    // Warm champagne-gold & rose-blush shimmer for Future Chapter boarding pass
    petalMult: [1.20, 1.14, 0.92],
    petalAdd: [0.18, 0.12, 0.02],
    leafMult: [0.70, 1.48, 0.94],
    leafAdd: [0.05, 0.11, 0.03],
    connTint: [1.0, 0.85, 0.64],
    glowBoost: 1.20,
    desat: 0.0,
  },
  friends: {
    // Calm serene pearl-ivory & midnight starlight
    petalMult: [0.96, 0.98, 1.12],
    petalAdd: [0.10, 0.12, 0.18],
    leafMult: [0.68, 1.04, 1.04],
    leafAdd: [0.04, 0.08, 0.10],
    connTint: [0.80, 0.86, 1.0],
    glowBoost: 1.04,
    desat: 0.72,
  },
};

// Module-level geometry cache so navigating between Question <-> Booking or remounting takes 0ms
let cachedGeometry = null;

/**
 * Generates the authentic Kenzamn/lily glowing point-lines botanical bouquet
 * with an extra per-vertex zone attribute (0 = flower/stamen/bud, 1 = stem/leaf, 2 = gossamer lines).
 */
function getOrBuildLilyGeometry(isCompactDevice) {
  const tierKey = isCompactDevice ? 'compact' : 'full';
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

  // Refined ivory-blush & emerald-adapted Kenzamn/lily base palette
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
    const zone = mode === 'leaf' ? 1.0 : 0.0;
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

      if (mode !== 'leaf' && (front || mode === 'wilt')) {
        const w = S.width(u);
        for (let s = 0; s < spots.length; s += 1) {
          const sp = spots[s];
          const du = (u - sp[0]) * o.L;
          const dv = (v - sp[1]) * w;
          if (du * du * 0.5 + dv * dv < sp[2] * sp[2]) {
            c = mix3(c, C.deep, mode === 'lily' ? 0.85 : 0.5);
            break;
          }
        }
      }

      const diff = Math.max(0, n[0] * LIGHT[0] + n[1] * LIGHT[1] + n[2] * LIGHT[2]);
      let sh = (0.40 + 0.78 * diff) * (0.58 + 0.42 * smooth(0, 0.3, u)) * (0.84 + 0.3 * rand());
      if (rand() < 0.045) sh *= 1.48; // sparkle grains
      c = [Math.min(1, c[0] * sh), Math.min(1, c[1] * sh), Math.min(1, c[2] * sh)];
      put(PTS, W, c, [0, 0, 0], rand(), 0, zone);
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
      put(HAIR, W, base, V, seed, 0, zone);
      put(HAIR, W, tip, V, seed, 1, zone);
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
          [0, 0, 0],
          rand(),
          0,
          0.0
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
        put(PTS, fr.pt(p), c, [0, 0, 0], rand(), 0, 0.0);
      }
    }
  };

  const mainN = isCompactDevice ? 9200 : 12800;
  const wiltN = isCompactDevice ? 6200 : 8200;
  const leafN = isCompactDevice ? 4600 : 6200;
  const budN = isCompactDevice ? 6200 : 8200;
  const stemN = isCompactDevice ? 3000 : 4000;
  const connTarget = isCompactDevice ? 4200 : 5800;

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
      put(PTS, p, c.map((x) => Math.min(1, x * sh)), [0, 0, 0], rand(), 0, 0.0);
      if (i % 14 === 0) surfSamples.push(p);
      if (i % 24 === 0) {
        const d = fr
          .dir(norm([Math.cos(th) + rnd(-0.4, 0.4), Math.sin(th) + rnd(-0.4, 0.4), rnd(-0.3, 0.5)]))
          .map((x) => x * L * rnd(0.02, 0.05));
        const seed = rand();
        put(HAIR, p, [0.92, 0.88, 0.62], d, seed, 0, 0.0);
        put(HAIR, p, [1, 0.98, 0.88], d, seed, 1, 0.0);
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
      put(PTS, p, [0.14 * sh, 0.52 * sh, 0.26 * sh], [0, 0, 0], rand(), 0, 1.0);
      if (i % 40 === 0) surfSamples.push(p);
    }
  };

  // Assemble the full Kenzamn/lily bouquet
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

  // Delicate horizontal gossamer connecting lines
  const bins = new Map();
  const bh = 0.022;
  surfSamples.forEach((p, i) => {
    const k = Math.floor(p[1] / bh);
    if (!bins.has(k)) bins.set(k, []);
    bins.get(k).push(i);
  });
  let made = 0;
  let guard = 0;
  while (made < connTarget && guard < 180000) {
    guard += 1;
    const a = surfSamples[(rand() * surfSamples.length) | 0];
    const row = bins.get(Math.floor(a[1] / bh) + ((rand() * 3) | 0) - 1);
    if (!row) continue;
    const b = surfSamples[row[(rand() * row.length) | 0]];
    const dx = Math.abs(a[0] - b[0]);
    if (dx < 0.25 || dx > 1.3) continue;
    const z = Math.min(a[2], b[2]) - rnd(0.2, 0.5);
    const g = rnd(0.32, 0.92);
    const col = [g, g * 0.95, g * 0.93];
    put(CONN, [a[0], a[1], z], col, [0, 0, 0], rand(), 0, 2.0);
    put(CONN, [b[0], b[1], z], col, [0, 0, 0], rand(), 0, 2.0);
    made += 1;
  }

  cachedGeometry = {
    tierKey,
    ptsArr: new Float32Array(PTS),
    ptsCount: PTS.length / 12,
    hairArr: new Float32Array(HAIR),
    hairCount: HAIR.length / 12,
    connArr: new Float32Array(CONN),
    connCount: CONN.length / 12,
  };
  return cachedGeometry;
}

const VERTEX_SHADER_SRC = `
attribute vec3 aPos;
attribute vec3 aCol;
attribute vec3 aVec;
attribute vec3 aSFZ; // x = seed, y = tipFlag, z = zone (0=petal, 1=leaf/stem, 2=conn)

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
uniform vec3 uPetalMult;
uniform vec3 uPetalAdd;
uniform vec3 uLeafMult;
uniform vec3 uLeafAdd;
uniform vec3 uConnTint;
uniform float uGlowBoost;
uniform float uDesat;

varying vec4 vC;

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
  p += 0.042 * flow(p, uT);                                                                // slow breathing wobble
  p += 0.011 * flow(p * 3.7 + 4.0, uT * 1.9);                                              // surface ripple
  p += 0.0032 * vec3(sin(uT * 2.3 + s * 90.0), cos(uT * 2.9 + s * 70.0), sin(uT * 1.7 + s * 50.0)); // grain shimmer

  vec3 hv = aVec * uHair * (0.7 + 0.5 * sin(uT * 1.4 + s * 40.0));
  hv += length(aVec) * 0.4 * vec3(sin(uT * 2.1 + s * 61.0), cos(uT * 1.7 + s * 47.0), sin(uT * 1.3 + s * 29.0));
  p += tip * hv;

  vec3 q = uR * p;
  float w = 6.0 - q.z;

  float ndcX = (q.x * uF / uAsp) + uOffsetX * w;
  float ndcY = ((q.y + 0.20) * uF) + uOffsetY * w;
  gl_Position = vec4(ndcX, ndcY, (-q.z * 0.15 - uBias) * w, w);
  gl_PointSize = uPs * 6.0 / w;

  vec3 col = aCol;
  float luma = dot(col, vec3(0.299, 0.587, 0.114));
  if (zone < 0.5) {
    col = mix(col, vec3(luma), uDesat);
    col = clamp((col * uPetalMult + uPetalAdd) * uGlowBoost, 0.0, 1.0);
  } else if (zone < 1.5) {
    col = mix(col, vec3(luma), uDesat * 0.65);
    col = clamp((col * uLeafMult + uLeafAdd), 0.0, 1.0);
  } else {
    col = clamp(col * uConnTint * uGlowBoost, 0.0, 1.0);
  }

  vC = vec4(col, uAlpha * (1.0 - 0.45 * tip));
}
`;

const FRAGMENT_SHADER_SRC = `
precision mediump float;
uniform float uIsPoint;
varying vec4 vC;

void main() {
  if (uIsPoint > 0.5) {
    vec2 d = gl_PointCoord - 0.5;
    float r2 = dot(d, d);
    if (r2 > 0.25) discard;
    float soft = 1.0 - smoothstep(0.14, 0.25, r2);
    gl_FragColor = vec4(vC.rgb, vC.a * soft);
  } else {
    gl_FragColor = vC;
  }
}
`;

/**
 * Interactive WebGL Point-Lines Lily Backdrop adapted from Kenzamn/lily.
 * Supports smooth mood color transitions, responsive split-stage framing,
 * inertial mouse/touch drag rotation, and strict WebGL cleanup on unmount.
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

    const vs = compileShader(gl.VERTEX_SHADER, VERTEX_SHADER_SRC);
    const fs = compileShader(gl.FRAGMENT_SHADER, FRAGMENT_SHADER_SRC);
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
    gl.useProgram(prog);

    const loc = {
      aPos: gl.getAttribLocation(prog, 'aPos'),
      aCol: gl.getAttribLocation(prog, 'aCol'),
      aVec: gl.getAttribLocation(prog, 'aVec'),
      aSFZ: gl.getAttribLocation(prog, 'aSFZ'),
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
      'uPetalMult',
      'uPetalAdd',
      'uLeafMult',
      'uLeafAdd',
      'uConnTint',
      'uGlowBoost',
      'uDesat',
      'uIsPoint',
    ].forEach((name) => {
      U[name] = gl.getUniformLocation(prog, name);
    });

    const isCompact = window.innerWidth < 768;
    const geom = getOrBuildLilyGeometry(isCompact);

    const makeBuf = (typedArr, count) => {
      const b = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, b);
      gl.bufferData(gl.ARRAY_BUFFER, typedArr, gl.STATIC_DRAW);
      return { b, n: count };
    };

    const B = {
      pts: makeBuf(geom.ptsArr, geom.ptsCount),
      hair: makeBuf(geom.hairArr, geom.hairCount),
      conn: makeBuf(geom.connArr, geom.connCount),
    };

    const bindBuf = (o) => {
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
    const initPreset = MOOD_PRESETS[moodRef.current] || MOOD_PRESETS.waiting;
    const cur = {
      petalMult: [...initPreset.petalMult],
      petalAdd: [...initPreset.petalAdd],
      leafMult: [...initPreset.leafMult],
      leafAdd: [...initPreset.leafAdd],
      connTint: [...initPreset.connTint],
      glowBoost: initPreset.glowBoost,
      desat: initPreset.desat,
      offsetX: W >= 1024 ? (layoutRef.current === 'booking' ? -0.34 : -0.38) : 0.0,
      offsetY: W >= 1024 ? 0.0 : layoutRef.current === 'booking' ? 0.24 : 0.34,
    };

    const lerp3 = (arr, target, k) => {
      arr[0] += (target[0] - arr[0]) * k;
      arr[1] += (target[1] - arr[1]) * k;
      arr[2] += (target[2] - arr[2]) * k;
    };

    let t = 0;
    let last = performance.now();
    let rafId = 0;

    const frameLoop = (now) => {
      rafId = window.requestAnimationFrame(frameLoop);
      const dt = Math.min(0.05, (now - last) / 1000);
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

      // Smooth mood palette & responsive framing interpolation
      const targetPreset = MOOD_PRESETS[moodRef.current] || MOOD_PRESETS.waiting;
      const kMood = Math.min(1, dt * 3.4);
      lerp3(cur.petalMult, targetPreset.petalMult, kMood);
      lerp3(cur.petalAdd, targetPreset.petalAdd, kMood);
      lerp3(cur.leafMult, targetPreset.leafMult, kMood);
      lerp3(cur.leafAdd, targetPreset.leafAdd, kMood);
      lerp3(cur.connTint, targetPreset.connTint, kMood);
      cur.glowBoost += (targetPreset.glowBoost - cur.glowBoost) * kMood;
      cur.desat += (targetPreset.desat - cur.desat) * kMood;

      const isDesktop = W >= 1024;
      const targetOffX = isDesktop ? (layoutRef.current === 'booking' ? -0.34 : -0.38) : 0.0;
      const targetOffY = isDesktop ? 0.0 : layoutRef.current === 'booking' ? 0.24 : 0.34;
      cur.offsetX += (targetOffX - cur.offsetX) * kMood;
      cur.offsetY += (targetOffY - cur.offsetY) * kMood;

      const ay = Math.sin(t * 0.23) * 0.10 + ctrl.hoverX * 0.20 + ctrl.dragYaw;
      const ax = Math.sin(t * 0.17 + 1) * 0.04 + ctrl.hoverY * 0.12 + ctrl.dragPitch;
      const cy = Math.cos(ay);
      const sy = Math.sin(ay);
      const cx = Math.cos(ax);
      const sx = Math.sin(ax);
      const R = [cy, sx * sy, -cx * sy, 0, cx, sx, sy, -sx * cy, cx * cy];

      const asp = canvas.width / Math.max(canvas.height, 1);

      gl.depthMask(true);
      // Deep midnight-black velvet backdrop (#06040D)
      gl.clearColor(0.0235, 0.0157, 0.051, 1.0);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.enable(gl.DEPTH_TEST);
      gl.depthFunc(gl.LEQUAL);

      gl.uniformMatrix3fv(U.uR, false, R);
      gl.uniform1f(U.uT, t);
      gl.uniform1f(U.uAsp, asp);
      const baseF = Math.min(6 / 2.08, (6 * asp) / 1.85);
      gl.uniform1f(U.uF, isDesktop ? baseF * 0.94 : baseF * 0.88);
      gl.uniform1f(U.uPs, Math.max(1.8, (Math.min(canvas.height, canvas.width * 1.2) / 900) * 2.65));
      gl.uniform1f(U.uHair, 1.0 + 0.45 * Math.sin(t * 0.55));
      gl.uniform1f(U.uOffsetX, cur.offsetX);
      gl.uniform1f(U.uOffsetY, cur.offsetY);
      gl.uniform3fv(U.uPetalMult, cur.petalMult);
      gl.uniform3fv(U.uPetalAdd, cur.petalAdd);
      gl.uniform3fv(U.uLeafMult, cur.leafMult);
      gl.uniform3fv(U.uLeafAdd, cur.leafAdd);
      gl.uniform3fv(U.uConnTint, cur.connTint);
      gl.uniform1f(U.uGlowBoost, cur.glowBoost);
      gl.uniform1f(U.uDesat, cur.desat);

      // 1. Glowing circular point-cloud petals, stamens, stems & leaves
      gl.disable(gl.BLEND);
      gl.depthMask(true);
      gl.uniform1f(U.uIsPoint, 1.0);
      gl.uniform1f(U.uAlpha, 1.0);
      gl.uniform1f(U.uBias, 0.0);
      bindBuf(B.pts);
      gl.drawArrays(gl.POINTS, 0, B.pts.n);

      // 2. Delicate gossamer connecting lines + shimmering petal cilia
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.depthMask(false);
      gl.uniform1f(U.uIsPoint, 0.0);
      gl.uniform1f(U.uAlpha, 0.22);
      bindBuf(B.conn);
      gl.drawArrays(gl.LINES, 0, B.conn.n);

      gl.uniform1f(U.uAlpha, 0.72);
      gl.uniform1f(U.uBias, 0.004);
      bindBuf(B.hair);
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
      gl.deleteBuffer(B.pts.b);
      gl.deleteBuffer(B.hair.b);
      gl.deleteBuffer(B.conn.b);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      gl.deleteProgram(prog);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      className="fixed inset-0 z-10 block h-full w-full cursor-grab bg-[#06040D]"
      style={{ touchAction: 'none' }}
      aria-hidden="true"
    />
  );
}
