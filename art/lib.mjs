// Shared drawing helpers for the profile README artwork.
// Text is drawn as outlines, so the SVGs need no web fonts inside GitHub's <img> sandbox.
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import * as fontkit from 'fontkit';

const require = createRequire(import.meta.url);
const font = (p) => fontkit.create(readFileSync(require.resolve(`@fontsource/${p}.woff2`)));
export const F = {
  anton: font('anton/files/anton-latin-400-normal'),
  inter: font('inter/files/inter-latin-500-normal'),
  interB: font('inter/files/inter-latin-700-normal'),
  mono: font('jetbrains-mono/files/jetbrains-mono-latin-600-normal'),
  serif: font('instrument-serif/files/instrument-serif-latin-400-normal'),
  serifI: font('instrument-serif/files/instrument-serif-latin-400-italic'),
};

export const r1 = (v) => {
  const n = Math.round(v * 10) / 10;
  return Object.is(n, -0) ? 0 : n;
};

/** Outline one glyph path at (x, y). */
function outline(path, k, x, y) {
  let d = '';
  for (const { command, args } of path.commands) {
    const p = [];
    for (let i = 0; i < args.length; i += 2) p.push(`${r1(x + args[i] * k)} ${r1(y - args[i + 1] * k)}`);
    d += { moveTo: 'M', lineTo: 'L', quadraticCurveTo: 'Q', bezierCurveTo: 'C', closePath: 'Z' }[command] + p.join(' ');
  }
  return d;
}

/** Lay out a string. Returns the path data, per-glyph data and the width. `track` is in em. */
export function type(f, str, size, x, y, { anchor = 'start', track = 0 } = {}) {
  const k = size / f.unitsPerEm;
  const run = f.layout(str);
  const adv = run.positions.map((p) => p.xAdvance * k + track * size);
  const w = adv.reduce((a, b) => a + b, 0) - track * size;
  let cx = anchor === 'middle' ? x - w / 2 : anchor === 'end' ? x - w : x;
  const x0 = cx;
  const glyphs = run.glyphs.map((g, i) => {
    const d = outline(g.path, k, cx + run.positions[i].xOffset * k, y);
    cx += adv[i];
    return d;
  });
  return { d: glyphs.join(''), glyphs, w, x: x0 };
}
export const text = (f, str, size, x, y, fill, o = {}) =>
  `<path fill="${fill}" d="${type(f, str, size, x, y, o).d}"${o.attr ? ` ${o.attr}` : ''}/>`;

/** The tame.gg wordmark: roman "tame.", italic "gg". */
export function wordmark(size, x, y, ink, accent) {
  const a = type(F.serif, 'tame.', size, x, y);
  const b = type(F.serifI, 'gg', size, x + a.w, y);
  return { svg: `<path fill="${ink}" d="${a.d}"/><path fill="${accent}" d="${b.d}"/>`, w: a.w + b.w };
}

/** Keyframes from [seconds, css] stops over a loop of `dur` seconds. */
export const kf = (name, dur, stops) =>
  `@keyframes ${name}{${stops.map(([t, css]) => `${Math.round((t / dur) * 1e4) / 100}%{${css}}`).join('')}}`;

/** A rectangle with the site's stepped pixel corners. */
export function pixelRect(x, y, w, h, s = 4, n = 2) {
  let d = `M${x + s * n} ${y}H${x + w - s * n}`;
  for (let i = 0; i < n; i++) d += `v${s}h${s}`;
  d += `V${y + h - s * n}`;
  for (let i = 0; i < n; i++) d += `h${-s}v${s}`;
  d += `H${x + s * n}`;
  for (let i = 0; i < n; i++) d += `v${-s}h${-s}`;
  d += `V${y + s * n}`;
  for (let i = 0; i < n; i++) d += `h${s}v${-s}`;
  return `${d}Z`;
}

/** Path data for the filled cells of a text grid. */
export function gridPath(rows, chars, c = 1, x = 0, y = 0) {
  let d = '';
  rows.forEach((row, j) => {
    for (let i = 0; i < row.length; i++) {
      if (!chars.includes(row[i])) continue;
      const s = i;
      while (i + 1 < row.length && chars.includes(row[i + 1])) i++;
      const w = (i + 1 - s) * c;
      d += `M${r1(x + s * c)} ${r1(y + j * c)}h${r1(w)}v${c}h${r1(-w)}z`;
    }
  });
  return d;
}
export const icon = (rows, c, x, y, fill, half = 0.45) =>
  `<g fill="${fill}" shape-rendering="crispEdges"><path d="${gridPath(rows, '#', c, x, y)}"/><path opacity="${half}" d="${gridPath(rows, 'o', c, x, y)}"/></g>`;

/* ---- dithered sky ---- */

export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10);
const mix = (a, b, t) => a + (b - a) * t;
/** Value noise in x/y/z that repeats every `period` in z, so the sky loops without a seam. */
function noise(seed, period) {
  const v = (x, y, z) => {
    let h = seed + x * 374761393 + y * 668265263 + (((z % period) + period) % period) * 2147483647;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  };
  return (x, y, z) => {
    const [i, j, k] = [Math.floor(x), Math.floor(y), Math.floor(z)];
    const [u, w, s] = [fade(x - i), fade(y - j), fade(z - k)];
    const plane = (q) =>
      mix(mix(v(i, j, q), v(i + 1, j, q), u), mix(v(i, j + 1, q), v(i + 1, j + 1, q), u), w);
    return mix(plane(k), plane(k + 1), s);
  };
}
const BAYER = [0, 32, 8, 40, 2, 34, 10, 42, 48, 16, 56, 24, 50, 18, 58, 26, 12, 44, 4, 36, 14, 46, 6, 38, 60, 28, 52, 20, 62, 30, 54, 22, 3, 35, 11, 43, 1, 33, 9, 41, 51, 19, 59, 27, 49, 17, 57, 25, 15, 47, 7, 39, 13, 45, 5, 37, 63, 31, 55, 23, 61, 29, 53, 21];

/**
 * Clouds as ordered dither. `density(u, v, n)` turns noise into coverage 0..1.
 * Frames cross-fade, so the clouds crawl one pixel at a time.
 */
export function ditherSky({ w, h, cell = 12, dot = 0.62, frames = 8, dur = 14, seed = 7, scale = 9, color, opacity, density, id = 'sky' }) {
  const n = noise(seed, 4);
  const cols = Math.ceil(w / cell);
  const rows = Math.ceil(h / cell);
  let out = '';
  for (let f = 0; f < frames; f++) {
    let d = '';
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < cols; i++) {
        const z = (f / frames) * 4;
        const v = n(i / scale, j / (scale * 0.62), z) * 0.68 + n(i / (scale / 2.6) + 40, j / (scale / 4) + 9, z) * 0.32;
        if (density(i / cols, j / rows, v) > (BAYER[(j % 8) * 8 + (i % 8)] + 0.5) / 64) d += `M${i} ${j}h${dot}`;
      }
    }
    out += `<path class="${id}" style="animation-delay:${r1(-dur + (f * dur) / frames)}s${f ? '' : ';opacity:1'}" d="${d}"/>`;
  }
  const step = 100 / frames;
  const css = `.${id}{opacity:0;animation:${id} ${dur}s linear infinite}@keyframes ${id}{0%{opacity:0}${r1(step * 0.6)}%{opacity:1}${r1(step)}%{opacity:1}${r1(step * 1.6)}%,100%{opacity:0}}`;
  return {
    css,
    svg: `<g transform="translate(${r1(cell * 0.19)} ${r1(cell / 2)}) scale(${cell})" stroke="${color}" stroke-width="${dot}" opacity="${opacity}" fill="none">${out}</g>`,
  };
}

const ARROW = ['o.........', 'oo........', 'ofo.......', 'offo......', 'offfo.....', 'offffo....', 'offfffo...', 'offffffo..', 'offfffffo.', 'offffoooo.', 'offoffo...', 'ofo.offo..', 'oo..offo..', 'o....offo.', '.....offo.', '......oo..'];
/** The site's multiplayer cursor with a name tag, tip at 0,0. */
export function cursor(name, { fill, edge, tag = fill, ink }, c = 2.6) {
  const t = type(F.interB, name, 19, 0, 0);
  return `<g shape-rendering="crispEdges"><path fill="${edge}" d="${gridPath(ARROW, 'o', c)}"/><path fill="${fill}" d="${gridPath(ARROW, 'f', c)}"/></g><path fill="${tag}" d="${pixelRect(24, 36, Math.round(t.w) + 26, 34, 3, 1)}"/>${text(F.interB, name, 19, 37, 59.5, ink)}`;
}

/** The same pointer without a tag. */
export const pointer = (fill, edge, c = 2.6) =>
  `<g shape-rendering="crispEdges"><path fill="${edge}" d="${gridPath(ARROW, 'o', c)}"/><path fill="${fill}" d="${gridPath(ARROW, 'f', c)}"/></g>`;

export const REDUCED = '@media (prefers-reduced-motion:reduce){*{animation:none!important}}';
export const svg = (w, h, label, css, body) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" fill="none" role="img" aria-label="${label}"><style>${css}${REDUCED}</style>${body}</svg>\n`;
