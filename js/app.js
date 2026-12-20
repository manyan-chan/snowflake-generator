/*
 * Main UI controller: URL synchronization, history navigation, clipboard copy,
 * progressive crystallization animation, and PNG/SVG export.
 */
(function (root) {
  'use strict';

  const PRNG = root.Snowflake.PRNG;
  const Crystal = root.Snowflake.Crystal;
  const Renderer = root.Snowflake.Renderer;

  const REDUCED_MOTION =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const state = {
    seed: '',
    type: 'auto',
    detail: PRNG.DEFAULT_DETAIL,
    bg: 'dark',
    crystal: null,
    history: [],
    historyIndex: -1
  };

  let rafId = null;
  let toastTimer = null;
  let copyTimer = null;
  let els = {};

  function snapshotState() {
    return {
      seed: state.seed,
      type: state.type,
      detail: state.detail,
      bg: state.bg
    };
  }

  function statesEqual(a, b) {
    return (
      a.seed === b.seed &&
      a.type === b.type &&
      a.detail === b.detail &&
      a.bg === b.bg
    );
  }

  function syncUrl(mode) {
    const query = PRNG.buildUrlQuery(state);
    const nextUrl = window.location.pathname + query;
    try {
      if (mode === 'push') {
        window.history.pushState(snapshotState(), '', nextUrl);
      } else if (mode === 'replace') {
        window.history.replaceState(snapshotState(), '', nextUrl);
      }
    } catch (_) {
      // File URLs or restricted sandboxes may disallow pushState/replaceState.
    }
  }

  function pushSessionHistory(entry) {
    const current = state.history[state.historyIndex];
    if (current && statesEqual(current, entry)) return;
    if (state.historyIndex < state.history.length - 1) {
      state.history = state.history.slice(0, state.historyIndex + 1);
    }
    state.history.push(entry);
    state.historyIndex = state.history.length - 1;
    updateHistoryButtons();
  }

  function updateHistoryButtons() {
    if (els.prevBtn) els.prevBtn.disabled = state.historyIndex <= 0;
    if (els.nextBtn) els.nextBtn.disabled = state.historyIndex >= state.history.length - 1;
  }

  const THEME_COLORS = {
    dark: '#070c14',
    cobalt: '#08182e',
    frost: '#e6eff6'
  };

  function applyThemeToDom() {
    document.documentElement.setAttribute('data-theme', state.bg);
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', THEME_COLORS[state.bg] || THEME_COLORS.dark);
    }
    if (els.bgButtons) {
      els.bgButtons.forEach(function (btn) {
        const active = btn.getAttribute('data-bg') === state.bg;
        btn.setAttribute('aria-pressed', active ? 'true' : 'false');
      });
    }
  }

  function updateControls() {
    if (els.seedInput && document.activeElement !== els.seedInput) {
      els.seedInput.value = PRNG.formatSeed(state.seed);
    }
    if (els.typeSelect) {
      els.typeSelect.value = state.type;
    }
    if (els.detailSlider) {
      els.detailSlider.value = String(state.detail);
    }
    if (els.detailValue) {
      els.detailValue.textContent = String(state.detail);
    }
    if (els.shareUrlPreview) {
      els.shareUrlPreview.textContent = PRNG.buildUrlQuery(state);
    }
    if (state.crystal) {
      if (els.metaArchetype) els.metaArchetype.textContent = state.crystal.archetype;
      if (els.metaTemp) els.metaTemp.textContent = state.crystal.temp;
      if (els.metaBranches) els.metaBranches.textContent = String(state.crystal.stats.branches);
      if (els.metaSymmetry) els.metaSymmetry.textContent = state.crystal.stats.symmetry;
      if (els.canvas) {
        els.canvas.setAttribute(
          'aria-label',
          state.crystal.archetype + ' snowflake with seed ' + PRNG.formatSeed(state.seed)
        );
      }
      document.title = 'Snowflake ' + PRNG.formatSeed(state.seed) + ' — ' + state.crystal.archetype;
    }
    applyThemeToDom();
  }

  function sizeCanvas() {
    const canvas = els.canvas;
    const stage = els.stage;
    if (!canvas || !stage) return { w: 600, h: 600 };
    const rect = stage.getBoundingClientRect();
    const size = Math.max(240, Math.floor(Math.min(rect.width, rect.height)));
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    const targetW = Math.round(size * dpr);
    const targetH = Math.round(size * dpr);
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }
    canvas.style.width = size + 'px';
    canvas.style.height = size + 'px';
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { w: size, h: size, ctx: ctx };
  }

  function drawFrame(progress) {
    const info = sizeCanvas();
    if (!info.ctx || !state.crystal) return;
    Renderer.renderToCanvas(info.ctx, info.w, info.h, state.crystal, {
      bg: state.bg,
      progress: progress,
      drawBackdrop: false
    });
  }

  function cancelAnimation() {
    if (rafId !== null) {
      window.cancelAnimationFrame(rafId);
      rafId = null;
    }
  }

  function renderCrystal(animate) {
    cancelAnimation();
    state.crystal = Crystal.generateCrystal(state.seed, {
      type: state.type,
      detail: state.detail
    });
    updateControls();

    if (!animate || REDUCED_MOTION) {
      drawFrame(1);
      return;
    }

    const duration = 640;
    const start = performance.now();

    function step(now) {
      const elapsed = now - start;
      const t = Math.min(1, elapsed / duration);
      drawFrame(t);
      if (t < 1) {
        rafId = window.requestAnimationFrame(step);
      } else {
        rafId = null;
      }
    }

    drawFrame(0.01);
    rafId = window.requestAnimationFrame(step);
  }

  function applyState(next, options) {
    const opts = options || {};
    state.seed = PRNG.normalizeSeed(next.seed) || PRNG.generateSeed();
    state.type = PRNG.VALID_TYPES.includes(next.type) ? next.type : 'auto';
    state.detail = PRNG.clampDetail(next.detail);
    state.bg = PRNG.VALID_BACKDROPS.includes(next.bg) ? next.bg : 'dark';

    if (opts.urlMode) {
      syncUrl(opts.urlMode);
    }
    if (opts.recordHistory) {
      pushSessionHistory(snapshotState());
    }
    renderCrystal(Boolean(opts.animate));
  }

  function generateRandom() {
    applyState(
      {
        seed: PRNG.generateSeed(),
        type: state.type,
        detail: state.detail,
        bg: state.bg
      },
      { urlMode: 'push', recordHistory: true, animate: true }
    );
  }

  function navigateHistory(delta) {
    const nextIdx = state.historyIndex + delta;
    if (nextIdx < 0 || nextIdx >= state.history.length) return;
    state.historyIndex = nextIdx;
    updateHistoryButtons();
    applyState(state.history[nextIdx], {
      urlMode: 'push',
      recordHistory: false,
      animate: true
    });
  }

  function showToast(message) {
    if (!els.toast) return;
    els.toast.textContent = message;
    els.toast.classList.add('is-visible');
    if (toastTimer) window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(function () {
      els.toast.classList.remove('is-visible');
    }, 2200);
  }

  function fallbackCopy(text) {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    ta.style.pointerEvents = 'none';
    document.body.appendChild(ta);
    ta.select();
    let ok = false;
    try {
      ok = document.execCommand('copy');
    } catch (_) {
      ok = false;
    }
    document.body.removeChild(ta);
    return ok;
  }

  function copyShareUrl() {
    const shareUrl = PRNG.buildShareUrl(state);

    function markCopied() {
      if (els.copyBtn) {
        els.copyBtn.classList.add('is-copied');
        const label = els.copyBtn.querySelector('.btn-label');
        if (label) label.textContent = 'Link copied';
        if (copyTimer) window.clearTimeout(copyTimer);
        copyTimer = window.setTimeout(function () {
          els.copyBtn.classList.remove('is-copied');
          if (label) label.textContent = 'Copy URL';
        }, 1800);
      }
      showToast('URL copied — open it anytime to return to ' + PRNG.formatSeed(state.seed));
    }

    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      navigator.clipboard.writeText(shareUrl).then(markCopied, function () {
        if (fallbackCopy(shareUrl)) {
          markCopied();
        } else {
          showToast('Copy failed — use the address bar URL');
        }
      });
    } else if (fallbackCopy(shareUrl)) {
      markCopied();
    } else {
      showToast('Copy failed — use the address bar URL');
    }
  }

  function submitSeedInput() {
    if (!els.seedInput) return;
    const raw = els.seedInput.value.trim();
    const clean = PRNG.normalizeSeed(raw);
    if (!clean) {
      els.seedInput.value = PRNG.formatSeed(state.seed);
      showToast('Enter letters or numbers to load a seed');
      return;
    }
    if (clean === state.seed) {
      els.seedInput.value = PRNG.formatSeed(state.seed);
      return;
    }
    applyState(
      {
        seed: clean,
        type: state.type,
        detail: state.detail,
        bg: state.bg
      },
      { urlMode: 'push', recordHistory: true, animate: true }
    );
    showToast('Loaded snowflake ' + PRNG.formatSeed(clean));
  }

  function downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.setTimeout(function () {
      URL.revokeObjectURL(url);
    }, 500);
  }

  function exportPng() {
    if (!state.crystal) return;
    const size = 1600;
    const offscreen = document.createElement('canvas');
    offscreen.width = size;
    offscreen.height = size;
    const ctx = offscreen.getContext('2d');
    Renderer.renderToCanvas(ctx, size, size, state.crystal, {
      bg: state.bg,
      progress: 1,
      drawBackdrop: true,
      scaleFactor: 0.42
    });
    const filename = 'snowflake-' + state.seed.toLowerCase() + '.png';
    if (offscreen.toBlob) {
      offscreen.toBlob(function (blob) {
        if (blob) {
          downloadBlob(blob, filename);
          showToast('Saved ' + filename);
        }
      }, 'image/png');
    } else {
      const a = document.createElement('a');
      a.href = offscreen.toDataURL('image/png');
      a.download = filename;
      a.click();
      showToast('Saved ' + filename);
    }
  }

  function exportSvg() {
    if (!state.crystal) return;
    const markup = Renderer.exportToSvg(state.crystal, {
      size: 1000,
      bg: state.bg,
      includeBackdrop: true
    });
    const blob = new Blob([markup], { type: 'image/svg+xml;charset=utf-8' });
    const filename = 'snowflake-' + state.seed.toLowerCase() + '.svg';
    downloadBlob(blob, filename);
    showToast('Saved ' + filename);
  }

  function toggleSettings(forceOpen) {
    if (!els.settingsPanel || !els.customizeBtn) return;
    const shouldOpen =
      typeof forceOpen === 'boolean'
        ? forceOpen
        : els.settingsPanel.hidden;
    els.settingsPanel.hidden = !shouldOpen;
    els.customizeBtn.setAttribute('aria-expanded', shouldOpen ? 'true' : 'false');
  }

  function bindEvents() {
    if (els.generateBtn) {
      els.generateBtn.addEventListener('click', generateRandom);
    }
    if (els.copyBtn) {
      els.copyBtn.addEventListener('click', copyShareUrl);
    }
    if (els.prevBtn) {
      els.prevBtn.addEventListener('click', function () {
        navigateHistory(-1);
      });
    }
    if (els.nextBtn) {
      els.nextBtn.addEventListener('click', function () {
        navigateHistory(1);
      });
    }
    if (els.seedForm) {
      els.seedForm.addEventListener('submit', function (e) {
        e.preventDefault();
        submitSeedInput();
        els.seedInput.blur();
      });
    }
    if (els.seedInput) {
      els.seedInput.addEventListener('focus', function () {
        els.seedInput.select();
      });
      els.seedInput.addEventListener('blur', function () {
        els.seedInput.value = PRNG.formatSeed(state.seed);
      });
    }
    if (els.customizeBtn) {
      els.customizeBtn.addEventListener('click', function () {
        toggleSettings();
      });
    }
    if (els.typeSelect) {
      els.typeSelect.addEventListener('change', function () {
        applyState(
          {
            seed: state.seed,
            type: els.typeSelect.value,
            detail: state.detail,
            bg: state.bg
          },
          { urlMode: 'replace', recordHistory: false, animate: true }
        );
      });
    }
    if (els.detailSlider) {
      els.detailSlider.addEventListener('input', function () {
        applyState(
          {
            seed: state.seed,
            type: state.type,
            detail: Number(els.detailSlider.value),
            bg: state.bg
          },
          { urlMode: 'replace', recordHistory: false, animate: false }
        );
      });
    }
    if (els.bgButtons) {
      els.bgButtons.forEach(function (btn) {
        btn.addEventListener('click', function () {
          const nextBg = btn.getAttribute('data-bg');
          applyState(
            {
              seed: state.seed,
              type: state.type,
              detail: state.detail,
              bg: nextBg
            },
            { urlMode: 'replace', recordHistory: false, animate: false }
          );
        });
      });
    }
    if (els.exportPngBtn) {
      els.exportPngBtn.addEventListener('click', exportPng);
    }
    if (els.exportSvgBtn) {
      els.exportSvgBtn.addEventListener('click', exportSvg);
    }

    // Keyboard shortcuts (ignored when focused on text inputs/selects).
    window.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && els.settingsPanel && !els.settingsPanel.hidden) {
        toggleSettings(false);
        return;
      }
      const tag = e.target && e.target.tagName ? e.target.tagName.toLowerCase() : '';
      if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;

      if (e.code === 'Space') {
        e.preventDefault();
        generateRandom();
      } else if (e.key === 'c' || e.key === 'C') {
        e.preventDefault();
        copyShareUrl();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        navigateHistory(-1);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        navigateHistory(1);
      }
    });

    // Close Refine popover when clicking outside it.
    document.addEventListener('click', function (e) {
      if (!els.settingsPanel || els.settingsPanel.hidden) return;
      if (els.settingsPanel.contains(e.target)) return;
      if (els.customizeBtn && els.customizeBtn.contains(e.target)) return;
      toggleSettings(false);
    });

    // Browser Back/Forward support.
    window.addEventListener('popstate', function () {
      const urlState = PRNG.readStateFromUrl(window.location.search);
      applyState(urlState, {
        urlMode: null,
        recordHistory: false,
        animate: true
      });
    });

    // Keep canvas sharp across resizes.
    if (typeof ResizeObserver === 'function' && els.stage) {
      const ro = new ResizeObserver(function () {
        if (state.crystal && rafId === null) {
          drawFrame(1);
        }
      });
      ro.observe(els.stage);
    } else {
      window.addEventListener('resize', function () {
        if (state.crystal && rafId === null) {
          drawFrame(1);
        }
      });
    }
  }

  function init() {
    els = {
      stage: document.getElementById('crystal-stage'),
      canvas: document.getElementById('crystal-canvas'),
      generateBtn: document.getElementById('btn-generate'),
      copyBtn: document.getElementById('btn-copy-url'),
      prevBtn: document.getElementById('btn-prev'),
      nextBtn: document.getElementById('btn-next'),
      seedForm: document.getElementById('seed-form'),
      seedInput: document.getElementById('seed-input'),
      customizeBtn: document.getElementById('btn-customize'),
      settingsPanel: document.getElementById('settings-panel'),
      typeSelect: document.getElementById('select-type'),
      detailSlider: document.getElementById('slider-detail'),
      detailValue: document.getElementById('detail-value'),
      bgButtons: Array.prototype.slice.call(document.querySelectorAll('[data-bg]')),
      exportPngBtn: document.getElementById('btn-export-png'),
      exportSvgBtn: document.getElementById('btn-export-svg'),
      metaArchetype: document.getElementById('meta-archetype'),
      metaTemp: document.getElementById('meta-temp'),
      metaBranches: document.getElementById('meta-branches'),
      metaSymmetry: document.getElementById('meta-symmetry'),
      shareUrlPreview: document.getElementById('share-url-preview'),
      toast: document.getElementById('toast')
    };

    bindEvents();

    const initial = PRNG.readStateFromUrl(window.location.search);
    applyState(initial, {
      urlMode: 'replace',
      recordHistory: true,
      animate: true
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})(window);
