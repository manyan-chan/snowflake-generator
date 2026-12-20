/*
 * High-DPI Canvas 2D renderer and lossless SVG exporter.
 * Draws the exact same normalized crystal spec produced by Snowflake.Crystal.
 */
(function (root) {
  'use strict';

  const THEMES = {
    dark: {
      id: 'dark',
      label: 'Darkfield',
      bgCenter: '#182436',
      bgMid: '#0D1522',
      bgEdge: '#070C14',
      halo: 'rgba(182, 218, 245, 0.14)',
      facetRgb: [224, 240, 252],
      plateRgb: [190, 222, 245],
      subRgb: [212, 234, 250],
      voidFill: 'rgba(9, 16, 26, 0.72)',
      highlightRgb: [255, 255, 255],
      ridgeRgb: [246, 251, 255],
      strokeRgb: [215, 236, 252],
      etchRgb: [176, 214, 242],
      nucleusFill: 'rgba(248, 252, 255, 0.92)',
      svgBgCenter: '#182436',
      svgBgEdge: '#070C14',
      svgVoid: '#09101A',
      svgIce: '#E0F0FC',
      svgPlate: '#BEDEF5',
      svgRidge: '#F6FBFF'
    },
    cobalt: {
      id: 'cobalt',
      label: 'Cobalt',
      bgCenter: '#1A3E68',
      bgMid: '#0F2746',
      bgEdge: '#08182E',
      halo: 'rgba(205, 232, 255, 0.18)',
      facetRgb: [232, 245, 255],
      plateRgb: [198, 228, 252],
      subRgb: [222, 240, 255],
      voidFill: 'rgba(11, 31, 56, 0.68)',
      highlightRgb: [255, 255, 255],
      ridgeRgb: [250, 253, 255],
      strokeRgb: [225, 242, 255],
      etchRgb: [185, 220, 248],
      nucleusFill: 'rgba(252, 254, 255, 0.95)',
      svgBgCenter: '#1A3E68',
      svgBgEdge: '#08182E',
      svgVoid: '#0B1F38',
      svgIce: '#E8F5FF',
      svgPlate: '#C6E4FC',
      svgRidge: '#FAFDFF'
    },
    frost: {
      id: 'frost',
      label: 'Frost',
      bgCenter: '#F6FAFD',
      bgMid: '#E6EFF6',
      bgEdge: '#D2E1EC',
      halo: 'rgba(255, 255, 255, 0.72)',
      facetRgb: [56, 98, 132],
      plateRgb: [86, 134, 168],
      subRgb: [68, 114, 148],
      voidFill: 'rgba(235, 243, 249, 0.85)',
      highlightRgb: [255, 255, 255],
      ridgeRgb: [30, 62, 92],
      strokeRgb: [40, 78, 112],
      etchRgb: [94, 142, 176],
      nucleusFill: 'rgba(34, 70, 102, 0.9)',
      svgBgCenter: '#F6FAFD',
      svgBgEdge: '#D2E1EC',
      svgVoid: '#EBF3F9',
      svgIce: '#386284',
      svgPlate: '#5686A8',
      svgRidge: '#1E3E5C'
    }
  };

  function rgba(rgb, alpha) {
    return 'rgba(' + rgb[0] + ',' + rgb[1] + ',' + rgb[2] + ',' + Math.max(0, Math.min(1, alpha)).toFixed(3) + ')';
  }

  function easeOutCubic(t) {
    return 1 - Math.pow(1 - t, 3);
  }

  function tracePoly(ctx, pts, scale) {
    if (!pts.length) return;
    ctx.beginPath();
    ctx.moveTo(pts[0][0] * scale, pts[0][1] * scale);
    for (let i = 1; i < pts.length; i++) {
      ctx.lineTo(pts[i][0] * scale, pts[i][1] * scale);
    }
    ctx.closePath();
  }

  function getTheme(bgId) {
    return THEMES[bgId] || THEMES.dark;
  }

  function elementVisibility(order, progress) {
    if (progress >= 0.999) return 1;
    const start = Math.max(0, order * 0.62);
    const span = 0.28;
    const local = (progress - start) / span;
    if (local <= 0) return 0;
    if (local >= 1) return 1;
    return easeOutCubic(local);
  }

  function drawBackdrop(ctx, width, height, theme) {
    const cx = width * 0.5;
    const cy = height * 0.5;
    const rad = Math.max(width, height) * 0.62;
    const grad = ctx.createRadialGradient(cx, cy, rad * 0.04, cx, cy, rad);
    grad.addColorStop(0, theme.bgCenter);
    grad.addColorStop(0.55, theme.bgMid);
    grad.addColorStop(1, theme.bgEdge);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);
  }

  function renderToCanvas(ctx, width, height, crystal, options) {
    const opts = options || {};
    const theme = getTheme(opts.bg);
    const progress = opts.progress !== undefined ? opts.progress : 1;
    const drawBg = opts.drawBackdrop !== false;
    const radiusScale = Math.min(width, height) * (opts.scaleFactor || 0.435);
    const cx = width * 0.5;
    const cy = height * 0.5;

    ctx.save();
    if (drawBg) {
      drawBackdrop(ctx, width, height, theme);
    } else {
      ctx.clearRect(0, 0, width, height);
    }

    // Subtle optical halo behind the crystal (no harsh neon glow).
    const haloGrad = ctx.createRadialGradient(cx, cy, radiusScale * 0.02, cx, cy, radiusScale * 1.12);
    haloGrad.addColorStop(0, theme.halo);
    haloGrad.addColorStop(0.55, theme.halo.replace(/[\d.]+\)$/, '0.04)'));
    haloGrad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = haloGrad;
    ctx.fillRect(0, 0, width, height);

    ctx.translate(cx, cy);
    // Slight smooth rotation during reveal makes crystallization feel alive.
    const revealRot = progress < 1 ? (1 - easeOutCubic(progress)) * -0.09 : 0;
    const revealScale = progress < 1 ? 0.88 + 0.12 * easeOutCubic(progress) : 1;
    ctx.rotate(crystal.rotationOffset + revealRot);
    ctx.scale(revealScale, revealScale);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    const hexPoints = root.Snowflake.Crystal.hexPoints;

    // 1. Hexagonal core & concentric growth rings
    for (let i = 0; i < crystal.hexLayers.length; i++) {
      const layer = crystal.hexLayers[i];
      const vis = elementVisibility(layer.order, progress);
      if (vis <= 0.01) continue;

      const pts = hexPoints(layer.radius, layer.rotation);
      tracePoly(ctx, pts, radiusScale);

      if (layer.role === 'nucleus') {
        ctx.fillStyle = theme.nucleusFill;
        ctx.globalAlpha = vis;
        ctx.fill();
      } else if (layer.fillAlpha > 0) {
        ctx.fillStyle = rgba(theme.plateRgb, layer.fillAlpha * vis * (theme.id === 'frost' ? 0.72 : 1));
        ctx.globalAlpha = 1;
        ctx.fill();
      }

      if (layer.strokeAlpha > 0) {
        ctx.strokeStyle = rgba(theme.strokeRgb, layer.strokeAlpha * vis);
        ctx.lineWidth = Math.max(0.8, layer.strokeWidth * radiusScale);
        ctx.globalAlpha = 1;
        ctx.stroke();
      }
    }

    // 2. Six-fold symmetrical arm geometry
    const isLight = theme.id === 'frost';
    for (let arm = 0; arm < 6; arm++) {
      ctx.save();
      ctx.rotate((Math.PI / 3) * arm);

      // Subtle faceted polygons
      for (let i = 0; i < crystal.armPolys.length; i++) {
        const poly = crystal.armPolys[i];
        const vis = elementVisibility(poly.order, progress);
        if (vis <= 0.01) continue;

        tracePoly(ctx, poly.pts, radiusScale);

        if (poly.role !== 'ring') {
          if (poly.role === 'void') {
            ctx.fillStyle = theme.voidFill;
          } else if (poly.role === 'highlight') {
            ctx.fillStyle = rgba(theme.highlightRgb, poly.alpha * vis);
          } else if (poly.role === 'plate') {
            ctx.fillStyle = rgba(theme.plateRgb, poly.alpha * vis * (isLight ? 0.45 : 0.85));
          } else if (poly.role === 'sub') {
            ctx.fillStyle = rgba(theme.subRgb, poly.alpha * vis * (isLight ? 0.58 : 0.78));
          } else {
            ctx.fillStyle = rgba(theme.facetRgb, poly.alpha * vis * (isLight ? 0.52 : 0.78));
          }
          ctx.fill();
        }

        if (poly.stroke) {
          ctx.strokeStyle = rgba(theme.strokeRgb, (poly.strokeAlpha || 0.7) * vis);
          ctx.lineWidth = Math.max(0.75, (poly.strokeWidth || 0.0032) * radiusScale);
          ctx.stroke();
        }
      }

      // Crisp specular ridges and etched veins
      for (let i = 0; i < crystal.armLines.length; i++) {
        const ln = crystal.armLines[i];
        const vis = elementVisibility(ln.order, progress);
        if (vis <= 0.01) continue;

        ctx.beginPath();
        ctx.moveTo(ln.x1 * radiusScale, ln.y1 * radiusScale);
        ctx.lineTo(ln.x2 * radiusScale, ln.y2 * radiusScale);
        ctx.lineWidth = Math.max(0.7, ln.width * radiusScale);
        const rgb = ln.role === 'etch' ? theme.etchRgb : theme.ridgeRgb;
        ctx.strokeStyle = rgba(rgb, ln.alpha * vis * (isLight ? 0.88 : 1));
        ctx.stroke();
      }

      ctx.restore();
    }

    // 3. Soft center specular glint to sell crystalline refraction
    const glintVis = elementVisibility(0, progress);
    if (glintVis > 0.02) {
      const glintR = radiusScale * 0.085;
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, glintR);
      if (isLight) {
        g.addColorStop(0, 'rgba(255,255,255,' + (0.75 * glintVis).toFixed(3) + ')');
        g.addColorStop(1, 'rgba(255,255,255,0)');
      } else {
        g.addColorStop(0, 'rgba(255,255,255,' + (0.52 * glintVis).toFixed(3) + ')');
        g.addColorStop(1, 'rgba(255,255,255,0)');
      }
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, glintR, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  function formatPts(pts, scale) {
    return pts
      .map(function (p) {
        return (p[0] * scale).toFixed(2) + ',' + (p[1] * scale).toFixed(2);
      })
      .join(' ');
  }

  function exportToSvg(crystal, options) {
    const opts = options || {};
    const size = opts.size || 1000;
    const scale = size * 0.435;
    const theme = getTheme(opts.bg);
    const includeBg = opts.includeBackdrop !== false;
    const isLight = theme.id === 'frost';
    const rotDeg = ((crystal.rotationOffset * 180) / Math.PI).toFixed(2);
    const hexPoints = root.Snowflake.Crystal.hexPoints;
    const formattedSeed = root.Snowflake.PRNG.formatSeed(crystal.seed);

    const lines = [];
    lines.push('<?xml version="1.0" encoding="UTF-8"?>');
    lines.push(
      '<svg xmlns="http://www.w3.org/2000/svg" width="' +
        size +
        '" height="' +
        size +
        '" viewBox="' +
        -size / 2 +
        ' ' +
        -size / 2 +
        ' ' +
        size +
        ' ' +
        size +
        '">'
    );
    lines.push('<title>Snowflake ' + formattedSeed + ' — ' + crystal.archetype + '</title>');
    lines.push('<defs>');
    lines.push(
      '<radialGradient id="sf-bg" cx="50%" cy="50%" r="65%">' +
        '<stop offset="0%" stop-color="' +
        theme.svgBgCenter +
        '"/>' +
        '<stop offset="100%" stop-color="' +
        theme.svgBgEdge +
        '"/>' +
        '</radialGradient>'
    );
    lines.push('</defs>');

    if (includeBg) {
      lines.push(
        '<rect x="' + -size / 2 + '" y="' + -size / 2 + '" width="' + size + '" height="' + size + '" fill="url(#sf-bg)"/>'
      );
    }

    lines.push('<g transform="rotate(' + rotDeg + ')" stroke-linejoin="round" stroke-linecap="round">');

    // Hex layers
    for (let i = 0; i < crystal.hexLayers.length; i++) {
      const layer = crystal.hexLayers[i];
      const pts = formatPts(hexPoints(layer.radius, layer.rotation), scale);
      const fill =
        layer.role === 'nucleus'
          ? theme.svgRidge
          : layer.fillAlpha > 0
            ? theme.svgPlate
            : 'none';
      const fillOp =
        layer.role === 'nucleus'
          ? '0.94'
          : (layer.fillAlpha * (isLight ? 0.65 : 1)).toFixed(3);
      const sw = Math.max(0.8, layer.strokeWidth * scale).toFixed(2);
      lines.push(
        '<polygon points="' +
          pts +
          '" fill="' +
          fill +
          '" fill-opacity="' +
          fillOp +
          '" stroke="' +
          theme.svgIce +
          '" stroke-opacity="' +
          layer.strokeAlpha.toFixed(3) +
          '" stroke-width="' +
          sw +
          '"/>'
      );
    }

    // One arm defined inside <g id="sf-arm">, stamped 6× at 60° intervals.
    lines.push('<g id="sf-arm">');
    for (let i = 0; i < crystal.armPolys.length; i++) {
      const poly = crystal.armPolys[i];
      const pts = formatPts(poly.pts, scale);
      let fill = theme.svgIce;
      let fillOp = poly.alpha * (isLight ? 0.52 : 0.78);
      if (poly.role === 'ring') {
        fill = 'none';
        fillOp = 0;
      } else if (poly.role === 'void') {
        fill = theme.svgVoid;
        fillOp = isLight ? 0.85 : 0.72;
      } else if (poly.role === 'highlight') {
        fill = '#FFFFFF';
        fillOp = poly.alpha;
      } else if (poly.role === 'plate') {
        fill = theme.svgPlate;
        fillOp = poly.alpha * (isLight ? 0.45 : 0.85);
      }

      const strokeAttr = poly.stroke
        ? ' stroke="' +
          theme.svgIce +
          '" stroke-opacity="' +
          (poly.strokeAlpha || 0.7).toFixed(3) +
          '" stroke-width="' +
          Math.max(0.75, (poly.strokeWidth || 0.0032) * scale).toFixed(2) +
          '"'
        : ' stroke="none"';

      lines.push(
        '<polygon points="' +
          pts +
          '" fill="' +
          fill +
          '" fill-opacity="' +
          fillOp.toFixed(3) +
          '"' +
          strokeAttr +
          '/>'
      );
    }

    for (let i = 0; i < crystal.armLines.length; i++) {
      const ln = crystal.armLines[i];
      const stroke = ln.role === 'etch' ? theme.svgPlate : theme.svgRidge;
      lines.push(
        '<line x1="' +
          (ln.x1 * scale).toFixed(2) +
          '" y1="' +
          (ln.y1 * scale).toFixed(2) +
          '" x2="' +
          (ln.x2 * scale).toFixed(2) +
          '" y2="' +
          (ln.y2 * scale).toFixed(2) +
          '" stroke="' +
          stroke +
          '" stroke-opacity="' +
          ln.alpha.toFixed(3) +
          '" stroke-width="' +
          Math.max(0.7, ln.width * scale).toFixed(2) +
          '"/>'
      );
    }
    lines.push('</g>');

    for (let arm = 1; arm < 6; arm++) {
      lines.push('<use href="#sf-arm" transform="rotate(' + arm * 60 + ')"/>');
    }

    lines.push('</g>');
    lines.push('</svg>');
    return lines.join('\n');
  }

  root.Snowflake = root.Snowflake || {};
  root.Snowflake.Renderer = {
    THEMES: THEMES,
    getTheme: getTheme,
    renderToCanvas: renderToCanvas,
    exportToSvg: exportToSvg
  };
})(window);
