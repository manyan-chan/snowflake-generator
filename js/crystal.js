/*
 * Mathematical Nakaya snow-crystal generator.
 * Produces a pure, deterministic vector specification in normalized radius [-1, 1]
 * with exact 6-fold dihedral (D6) symmetry so Canvas 2D and SVG export match 1:1.
 */
(function (root) {
  'use strict';

  const COS60 = 0.5;
  const SIN60 = Math.sqrt(3) / 2;

  const ARCHETYPES = {
    dendrite: {
      id: 'dendrite',
      label: 'Stellar Dendrite',
      temp: '−15 °C',
      note: 'Classic six-armed dendritic growth in humid cloud air.'
    },
    fern: {
      id: 'fern',
      label: 'Fernlike Stellar',
      temp: '−14 °C',
      note: 'Dense, feathery secondary needles formed under high supersaturation.'
    },
    sectored: {
      id: 'sectored',
      label: 'Sectored Plate',
      temp: '−12 °C',
      note: 'Broad faceted sectors with etched hexagonal growth rings.'
    },
    prism: {
      id: 'prism',
      label: 'Hexagonal Prism',
      temp: '−18 °C',
      note: 'Architectural nested plates with crisp geometric ridges.'
    },
    double: {
      id: 'double',
      label: 'Double Plate Star',
      temp: '−16 °C',
      note: 'Sculpted inner star bridged to broad outer crystal facets.'
    },
    broad: {
      id: 'broad',
      label: 'Broad-Branched Star',
      temp: '−13 °C',
      note: 'Wide arrowhead arms etched with delicate interior channels.'
    }
  };

  const ARCHETYPE_IDS = Object.keys(ARCHETYPES);

  function hexPoints(radius, rotation) {
    const rot = rotation || 0;
    const pts = [];
    for (let i = 0; i < 6; i++) {
      const a = rot + (Math.PI / 3) * i;
      pts.push([Math.cos(a) * radius, Math.sin(a) * radius]);
    }
    return pts;
  }

  // Symmetric blade polygon along a ray starting at (x0, y0) with angle theta.
  function bladePoly(x0, y0, len, wStart, wMid, wEnd, theta, taperAt) {
    const c = Math.cos(theta);
    const s = Math.sin(theta);
    const nx = -s;
    const ny = c;
    const mid = taperAt !== undefined ? taperAt : 0.42;
    const xm = x0 + c * len * mid;
    const ym = y0 + s * len * mid;
    const x1 = x0 + c * len;
    const y1 = y0 + s * len;
    const xTip = x0 + c * (len + wEnd * 1.15);
    const yTip = y0 + s * (len + wEnd * 1.15);

    const pts = [
      [x0 + nx * wStart, y0 + ny * wStart],
      [xm + nx * wMid, ym + ny * wMid],
      [x1 + nx * wEnd, y1 + ny * wEnd],
      [xTip, yTip],
      [x1 - nx * wEnd, y1 - ny * wEnd],
      [xm - nx * wMid, ym - ny * wMid],
      [x0 - nx * wStart, y0 - ny * wStart]
    ];
    return pts;
  }

  // Diamond/kite polygon centered along angle theta starting at (x0, y0).
  function kitePoly(x0, y0, len, width, peakPos, theta) {
    const c = Math.cos(theta);
    const s = Math.sin(theta);
    const nx = -s;
    const ny = c;
    const xp = x0 + c * len * peakPos;
    const yp = y0 + s * len * peakPos;
    const x1 = x0 + c * len;
    const y1 = y0 + s * len;
    return [
      [x0, y0],
      [xp + nx * width, yp + ny * width],
      [x1, y1],
      [xp - nx * width, yp - ny * width]
    ];
  }

  function mirrorPts(pts) {
    return pts.map(function (p) {
      return [p[0], -p[1]];
    });
  }

  function resolveArchetype(rng, requestedType) {
    if (requestedType && requestedType !== 'auto' && ARCHETYPES[requestedType]) {
      return requestedType;
    }
    // Weighted pick favoring visually iconic morphologies.
    const weights = [
      ['dendrite', 0.24],
      ['fern', 0.20],
      ['sectored', 0.18],
      ['double', 0.15],
      ['broad', 0.13],
      ['prism', 0.10]
    ];
    const r = rng.next();
    let acc = 0;
    for (let i = 0; i < weights.length; i++) {
      acc += weights[i][1];
      if (r <= acc) return weights[i][0];
    }
    return ARCHETYPE_IDS[0];
  }

  // Adds a tapered central shaft and its beveled ridge highlight.
  function pushMainArm(armPolys, armLines, startR, endR, wBase, wMid, wTip, ridgeAlpha, opacity) {
    armPolys.push({
      pts: bladePoly(startR, 0, endR - startR, wBase, wMid, wTip, 0, 0.55),
      role: 'facet',
      alpha: opacity !== undefined ? opacity : 0.78,
      stroke: true,
      strokeAlpha: 0.75,
      strokeWidth: 0.0045,
      order: startR
    });
    // Bevel highlight on +y half
    armPolys.push({
      pts: [
        [startR, 0],
        [startR + (endR - startR) * 0.55, wMid * 0.92],
        [endR, 0]
      ],
      role: 'highlight',
      alpha: 0.16,
      stroke: false,
      order: startR + 0.02
    });
    // Central spine ridge line
    armLines.push({
      x1: startR,
      y1: 0,
      x2: endR,
      y2: 0,
      width: Math.max(0.0032, wBase * 0.24),
      alpha: ridgeAlpha !== undefined ? ridgeAlpha : 0.92,
      role: 'ridge',
      order: startR
    });
  }

  // Adds a pair of mirrored 60° branches (and optional tertiary twigs).
  function pushBranchPair(armPolys, armLines, counters, opts) {
    const x = opts.x;
    const len = opts.len;
    const angle = opts.angle || Math.PI / 3;
    const width = opts.width;
    const alpha = opts.alpha !== undefined ? opts.alpha : 0.78;
    const shape = opts.shape || 'blade';
    const subCount = opts.subCount || 0;
    const subScale = opts.subScale || 0.45;
    const order = x + len * 0.5;

    let poly;
    if (shape === 'kite') {
      poly = kitePoly(x, 0, len, width, opts.peakPos || 0.48, angle);
    } else if (shape === 'needle') {
      poly = bladePoly(x, 0, len, width * 0.78, width * 0.58, width * 0.18, angle, 0.35);
    } else {
      poly = bladePoly(x, 0, len, width * 0.72, width, width * 0.26, angle, 0.48);
    }

    const xEnd = x + Math.cos(angle) * len;
    const yEnd = Math.sin(angle) * len;

    [1, -1].forEach(function (side) {
      const p = side === 1 ? poly : mirrorPts(poly);
      armPolys.push({
        pts: p,
        role: opts.role || 'facet',
        alpha: alpha,
        stroke: true,
        strokeAlpha: opts.strokeAlpha !== undefined ? opts.strokeAlpha : 0.68,
        strokeWidth: opts.strokeWidth || 0.0034,
        order: order
      });
      armLines.push({
        x1: x,
        y1: 0,
        x2: xEnd,
        y2: yEnd * side,
        width: Math.max(0.0024, width * 0.22),
        alpha: Math.min(0.95, alpha + 0.12),
        role: 'ridge',
        order: order
      });
      counters.branches += 1;

      if (subCount > 0 && len > 0.08) {
        const subAngles = [angle - Math.PI / 3, angle + Math.PI / 3];
        for (let s = 1; s <= subCount; s++) {
          const frac = s / (subCount + 0.85);
          const sx = x + Math.cos(angle) * len * frac;
          const sy = Math.sin(angle) * len * frac * side;
          const sl = len * subScale * (1.05 - frac * 0.62);
          const sw = width * 0.52;
          if (sl < 0.025) continue;

          subAngles.forEach(function (baseAngle) {
            const ang = side === 1 ? baseAngle : -baseAngle;
            // Keep twigs oriented generally outward so silhouettes stay crisp.
            const twig = bladePoly(sx, sy, sl, sw * 0.6, sw * 0.72, sw * 0.16, ang, 0.42);
            armPolys.push({
              pts: twig,
              role: 'sub',
              alpha: alpha * 0.84,
              stroke: true,
              strokeAlpha: 0.46,
              strokeWidth: 0.0022,
              order: order + sl * 0.4
            });
            counters.branches += 1;
          });
        }
      }
    });
  }

  function pushPlateNode(armPolys, armLines, centerX, radius, alpha, hollow) {
    const pts = hexPoints(radius, 0).map(function (pt) {
      return [pt[0] + centerX, pt[1]];
    });
    armPolys.push({
      pts: pts,
      role: 'plate',
      alpha: alpha,
      stroke: true,
      strokeAlpha: 0.82,
      strokeWidth: 0.004,
      order: centerX
    });
    if (hollow && radius > 0.045) {
      const inner = hexPoints(radius * 0.54, 0).map(function (pt) {
        return [pt[0] + centerX, pt[1]];
      });
      armPolys.push({
        pts: inner,
        role: 'void',
        alpha: 0.52,
        stroke: true,
        strokeAlpha: 0.35,
        strokeWidth: 0.0025,
        order: centerX + 0.01
      });
    }
    armLines.push({
      x1: centerX - radius * 0.85,
      y1: 0,
      x2: centerX + radius * 0.85,
      y2: 0,
      width: 0.0028,
      alpha: 0.55,
      role: 'etch',
      order: centerX + 0.02
    });
  }

  function pushTipCrown(armPolys, armLines, counters, tipX, style, size, alpha) {
    if (style === 'diamond') {
      armPolys.push({
        pts: kitePoly(tipX - size * 0.72, 0, size * 1.12, size * 0.48, 0.56, 0),
        role: 'plate',
        alpha: alpha,
        stroke: true,
        strokeAlpha: 0.9,
        strokeWidth: 0.0038,
        order: 0.92
      });
    } else if (style === 'hex') {
      pushPlateNode(armPolys, armLines, tipX - size * 0.12, size * 0.58, alpha, size > 0.12);
    } else if (style === 'trident') {
      pushBranchPair(armPolys, armLines, counters, {
        x: tipX - size * 0.52,
        len: size * 0.72,
        width: size * 0.14,
        angle: Math.PI / 3,
        shape: 'needle',
        alpha: alpha * 0.92
      });
      armPolys.push({
        pts: kitePoly(tipX - size * 0.6, 0, size * 0.92, size * 0.22, 0.45, 0),
        role: 'facet',
        alpha: alpha,
        stroke: true,
        strokeAlpha: 0.85,
        strokeWidth: 0.0032,
        order: 0.93
      });
    } else {
      // Classic faceted spearhead
      armPolys.push({
        pts: kitePoly(tipX - size * 0.75, 0, size * 1.05, size * 0.34, 0.46, 0),
        role: 'facet',
        alpha: alpha,
        stroke: true,
        strokeAlpha: 0.88,
        strokeWidth: 0.0034,
        order: 0.92
      });
    }
  }

  function generateCrystal(seed, options) {
    const PRNG = root.Snowflake.PRNG;
    const opts = options || {};
    const detail = PRNG.clampDetail(opts.detail !== undefined ? opts.detail : PRNG.DEFAULT_DETAIL);
    const rng = PRNG.createRng(seed);
    const archetypeId = resolveArchetype(rng, opts.type);
    const meta = ARCHETYPES[archetypeId];
    const detailNorm = (detail - 1) / (PRNG.MAX_DETAIL - 1); // 0..1

    const hexLayers = [];
    const armPolys = [];
    const armLines = [];
    const counters = { branches: 0 };

    // Global crystal tuning derived strictly from seed.
    const maxRadius = rng.range(0.84, 0.93);
    const rotationOffset = rng.chance(0.5) ? 0 : Math.PI / 6; // point-up or flat-up orientation base
    const fineJitter = rng.range(0.92, 1.06);

    // 1. Central nucleus + concentric hexagonal growth rings.
    const coreRadius = rng.range(0.085, 0.165) * (archetypeId === 'prism' || archetypeId === 'sectored' ? 1.25 : 1.0);
    hexLayers.push({
      radius: coreRadius * 0.42,
      rotation: 0,
      role: 'nucleus',
      fillAlpha: 0.92,
      strokeAlpha: 0.95,
      strokeWidth: 0.0045,
      order: 0
    });
    hexLayers.push({
      radius: coreRadius,
      rotation: 0,
      role: 'plate',
      fillAlpha: rng.range(0.24, 0.44),
      strokeAlpha: 0.86,
      strokeWidth: 0.0048,
      order: 0.05
    });

    const ringCount = (archetypeId === 'prism' || archetypeId === 'sectored')
      ? rng.int(2, 3)
      : rng.int(1, 2);

    for (let r = 1; r <= ringCount; r++) {
      const frac = r / (ringCount + 0.35);
      const rad = coreRadius * (1 + frac * rng.range(0.55, 1.45));
      hexLayers.push({
        radius: rad,
        rotation: 0,
        role: r % 2 === 1 ? 'ring' : 'plate',
        fillAlpha: r % 2 === 1 ? 0.0 : rng.range(0.10, 0.24),
        strokeAlpha: rng.range(0.45, 0.78),
        strokeWidth: rng.range(0.0028, 0.0046),
        order: rad * 0.75
      });
    }

    // 2. Archetype-specific primary arms, secondary branches, and plate ornaments.
    if (archetypeId === 'dendrite') {
      const shaftBase = rng.range(0.022, 0.036);
      const shaftTip = rng.range(0.008, 0.015);
      pushMainArm(armPolys, armLines, coreRadius * 0.55, maxRadius * 0.92, shaftBase, shaftBase * 0.78, shaftTip, 0.95, 0.82);

      const branchCount = Math.round(4 + detailNorm * 4 + rng.range(-0.6, 1.0));
      const startFrac = rng.range(0.24, 0.34);
      const endFrac = rng.range(0.76, 0.84);
      const envelopePeak = rng.range(0.42, 0.58);
      const maxBranchLen = rng.range(0.28, 0.42) * fineJitter;
      const shape = rng.pick(['blade', 'needle', 'blade']);

      for (let i = 0; i < branchCount; i++) {
        const t = branchCount === 1 ? 0.5 : i / (branchCount - 1);
        const pos = maxRadius * (startFrac + (endFrac - startFrac) * t);
        // Smooth hexagonal star envelope.
        const distFromPeak = Math.abs(t - envelopePeak) / Math.max(envelopePeak, 1 - envelopePeak);
        const env = Math.max(0.24, 1 - Math.pow(distFromPeak, 1.35) * 0.76);
        const jitter = rng.range(0.86, 1.12);
        const maxAllowed = Math.min((maxRadius - pos) * 1.12, 0.46);
        const len = Math.min(maxAllowed, maxBranchLen * env * jitter);
        const w = rng.range(0.012, 0.023) * (0.72 + env * 0.35);
        const subCount = (len > 0.14 && detail >= 3) ? Math.min(3, Math.round(1 + detailNorm * 2 * env)) : 0;

        pushBranchPair(armPolys, armLines, counters, {
          x: pos,
          len: len,
          width: w,
          angle: Math.PI / 3,
          shape: shape,
          subCount: subCount,
          subScale: rng.range(0.36, 0.50),
          alpha: rng.range(0.68, 0.88)
        });
      }

      if (rng.chance(0.55)) {
        pushPlateNode(armPolys, armLines, maxRadius * rng.range(0.24, 0.38), rng.range(0.055, 0.088), 0.38, true);
      }

      pushTipCrown(armPolys, armLines, counters, maxRadius, rng.pick(['spear', 'trident', 'diamond']), rng.range(0.09, 0.14), 0.84);
    } else if (archetypeId === 'fern') {
      const shaftBase = rng.range(0.020, 0.032);
      pushMainArm(armPolys, armLines, coreRadius * 0.5, maxRadius * 0.94, shaftBase, shaftBase * 0.72, 0.008, 0.95, 0.86);

      const branchCount = Math.round(8 + detailNorm * 7 + rng.range(-1, 1.5));
      const startFrac = rng.range(0.18, 0.25);
      const endFrac = rng.range(0.84, 0.90);
      const maxBranchLen = rng.range(0.27, 0.38);

      for (let i = 0; i < branchCount; i++) {
        const t = i / (branchCount - 1);
        const pos = maxRadius * (startFrac + (endFrac - startFrac) * t);
        const wave = 0.88 + 0.16 * Math.sin(t * Math.PI * 3 + rng.next() * 0.8);
        const env = Math.sin(Math.pow(t, 0.82) * Math.PI * 0.92 + 0.18);
        const len = Math.min((maxRadius - pos) * 1.15, maxBranchLen * env * wave * rng.range(0.88, 1.08));
        if (len < 0.045) continue;

        const w = rng.range(0.009, 0.015) * (0.75 + env * 0.35);
        const subCount = (len > 0.12 && detail >= 4 && i % 2 === 0) ? Math.min(3, Math.round(detailNorm * 2.4)) : 0;

        pushBranchPair(armPolys, armLines, counters, {
          x: pos,
          len: len,
          width: w,
          angle: Math.PI / 3,
          shape: 'needle',
          subCount: subCount,
          subScale: 0.34,
          alpha: rng.range(0.62, 0.84),
          strokeAlpha: 0.56
        });
      }

      pushTipCrown(armPolys, armLines, counters, maxRadius, rng.pick(['trident', 'spear']), rng.range(0.08, 0.115), 0.82);
    } else if (archetypeId === 'sectored') {
      const innerPlateR = maxRadius * rng.range(0.32, 0.44);
      const outerPlateR = maxRadius * rng.range(0.56, 0.72);

      hexLayers.push({
        radius: innerPlateR,
        rotation: 0,
        role: 'plate',
        fillAlpha: rng.range(0.18, 0.30),
        strokeAlpha: 0.82,
        strokeWidth: 0.0052,
        order: 0.28
      });

      // Broad faceted sector plates along each arm axis.
      const shoulderX = outerPlateR * rng.range(0.72, 0.85);
      const shoulderW = rng.range(0.16, 0.24);
      const sectorPts = [
        [coreRadius * 0.65, 0],
        [innerPlateR * 0.62, innerPlateR * 0.28],
        [shoulderX, shoulderW],
        [outerPlateR, shoulderW * 0.55],
        [maxRadius, 0],
        [outerPlateR, -shoulderW * 0.55],
        [shoulderX, -shoulderW],
        [innerPlateR * 0.62, -innerPlateR * 0.28]
      ];
      armPolys.push({
        pts: sectorPts,
        role: 'plate',
        alpha: rng.range(0.28, 0.44),
        stroke: true,
        strokeAlpha: 0.85,
        strokeWidth: 0.0048,
        order: 0.45
      });

      // Sculpted hollow ice pockets inside each broad sector.
      const pocketX = (innerPlateR + outerPlateR) * 0.48;
      const pocketW = shoulderW * rng.range(0.32, 0.46);
      const pocketPts = [
        [innerPlateR * 0.92, 0],
        [pocketX, pocketW],
        [outerPlateR * 0.86, pocketW * 0.26],
        [pocketX, -pocketW]
      ];
      armPolys.push({
        pts: pocketPts,
        role: 'void',
        alpha: 0.44,
        stroke: true,
        strokeAlpha: 0.5,
        strokeWidth: 0.003,
        order: 0.58
      });

      // Crisp etched stepped ribs.
      const ribSteps = Math.round(2 + detailNorm * 3);
      for (let i = 1; i <= ribSteps; i++) {
        const f = i / (ribSteps + 1);
        const rx = innerPlateR * 0.72 + (outerPlateR - innerPlateR * 0.65) * f;
        const rw = shoulderW * (0.45 + 0.45 * Math.sin(f * Math.PI));
        armLines.push({ x1: rx * 0.82, y1: 0, x2: rx, y2: rw, width: 0.003, alpha: 0.68, role: 'etch', order: rx });
        armLines.push({ x1: rx * 0.82, y1: 0, x2: rx, y2: -rw, width: 0.003, alpha: 0.68, role: 'etch', order: rx });
      }

      pushMainArm(armPolys, armLines, coreRadius * 0.5, maxRadius * 0.95, 0.036, 0.044, 0.012, 0.96, 0.72);

      // Optional crisp corner spurs along outer sector edge.
      if (detail >= 3) {
        const spurCount = Math.round(1 + detailNorm * 2);
        for (let s = 0; s < spurCount; s++) {
          const sx = outerPlateR * rng.range(0.66, 0.90) + s * 0.07;
          if (sx > maxRadius - 0.08) continue;
          pushBranchPair(armPolys, armLines, counters, {
            x: sx,
            len: rng.range(0.10, 0.19) * (1 - s * 0.22),
            width: rng.range(0.022, 0.036),
            angle: Math.PI / 3,
            shape: 'kite',
            alpha: 0.66
          });
        }
      }

      pushTipCrown(armPolys, armLines, counters, maxRadius, rng.pick(['diamond', 'hex', 'spear']), rng.range(0.11, 0.16), 0.78);
    } else if (archetypeId === 'prism') {
      // Layered nested hexagons with strong radial facets.
      const layers = Math.round(3 + detailNorm * 2);
      for (let i = 1; i <= layers; i++) {
        const f = i / layers;
        const rad = coreRadius + (maxRadius * 0.68 - coreRadius) * Math.pow(f, 0.92);
        hexLayers.push({
          radius: rad,
          rotation: 0,
          role: 'plate',
          fillAlpha: 0.12 + (1 - f) * 0.16,
          strokeAlpha: 0.88 - f * 0.18,
          strokeWidth: 0.0055 - f * 0.0014,
          order: rad
        });
      }

      // Main beveled crystal ribs spanning from core to vertices.
      pushMainArm(armPolys, armLines, 0.03, maxRadius * 0.94, 0.038, 0.028, 0.011, 0.95, 0.78);

      // Symmetrical diamond facets along each ridge.
      const facets = Math.round(2 + detailNorm * 2);
      for (let i = 0; i < facets; i++) {
        const fx = coreRadius * 0.9 + (maxRadius * 0.78 - coreRadius) * (i / facets);
        const fr = rng.range(0.055, 0.105) * (1 - i * 0.12);
        pushPlateNode(armPolys, armLines, fx, fr, 0.36 + (i % 2) * 0.14, true);
      }

      // Geometric angled fins extending past outer hexagon.
      const finCount = Math.round(2 + detailNorm * 2);
      for (let i = 0; i < finCount; i++) {
        const fx = maxRadius * (0.48 + i * 0.12);
        if (fx > maxRadius - 0.12) break;
        pushBranchPair(armPolys, armLines, counters, {
          x: fx,
          len: rng.range(0.14, 0.24) * (1 - i * 0.24),
          width: rng.range(0.024, 0.038),
          angle: Math.PI / 3,
          shape: 'kite',
          peakPos: 0.45,
          alpha: rng.range(0.54, 0.74)
        });
      }

      pushTipCrown(armPolys, armLines, counters, maxRadius, 'hex', rng.range(0.13, 0.18), 0.76);
    } else if (archetypeId === 'double') {
      // Sculpted inner star.
      const bridgeStart = maxRadius * rng.range(0.28, 0.38);
      const bridgeEnd = maxRadius * rng.range(0.62, 0.72);
      hexLayers.push({
        radius: bridgeStart,
        rotation: Math.PI / 6,
        role: 'plate',
        fillAlpha: 0.28,
        strokeAlpha: 0.88,
        strokeWidth: 0.0046,
        order: 0.22
      });

      // Slender faceted bridge stalk.
      pushMainArm(armPolys, armLines, coreRadius * 0.5, maxRadius * 0.96, 0.026, 0.018, 0.010, 0.94, 0.85);

      // Inner crown pair.
      pushBranchPair(armPolys, armLines, counters, {
        x: bridgeStart * 0.78,
        len: rng.range(0.18, 0.26),
        width: rng.range(0.022, 0.034),
        angle: Math.PI / 3,
        shape: 'kite',
        subCount: detail >= 6 ? 1 : 0,
        alpha: 0.76
      });

      // Mid-bridge scalloped collar.
      const midX = (bridgeStart + bridgeEnd) * 0.5;
      pushBranchPair(armPolys, armLines, counters, {
        x: midX,
        len: rng.range(0.12, 0.21),
        width: rng.range(0.016, 0.025),
        angle: Math.PI / 3,
        shape: 'blade',
        subCount: detail >= 5 ? 1 : 0,
        alpha: 0.68
      });

      // Ornate outer hexagonal end-plate on each arm tip.
      const endPlateR = rng.range(0.14, 0.21);
      const endPlateX = maxRadius - endPlateR * 0.92;
      pushPlateNode(armPolys, armLines, endPlateX, endPlateR, 0.44, true);

      // Secondary inner nested ring on the outer end-plate.
      const innerPts = hexPoints(endPlateR * 0.74, 0).map(function (pt) {
        return [pt[0] + endPlateX, pt[1]];
      });
      armPolys.push({
        pts: innerPts,
        role: 'ring',
        alpha: 0.0,
        stroke: true,
        strokeAlpha: 0.65,
        strokeWidth: 0.0028,
        order: endPlateX + 0.04
      });

      // Fine radiating ticks on outer plate corners.
      if (detail >= 4) {
        for (let k = -1; k <= 1; k++) {
          if (k === 0) continue;
          pushBranchPair(armPolys, armLines, counters, {
            x: endPlateX - endPlateR * 0.35 + k * 0.05,
            len: rng.range(0.08, 0.13),
            width: 0.012,
            angle: Math.PI / 3,
            shape: 'needle',
            alpha: 0.74
          });
        }
      }

      pushTipCrown(armPolys, armLines, counters, maxRadius + 0.01, 'spear', rng.range(0.075, 0.105), 0.85);
    } else {
      // Broad-Branched Star ('broad')
      const baseW = rng.range(0.044, 0.064);
      pushMainArm(armPolys, armLines, coreRadius * 0.45, maxRadius * 0.95, baseW, baseW * 1.18, 0.014, 0.95, 0.62);

      // Inner scalloped chevron wing.
      const wingCount = Math.round(3 + detailNorm * 3);
      for (let i = 0; i < wingCount; i++) {
        const t = i / Math.max(1, wingCount - 1);
        const pos = maxRadius * (0.24 + t * 0.52);
        const env = 1 - Math.abs(t - 0.35) * 0.78;
        const len = Math.min((maxRadius - pos) * 1.12, rng.range(0.26, 0.38) * Math.max(0.35, env));
        const w = rng.range(0.032, 0.050) * Math.max(0.55, env);

        pushBranchPair(armPolys, armLines, counters, {
          x: pos,
          len: len,
          width: w,
          angle: Math.PI / 3,
          shape: 'kite',
          peakPos: rng.range(0.40, 0.56),
          role: i % 2 === 0 ? 'plate' : 'facet',
          alpha: rng.range(0.44, 0.66),
          strokeAlpha: 0.82
        });

        // Negative-space etched groove inside each broad wing.
        const grooveX = pos + COS60 * len * 0.2;
        const grooveEndX = pos + COS60 * len * 0.86;
        const grooveY = SIN60 * len * 0.2;
        const grooveEndY = SIN60 * len * 0.86;
        armLines.push({ x1: grooveX, y1: grooveY, x2: grooveEndX, y2: grooveEndY, width: 0.004, alpha: 0.88, role: 'ridge', order: pos + 0.05 });
        armLines.push({ x1: grooveX, y1: -grooveY, x2: grooveEndX, y2: -grooveEndY, width: 0.004, alpha: 0.88, role: 'ridge', order: pos + 0.05 });
      }

      if (detail >= 5) {
        pushPlateNode(armPolys, armLines, maxRadius * 0.44, rng.range(0.07, 0.105), 0.34, true);
      }

      pushTipCrown(armPolys, armLines, counters, maxRadius, 'diamond', rng.range(0.11, 0.16), 0.78);
    }

    return {
      seed: rng.seed,
      archetypeId: archetypeId,
      archetype: meta.label,
      temp: meta.temp,
      note: meta.note,
      detail: detail,
      rotationOffset: rotationOffset,
      hexLayers: hexLayers,
      armPolys: armPolys,
      armLines: armLines,
      stats: {
        branches: counters.branches * 6,
        layers: hexLayers.length,
        symmetry: 'D6'
      }
    };
  }

  root.Snowflake = root.Snowflake || {};
  root.Snowflake.Crystal = {
    ARCHETYPES: ARCHETYPES,
    ARCHETYPE_IDS: ARCHETYPE_IDS,
    hexPoints: hexPoints,
    generateCrystal: generateCrystal
  };
})(window);
