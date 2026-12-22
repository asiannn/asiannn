// Builds every image in assets/.
//   npm install && npm run build
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { F, type, text, kf, pixelRect, gridPath, icon, rng, ditherSky, cursor, svg, r1 } from './lib.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const OUT = process.argv[2] ?? join(here, '..', 'assets');
mkdirSync(OUT, { recursive: true });
const { icons: ICON } = JSON.parse(readFileSync(join(here, 'pixels.json'), 'utf8'));
const save = (name, s) => {
  writeFileSync(join(OUT, name), s);
  console.log(`${name.padEnd(18)} ${(s.length / 1024).toFixed(0)} KB`);
};

const NAVY = '#0E235E', SKY = '#ABE0FD', PALE = '#EEF5FF', DEEP = '#3A6CC0', PINK = '#F4B8DF', LAV = '#B7A8F8', VOID = '#050B22', GOLD = '#FFC857', HOT = '#2B57C9';
const stops = (l) => l.map(([o, c]) => `<stop offset="${o}" stop-color="${c}"/>`).join('');
const vgrad = (id, l) => `<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1">${stops(l)}</linearGradient>`;

const inside = (pts, x, y) => {
  let c = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i], [xj, yj] = pts[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
};
/** Paint a w x h grid from a function that returns one character per cell. */
const raster = (w, h, f) => Array.from({ length: h }, (_, y) => Array.from({ length: w }, (_, x) => f(x + 0.5, y + 0.5) ?? '.').join(''));
const paint = (rows, pal, c, x, y) => `<g shape-rendering="crispEdges">${Object.entries(pal).map(([k, v]) => `<path fill="${v}" d="${gridPath(rows, k, c, x, y)}"/>`).join('')}</g>`;
const NOTE = ['..####', '..#..#', '..#..#', '..#..#', '###.##', '###.##'];

/* ------------------------------------------------------------------ hero */

const THEME = {
  light: {
    sky: [[0, '#B7E3FB'], [0.4, '#ABD8FD'], [0.68, '#C3C8FA'], [0.82, '#F3C3E4'], [1, '#F3C3E4']],
    ink: NAVY, accent: DEEP, dots: '#fff', dotO: 0.8, hot: HOT,
    far: '#A9B4EE', near: '#6F86D6', win: '#FFF3C9', road: '#22397F', kerb: '#8FA2E4', dash: '#EEF5FF', lamp: '#22397F', beamO: 0.55,
  },
  dark: {
    sky: [[0, '#030817'], [0.4, '#0C1D50'], [0.68, '#3A3F98'], [0.82, '#A06ABB'], [1, '#A06ABB']],
    ink: PALE, accent: SKY, dots: SKY, dotO: 0.34, hot: SKY,
    far: '#2B3784', near: '#152257', win: '#FFD98A', road: '#070D24', kerb: '#33428C', dash: '#8FA6F2', lamp: '#0A1231', beamO: 0.85,
  },
};

function skyline(seed, base, lo, hi, color, win, W) {
  const rand = rng(seed);
  const c = 6;
  let b = '', lit = '', blink = '';
  let x = 0;
  let i = 0;
  while (x < W) {
    let w = c * (9 + Math.floor(rand() * 8));
    if (W - x - w < c * 9) w = W - x;
    // Two towers borrow Charlotte's outlines: one with a stepped crown, one with a handle on top.
    const kind = i % 7 === 2 ? 'crown' : i % 7 === 5 ? 'handle' : '';
    const h = c * Math.round((kind ? hi : lo + rand() * (hi - lo) * 0.75) / c);
    const y = base - h;
    b += `M${x} ${y}h${w}v${h}h${-w}z`;
    if (kind === 'crown') for (let k = 1; k < 5; k++) b += `M${x + k * c} ${y - k * c}h${w - 2 * k * c}v${c}h${-(w - 2 * k * c)}z`;
    if (kind === 'crown') b += `M${x + w / 2 - 3} ${y - 10 * c}h6v${6 * c}h-6z`;
    if (kind === 'handle') b += `M${x} ${y - 5 * c}h${2 * c}v${5 * c}h${-2 * c}zM${x + w - 2 * c} ${y - 5 * c}h${2 * c}v${5 * c}h${-2 * c}zM${x + 2 * c} ${y - 5 * c}h${w - 4 * c}v${c}h${-(w - 4 * c)}z`;
    if (win) for (let wy = y + 2 * c; wy < base - 2 * c; wy += 3 * c) for (let wx = x + 2 * c; wx < x + w - 2 * c; wx += 2 * c) if (rand() < 0.34) { if (rand() < 0.12) blink += `M${wx} ${wy}h6v6h-6z`; else lit += `M${wx} ${wy}h6v6h-6z`; }
    x += w;
    i++;
  }
  return `<path fill="${color}" d="${b}"/>${win ? `<path fill="${win}" fill-opacity=".8" d="${lit}"/><path class="bk" fill="${win}" d="${blink}"/>` : ''}`;
}

function truck() {
  // An angular pickup, side on, drawn on a 70 x 26 grid.
  const body = [[1.5, 18], [0, 7], [26, 0], [67.5, 9.6], [70, 12], [69, 18]];
  const glass = [[13, 6.2], [26, 2.4], [53, 8.4], [51, 9.2], [13, 9.2]];
  const arch = (cx) => (x, y) => Math.hypot(x - cx, y - 19) < 7.4 && y > 11;
  const [a, b] = [arch(14), arch(56)];
  const rows = raster(70, 26, (x, y) => {
    if (!inside(body, x, y)) return null;
    if (a(x, y) || b(x, y)) return 'k';
    if (inside(glass, x, y)) return x + y * 1.6 > 37 && x + y * 1.6 < 42 ? 'h' : 'g';
    if (x > 62 && y < 11.4) return 'L';
    if (x < 2 && y > 7.4 && y < 10) return 'R';
    if (y > 16.5) return 'k';
    if (Math.abs(x - 30.5) < 0.6 || Math.abs(x - 42.5) < 0.6) return y > 9 ? 'd' : 'm';
    if (y < 9.6 + Math.max(0, x - 40) * 0.07) return 'm';
    return 'd';
  });
  const wheel = (f) => raster(12, 12, (x, y) => {
    const [dx, dy] = [x - 6, y - 6];
    const r = Math.hypot(dx, dy);
    if (r > 6) return null;
    if (r > 4) return 't';
    if (r < 1.2) return 't';
    return (f ? Math.abs(dx) < 1 || Math.abs(dy) < 1 : Math.abs(Math.abs(dx) - Math.abs(dy)) < 1) ? 's' : 'c';
  });
  const pal = { t: '#070B1C', s: '#C9D3EA', c: '#4C5A86' };
  const c = 5;
  const w = [8, 50].map((x) => `${paint(wheel(0), pal, c, x * c, 13 * c)}<g class="wf">${paint(wheel(1), pal, c, x * c, 13 * c)}</g>`).join('');
  return `<g class="bob">${paint(rows, { m: '#D5DDEF', d: '#A4B1D0', g: '#101B3F', h: '#3C5296', k: '#0A1230', L: '#FFFFFF', R: '#FF5470' }, c, 0, 0)}</g>${w}`;
}

function hero(mode) {
  const T = THEME[mode];
  const [W, H] = [1200, 600];
  const ground = 500;
  const sky = ditherSky({ w: W, h: 440, color: T.dots, opacity: T.dotO, seed: 29, dur: 16, density: (u, v, n) => (n - 0.52) * 1.9 + Math.max(0, u - 0.76) * 0.7 - Math.max(0, v - 0.75) * 0.8 });
  let css = sky.css;
  css += `@keyframes go{to{transform:translateX(${-W}px)}}.far{animation:go 70s linear infinite}.near{animation:go 32s linear infinite}.lamps{animation:go 6s linear infinite}`;
  css += '@keyframes dash{to{stroke-dashoffset:160}}.dash{animation:dash .7s linear infinite}@keyframes bk{0%,100%{opacity:1}50%{opacity:.1}}.bk{animation:bk 3s steps(2) infinite}';
  css += '@keyframes bob{0%,100%{transform:none}50%{transform:translateY(-3px)}}.bob{animation:bob .9s steps(2) infinite}@keyframes wf{0%,49%{opacity:0}50%,100%{opacity:1}}.wf{opacity:0;animation:wf .18s linear infinite}';
  css += kf('drv', 18, [[0, 'transform:translateX(0)'], [5, 'transform:translateX(70px)'], [10, 'transform:translateX(-50px)'], [18, 'transform:translateX(0)']]) + '.drv{animation:drv 18s ease-in-out infinite}';
  css += kf('nt', 4, [[0, 'opacity:0;transform:translate(0,0)'], [0.4, 'opacity:1;transform:translate(-10px,-14px)'], [3, 'opacity:1;transform:translate(-120px,-40px)'], [4, 'opacity:0;transform:translate(-170px,-48px)']]) + '.nt{opacity:0;animation:nt 4s linear infinite}';
  css += kf('hop', 9, [[0, 'transform:none'], [0.18, 'transform:translateY(-24px)'], [0.42, 'transform:translateY(4px)'], [0.56, 'transform:none'], [9, 'transform:none']]) + '.g path{animation:hop 9s ease-out infinite}';

  const size = 163;
  const title = type(F.anton, 'HEY, I’M ANDREW.', size, 58, 278);
  // The name is the part in colour.
  const from = 'HEY, I’M '.length;
  const letters = title.glyphs.map((d, i) => (d ? `<path fill="${i >= from ? T.hot : T.ink}" style="animation-delay:${r1(1.5 + i * 0.09)}s" d="${d}"/>` : '')).join('');

  // Headlights: a dithered cone, thinning with distance.
  let beam = '';
  const rand = rng(12);
  for (let i = 0; i < 46; i++) for (let j = -9; j < 13; j++) {
    const far = i / 46;
    if (j < -1 - i * 0.2 || j > 1.5 + i * 0.2) continue;
    if (rand() < (1 - far) ** 1.4 * 1.1) beam += `M${i * 10} ${j * 10}h7v7h-7z`;
  }
  const lamp = (x) => `M${x} 356h8v144h-8zM${x} 350h66v8h-66z`;
  const bulb = (x) => `M${x + 48} 358h18v7h-18z`;
  const lamps = [180, 780, 1380, 1980];
  const twice = (s) => `${s}<g transform="translate(${W})">${s}</g>`;
  const tx = 566;
  const ty = ground + 48 - 25 * 5;
  const notes = [0, 1.3, 2.6].map((t, i) => `<g class="nt" style="animation-delay:${-t}s">${icon(NOTE, 4, tx + 110, ty - 26, [GOLD, PINK, T.accent][i])}</g>`).join('');
  const body = `<defs>${vgrad('bg', T.sky)}<clipPath id="c"><path d="${pixelRect(0, 0, W, H, 6, 3)}"/></clipPath></defs><g clip-path="url(#c)"><rect width="${W}" height="${H}" fill="url(#bg)"/>${sky.svg}<g class="far">${twice(skyline(4, ground, 50, 132, T.far, '', W))}</g><g class="near">${twice(skyline(17, ground, 24, 84, T.near, T.win, W))}</g><rect y="${ground}" width="${W}" height="${H - ground}" fill="${T.road}"/><rect y="${ground}" width="${W}" height="6" fill="${T.kerb}"/><path class="dash" d="M-20 ${ground + 62}H${W + 20}" stroke="${T.dash}" stroke-width="7" stroke-dasharray="84 76"/>${text(F.serifI, 'asiannn', 52, 60, 88, T.ink)}${text(F.interB, 'CHARLOTTE, NC', 19, W - 58, 84, T.ink, { anchor: 'end', track: 0.08 })}<g class="g">${letters}</g>${text(F.inter, 'advisor @ tesla. i build apps, make beats, and talk to claude a lot.', 25, 62, 326, T.ink)}<g class="drv"><g transform="translate(${tx + 352} ${ty + 50})"><path d="${beam}" fill="${mode === 'light' ? '#FFFFFF' : '#E4F4FE'}" opacity="${T.beamO}"/></g><g transform="translate(${tx} ${ty})">${truck()}</g>${notes}</g><g class="lamps"><path fill="${T.lamp}" d="${lamps.map(lamp).join('')}"/><path fill="${GOLD}" d="${lamps.map(bulb).join('')}"/></g></g>`;
  return svg(W, H, 'Hey, I’m Andrew. Advisor at Tesla. I build apps, make beats, and talk to Claude a lot. A pixel truck drives past a city skyline.', css, body);
}

/* ----------------------------------------------------------------- cards */

const [CW, CH] = [600, 480];
function card(name, line, { bg, ink, soft, dots, dotO = 0.5, seed = 3, css = '', art, defs = '', arrow = true }) {
  const sky = ditherSky({ w: CW, h: CH, cell: 10, frames: 6, dur: 12, seed, scale: 8, color: dots, opacity: dotO, density: (u, v, n) => (n - 0.56) * 1.8 + Math.max(0, v - 0.6) * 0.35 });
  const body = `<defs>${vgrad('bg', bg)}<clipPath id="c"><path d="${pixelRect(0, 0, CW, CH, 5, 3)}"/></clipPath>${defs}</defs><g clip-path="url(#c)"><rect width="${CW}" height="${CH}" fill="url(#bg)"/>${sky.svg}${art}${text(F.anton, name.toUpperCase(), 74, 34, 424, ink)}${text(F.inter, line, 23, 35, 456, soft)}${arrow ? icon(ICON.arrow, 4, CW - 68, 392, ink) : ''}</g>`;
  return svg(CW, CH, `${name}: ${line}`, sky.css + css, body);
}

function site() {
  // A browser on tame.gg, with the apps lifting as the cursor passes.
  const D = 8;
  const apps = [['abyss', 'FreshLock', PINK], ['down', 'Lychee', '#FF9BB0'], ['live', 'Powerflow', GOLD], ['notchagent', 'NotchAgent', SKY], ['flavor', 'Flavor', LAV], ['kestrel', 'Kestrel', '#9BE3C5']];
  let css = kf('up', D, [[0, 'transform:none'], [0.2, 'transform:translateY(-10px)'], [0.8, 'transform:translateY(-10px)'], [1, 'transform:none'], [D, 'transform:none']]) + `.up{animation:up ${D}s cubic-bezier(.3,1.4,.5,1) infinite}`;
  css += kf('on', D, [[0, 'opacity:0'], [0.15, 'opacity:1'], [0.85, 'opacity:1'], [1, 'opacity:0'], [D, 'opacity:0']]) + `.on{opacity:0;animation:on ${D}s linear infinite}`;
  let art = `<path d="${pixelRect(38, 28, 524, 302, 5, 2)}" fill="${NAVY}"/><path d="M56 48h11v11h-11zM74 48h11v11h-11zM92 48h11v11h-11z" fill="${DEEP}"/><path d="${pixelRect(122, 40, 420, 28, 3, 1)}" fill="#1C3A85"/>${text(F.mono, 'tame.gg/projects', 16, 136, 60, SKY)}`;
  const at = [];
  apps.forEach(([ic, name, c], i) => {
    const col = i < 3 ? i : 5 - i;
    const [x, y] = [56 + col * 164, 86 + (i < 3 ? 0 : 118)];
    at.push([x + 98, y + 72]);
    const dl = `style="animation-delay:${r1(0.6 + i)}s"`;
    const face = (bg, fg, tx) => `<path d="${pixelRect(x, y, 152, 106, 4, 2)}" fill="${bg}"/>${icon(ICON[ic], 6, x + 16, y + 14, fg)}${text(F.interB, name, 18, x + 16, y + 90, tx)}`;
    art += `<g class="up" ${dl}>${face('#1C3A85', c, PALE)}<g class="on" ${dl}>${face(c, NAVY, NAVY)}</g></g>`;
  });
  const t = ([x, y]) => `transform:translate(${x}px,${y}px)`;
  css += kf('mv', D, [[0, t([540, 290])], ...at.flatMap((p, i) => [[0.65 + i, t(p)], [1.2 + i, t(p)]]), [7.2, t([540, 290])], [D, t([540, 290])]]) + `.mv{${t(at[0])};animation:mv ${D}s ease-in-out infinite}`;
  art += `<g class="mv">${cursor('andrew', { fill: '#fff', edge: NAVY, tag: '#fff', ink: NAVY }, 2.2)}</g>`;
  return card('tame.gg', 'my main thing. apps, tools and a small team.', { bg: [[0, '#C9ECFE'], [1, '#93D2F8']], ink: NAVY, soft: '#1B3A80', dots: '#fff', dotO: 0.8, seed: 15, css, art });
}

function beats() {
  // A 16-step pattern. Every hit flashes as the playhead crosses it.
  const D = 2.4;
  const rows = [['KICK', 'x..x..x...x.x...', PINK], ['CLAP', '....x.......x..x', GOLD], ['HAT', 'x.x.x.xxx.x.x.xx', SKY], ['808', 'x.....x...x.....', LAV]];
  const [x0, y0, s, gap, rh] = [122, 46, 22, 5, 46];
  let css = kf('hit', D, [[0, 'opacity:1;transform:scale(1.18)'], [0.3, 'opacity:0;transform:none'], [D, 'opacity:0;transform:none']]) + `.hit{opacity:0;animation:hit ${D}s ease-out infinite}`;
  css += `@keyframes ph{to{transform:translateX(${16 * (s + gap)}px)}}.ph{animation:ph ${D}s steps(16) infinite}`;
  css += '@keyframes roll{to{transform:translateX(-432px)}}.roll{animation:roll 9.6s linear infinite}@keyframes vu{0%{transform:scaleY(1)}100%{transform:scaleY(.25)}}';
  let art = `<path d="${pixelRect(26, 24, 548, 312, 5, 2)}" fill="#0A1230"/><g class="ph"><path d="M${x0 - 2} 34h${s + 4}v196h${-s - 4}z" fill="#fff" fill-opacity=".12"/><path d="M${x0 - 2} 34h${s + 4}v5h${-s - 4}z" fill="#fff"/></g>`;
  rows.forEach(([n, p, c], j) => {
    const y = y0 + j * rh;
    art += text(F.mono, n, 18, 44, y + 23, c);
    [...p].forEach((ch, i) => {
      const x = x0 + i * (s + gap);
      const d = `M${x} ${y}h${s}v32h${-s}z`;
      if (ch !== 'x') art += `<path d="${d}" fill="${Math.floor(i / 4) % 2 ? '#26357A' : '#1A2660'}"/>`;
      else art += `<path d="${d}" fill="${c}"/><path class="hit" style="transform-origin:${x + s / 2}px ${y + 16}px;animation-delay:${r1((i * D) / 16)}s" d="${d}" fill="#fff"/>`;
    });
  });
  // The melody rolls by underneath.
  const mel = [[0, 3, 2], [3, 5, 1], [4, 6, 2], [6, 5, 2], [8, 3, 3], [11, 2, 1], [12, 4, 2], [14, 1, 2]];
  const notes = [0, 432, 864].map((o) => mel.map(([t, p, l]) => `M${x0 + o + t * 27} ${316 - p * 12}h${l * 27 - 5}v9h${-(l * 27 - 5)}z`).join('')).join('');
  const defs = `<clipPath id="r"><path d="M${x0} 238h427v86h-427z"/></clipPath>`;
  art += `<path d="M${x0} 238h427v86h-427z" fill="#111C4B"/><path d="${[252, 264, 276, 288, 300, 312].map((y) => `M${x0} ${y}h427`).join('')}" stroke="#1F2D6B" stroke-width="1.5"/><g clip-path="url(#r)"><path class="roll" fill="${GOLD}" d="${notes}"/></g>`;
  for (let k = 0; k < 4; k++) art += `<path style="transform-origin:0 324px;animation:vu ${r1(0.6 + k * 0.17)}s steps(5) ${r1(-k * 0.4)}s infinite alternate" d="M${46 + k * 16} 248h11v76h-11z" fill="${[PINK, GOLD, SKY, LAV][k]}"/>`;
  return card('Beats', 'made in fl studio, off the clock.', { bg: [[0, '#27165C'], [1, '#5A3AA0']], ink: PALE, soft: '#E3D3FF', dots: LAV, dotO: 0.3, seed: 40, css, art, defs, arrow: false });
}

function pc() {
  let css = '@keyframes sp{to{transform:rotate(360deg)}}@keyframes rgb{0%,100%{fill:#5B9CF5}25%{fill:#F4B8DF}50%{fill:#FFC857}75%{fill:#9BE3C5}}@keyframes led{0%,100%{opacity:1}50%{opacity:.3}}';
  const fan = (cx, cy, r, dur) => {
    const blade = Array.from({ length: 7 }, (_, i) => {
      const a = (i / 7) * Math.PI * 2;
      const q = (ang, rad) => `${r1(cx + Math.cos(ang) * rad)} ${r1(cy + Math.sin(ang) * rad)}`;
      return `M${q(a, r * 0.24)}Q${q(a + 0.1, r * 0.7)} ${q(a + 0.55, r * 0.88)}L${q(a + 0.95, r * 0.88)}Q${q(a + 0.6, r * 0.6)} ${q(a + 0.55, r * 0.24)}Z`;
    }).join('');
    return `<circle cx="${cx}" cy="${cy}" r="${r}" fill="#060B1F" stroke-width="3.5" stroke="#5B9CF5"/><path style="transform-origin:${cx}px ${cy}px;animation:sp ${dur}s linear infinite" d="${blade}" fill="#5F75B8"/><circle cx="${cx}" cy="${cy}" r="${r1(r * 0.25)}" fill="#C9D3EA"/>`;
  };
  let art = `<path d="${pixelRect(32, 24, 310, 312, 5, 2)}" fill="#C9D3EA"/><path d="${pixelRect(42, 34, 290, 292, 4, 2)}" fill="#0D1638"/>`;
  // Cooler, memory, graphics card, power supply.
  art += `<path d="M56 48h180v128h-180z" fill="#16235A"/>${fan(116, 112, 46, 1.1)}`;
  for (let k = 0; k < 4; k++) art += `<path d="M${182 + k * 13} 62h8v98h-8z" fill="#2B3C86"/><path style="animation:rgb 4s linear ${r1(-k * 0.35)}s infinite" d="M${182 + k * 13} 62h8v22h-8z" fill="#5B9CF5"/>`;
  art += fan(286, 82, 32, 1.6) + fan(286, 154, 32, 1.4);
  art += `<path d="${pixelRect(52, 194, 270, 72, 4, 1)}" fill="#C9D3EA"/><path d="${pixelRect(58, 200, 258, 60, 3, 1)}" fill="#26346F"/>${fan(98, 230, 25, 0.7)}${fan(187, 230, 25, 0.65)}${fan(276, 230, 25, 0.75)}`;
  art += `<path d="M56 278h262v36h-262z" fill="#1B2963"/>${text(F.mono, '1250W', 18, 70, 302, '#8FA6F2')}<path d="M170 288h134v4h-134zM170 296h134v4h-134zM170 304h134v4h-134z" fill="#0D1638"/>`;
  [['CPU', '9950X3D', PINK], ['GPU', 'RTX 5090', '#9BE3C5'], ['MEMORY', '128GB', GOLD], ['STORAGE', '7TB', SKY]].forEach(([k, v, c], i) => {
    const y = 48 + i * 76;
    art += `<path style="animation:led 1.6s steps(2) ${r1(-i * 0.4)}s infinite" d="M366 ${y - 12}h11v11h-11z" fill="${c}"/>${text(F.mono, k, 16, 386, y - 1, c)}${text(F.anton, v, 38, 365, y + 41, PALE)}`;
  });
  return card('The PC', 'a completely reasonable amount of computer.', { bg: [[0, '#060D28'], [1, '#14275F']], ink: PALE, soft: SKY, dots: DEEP, dotO: 0.35, seed: 30, css, art, arrow: false });
}

function repeat() {
  const [cx, cy, c] = [190, 182, 5];
  const n = 60;
  const at = (x, y) => Math.hypot(x - n / 2, y - n / 2);
  const disc = raster(n, n, (x, y) => {
    const r = at(x, y);
    if (r > 30) return null;
    if (r < 1.8) return 'w';
    if (r < 10) return 'p';
    return r > 28.6 || Math.floor(r) % 4 === 0 ? 'g' : 'k';
  });
  // The shine and label art turn; the grooves can stay still.
  const shine = raster(n, n, (x, y) => {
    const r = at(x, y);
    const a = Math.atan2(y - n / 2, x - n / 2);
    if (r > 11 && r < 28 && Math.abs(((a + Math.PI * 2) % Math.PI) - 0.7) < 0.17) return 's';
    if (r > 3 && r < 8.6 && a > -0.5 && a < 0.9) return 'q';
    return null;
  });
  let css = `@keyframes sp{to{transform:rotate(360deg)}}.sp{transform-origin:${cx}px ${cy}px;animation:sp 3.6s linear infinite}`;
  css += '@keyframes arm{0%,100%{transform:rotate(0)}50%{transform:rotate(3deg)}}.arm{transform-origin:360px 62px;animation:arm 7s ease-in-out infinite}@keyframes eq{0%{transform:scaleY(.18)}100%{transform:none}}';
  let art = `${paint(disc, { k: '#130C33', g: '#2E2360', p: '#FF7FA8', w: '#FFF4FA' }, c, cx - 150, cy - 150)}<g class="sp">${paint(shine, { s: '#4B3C8C', q: '#FFD0E2' }, c, cx - 150, cy - 150)}</g>`;
  art += `<g class="arm"><path d="M360 62L352 214L298 262" stroke="${NAVY}" stroke-width="9" stroke-linejoin="round"/><path d="M302 244l20 22l-24 20l-18 -20z" fill="${NAVY}"/></g><path d="${pixelRect(334, 36, 52, 52, 4, 2)}" fill="${NAVY}"/><path d="M352 54h16v16h-16z" fill="${GOLD}"/>`;
  // Bars stack in pixels and bounce out of step.
  const rand = rng(6);
  for (let k = 0; k < 7; k++) {
    const h = 9 + Math.floor(rand() * 9);
    const x = 408 + k * 23;
    const d = Array.from({ length: h }, (_, q) => `M${x} ${318 - q * 13}h17v10h-17z`).join('');
    art += `<path style="transform-origin:0 328px;animation:eq ${r1(0.5 + rand() * 0.7)}s steps(6) ${r1(-rand() * 2)}s infinite alternate" d="${d}" fill="${[HOT, '#C22F5B', NAVY][k % 3]}"/>`;
  }
  return card('On repeat', 'what i’m listening to, on last.fm.', { bg: [[0, '#FBD3E6'], [1, '#F2A9CC']], ink: NAVY, soft: '#33265E', dots: '#fff', dotO: 0.75, seed: 4, css, art });
}

save('hero-light.svg', hero('light'));
save('hero-dark.svg', hero('dark'));
for (const [n, f] of Object.entries({ site, beats, pc, repeat })) save(`${n}.svg`, f());
