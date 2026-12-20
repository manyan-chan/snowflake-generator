/*
 * Deterministic PRNG, seed formatting, and URL state helpers.
 * Uses xmur3 string hashing + mulberry32 generator so identical seeds
 * always reproduce the exact same snowflake on every browser and device.
 */
(function (root) {
  'use strict';

  const ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
  const DEFAULT_SEED_LENGTH = 8;

  const VALID_TYPES = ['auto', 'dendrite', 'fern', 'sectored', 'prism', 'double', 'broad'];
  const VALID_BACKDROPS = ['dark', 'cobalt', 'frost'];
  const DEFAULT_DETAIL = 5;
  const MIN_DETAIL = 1;
  const MAX_DETAIL = 9;

  function xmur3(str) {
    let h = 1779033703 ^ str.length;
    for (let i = 0; i < str.length; i++) {
      h = Math.imul(h ^ str.charCodeAt(i), 3432918353);
      h = (h << 13) | (h >>> 19);
    }
    return function () {
      h = Math.imul(h ^ (h >>> 16), 2246822507);
      h = Math.imul(h ^ (h >>> 13), 3266489909);
      return (h ^= h >>> 16) >>> 0;
    };
  }

  function mulberry32(seedInt) {
    let a = seedInt >>> 0;
    return function () {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function createRng(seedStr) {
    const clean = normalizeSeed(seedStr) || generateSeed();
    const seedFn = xmur3(clean);
    const next = mulberry32(seedFn());

    return {
      seed: clean,
      next: next,
      range: function (min, max) {
        return min + (max - min) * next();
      },
      int: function (min, max) {
        return Math.floor(min + (max - min + 1) * next());
      },
      chance: function (probability) {
        return next() < probability;
      },
      pick: function (arr) {
        return arr[Math.floor(next() * arr.length)];
      }
    };
  }

  function normalizeSeed(raw) {
    if (typeof raw !== 'string') return '';
    return raw
      .toUpperCase()
      .replace(/[^A-Z0-9-]/g, '')
      .replace(/-/g, '')
      .slice(0, 20);
  }

  function formatSeed(raw) {
    const clean = normalizeSeed(raw);
    if (clean.length === 8) {
      return clean.slice(0, 4) + '-' + clean.slice(4);
    }
    return clean;
  }

  function generateSeed(length) {
    const len = length || DEFAULT_SEED_LENGTH;
    const out = [];
    if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
      const bytes = new Uint32Array(len);
      crypto.getRandomValues(bytes);
      for (let i = 0; i < len; i++) {
        out.push(ALPHABET[bytes[i] % ALPHABET.length]);
      }
    } else {
      for (let i = 0; i < len; i++) {
        out.push(ALPHABET[Math.floor(Math.random() * ALPHABET.length)]);
      }
    }
    return out.join('');
  }

  function clampDetail(val) {
    const n = Number(val);
    if (!Number.isFinite(n)) return DEFAULT_DETAIL;
    return Math.min(MAX_DETAIL, Math.max(MIN_DETAIL, Math.round(n)));
  }

  function readStateFromUrl(search) {
    const params = new URLSearchParams(typeof search === 'string' ? search : window.location.search);
    const rawSeed = params.get('s') || params.get('seed') || '';
    const seed = normalizeSeed(rawSeed);
    const rawType = (params.get('t') || params.get('type') || 'auto').toLowerCase();
    const type = VALID_TYPES.includes(rawType) ? rawType : 'auto';
    const detail = params.has('d') ? clampDetail(params.get('d')) : DEFAULT_DETAIL;
    const rawBg = (params.get('bg') || 'dark').toLowerCase();
    const bg = VALID_BACKDROPS.includes(rawBg) ? rawBg : 'dark';

    return {
      hasSeed: seed.length > 0,
      seed: seed || generateSeed(),
      type: type,
      detail: detail,
      bg: bg
    };
  }

  function buildUrlQuery(state) {
    const params = new URLSearchParams();
    params.set('s', normalizeSeed(state.seed));
    if (state.type && state.type !== 'auto' && VALID_TYPES.includes(state.type)) {
      params.set('t', state.type);
    }
    const detail = clampDetail(state.detail);
    if (detail !== DEFAULT_DETAIL) {
      params.set('d', String(detail));
    }
    if (state.bg && state.bg !== 'dark' && VALID_BACKDROPS.includes(state.bg)) {
      params.set('bg', state.bg);
    }
    return '?' + params.toString();
  }

  function buildShareUrl(state) {
    const base = window.location.origin + window.location.pathname;
    return base + buildUrlQuery(state);
  }

  root.Snowflake = root.Snowflake || {};
  root.Snowflake.PRNG = {
    VALID_TYPES: VALID_TYPES,
    VALID_BACKDROPS: VALID_BACKDROPS,
    DEFAULT_DETAIL: DEFAULT_DETAIL,
    MIN_DETAIL: MIN_DETAIL,
    MAX_DETAIL: MAX_DETAIL,
    createRng: createRng,
    normalizeSeed: normalizeSeed,
    formatSeed: formatSeed,
    generateSeed: generateSeed,
    clampDetail: clampDetail,
    readStateFromUrl: readStateFromUrl,
    buildUrlQuery: buildUrlQuery,
    buildShareUrl: buildShareUrl
  };
})(window);
