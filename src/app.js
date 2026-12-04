/* Dike InSAR Lab - application layer (UI, rendering, 3D, animation, export). */
(function () {
'use strict';

/* =========================================================================
   helpers
   ========================================================================= */
const D2R = Math.PI / 180;
const $ = (s, r) => (r || document).querySelector(s);
const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const smoothstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const DPR = () => Math.min(window.devicePixelRatio || 1, 2);
const MINUS = '−';
function el(tag, cls, html) { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }
function niceStep(range, target) {
  if (!(range > 0) || !isFinite(range)) return 1;
  const raw = range / target, p = Math.pow(10, Math.floor(Math.log10(raw))), f = raw / p;
  return (f < 1.5 ? 1 : f < 3.5 ? 2 : f < 7.5 ? 5 : 10) * p;
}
function decs(step) { return Math.max(0, Math.min(6, -Math.floor(Math.log10(step) + 1e-9))); }
function fmt(v, d) {
  if (!isFinite(v)) return '–';
  let s = Number(v).toFixed(d);
  if (/^-0(\.0+)?$/.test(s)) s = s.slice(1);
  return s.replace('-', MINUS);
}
function fmtS(v, d) { const s = fmt(v, d); return (isFinite(v) && Number(v.toFixed(d)) > 0) ? '+' + s : s; }
function plain(v, d) { let s = Number(v).toFixed(d); if (/^-0(\.0+)?$/.test(s)) s = s.slice(1); return s; }
function dig(v) { const a = Math.abs(v); return a >= 100 ? 0 : a >= 10 ? 1 : 2; }
function hash01(x, y, s) {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(s | 0, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1103515245); h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
function mulberry32(a) {
  return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
let FONT = 'system-ui, sans-serif';

/* =========================================================================
   colour maps
   ========================================================================= */
const CM = {};
function b64bytes(s) { const bin = atob(s), a = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i); return a; }
function addCM(key, label, bytes, cyclic) {
  const N = 1024, m = bytes.length / 3, lut = new Uint8ClampedArray(N * 3);
  let mr = 0, mg = 0, mb = 0;
  for (let k = 0; k < N; k++) {
    const x = cyclic ? k / N * m : k / (N - 1) * (m - 1);
    let i0 = Math.floor(x); const f = x - i0; let i1 = i0 + 1;
    if (cyclic) { i0 %= m; i1 %= m; } else if (i1 > m - 1) i1 = m - 1;
    for (let c = 0; c < 3; c++) lut[k * 3 + c] = bytes[i0 * 3 + c] + (bytes[i1 * 3 + c] - bytes[i0 * 3 + c]) * f;
    mr += lut[k * 3]; mg += lut[k * 3 + 1]; mb += lut[k * 3 + 2];
  }
  CM[key] = { key, label, cyclic, lut, mean: [mr / N, mg / N, mb / N], bar: null, hbar: null };
}
addCM('classic', 'Rainbow (classic)', b64bytes(LUTS.classic), true);
addCM('twilight', 'Twilight', b64bytes(LUTS.twilight), true);
addCM('phase', 'Phase (cmocean)', b64bytes(LUTS.phase), true);
(function () {
  const b = new Uint8Array(256 * 3);
  for (let k = 0; k < 256; k++) { const v = 0.5 + 0.5 * Math.cos(2 * Math.PI * k / 256); b[k * 3] = 16 + v * 228; b[k * 3 + 1] = 22 + v * 224; b[k * 3 + 2] = 34 + v * 216; }
  addCM('mono', 'Monochrome fringes', b, true);
})();
addCM('rdbu', 'Red – blue', b64bytes(LUTS.rdbu), false);
addCM('balance', 'Balance (cmocean)', b64bytes(LUTS.balance), false);
addCM('viridis', 'Viridis', b64bytes(LUTS.viridis), false);
function cmStrip(cm, horizontal) {
  const key = horizontal ? 'hbar' : 'bar';
  if (cm[key]) return cm[key];
  const c = document.createElement('canvas');
  c.width = horizontal ? 256 : 1; c.height = horizontal ? 1 : 256;
  const ctx = c.getContext('2d'), img = ctx.createImageData(c.width, c.height);
  for (let k = 0; k < 256; k++) {
    const t = horizontal ? k / 255 : (255 - k) / 255;
    const li = Math.min(1023, Math.floor(t * (cm.cyclic ? 1023.999 : 1023))) * 3;
    img.data[k * 4] = cm.lut[li]; img.data[k * 4 + 1] = cm.lut[li + 1]; img.data[k * 4 + 2] = cm.lut[li + 2]; img.data[k * 4 + 3] = 255;
  }
  ctx.putImageData(img, 0, 0); cm[key] = c; return c;
}

/* =========================================================================
   parameters and state
   ========================================================================= */
const PD = {
  L:      { label: 'Length', unit: 'km', min: 0.5, max: 40, step: 0.1, tip: 'Along-strike length of the dike.' },
  W:      { label: 'Height (down-dip)', unit: 'km', min: 0.2, max: 20, step: 0.1, tip: 'Extent of the dike measured down its dip; its height when it is vertical.' },
  top:    { label: 'Depth to top', unit: 'km', min: 0, max: 15, step: 0.05, tip: 'Depth of the upper edge. 0 means the dike reaches the surface (an eruptive fissure).' },
  strike: { label: 'Strike', unit: '°', min: 0, max: 359, step: 1, tip: 'Azimuth of the dike, clockwise from north.' },
  dip:    { label: 'Dip', unit: '°', min: 0, max: 90, step: 1, tip: 'Measured to the right of the strike direction. 90° = vertical dike, 0° = horizontal sill.' },
  open:   { label: 'Opening', unit: 'm', min: -5, max: 10, step: 0.05, tip: 'Uniform tensile opening. Negative values close the crack (a draining dike).' },
  xc:     { label: 'Centre east', unit: 'km', min: -40, max: 40, step: 0.1, tip: 'East coordinate of the horizontal centroid of the dike plane. Shift-click a map to move the dike.' },
  yc:     { label: 'Centre north', unit: 'km', min: -40, max: 40, step: 0.1, tip: 'North coordinate of the horizontal centroid of the dike plane.' },
  mx:     { label: 'Centre east', unit: 'km', min: -40, max: 40, step: 0.1, tip: 'East coordinate of the point source.' },
  my:     { label: 'Centre north', unit: 'km', min: -40, max: 40, step: 0.1, tip: 'North coordinate of the point source.' },
  md:     { label: 'Depth', unit: 'km', min: 0.5, max: 20, step: 0.1, tip: 'Depth of the point source.' },
  dV:     { label: 'Volume change ΔV', unit: '10⁶ m³', min: -200, max: 200, step: 0.5, tip: 'Positive = inflation, negative = deflation (magma withdrawn).' },
  ratio:  { label: 'Dike / reservoir volume ratio', unit: '', min: 0.5, max: 6, step: 0.1, tip: 'With the link on, ΔV = −(dike volume) / ratio. Ratios above 1 account for magma compressibility.' },
  nu:     { label: 'Poisson’s ratio ν', unit: '', min: 0.15, max: 0.4, step: 0.01, tip: 'Elastic property of the half-space; 0.25 is the usual choice.' },
  wl:     { label: 'Wavelength λ', unit: 'cm', min: 1, max: 30, step: 0.01, tip: 'Radar wavelength. Editing it selects a custom mission.' },
  fringe: { label: 'Fringe interval', unit: 'cm', min: 0.5, max: 60, step: 0.1, tip: 'Line-of-sight displacement per colour cycle when the interval is custom.' },
  headA:  { label: 'Ascending heading', unit: '°', min: 0, max: 359, step: 1, tip: 'Flight direction of the ascending pass, clockwise from north (Sentinel-1 ≈ 348°).' },
  incA:   { label: 'Ascending incidence', unit: '°', min: 15, max: 55, step: 1, tip: 'Incidence angle of the ascending pass at the scene.' },
  headD:  { label: 'Descending heading', unit: '°', min: 0, max: 359, step: 1, tip: 'Flight direction of the descending pass (Sentinel-1 ≈ 192°).' },
  incD:   { label: 'Descending incidence', unit: '°', min: 15, max: 55, step: 1, tip: 'Incidence angle of the descending pass at the scene.' },
  H:      { label: 'Map half-width', unit: 'km', min: 4, max: 60, step: 0.5, tip: 'Half the side length of the mapped area.' },
  exag:   { label: 'Vertical exaggeration', unit: '×', min: 100, max: 300000, log: true, tip: 'Multiplies vertical displacement in the 3D relief only. Depths are always drawn to scale.' },
  opacity:{ label: 'Surface opacity', unit: '', min: 0.15, max: 1, step: 0.01, tip: 'Make the 3D surface see-through to view the intrusion beneath.' },
  aps:    { label: 'Atmospheric noise (RMS)', unit: 'cm', min: 0, max: 4, step: 0.05, tip: 'Random power-law phase screen added independently to each pass.' },
  pix:    { label: 'Radar pixel size', unit: 'm', min: 10, max: 250, step: 5, tip: 'Ground pixel after multilooking; sets where phase gradients decorrelate.' },
  animDur:{ label: 'Duration', unit: 's', min: 2, max: 20, step: 0.5, tip: 'Length of one growth sequence.' }
};
const DEFAULTS = {
  dikeOn: true, mogiOn: false,
  L: 10, W: 5, top: 1, strike: 0, dip: 90, open: 1, xc: 0, yc: 0,
  mx: -6, my: -4, md: 4, dV: -15, link: false, ratio: 3, nu: 0.25,
  mission: 's1', wl: 5.547, fringeMode: 'phys', fringe: 2.77, look: 'R',
  headA: 348, incA: 39, headD: 192, incD: 39,
  H: 15, cmapW: 'classic', cmapU: 'rdbu', shared: true, contours: true, shade: false,
  exag: 15000, opacity: 1, block: true, drape: 'ifgA',
  aps: 0, seed: 7, decor: false, pix: 40,
  animMode: 'lat1', animDur: 6, loop: true,
  theme: 'light', viewA: '3d', viewB: 'ifgA', viewC: 'ifgD'
};
const P = Object.assign({}, DEFAULTS);
const KIND = {};
['dikeOn', 'mogiOn', 'L', 'W', 'top', 'strike', 'dip', 'open', 'xc', 'yc', 'mx', 'my', 'md', 'dV', 'link', 'ratio', 'nu', 'H'].forEach(k => { KIND[k] = 'model'; });
['look', 'headA', 'incA', 'headD', 'incD', 'aps', 'seed'].forEach(k => { KIND[k] = 'los'; });
['mission', 'wl', 'fringeMode', 'fringe', 'cmapW', 'cmapU', 'shared', 'contours', 'shade', 'decor', 'pix'].forEach(k => { KIND[k] = 'view'; });
['exag', 'opacity', 'block', 'drape'].forEach(k => { KIND[k] = '3d'; });
['animMode', 'animDur', 'loop'].forEach(k => { KIND[k] = 'anim'; });

const MISSIONS = {
  s1:     { label: 'Sentinel-1 · C-band 5.55 cm', wl: 5.547 },
  nisarL: { label: 'NISAR · L-band 24 cm', wl: 24.0 },
  nisarS: { label: 'NISAR · S-band 9.4 cm', wl: 9.4 },
  alos2:  { label: 'ALOS-2 · L-band 23.8 cm', wl: 23.84 },
  tsx:    { label: 'TerraSAR-X · X-band 3.1 cm', wl: 3.107 },
  custom: { label: 'Custom wavelength', wl: null }
};
const VIEWS = [
  ['3d', '3D block model'],
  ['ifgA', 'Ascending interferogram'],
  ['ifgD', 'Descending interferogram'],
  ['losA', 'Ascending LOS (unwrapped)'],
  ['losD', 'Descending LOS (unwrapped)'],
  ['U', 'Vertical displacement'],
  ['E', 'East displacement'],
  ['N', 'North displacement'],
  ['H', 'Horizontal displacement']
];
const VIEW_NAME = Object.fromEntries(VIEWS);
const viewKind = v => (v === 'ifgA' || v === 'ifgD') ? 'wrap' : v === 'H' ? 'seq' : 'div';

const PRESET_BASE = { dikeOn: true, mogiOn: false, L: 10, W: 5, top: 1, strike: 0, dip: 90, open: 1, xc: 0, yc: 0, mx: -6, my: -4, md: 4, dV: -15, link: false, ratio: 3, H: 15 };
const PRESETS = [
  { id: 'vertical', label: 'Vertical dike', set: {} },
  { id: 'shallow', label: 'Shallow dike', set: { L: 12, W: 4, top: 0.25, open: 1.5 } },
  { id: 'deep', label: 'Deep dike', set: { L: 14, W: 6, top: 4, open: 2, H: 25 } },
  { id: 'dipping', label: 'Dipping dike', set: { dip: 60, W: 6 } },
  { id: 'ew', label: 'Vertical E–W dike', set: { strike: 90 } },
  { id: 'sill', label: 'Sill', set: { dip: 0, top: 3, W: 6, L: 6, open: 0.6 } },
  { id: 'mogi', label: 'Inflating reservoir', set: { dikeOn: false, mogiOn: true, mx: 0, my: 0, md: 4, dV: 12 } },
  { id: 'feeder', label: 'Dike + reservoir', set: { mogiOn: true, L: 16, W: 5, top: 1, strike: 35, open: 1.5, xc: 3, yc: 3, mx: -6.5, my: -5.5, md: 6, link: true, ratio: 3, H: 22 } }
];
const PRESET_TIPS = {
  vertical: 'Vertical dike striking north\u2013south, top at 1 km: the reference case.',
  shallow: 'Vertical dike with its top at 250 m: a narrow trough and very dense near-field fringes.',
  deep: 'Vertical dike with its top at 4 km: a broad, smooth signal with widely spaced uplift lobes.',
  dipping: 'Dike dipping 60\u00b0 to the east: uplift concentrated above the hanging wall.',
  ew: 'Vertical dike striking east\u2013west (strike 90\u00b0, dip 90\u00b0). It is still a vertical sheet, not a sill: its opening pushes the ground north and south, which near-polar radar orbits barely see.',
  sill: 'Horizontal sill at 3 km: concentric fringes and no central trough.',
  mogi: 'Inflating point source (Mogi) at 4 km depth.',
  feeder: '16 km dike fed by a reservoir that deflates by one third of the dike volume.'
};
const ICONS = {
  vertical: '<path class="g" d="M2 8h34"/><path class="s" d="M3 7c4.5 0 6.5-3.6 10-3.6 2.6 0 3.4 3.4 6 3.4s3.4-3.4 6-3.4c3.5 0 5.5 3.6 10 3.6"/><rect class="m" x="17.8" y="10.5" width="2.4" height="13" rx="1"/>',
  shallow: '<path class="g" d="M2 8h34"/><path class="s" d="M3 7c5 0 8-3.8 12-3.8 2.2 0 2.8 4.4 4 4.4s1.8-4.4 4-4.4c4 0 7 3.8 12 3.8"/><rect class="m" x="17.8" y="9" width="2.4" height="9" rx="1"/>',
  deep: '<path class="g" d="M2 8h34"/><path class="s" d="M3 7c4 0 7-2.4 10.5-2.4 2.5 0 3.6 1.4 5.5 1.4s3-1.4 5.5-1.4C28 4.6 31 7 35 7"/><rect class="m" x="17.8" y="15" width="2.4" height="9.5" rx="1"/>',
  dipping: '<path class="g" d="M2 8h34"/><path class="s" d="M3 7c4.5 0 6.5-2.2 9.5-2.2 2.4 0 3 2.6 5.4 2.6 2.8 0 4-4.6 7.6-4.6C30 2.8 32 7 35 7"/><line class="ml" x1="15.5" y1="11" x2="22.5" y2="23.5"/>',
  ew: '<path class="o" d="M3 12.5h21l11-8.5H14z"/><path class="mf" d="M8.5 8.2h21v12.6h-21z"/><path class="g" d="M3 12.5h21l11-8.5"/><path class="s" d="M5 7.4 7.4 4.4M7.4 4.4l.2 2.4M7.4 4.4l-2.3.6"/>',
  sill: '<path class="g" d="M2 8h34"/><path class="s" d="M3 7c6 0 9-3.4 16-3.4S29 7 35 7"/><rect class="m" x="9" y="16" width="20" height="2.4" rx="1"/>',
  mogi: '<path class="g" d="M2 8h34"/><path class="s" d="M3 7c6 0 9-3.6 16-3.6S29 7 35 7"/><circle class="m" cx="19" cy="17.5" r="4.3"/>',
  feeder: '<path class="g" d="M2 8h34"/><path class="s" d="M3 6.4c4 0 6 2.6 9 2.6s5-3.2 9-3.2c2 0 2.6 1.6 4 1.6s2-3.4 4-3.4c2.6 0 4 2.4 6 2.4"/><circle class="m" cx="11" cy="19" r="3.6"/><rect class="m" x="25" y="10.5" width="2.4" height="12" rx="1"/><path class="g" d="M14.4 18 24.6 14" stroke-dasharray="1.6 1.6"/>'
};
const ICO = {
  download: '<svg viewBox="0 0 24 24"><path d="M12 4v11"/><path d="M7.5 10.5 12 15l4.5-4.5"/><path d="M5 19h14"/></svg>',
  expand: '<svg viewBox="0 0 24 24"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>',
  shrink: '<svg viewBox="0 0 24 24"><path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5"/></svg>',
  reset: '<svg viewBox="0 0 24 24"><path d="M4 12a8 8 0 1 0 2.4-5.7"/><path d="M4 4v4h4"/></svg>',
  top: '<svg viewBox="0 0 24 24"><rect x="5" y="5" width="14" height="14" rx="2"/><circle cx="12" cy="12" r="2"/></svg>',
  spin: '<svg viewBox="0 0 24 24"><path d="M20.5 12a8.5 8.5 0 1 1-2.6-6.1"/><path d="M20.5 3.5v5h-5"/></svg>',
  xray: '<svg viewBox="0 0 24 24"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>',
  profile: '<svg viewBox="0 0 24 24"><path d="M5 18 19 6"/><circle cx="5" cy="18" r="2.2"/><circle cx="19" cy="6" r="2.2"/></svg>'
};

/* view state */
const V = { hover: null, drag: null, profile: { custom: false, A: null, B: null }, maxed: null };
let TH = {};
let G = { ready: false };
let gridQ = 'draft';
let computeGen = 0;
const N_DRAFT = 120, N_FINE = 400, N_ANIM = 110;
const OUT = new Float64Array(3);

/* =========================================================================
   theme
   ========================================================================= */
function readTheme() {
  const cs = getComputedStyle(document.body), g = n => cs.getPropertyValue(n).trim();
  const dark = document.body.classList.contains('dark');
  FONT = cs.fontFamily || FONT;
  TH = {
    dark, panel: g('--panel'), panel2: g('--panel2'), bg: g('--bg'), ink: g('--ink'), ink2: g('--ink2'), muted: g('--muted'), faint: g('--faint'),
    line: g('--line'), line2: g('--line2'), accent: g('--accent'), magma: g('--magma'),
    nan: dark ? [44, 52, 66] : [208, 214, 223],
    pill: dark ? 'rgba(7,11,18,0.62)' : 'rgba(255,255,255,0.82)', pillInk: dark ? '#e9eef7' : '#152033',
    cU: dark ? '#ff6b6b' : '#d33a3a', cH: dark ? '#5fb6ff' : '#1f6fd1', cA: dark ? '#c69cff' : '#7b3fb8', cD: dark ? '#ffb454' : '#d9771a',
    crust: dark ? ['#1a2333', '#0e1520'] : ['#eef1f5', '#dde3ea'],
    dike: dark ? '#d6dce6' : '#2c313a', dikeOpen: dark ? '#7f8898' : '#9aa3b2', dikeRGB: dark ? '214,220,230' : '44,49,58',
    dikeHalo: dark ? 'rgba(0,0,0,0.55)' : 'rgba(255,255,255,0.9)'
  };
}
function setTheme(t) {
  P.theme = t;
  document.body.classList.toggle('dark', t === 'dark');
  document.body.classList.toggle('light', t !== 'dark');
  const mt = document.querySelector('meta[name=theme-color]'); if (mt) mt.content = t === 'dark' ? '#0b111b' : '#f7f9fc';
  readTheme();
}

/* =========================================================================
   sidebar
   ========================================================================= */
const CTRL = {};
function fromLog(d, x) { return d.min * Math.pow(d.max / d.min, x / 1000); }
function toLog(d, v) { return 1000 * Math.log(v / d.min) / Math.log(d.max / d.min); }
function tipHTML(t) { return t ? ` <i class="tip" title="${t.replace(/"/g, '&quot;')}">?</i>` : ''; }
function sliderRow(key) {
  const d = PD[key], row = el('div', 'row'); row.dataset.key = key;
  const top = el('div', 'row-top');
  const lab = el('label', null, d.label + tipHTML(d.tip)); lab.htmlFor = 'in-' + key; lab.title = 'Double-click to restore the default';
  const val = el('div', 'val');
  const num = el('input'); num.type = 'number'; num.id = 'num-' + key; num.min = d.min; num.max = d.max; num.step = d.log ? 1 : d.step; num.setAttribute('aria-label', d.label + ' value');
  val.append(num, el('span', 'unit', d.unit));
  top.append(lab, val);
  const rng = el('input'); rng.type = 'range'; rng.id = 'in-' + key;
  if (d.log) { rng.min = 0; rng.max = 1000; rng.step = 1; } else { rng.min = d.min; rng.max = d.max; rng.step = d.step; }
  row.append(top, rng);
  rng.addEventListener('input', () => setP(key, d.log ? Math.round(fromLog(d, +rng.value)) : +rng.value));
  rng.addEventListener('change', () => scheduleRefine(KIND[key] === 'model'));
  num.addEventListener('change', () => { let v = parseFloat(num.value); if (!isFinite(v)) { syncCtrl(key); return; } setP(key, clamp(v, d.min, d.max)); });
  num.addEventListener('keydown', e => { if (e.key === 'Enter') num.blur(); });
  lab.addEventListener('dblclick', () => setP(key, DEFAULTS[key]));
  CTRL[key] = { rng, num, row, d };
  return row;
}
function switchRow(key, label, tip) {
  const r = el('label', 'srow'); r.innerHTML = `<span>${label}${tipHTML(tip)}</span>`;
  const sw = el('input', 'switch'); sw.type = 'checkbox'; sw.id = 'in-' + key; sw.setAttribute('aria-label', label);
  sw.addEventListener('change', () => setP(key, sw.checked));
  r.append(sw); CTRL[key] = { sw, row: r }; return r;
}
function selectRow(key, label, options, tip) {
  const r = el('div', 'srow'); r.append(el('span', null, label + tipHTML(tip)));
  const s = el('select'); s.id = 'in-' + key; s.setAttribute('aria-label', label);
  for (const [v, t] of options) { const o = el('option', null, t); o.value = v; s.append(o); }
  s.addEventListener('change', () => setP(key, s.value));
  r.append(s); CTRL[key] = { sel: s, row: r }; return r;
}
function syncCtrl(key) {
  const c = CTRL[key]; if (!c) return;
  const v = P[key];
  if (c.rng) {
    const d = c.d;
    if (d.log) { c.rng.value = toLog(d, v); c.num.value = Math.round(v); }
    else { c.rng.value = v; c.num.value = plain(v, decs(d.step)); }
    const pct = d.log ? toLog(d, v) / 10 : (v - d.min) / (d.max - d.min) * 100;
    c.rng.style.setProperty('--pct', clamp(pct, 0, 100).toFixed(2) + '%');
  } else if (c.sw) c.sw.checked = !!v;
  else if (c.sel) c.sel.value = v;
}
function syncAll() { Object.keys(CTRL).forEach(syncCtrl); updateInfo(); updateEnabled(); }
function section(id, title, sub, open, toggleKey, fill) {
  const d = el('details', 'sec'); d.id = 'sec-' + id; if (open) d.open = true;
  const s = el('summary');
  s.innerHTML = `<svg class="chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 6l6 6-6 6"/></svg><div class="sec-t"><b>${title}</b><span>${sub}</span></div>`;
  if (toggleKey) {
    const sw = el('input', 'switch'); sw.type = 'checkbox'; sw.id = 'in-' + toggleKey; sw.title = 'Include this source'; sw.setAttribute('aria-label', 'Include ' + title.toLowerCase());
    sw.addEventListener('click', e => e.stopPropagation());
    sw.addEventListener('change', () => { setP(toggleKey, sw.checked); if (sw.checked) d.open = true; });
    s.append(sw); CTRL[toggleKey] = { sw };
  }
  d.append(s);
  const body = el('div', 'sec-body'); d.append(body); fill(body);
  return d;
}
function buildSidebar() {
  const sb = $('#sidebar');
  sb.append(el('div', 'side-h', '<span>Scenarios</span>'));
  const pg = el('div', 'presets');
  for (const pr of PRESETS) {
    const b = el('button', 'preset', `<svg viewBox="0 0 38 26" aria-hidden="true">${ICONS[pr.id]}</svg><span>${pr.label}</span>`);
    b.type = 'button'; b.dataset.preset = pr.id; b.title = PRESET_TIPS[pr.id] || pr.label;
    b.addEventListener('click', () => applyPreset(pr.id));
    pg.append(b);
  }
  sb.append(pg);
  sb.append(el('div', 'side-h', '<span>Model</span>'));
  sb.append(section('dike', 'Dike', 'Okada (1985) rectangular tensile dislocation', true, 'dikeOn', b => {
    ['L', 'W', 'top', 'strike', 'dip', 'open', 'xc', 'yc'].forEach(k => b.append(sliderRow(k)));
    { const i = el('div', 'info'); i.id = 'dikeInfo'; b.append(i); }
  }));
  sb.append(section('res', 'Reservoir', 'Mogi point source, added to the dike', false, 'mogiOn', b => {
    ['mx', 'my', 'md', 'dV'].forEach(k => b.append(sliderRow(k)));
    b.append(switchRow('link', 'Link ΔV to the dike volume', 'Deflation balances the dike volume divided by the ratio below.'));
    b.append(sliderRow('ratio'));
    { const i = el('div', 'info'); i.id = 'resInfo'; b.append(i); }
  }));
  sb.append(section('anim', 'Propagation', 'Kinematic growth of the current geometry', true, null, b => {
    b.append(selectRow('animMode', 'Mode', [['lat1', 'Lateral, tip along strike'], ['lat2', 'Lateral, tip against strike'], ['bi', 'Lengthening both ways'], ['up', 'Upward, top rising'], ['open', 'Inflation, opening grows']]));
    const ctl = el('div', 'anim-ctl');
    const play = el('button', 'btn primary', '▶ Play'); play.id = 'btnPlay'; play.type = 'button'; play.title = 'Play or pause (Space)';
    const tr = el('input'); tr.type = 'range'; tr.id = 'animT'; tr.min = 0; tr.max = 1000; tr.step = 1; tr.value = 1000; tr.setAttribute('aria-label', 'Growth stage');
    tr.style.setProperty('--pct', '100%');
    const pct = el('span', null, '100%'); pct.id = 'animPct';
    ctl.append(play, tr, pct); b.append(ctl);
    b.append(sliderRow('animDur'));
    b.append(switchRow('loop', 'Loop'));
    b.append(el('p', 'hint', 'Grows the dike from 4% to 100% of the geometry above. Drag the bar to step through the sequence; any edit returns to the full geometry.'));
    play.addEventListener('click', togglePlay);
    tr.addEventListener('input', () => scrubTo(+tr.value / 1000));
    tr.addEventListener('change', () => { if (!A.playing) refineAnim(); });
  }));
  sb.append(section('radar', 'Satellite', 'Wavelength and line-of-sight geometry', false, null, b => {
    b.append(selectRow('mission', 'Mission', Object.entries(MISSIONS).map(([k, m]) => [k, m.label])));
    b.append(sliderRow('wl'));
    b.append(selectRow('fringeMode', 'Fringe interval', [['phys', 'λ / 2 (physical)'], ['custom', 'Custom']], 'Each colour cycle of the wrapped interferogram equals this much line-of-sight motion.'));
    b.append(sliderRow('fringe'));
    b.append(selectRow('look', 'Look side', [['R', 'Right-looking'], ['L', 'Left-looking']]));
    ['headA', 'incA', 'headD', 'incD'].forEach(k => b.append(sliderRow(k)));
    { const i = el('div', 'info'); i.id = 'radarInfo'; b.append(i); }
  }));
  sb.append(section('display', 'Display', 'Colour, scale and 3D view', false, null, b => {
    b.append(selectRow('cmapW', 'Interferogram colours', ['classic', 'twilight', 'phase', 'mono'].map(k => [k, CM[k].label])));
    b.append(selectRow('cmapU', 'Displacement colours', ['rdbu', 'balance'].map(k => [k, CM[k].label])));
    b.append(switchRow('shared', 'Shared colour scale', 'Use one symmetric scale for east, north, vertical and both LOS maps so they can be compared directly.'));
    b.append(switchRow('contours', 'Contours on displacement maps'));
    b.append(switchRow('shade', 'Relief shading from uplift', 'Shades every map by the slope of the vertical displacement, lit from the north-west.'));
    b.append(sliderRow('H'));
    const fb = el('div', 'minibtns'); const fit = el('button', 'btn', 'Fit map to source'); fit.type = 'button'; fit.addEventListener('click', () => setP('H', autoExtent(P))); fb.append(fit); b.append(fb);
    b.append(sliderRow('exag'));
    const eb = el('div', 'minibtns'); const ae = el('button', 'btn', 'Auto exaggeration'); ae.type = 'button'; ae.addEventListener('click', () => { if (G.ready) setP('exag', autoExag()); }); eb.append(ae); b.append(eb);
    b.append(sliderRow('opacity'));
    b.append(switchRow('block', 'Show crust block and depth scale'));
  }));
  sb.append(section('noise', 'Noise and coherence', 'Make the interferograms look like real data', false, null, b => {
    b.append(sliderRow('aps'));
    const nb = el('div', 'minibtns'); const rg = el('button', 'btn', 'New noise'); rg.type = 'button'; rg.addEventListener('click', () => setP('seed', (P.seed % 997) + 1)); nb.append(rg); b.append(nb);
    b.append(switchRow('decor', 'Gradient decorrelation', 'Phase gradients above about half a fringe per pixel cannot be measured; those pixels are given random phase.'));
    b.append(sliderRow('pix'));
  }));
  sb.append(section('medium', 'Elastic medium', 'Homogeneous half-space', false, null, b => { b.append(sliderRow('nu')); }));
  syncAll();
}
function updateInfo() {
  const di = $('#dikeInfo');
  if (di) {
    const g = Phys.makeDike(P), vol = P.L * P.W * P.open;
    const tE = P.xc + g.nx * g.hw / 2, tN = P.yc + g.ny * g.hw / 2;
    di.innerHTML = `Lower edge at <b>${fmt(g.bottom, 2)} km</b> · volume <b>${fmt(vol, dig(vol))} × 10⁶ m³</b><br>Top-edge midpoint at E <b>${fmt(tE, 2)}</b>, N <b>${fmt(tN, 2)}</b> km`;
  }
  const ri = $('#resInfo');
  if (ri) {
    const dv = effDV(P);
    ri.innerHTML = P.link && P.dikeOn ? `Linked: ΔV = −V<sub>dike</sub> / ${fmt(P.ratio, 1)} = <b>${fmt(dv, dig(dv))} × 10⁶ m³</b>` :
      `Point-source ΔV = <b>${fmt(dv, dig(dv))} × 10⁶ m³</b>${P.link ? ' (link needs the dike on)' : ''}`;
  }
  const ra = $('#radarInfo');
  if (ra) {
    const f = fringeCm();
    ra.innerHTML = `One colour cycle = <b>${fmt(f, f < 10 ? 2 : 1)} cm</b> of line-of-sight motion. Positive LOS = toward the satellite.`;
  }
}
function updateEnabled() {
  const dis = (k, off) => { const c = CTRL[k]; if (c && c.rng) { c.rng.disabled = off; c.num.disabled = off; c.row.style.opacity = off ? 0.45 : ''; } };
  dis('fringe', P.fringeMode !== 'custom');
  dis('dV', P.link && P.dikeOn);
  dis('ratio', !P.link);
  dis('pix', !P.decor);
  const sd = $('#sec-dike'), sr = $('#sec-res');
  if (sd) sd.classList.toggle('off', !P.dikeOn);
  if (sr) sr.classList.toggle('off', !P.mogiOn);
  const ap = $('#sec-anim'); if (ap) ap.classList.toggle('off', !P.dikeOn && !P.mogiOn);
}
function markPreset(id) { $$('.preset').forEach(b => b.classList.toggle('active', b.dataset.preset === id)); }

/* =========================================================================
   parameter changes and scheduling
   ========================================================================= */
let pend = 0, rafId = 0, refT = 0, hashT = 0;
function setP(key, v) {
  if (key === 'link' && v && P.mogiOn === false) { /* allowed; the info line explains */ }
  P[key] = v;
  syncCtrl(key);
  onParam(key);
}
function onParam(key) {
  const kind = KIND[key];
  if (kind !== 'anim' && (A.playing || A.t < 1)) stopAnim(true);
  if (key === 'mission' && MISSIONS[P.mission].wl) { P.wl = MISSIONS[P.mission].wl; syncCtrl('wl'); }
  if (key === 'wl') { const m = Object.keys(MISSIONS).find(k => MISSIONS[k].wl && Math.abs(MISSIONS[k].wl - P.wl) < 1e-6); P.mission = m || 'custom'; syncCtrl('mission'); }
  if (kind === 'model') markPreset(null);
  if (key === 'theme') return;
  if (key === 'opacity' && PANELS.A && PANELS.A.xrayBtn) PANELS.A.xrayBtn.classList.toggle('on', P.opacity < 0.999);
  if (key === 'drape' && PANELS.A && PANELS.A.drapeSel) PANELS.A.drapeSel.value = P.drape;
  updateInfo(); updateEnabled();
  if (kind === 'model') pend |= 4;
  else if (kind === 'los') pend |= 2;
  else if (kind === 'view') pend |= 1;
  else if (kind === '3d') pend |= 8;
  else if (key === 'animMode') { /* applied on play */ }
  else if (key.startsWith('view')) pend |= 1;
  requestFrame();
  scheduleHash();
}
function requestFrame() { if (!rafId) rafId = requestAnimationFrame(frame); }
function frame() {
  rafId = 0;
  const f = pend; pend = 0;
  if (!f) return;
  const T = {}; let t0 = performance.now();
  if (f & 4) { setGrid(computeSync(N_DRAFT, P)); gridQ = 'draft'; T.compute = performance.now() - t0; t0 = performance.now(); }
  if (f & 6) { derive(); T.derive = performance.now() - t0; }
  if (f & 7) renderAll('draft', T);
  else if (f & 8) { if (PANELS.A && PANELS.A.is3D()) { V3.update('draft'); update3DLegend(); } }
  DBG.last = T;
  scheduleRefine(!!(f & 4), !(f & 7));
}
function scheduleRefine(needGrid, only3d) {
  clearTimeout(refT);
  refT = setTimeout(() => {
    if (A.playing) return;
    if (only3d && !needGrid && gridQ === 'fine') { if (PANELS.A && PANELS.A.is3D()) { V3.update('fine'); update3DLegend(); } return; }
    if (needGrid || gridQ === 'draft') {
      const target = A.t < 1 ? animState(A.t) : P;
      computeAsync(N_FINE, target, g => { setGrid(g); gridQ = 'fine'; derive(); renderAll('fine'); setPerf(`grid ${g.n}² · ${Math.round(g.ms)} ms`); });
    } else renderAll('fine');
  }, 150);
}
let booting = true;
function scheduleHash() { if (booting) return; clearTimeout(hashT); hashT = setTimeout(writeHash, 600); }
function setPerf(t) { const p = $('#perf'); if (p) p.textContent = t; }

/* =========================================================================
   presets and helpers on the model
   ========================================================================= */
function effDV(p) { return (p.link && p.dikeOn) ? -(p.L * p.W * p.open) / p.ratio : p.dV; }
function fringeCm() { return P.fringeMode === 'custom' ? P.fringe : P.wl / 2; }
function autoExtent(p) {
  let r = 6;
  if (p.dikeOn) { const g = Phys.makeDike(p); r = Math.max(r, Math.hypot(p.xc, p.yc) + p.L / 2 + 1.6 * g.bottom + 2); }
  if (p.mogiOn) r = Math.max(r, Math.hypot(p.mx, p.my) + 3 * p.md);
  return clamp(Math.ceil(r), 6, 60);
}
function exagLimit(p) {
  // Largest exaggeration for which the exaggerated subsidence above every part of the
  // intrusion stays above 70 % of that part's depth (60 % for the point source).
  const src = buildSources(p), o = new Float64Array(3); let lim = Infinity;
  if (p.dikeOn) {
    const g = Phys.makeDike(p), sd = Math.sin(g.dip * D2R);
    for (let i = 0; i <= 10; i++) for (let j = 0; j <= 5; j++) {
      const a = i / 10, b = j / 5;
      const E = g.x0E + a * g.L * g.sx + b * g.hw * g.nx, N = g.x0N + a * g.L * g.sy + b * g.hw * g.ny, dep = g.bottom - b * g.W * sd;
      Phys.displacement(E, N, src, o);
      if (-o[2] > 1e-6) lim = Math.min(lim, 0.7 * Math.max(dep, 0.3) * 1000 / -o[2]);
    }
  }
  if (p.mogiOn) { Phys.displacement(p.mx, p.my, src, o); if (-o[2] > 1e-6) lim = Math.min(lim, 0.6 * p.md * 1000 / -o[2]); }
  return lim;
}
function autoExag() {
  const m = Math.max(Math.abs(G.stats.uMax), Math.abs(G.stats.uMin), 1e-6);
  const v = Math.min(0.18 * G.H * 1000 / m, exagLimit(G.p));
  const p = Math.pow(10, Math.floor(Math.log10(v)));
  return clamp(Math.floor(v / p * 2) / 2 * p, PD.exag.min, PD.exag.max);
}
function applyPreset(id) {
  const pr = PRESETS.find(p => p.id === id); if (!pr) return;
  stopAnim(true);
  Object.assign(P, PRESET_BASE, pr.set);
  V.profile.custom = false;
  syncAll(); markPreset(id);
  setGrid(computeSync(N_DRAFT, P)); gridQ = 'draft'; derive();
  P.exag = autoExag(); syncCtrl('exag');
  V3.resetOnNext();
  renderAll('draft'); scheduleRefine(true); scheduleHash();
  const sr = $('#sec-res'); if (sr && P.mogiOn) sr.open = true;
}
function depthExtent(p) {
  let m = 2;
  if (p.dikeOn) m = Math.max(m, Phys.makeDike(p).bottom);
  if (p.mogiOn) m = Math.max(m, p.md);
  return clamp(Math.ceil((m * 1.2 + 1) / 2) * 2, 4, 30);
}

/* =========================================================================
   grid computation
   ========================================================================= */
function buildSources(p) {
  return { nu: p.nu, dike: p.dikeOn ? Phys.makeDike(p) : null, mogi: p.mogiOn ? { xc: p.mx, yc: p.my, depth: p.md, dV: effDV(p) } : null };
}
function newGrid(n, p) {
  const N2 = n * n;
  return { ready: true, n, H: p.H, p: Object.assign({}, p), src: buildSources(p), E: new Float32Array(N2), N: new Float32Array(N2), U: new Float32Array(N2) };
}
function computeRows(g, j0, j1) {
  const n = g.n, H = g.H, st = 2 * H / n, src = g.src;
  for (let j = j0; j < j1; j++) {
    const yN = H - (j + 0.5) * st;
    for (let i = 0; i < n; i++) {
      Phys.displacement(-H + (i + 0.5) * st, yN, src, OUT);
      const k = j * n + i; g.E[k] = OUT[0]; g.N[k] = OUT[1]; g.U[k] = OUT[2];
    }
  }
}
function computeSync(n, p) { computeGen++; const g = newGrid(n, p); const t0 = performance.now(); computeRows(g, 0, n); g.ms = performance.now() - t0; return g; }
function computeAsync(n, p, done) {
  const gen = ++computeGen, g = newGrid(n, p), t0 = performance.now(); let j = 0;
  (function work() {
    if (gen !== computeGen) return;
    const ts = performance.now();
    while (j < n && performance.now() - ts < 14) { const j1 = Math.min(n, j + 4); computeRows(g, j, j1); j = j1; }
    if (j < n) setTimeout(work, 0); else { g.ms = performance.now() - t0; if (gen === computeGen) done(g); }
  })();
}
function setGrid(g) { G = g; }
function sampleGrid(arr, E, N) {
  const g = G, n = g.n, st = 2 * g.H / n;
  let gi = (E + g.H) / st - 0.5, gj = (g.H - N) / st - 0.5;
  gi = clamp(gi, 0, n - 1.000001); gj = clamp(gj, 0, n - 1.000001);
  const i0 = gi | 0, j0 = gj | 0, fx = gi - i0, fy = gj - j0, k = j0 * n + i0;
  const a = arr[k], b = arr[k + 1], c = arr[k + n], d = arr[k + n + 1];
  return a + (b - a) * fx + (c - a + (a - b - c + d) * fx) * fy;
}

/* atmospheric phase screens: power-law (exponent -8/3) random fields */
const SCR_N = 256, SCR_L = 128, SCREENS = {};
function fft(re, im, n, inv) {
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit;
    if (i < j) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = 2 * Math.PI / len * (inv ? 1 : -1), wr = Math.cos(ang), wi = Math.sin(ang), half = len >> 1;
    for (let i = 0; i < n; i += len) {
      let cr = 1, ci = 0;
      for (let k = 0; k < half; k++) {
        const a = i + k, b = a + half;
        const br = re[b] * cr - im[b] * ci, bi = re[b] * ci + im[b] * cr;
        re[b] = re[a] - br; im[b] = im[a] - bi; re[a] += br; im[a] += bi;
        const t = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = t;
      }
    }
  }
}
function getScreen(seed) {
  if (SCREENS[seed]) return SCREENS[seed];
  const n = SCR_N, rnd = mulberry32(seed * 9973 + 17);
  const gauss = () => { let u = 0; while (u === 0) u = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rnd()); };
  const re = new Float64Array(n * n), im = new Float64Array(n * n), k0 = 1 / 60;
  for (let j = 0; j < n; j++) {
    const ky = (j <= n / 2 ? j : j - n) / SCR_L;
    for (let i = 0; i < n; i++) {
      if (i === 0 && j === 0) continue;
      const kx = (i <= n / 2 ? i : i - n) / SCR_L, a = Math.pow(kx * kx + ky * ky + k0 * k0, -2 / 3);
      re[j * n + i] = gauss() * a; im[j * n + i] = gauss() * a;
    }
  }
  const rr = new Float64Array(n), ri = new Float64Array(n);
  for (let j = 0; j < n; j++) { for (let i = 0; i < n; i++) { rr[i] = re[j * n + i]; ri[i] = im[j * n + i]; } fft(rr, ri, n, true); for (let i = 0; i < n; i++) { re[j * n + i] = rr[i]; im[j * n + i] = ri[i]; } }
  for (let i = 0; i < n; i++) { for (let j = 0; j < n; j++) { rr[j] = re[j * n + i]; ri[j] = im[j * n + i]; } fft(rr, ri, n, true); for (let j = 0; j < n; j++) { re[j * n + i] = rr[j]; im[j * n + i] = ri[j]; } }
  const out = new Float32Array(n * n); let m = 0, s2 = 0;
  for (let k = 0; k < n * n; k++) m += re[k];
  m /= n * n;
  for (let k = 0; k < n * n; k++) { const v = re[k] - m; out[k] = v; s2 += v * v; }
  const sd = Math.sqrt(s2 / (n * n)) || 1;
  for (let k = 0; k < n * n; k++) out[k] /= sd;
  SCREENS[seed] = out; return out;
}
function sampleScreen(s, E, N) {
  const fx = (E + SCR_L / 2) / SCR_L * SCR_N, fy = (SCR_L / 2 - N) / SCR_L * SCR_N;
  let i0 = Math.floor(fx), j0 = Math.floor(fy); const tx = fx - i0, ty = fy - j0;
  i0 = ((i0 % SCR_N) + SCR_N) % SCR_N; j0 = ((j0 % SCR_N) + SCR_N) % SCR_N;
  const i1 = (i0 + 1) % SCR_N, j1 = (j0 + 1) % SCR_N;
  const a = s[j0 * SCR_N + i0], b = s[j0 * SCR_N + i1], c = s[j1 * SCR_N + i0], d = s[j1 * SCR_N + i1];
  return a + (b - a) * tx + (c - a + (a - b - c + d) * tx) * ty;
}
function gradField(F, out, n, st, sx, sy) {
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const k = j * n + i;
      const iL = i > 0 ? k - 1 : k, iR = i < n - 1 ? k + 1 : k;
      const jU = j > 0 ? k - n : k, jD = j < n - 1 ? k + n : k;
      const dx = (F[iR] - F[iL]) / ((iR - iL) * st);
      const dy = (F[jU] - F[jD]) / (((jU !== k ? 1 : 0) + (jD !== k ? 1 : 0)) * st);
      out[k] = Math.sqrt(dx * dx + dy * dy);
      if (sx) { sx[k] = dx; sy[k] = dy; }
    }
  }
}
function derive() {
  const g = G, n = g.n, N2 = n * n, H = g.H, st = 2 * H / n;
  const look = P.look === 'L' ? -1 : 1;
  const vA = Phys.losVec(P.headA, P.incA, look), vD = Phys.losVec(P.headD, P.incD, look);
  g.vA = vA; g.vD = vD;
  if (!g.LA) {
    g.LA = new Float32Array(N2); g.LD = new Float32Array(N2); g.HM = new Float32Array(N2);
    g.gE = new Float32Array(N2); g.gN = new Float32Array(N2); g.gU = new Float32Array(N2); g.gA = new Float32Array(N2); g.gD = new Float32Array(N2); g.gH = new Float32Array(N2);
    g.UX = new Float32Array(N2); g.UY = new Float32Array(N2);
  }
  const aps = P.aps / 100, sA = aps > 0 ? getScreen(P.seed * 2 + 1) : null, sD = aps > 0 ? getScreen(P.seed * 2 + 2) : null;
  let vE = 0, vN = 0, vU = 0, vAm = 0, vDm = 0, hmax = 0, uMin = Infinity, uMax = -Infinity, a0 = Infinity, a1 = -Infinity, d0 = Infinity, d1 = -Infinity;
  for (let j = 0; j < n; j++) {
    const yN = H - (j + 0.5) * st;
    for (let i = 0; i < n; i++) {
      const k = j * n + i, e = g.E[k], nn = g.N[k], u = g.U[k];
      if (!(e === e && nn === nn && u === u)) { g.LA[k] = NaN; g.LD[k] = NaN; g.HM[k] = NaN; continue; }
      let la = e * vA[0] + nn * vA[1] + u * vA[2], ld = e * vD[0] + nn * vD[1] + u * vD[2];
      if (la < a0) a0 = la; if (la > a1) a1 = la; if (ld < d0) d0 = ld; if (ld > d1) d1 = ld;
      if (aps > 0) { const xE = -H + (i + 0.5) * st; la += aps * sampleScreen(sA, xE, yN); ld += aps * sampleScreen(sD, xE, yN); }
      g.LA[k] = la; g.LD[k] = ld;
      const hm = Math.sqrt(e * e + nn * nn); g.HM[k] = hm;
      const ae = Math.abs(e), an = Math.abs(nn), au = Math.abs(u), aa = Math.abs(la), ad = Math.abs(ld);
      if (ae > vE) vE = ae; if (an > vN) vN = an; if (au > vU) vU = au; if (aa > vAm) vAm = aa; if (ad > vDm) vDm = ad; if (hm > hmax) hmax = hm;
      if (u < uMin) uMin = u; if (u > uMax) uMax = u;
    }
  }
  gradField(g.E, g.gE, n, st); gradField(g.N, g.gN, n, st); gradField(g.U, g.gU, n, st, g.UX, g.UY);
  gradField(g.LA, g.gA, n, st); gradField(g.LD, g.gD, n, st); gradField(g.HM, g.gH, n, st);
  const samp = []; for (let k = 0; k < N2; k += 5) { const v = g.gU[k]; if (v === v) samp.push(v); }
  samp.sort((x, y) => x - y);
  const g98 = samp.length ? samp[Math.floor(samp.length * 0.98)] : 0;
  g.shadeK = g98 > 0 ? 1.1 / g98 : 0;
  const tiny = 1e-9;
  g.stats = {
    vE: Math.max(vE, tiny), vN: Math.max(vN, tiny), vU: Math.max(vU, tiny), vA: Math.max(vAm, tiny), vD: Math.max(vDm, tiny),
    vShared: Math.max(vE, vN, vU, vAm, vDm, tiny), hmax: Math.max(hmax, tiny), uMin, uMax, losA: [a0, a1], losD: [d0, d1]
  };
}
function vmaxFor(view) {
  const s = G.stats;
  if (P.shared) return s.vShared;
  return { losA: s.vA, losD: s.vD, U: s.vU, E: s.vE, N: s.vN }[view] || s.vShared;
}

/* =========================================================================
   field painting (shared by the maps and the 3D drape)
   ========================================================================= */
const IDX = new Map();
function idxMap(res, n) {
  const key = res + ':' + n; let m = IDX.get(key); if (m) return m;
  const i0 = new Int32Array(res), f = new Float32Array(res);
  for (let p = 0; p < res; p++) {
    let gi = (p + 0.5) * n / res - 0.5;
    if (gi < 0) gi = 0; else if (gi > n - 1.000001) gi = n - 1.000001;
    const a = gi | 0; i0[p] = a; f[p] = gi - a;
  }
  m = { i0, f }; if (IDX.size > 40) IDX.clear(); IDX.set(key, m); return m;
}
function fieldArrays(view) {
  const g = G;
  switch (view) {
    case 'ifgA': case 'losA': return [g.LA, g.gA];
    case 'ifgD': case 'losD': return [g.LD, g.gD];
    case 'U': return [g.U, g.gU];
    case 'E': return [g.E, g.gE];
    case 'N': return [g.N, g.gN];
    default: return [g.HM, g.gH];
  }
}
function paintField(view, img) {
  const g = G, n = g.n, res = img.width, out = img.data, m = idxMap(res, n), I0 = m.i0, FF = m.f;
  const kind = viewKind(view), [F, GR] = fieldArrays(view), H = g.H, pxKm = 2 * H / res, LN = 1024;
  const nr = TH.nan[0], ng = TH.nan[1], nb = TH.nan[2];
  let o = 0;
  if (kind === 'wrap') {
    const cm = CM[P.cmapW], lut = cm.lut, mr = cm.mean[0], mg = cm.mean[1], mb = cm.mean[2];
    const inv = 100 / fringeCm(), aaK = inv * pxKm;
    const decor = P.decor, pixKm = P.pix / 1000, dK = inv * pixKm, seed = (P.seed * 7919) | 0;
    for (let py = 0; py < res; py++) {
      const j0 = I0[py], fy = FF[py], r0 = j0 * n, r1 = r0 + n, Nk = H - (py + 0.5) * pxKm;
      for (let px = 0; px < res; px++, o += 4) {
        const i0 = I0[px], fx = FF[px], a = r0 + i0, c = r1 + i0;
        const v00 = F[a], v10 = F[a + 1], v01 = F[c], v11 = F[c + 1];
        const v = v00 + (v10 - v00) * fx + (v01 - v00 + (v00 - v10 - v01 + v11) * fx) * fy;
        if (!(v === v)) { out[o] = nr; out[o + 1] = ng; out[o + 2] = nb; out[o + 3] = 255; continue; }
        const g00 = GR[a], g10 = GR[a + 1], g01 = GR[c], g11 = GR[c + 1];
        const gr = g00 + (g10 - g00) * fx + (g01 - g00 + (g00 - g10 - g01 + g11) * fx) * fy;
        let t = v * inv; t -= Math.floor(t);
        let li = (t * LN) | 0; if (li >= LN) li = LN - 1; li *= 3;
        let r = lut[li], gg = lut[li + 1], b = lut[li + 2];
        if (decor) {
          const rho = gr * dK;
          if (rho > 0.3) {
            const w = smoothstep(0.3, 0.5, rho), Ek = -H + (px + 0.5) * pxKm;
            const hx = Math.floor(Ek / pixKm), hy = Math.floor(Nk / pixKm);
            if (hash01(hx, hy, seed) < w) { const lj = ((hash01(hy, hx, seed ^ 0x5bd1e995) * LN) | 0) * 3; out[o] = lut[lj]; out[o + 1] = lut[lj + 1]; out[o + 2] = lut[lj + 2]; out[o + 3] = 255; continue; }
          }
        }
        const dens = gr * aaK;
        if (dens > 0.3) { const w = smoothstep(0.3, 0.62, dens); r += (mr - r) * w; gg += (mg - gg) * w; b += (mb - b) * w; }
        out[o] = r; out[o + 1] = gg; out[o + 2] = b; out[o + 3] = 255;
      }
    }
  } else {
    const seq = kind === 'seq', cm = seq ? CM.viridis : CM[P.cmapU], lut = cm.lut;
    const vmax = seq ? g.stats.hmax : vmaxFor(view), inv = 1 / vmax;
    const contours = P.contours, ci = seq ? niceStep(vmax, 6) : niceStep(2 * vmax, 12), ciInv = 1 / ci;
    for (let py = 0; py < res; py++) {
      const j0 = I0[py], fy = FF[py], r0 = j0 * n, r1 = r0 + n;
      for (let px = 0; px < res; px++, o += 4) {
        const i0 = I0[px], fx = FF[px], a = r0 + i0, c = r1 + i0;
        const v00 = F[a], v10 = F[a + 1], v01 = F[c], v11 = F[c + 1];
        const v = v00 + (v10 - v00) * fx + (v01 - v00 + (v00 - v10 - v01 + v11) * fx) * fy;
        if (!(v === v)) { out[o] = nr; out[o + 1] = ng; out[o + 2] = nb; out[o + 3] = 255; continue; }
        let t = v * inv, li;
        if (seq) { t = t < 0 ? 0 : t > 1 ? 1 : t; li = ((t * (LN - 1)) + 0.5) | 0; }
        else { t = t < -1 ? -1 : t > 1 ? 1 : t; li = (((t + 1) * 0.5 * (LN - 1)) + 0.5) | 0; }
        li *= 3;
        let r = lut[li], gg = lut[li + 1], b = lut[li + 2];
        if (contours) {
          const g00 = GR[a], g10 = GR[a + 1], g01 = GR[c], g11 = GR[c + 1];
          const gr = g00 + (g10 - g00) * fx + (g01 - g00 + (g00 - g10 - g01 + g11) * fx) * fy;
          const uu = v * ciInv, kk = Math.round(uu), dist = Math.abs(uu - kk), gpx = gr * ciInv * pxKm;
          if (gpx > 1e-9 && gpx < 0.6) {
            const dpx = dist / gpx;
            if (dpx < 1.3) {
              let al = (1 - dpx / 1.3) * (kk === 0 && !seq ? 0.62 : 0.26);
              al *= 1 - smoothstep(0.3, 0.6, gpx);
              r *= 1 - al; gg *= 1 - al; b *= 1 - al;
            }
          }
        }
        out[o] = r; out[o + 1] = gg; out[o + 2] = b; out[o + 3] = 255;
      }
    }
  }
  if (P.shade && g.shadeK > 0) applyShade(img);
}
function applyShade(img) {
  const g = G, n = g.n, res = img.width, d = img.data, m = idxMap(res, n), I0 = m.i0, FF = m.f, SX = g.UX, SY = g.UY, sk = g.shadeK;
  let o = 0;
  for (let py = 0; py < res; py++) {
    const j0 = I0[py], fy = FF[py], r0 = j0 * n, r1 = r0 + n;
    for (let px = 0; px < res; px++, o += 4) {
      const i0 = I0[px], fx = FF[px], a = r0 + i0, c = r1 + i0;
      const sx = SX[a] + (SX[a + 1] - SX[a]) * fx + (SX[c] - SX[a] + (SX[a] - SX[a + 1] - SX[c] + SX[c + 1]) * fx) * fy;
      const sy = SY[a] + (SY[a + 1] - SY[a]) * fx + (SY[c] - SY[a] + (SY[a] - SY[a + 1] - SY[c] + SY[c + 1]) * fx) * fy;
      if (!(sx === sx && sy === sy)) continue;
      const zx = clamp(sx * sk, -3, 3), zy = clamp(sy * sk, -3, 3);
      const I = (0.5 * zx - 0.5 * zy + 0.7071) / Math.sqrt(zx * zx + zy * zy + 1);
      const f = 1 + 0.85 * (I - 0.7071);
      d[o] *= f; d[o + 1] *= f; d[o + 2] *= f;
    }
  }
}

/* =========================================================================
   map drawing helpers
   ========================================================================= */
function strokeHalo(ctx, w, color, halo) {
  ctx.lineWidth = w + 2.4; ctx.strokeStyle = halo || 'rgba(0,0,0,0.55)'; ctx.stroke();
  ctx.lineWidth = w; ctx.strokeStyle = color; ctx.stroke();
}
function drawSources(ctx, p, toXY, k) {
  ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  if (p.dikeOn) {
    const g = Phys.makeDike(p), c = Phys.dikeCorners(g).map(q => toXY(q[0], q[1]));
    const flat = p.dip < 10;
    if (g.hw > 0.03) {
      ctx.beginPath(); ctx.moveTo(c[0][0], c[0][1]); for (let i = 1; i < 4; i++) ctx.lineTo(c[i][0], c[i][1]); ctx.closePath();
      if (!flat) ctx.setLineDash([5 * k, 4 * k]); strokeHalo(ctx, (flat ? 1.8 : 1.2) * k, 'rgba(255,255,255,0.95)'); ctx.setLineDash([]);
    }
    if (flat) { ctx.restore(); if (p.mogiOn) drawMogiMark(ctx, p, toXY, k); return; }
    ctx.beginPath(); ctx.moveTo(c[2][0], c[2][1]); ctx.lineTo(c[3][0], c[3][1]);
    strokeHalo(ctx, 2.6 * k, '#ffffff', 'rgba(0,0,0,0.6)');
    ctx.beginPath(); ctx.moveTo(c[2][0], c[2][1]); ctx.lineTo(c[3][0], c[3][1]);
    ctx.lineWidth = 1.3 * k; ctx.strokeStyle = p.open < 0 ? '#9aa3b2' : '#1c2028'; ctx.stroke();
  }
  ctx.restore();
  if (p.mogiOn) drawMogiMark(ctx, p, toXY, k);
}
function drawMogiMark(ctx, p, toXY, k) {
  ctx.save(); ctx.lineCap = 'round';
  const m = toXY(p.mx, p.my), r = 6 * k;
  ctx.beginPath(); ctx.arc(m[0], m[1], r, 0, 2 * Math.PI); strokeHalo(ctx, 1.6 * k, '#ffffff');
  ctx.beginPath(); ctx.moveTo(m[0] - r * 0.55, m[1]); ctx.lineTo(m[0] + r * 0.55, m[1]);
  if (effDV(p) > 0) { ctx.moveTo(m[0], m[1] - r * 0.55); ctx.lineTo(m[0], m[1] + r * 0.55); }
  strokeHalo(ctx, 1.4 * k, '#ffffff');
  ctx.restore();
}
function profileEnds() {
  if (V.profile.custom && V.profile.A) return V.profile;
  const H = P.H;
  let C, u;
  if (P.dikeOn) { C = [P.xc, P.yc]; const st = P.strike * D2R; u = [Math.cos(st), -Math.sin(st)]; }
  else if (P.mogiOn) { C = [P.mx, P.my]; u = [1, 0]; }
  else { C = [0, 0]; u = [1, 0]; }
  let t0 = -Infinity, t1 = Infinity;
  for (let ax = 0; ax < 2; ax++) {
    if (Math.abs(u[ax]) < 1e-12) { if (Math.abs(C[ax]) > H) return { A: [-H, 0], B: [H, 0], custom: false }; continue; }
    let a = (-H - C[ax]) / u[ax], b = (H - C[ax]) / u[ax]; if (a > b) { const t = a; a = b; b = t; }
    t0 = Math.max(t0, a); t1 = Math.min(t1, b);
  }
  if (!(t1 > t0)) return { A: [-H, 0], B: [H, 0], custom: false };
  return { A: [C[0] + t0 * u[0], C[1] + t0 * u[1]], B: [C[0] + t1 * u[0], C[1] + t1 * u[1]], custom: false };
}
function drawProfileLine(ctx, toXY, k) {
  const pr = profileEnds(), a = toXY(pr.A[0], pr.A[1]), b = toXY(pr.B[0], pr.B[1]);
  ctx.save(); ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]);
  ctx.setLineDash([6 * k, 5 * k]); strokeHalo(ctx, 1.3 * k, 'rgba(255,255,255,0.9)', 'rgba(0,0,0,0.45)'); ctx.setLineDash([]);
  const lab = (pt, t) => {
    const r = 7.5 * k; ctx.beginPath(); ctx.arc(pt[0], pt[1], r, 0, 2 * Math.PI); ctx.fillStyle = 'rgba(8,12,20,0.78)'; ctx.fill();
    ctx.lineWidth = 1; ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.font = `700 ${9.5 * k}px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(t, pt[0], pt[1] + 0.5);
  };
  const inset = (p, q) => { const dx = q[0] - p[0], dy = q[1] - p[1], L = Math.hypot(dx, dy) || 1, s = 9 * k; return [p[0] + dx / L * s, p[1] + dy / L * s]; };
  lab(inset(a, b), 'A'); lab(inset(b, a), 'B');
  ctx.restore();
}
function drawAxes(ctx, x, y, s, H, small) {
  ctx.save();
  const fs = small ? 9.5 : 10.5;
  ctx.font = `${fs}px ${FONT}`; ctx.fillStyle = TH.muted; ctx.strokeStyle = TH.line2; ctx.lineWidth = 1;
  const step = niceStep(2 * H, s < 240 ? 3 : s < 430 ? 4 : 6), d = decs(step);
  const vals = []; for (let v = Math.ceil((-H + 1e-6) / step) * step; v < H - 1e-6; v += step) vals.push(v);
  ctx.textAlign = 'center'; ctx.textBaseline = 'top';
  for (const v of vals) { const px = Math.round(x + (v + H) / (2 * H) * s) + 0.5; ctx.beginPath(); ctx.moveTo(px, y + s); ctx.lineTo(px, y + s + 3.5); ctx.stroke(); ctx.fillText(fmt(v, d), px, y + s + 5); }
  ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
  for (const v of vals) { const py = Math.round(y + (H - v) / (2 * H) * s) + 0.5; ctx.beginPath(); ctx.moveTo(x, py); ctx.lineTo(x - 3.5, py); ctx.stroke(); ctx.fillText(fmt(v, d), x - 5.5, py); }
  ctx.strokeRect(Math.round(x) + 0.5, Math.round(y) + 0.5, Math.round(s) - 1, Math.round(s) - 1);
  ctx.textAlign = 'right'; ctx.textBaseline = 'top'; ctx.fillStyle = TH.faint; ctx.fillText('km', x - 5.5, y + s + 5);
  ctx.restore();
}
function pill(ctx, x, y, w, h, r) {
  ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
function drawNorthScale(ctx, x, y, s, H, small) {
  const span = 2 * H, cands = [0.5, 1, 2, 5, 10, 20, 50];
  let km = cands[0]; for (const c of cands) if (c <= span * 0.24) km = c;
  const len = km / span * s, fs = small ? 9.5 : 10.5, h = small ? 20 : 23, w = len + (small ? 46 : 52);
  const px = x + 8, py = y + s - 8 - h;
  ctx.save();
  pill(ctx, px, py, w, h, 6); ctx.fillStyle = TH.pill; ctx.fill();
  const nx = px + 11, ny = py + h / 2;
  ctx.fillStyle = TH.pillInk; ctx.beginPath(); ctx.moveTo(nx, ny - 7); ctx.lineTo(nx + 4.2, ny + 4.5); ctx.lineTo(nx, ny + 2.4); ctx.lineTo(nx - 4.2, ny + 4.5); ctx.closePath(); ctx.fill();
  ctx.font = `700 ${fs - 1}px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('N', nx + 11, ny + 0.5);
  const bx = px + (small ? 30 : 34), by = ny + 3.5;
  ctx.strokeStyle = TH.pillInk; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(bx, by - 3.5); ctx.lineTo(bx, by); ctx.lineTo(bx + len, by); ctx.lineTo(bx + len, by - 3.5); ctx.stroke();
  ctx.font = `${fs - 0.5}px ${FONT}`; ctx.fillText(`${km} km`, bx + len / 2, ny - 3.5);
  ctx.restore();
}
function drawSat(ctx, view, x, y, s, small) {
  const asc = view === 'ifgA' || view === 'losA', head = asc ? P.headA : P.headD, look = P.look === 'L' ? -1 : 1;
  const r = small ? 18 : 22, cx = x + s - r - 8, cy = y + r + 8;
  ctx.save();
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, 2 * Math.PI); ctx.fillStyle = TH.pill; ctx.fill();
  const hd = head * D2R, fx = Math.sin(hd), fy = -Math.cos(hd), L = r * 0.72;
  ctx.strokeStyle = TH.pillInk; ctx.fillStyle = TH.pillInk; ctx.lineWidth = 1.3; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(cx - fx * L, cy - fy * L); ctx.lineTo(cx + fx * L, cy + fy * L); ctx.stroke();
  arrowHead(ctx, cx + fx * L, cy + fy * L, fx, fy, 4.5);
  const ld = (head + 90 * look) * D2R, lx = Math.sin(ld), ly = -Math.cos(ld), L2 = r * 0.62;
  ctx.strokeStyle = TH.accent; ctx.fillStyle = TH.accent; ctx.lineWidth = 2.6;
  ctx.beginPath(); ctx.moveTo(cx + lx * 2, cy + ly * 2); ctx.lineTo(cx + lx * L2, cy + ly * L2); ctx.stroke();
  arrowHead(ctx, cx + lx * (L2 + 1.5), cy + ly * (L2 + 1.5), lx, ly, 5.2);
  ctx.fillStyle = TH.pillInk; ctx.font = `700 ${small ? 8.5 : 9}px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
  const lbl = asc ? 'ASC' : 'DSC';
  const tw = ctx.measureText(lbl).width + 10; pill(ctx, cx - tw / 2, cy + r + 3, tw, 14, 5); ctx.fillStyle = TH.pill; ctx.fill();
  ctx.fillStyle = TH.pillInk; ctx.fillText(lbl, cx, cy + r + 5.5);
  ctx.restore();
}
function arrowHead(ctx, x, y, ux, uy, s) {
  ctx.beginPath(); ctx.moveTo(x + ux * s * 0.6, y + uy * s * 0.6);
  ctx.lineTo(x - ux * s * 0.7 - uy * s * 0.6, y - uy * s * 0.7 + ux * s * 0.6);
  ctx.lineTo(x - ux * s * 0.7 + uy * s * 0.6, y - uy * s * 0.7 - ux * s * 0.6); ctx.closePath(); ctx.fill();
}
function drawArrows(ctx, x, y, s) {
  const g = G, H = g.H, na = s < 300 ? 11 : s < 500 ? 14 : 17, cell = s / na, hmax = g.stats.hmax, Lmax = cell * 0.95;
  ctx.save(); ctx.lineCap = 'round';
  const paint = (x0, y0, x1, y1, w) => {
    const dx = x1 - x0, dy = y1 - y0, L = Math.hypot(dx, dy); if (L < 1.5) return;
    const ux = dx / L, uy = dy / L, hs = Math.min(6, 2.6 + L * 0.22);
    for (const [col, lw] of [['rgba(0,0,0,0.55)', w + 2], ['#ffffff', w]]) {
      ctx.strokeStyle = col; ctx.fillStyle = col; ctx.lineWidth = lw;
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1 - ux * hs * 0.6, y1 - uy * hs * 0.6); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x1 - ux * hs - uy * hs * 0.55, y1 - uy * hs + ux * hs * 0.55); ctx.lineTo(x1 - ux * hs + uy * hs * 0.55, y1 - uy * hs - ux * hs * 0.55); ctx.closePath();
      if (col === '#ffffff') ctx.fill(); else { ctx.lineWidth = 2; ctx.stroke(); ctx.fill(); }
    }
  };
  for (let j = 0; j < na; j++) for (let i = 0; i < na; i++) {
    const E = -H + (i + 0.5) / na * 2 * H, N = H - (j + 0.5) / na * 2 * H;
    const e = sampleGrid(g.E, E, N), nn = sampleGrid(g.N, E, N), m = Math.hypot(e, nn);
    if (!(m > hmax * 0.03)) continue;
    const len = Lmax * m / hmax, cx = x + (i + 0.5) * cell, cy = y + (j + 0.5) * cell, dx = e / m * len, dy = -nn / m * len;
    paint(cx - dx / 2, cy - dy / 2, cx + dx / 2, cy + dy / 2, 1.3);
  }
  const refCm = niceStep(hmax * 100, 1.5), refL = Lmax * (refCm / 100) / hmax;
  const bw = refL + 64, bh = 22, bx = x + s - bw - 8, by = y + s - bh - 8;
  pill(ctx, bx, by, bw, bh, 6); ctx.fillStyle = TH.pill; ctx.fill();
  paint(bx + 8, by + bh / 2, bx + 8 + refL, by + bh / 2, 1.3);
  ctx.fillStyle = TH.pillInk; ctx.font = `10px ${FONT}`; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillText(`${fmt(refCm, decs(refCm))} cm`, bx + 14 + refL, by + bh / 2 + 0.5);
  ctx.restore();
}
function drawColorbar(ctx, view, x, y, s, small) {
  const kind = viewKind(view), bw = small ? 9 : 11, fs = small ? 9.5 : 10.5;
  let cm, lo, hi, ticks, d;
  if (kind === 'wrap') { cm = CM[P.cmapW]; lo = 0; hi = fringeCm(); ticks = [0, hi / 2, hi]; d = hi < 10 ? 2 : 1; }
  else if (kind === 'seq') { cm = CM.viridis; lo = 0; hi = G.stats.hmax * 100; const st = niceStep(hi, 4); d = decs(st); ticks = []; for (let t = 0; t <= hi + 1e-9; t += st) ticks.push(t); }
  else { cm = CM[P.cmapU]; hi = vmaxFor(view) * 100; lo = -hi; const st = niceStep(2 * hi, 4); d = decs(st); ticks = []; for (let t = Math.ceil(lo / st) * st; t <= hi + 1e-9; t += st) ticks.push(t); }
  ctx.save();
  ctx.imageSmoothingEnabled = true; ctx.drawImage(cmStrip(cm, false), x, y, bw, s);
  ctx.strokeStyle = TH.line2; ctx.lineWidth = 1; ctx.strokeRect(Math.round(x) + 0.5, Math.round(y) + 0.5, bw - 1, Math.round(s) - 1);
  ctx.font = `${fs}px ${FONT}`; ctx.fillStyle = TH.muted; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  for (const t of ticks) {
    const py = Math.round(y + s - (t - lo) / (hi - lo) * s) + 0.5;
    ctx.strokeStyle = TH.line2; ctx.beginPath(); ctx.moveTo(x + bw, py); ctx.lineTo(x + bw + 3, py); ctx.stroke();
    ctx.fillText(t === 0 ? '0' : (kind === 'div' ? fmtS(t, d) : fmt(t, d)), x + bw + 5, clamp(py, y + 5, y + s - 5));
  }
  ctx.fillStyle = TH.faint; ctx.textBaseline = 'bottom'; ctx.fillText('cm', x, y - 1);
  ctx.restore();
}

/* =========================================================================
   map panels
   ========================================================================= */
class MapPanel {
  constructor(sec, pid) {
    this.sec = sec; this.pid = pid; this.body = $('.pbody', sec); this.tools = $('.ptools', sec); this.sel = $('select.view', sec);
    this.base = el('canvas'); this.over = el('canvas', 'over');
    this.body.append(this.base, this.over);
    this.img = el('canvas'); this.idata = null; this.view = P['view' + pid]; this.w = 0; this.h = 0; this.rect = null;
    this.sub = el('span', 'psub'); $('.psel', sec).after(this.sub);
    for (const [v, lab] of VIEWS) { if (v === '3d' && pid !== 'A') continue; const o = el('option', null, lab); o.value = v; this.sel.append(o); }
    if (pid === 'A') {
      this.wrap3 = el('div', 'three-wrap'); this.wrap3.style.display = 'none';
      this.legend3 = el('div', 'three-legend'); this.note3 = el('div', 'three-note');
      this.wrap3.append(this.legend3, this.note3); this.body.append(this.wrap3);
    }
    this.sel.addEventListener('change', () => this.setView(this.sel.value));
    const ov = this.over;
    ov.addEventListener('pointerdown', e => this.onDown(e));
    ov.addEventListener('pointermove', e => this.onMove(e));
    ov.addEventListener('pointerup', e => this.onUp(e));
    ov.addEventListener('pointercancel', () => { V.drag = null; requestOverlays(); });
    ov.addEventListener('pointerleave', () => { if (!V.drag) { V.hover = null; setReadout(null); requestOverlays(); } });
    ov.addEventListener('dblclick', () => { if (V.profile.custom) { V.profile.custom = false; renderProfileAndOverlays(); } });
  }
  is3D() { return this.view === '3d' && V3.ok; }
  setView(v) {
    if (v === '3d' && !V3.ok) v = 'ifgA';
    this.view = v; P['view' + this.pid] = v; this.sel.value = v;
    const three = this.view === '3d';
    this.base.style.display = this.over.style.display = three ? 'none' : '';
    if (this.wrap3) this.wrap3.style.display = three ? '' : 'none';
    if (three) V3.attach(this.wrap3); else if (this.pid === 'A') V3.detach();
    this.buildTools(); this.resize(); this.render(gridQ === 'fine' ? 'fine' : 'draft'); scheduleHash();
  }
  buildTools() {
    const t = this.tools; t.innerHTML = '';
    const btn = (ico, title, fn, cls) => { const b = el('button', 'ibtn' + (cls ? ' ' + cls : ''), ICO[ico]); b.type = 'button'; b.title = title; b.setAttribute('aria-label', title); b.addEventListener('click', fn); t.append(b); return b; };
    if (this.view === '3d') {
      const s = el('select'); s.title = 'Map draped on the 3D surface'; s.setAttribute('aria-label', 'Map draped on the surface');
      const SHORT = { ifgA: 'Drape: asc. interferogram', ifgD: 'Drape: desc. interferogram', losA: 'Drape: asc. LOS', losD: 'Drape: desc. LOS', U: 'Drape: vertical', E: 'Drape: east', N: 'Drape: north', H: 'Drape: horizontal' };
      for (const [v] of VIEWS) if (v !== '3d') { const o = el('option', null, SHORT[v]); o.value = v; s.append(o); }
      s.value = P.drape; s.addEventListener('change', () => setP('drape', s.value)); t.append(s); this.drapeSel = s;
      btn('reset', 'Reset view', () => V3.resetView());
      btn('top', 'View from above (map view)', () => V3.topView());
      this.spinBtn = btn('spin', 'Auto-rotate', () => { const on = V3.toggleRotate(); this.spinBtn.classList.toggle('on', on); });
      this.xrayBtn = btn('xray', 'See-through surface', () => { setP('opacity', P.opacity < 0.999 ? 1 : 0.45); });
      this.xrayBtn.classList.toggle('on', P.opacity < 0.999);
    }
    btn('download', 'Download this panel as PNG', () => exportPanel(this));
    btn(V.maxed === this.pid ? 'shrink' : 'expand', V.maxed === this.pid ? 'Restore layout (Esc)' : 'Enlarge panel', () => toggleMax(this.pid));
  }
  resize() {
    const r = this.body.getBoundingClientRect(), d = DPR();
    this.w = Math.max(1, r.width); this.h = Math.max(1, r.height);
    for (const c of [this.base, this.over]) { c.width = Math.max(1, Math.round(this.w * d)); c.height = Math.max(1, Math.round(this.h * d)); }
    const small = this.w < 400 || this.h < 300;
    const ml = small ? 32 : 38, mb = small ? 19 : 22, mt = 13, mr = small ? 50 : 60;
    const s = Math.max(40, Math.floor(Math.min(this.w - ml - mr, this.h - mt - mb)));
    const x = Math.round(ml + Math.max(0, (this.w - ml - mr - s) / 2)), y = Math.round(mt + Math.max(0, (this.h - mt - mb - s) / 2));
    this.rect = { x, y, s, small };
    if (this.is3D()) V3.resize();
  }
  toXY() { const { x, y, s } = this.rect, H = G.H; return (E, N) => [x + (E + H) / (2 * H) * s, y + (H - N) / (2 * H) * s]; }
  fromXY(px, py) { const { x, y, s } = this.rect, H = G.H; return [-H + (px - x) / s * 2 * H, H - (py - y) / s * 2 * H]; }
  inside(px, py) { const { x, y, s } = this.rect; return px >= x && px <= x + s && py >= y && py <= y + s; }
  header() {
    const v = this.view;
    let t = '';
    if (v === 'ifgA' || v === 'ifgD') { const f = fringeCm(); t = `1 fringe = ${fmt(f, f < 10 ? 2 : 1)} cm`; }
    else if (v === 'losA' || v === 'losD') t = '+ toward satellite';
    else if (v === 'H') t = 'arrows = direction';
    else if (v === '3d') t = '';
    this.sub.textContent = t;
  }
  render(q) {
    this.header();
    if (this.is3D()) { V3.update(q); update3DLegend(); return; }
    if (!G.ready || !this.rect) return;
    const ctx = this.base.getContext('2d'), d = DPR();
    ctx.setTransform(d, 0, 0, d, 0, 0); ctx.clearRect(0, 0, this.w, this.h);
    const { x, y, s, small } = this.rect;
    const res = Math.round(clamp(s * d * (q === 'draft' ? 0.55 : 1), 64, 1500));
    if (!this.idata || this.idata.width !== res) this.idata = new ImageData(res, res);
    paintField(this.view, this.idata);
    if (this.img.width !== res) { this.img.width = res; this.img.height = res; }
    this.img.getContext('2d').putImageData(this.idata, 0, 0);
    ctx.save();
    ctx.beginPath(); ctx.rect(x, y, s, s); ctx.clip();
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(this.img, x, y, s, s);
    const toXY = this.toXY();
    if (this.view === 'H') drawArrows(ctx, x, y, s);
    drawProfileLine(ctx, toXY, 1);
    drawSources(ctx, G.p, toXY, 1);
    if (A.t < 1 && P.dikeOn && (P.animMode === 'lat1' || P.animMode === 'lat2')) drawTip(ctx, toXY);
    drawNorthScale(ctx, x, y, s, G.H, small);
    if (this.view !== 'U' && this.view !== 'E' && this.view !== 'N' && this.view !== 'H') drawSat(ctx, this.view, x, y, s, small);
    ctx.restore();
    drawAxes(ctx, x, y, s, G.H, small);
    drawColorbar(ctx, this.view, x + s + 9, y, s, small);
    this.drawOver();
  }
  drawOver() {
    if (this.is3D() || !this.rect) return;
    const ctx = this.over.getContext('2d'), d = DPR();
    ctx.setTransform(d, 0, 0, d, 0, 0); ctx.clearRect(0, 0, this.w, this.h);
    if (!G.ready) return;
    const toXY = this.toXY(), { x, y, s } = this.rect;
    ctx.save(); ctx.beginPath(); ctx.rect(x, y, s, s); ctx.clip();
    if (V.drag && V.drag.moved) {
      const a = toXY(V.drag.A[0], V.drag.A[1]), b = toXY(V.drag.B[0], V.drag.B[1]);
      ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.setLineDash([6, 5]); strokeHalo(ctx, 1.6, TH.accent, 'rgba(0,0,0,0.5)'); ctx.setLineDash([]);
    }
    if (V.hover) {
      const p = toXY(V.hover.E, V.hover.N);
      if (p[0] >= x && p[0] <= x + s && p[1] >= y && p[1] <= y + s) {
        ctx.lineWidth = 1; ctx.strokeStyle = 'rgba(255,255,255,0.55)';
        ctx.beginPath(); ctx.moveTo(x, Math.round(p[1]) + 0.5); ctx.lineTo(x + s, Math.round(p[1]) + 0.5); ctx.moveTo(Math.round(p[0]) + 0.5, y); ctx.lineTo(Math.round(p[0]) + 0.5, y + s); ctx.stroke();
        ctx.beginPath(); ctx.arc(p[0], p[1], 4.5, 0, 2 * Math.PI); strokeHalo(ctx, 1.6, '#ffffff', 'rgba(0,0,0,0.6)');
      }
    }
    ctx.restore();
  }
  evPos(e) { const r = this.over.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }
  onDown(e) {
    if (!G.ready || e.button !== 0) return;
    const [px, py] = this.evPos(e); if (!this.inside(px, py)) return;
    const pt = this.fromXY(px, py);
    V.drag = { A: pt, B: pt, sx: px, sy: py, moved: false, shift: e.shiftKey, panel: this };
    try { this.over.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
  }
  onMove(e) {
    if (!G.ready || !this.rect) return;
    const [px, py] = this.evPos(e);
    if (V.drag && V.drag.panel === this) {
      const H = G.H, pt = this.fromXY(clamp(px, this.rect.x, this.rect.x + this.rect.s), clamp(py, this.rect.y, this.rect.y + this.rect.s));
      V.drag.B = [clamp(pt[0], -H, H), clamp(pt[1], -H, H)];
      if (Math.hypot(px - V.drag.sx, py - V.drag.sy) > 6) V.drag.moved = true;
    }
    if (this.inside(px, py)) { const [E, N] = this.fromXY(px, py); V.hover = { E, N }; setReadout(V.hover); }
    else if (!V.drag) { V.hover = null; setReadout(null); }
    requestOverlays();
  }
  onUp(e) {
    const dg = V.drag; V.drag = null;
    if (!dg || dg.panel !== this) return;
    if (dg.moved) {
      const len = Math.hypot(dg.B[0] - dg.A[0], dg.B[1] - dg.A[1]);
      if (len > 0.2) { V.profile = { custom: true, A: dg.A, B: dg.B }; renderProfileAndOverlays(); return; }
    } else if (dg.shift) {
      const [E, N] = dg.A;
      if (P.dikeOn) { P.xc = +E.toFixed(1); P.yc = +N.toFixed(1); syncCtrl('xc'); syncCtrl('yc'); onParam('xc'); }
      else if (P.mogiOn) { P.mx = +E.toFixed(1); P.my = +N.toFixed(1); syncCtrl('mx'); syncCtrl('my'); onParam('mx'); }
      return;
    }
    requestOverlays();
  }
}
function drawTip(ctx, toXY) {
  const p = G.p, g = Phys.makeDike(p), c = Phys.dikeCorners(g);
  const end = P.animMode === 'lat1' ? [(c[1][0] + c[2][0]) / 2, (c[1][1] + c[2][1]) / 2] : [(c[0][0] + c[3][0]) / 2, (c[0][1] + c[3][1]) / 2];
  const q = toXY(end[0], end[1]);
  ctx.save(); ctx.beginPath(); ctx.arc(q[0], q[1], 7, 0, 2 * Math.PI); ctx.fillStyle = 'rgba(255,255,255,0.6)'; ctx.fill();
  ctx.beginPath(); ctx.arc(q[0], q[1], 3.6, 0, 2 * Math.PI); ctx.fillStyle = '#1c2028'; ctx.fill(); ctx.lineWidth = 1.4; ctx.strokeStyle = '#fff'; ctx.stroke(); ctx.restore();
}

/* =========================================================================
   profile and cross-section
   ========================================================================= */
class ProfilePanel {
  constructor(sec) {
    this.sec = sec; this.pid = 'D'; this.view = 'profile'; this.body = $('.pbody', sec); this.tools = $('.ptools', sec);
    this.c = el('canvas'); this.o = el('canvas', 'over'); this.o.style.cursor = 'default';
    this.body.append(this.c, this.o);
    this.show = { U: true, Hp: true, LA: true, LD: true }; this.hit = []; this.hover = null; this.data = null;
    this.o.addEventListener('pointermove', e => this.onMove(e));
    this.o.addEventListener('pointerleave', () => { this.hover = null; if (V.hover && V.hover.fromProfile) { V.hover = null; setReadout(null); } requestOverlays(); });
    this.o.addEventListener('click', e => this.onClick(e));
    this.buildTools();
  }
  buildTools() {
    const t = this.tools; t.innerHTML = '';
    const btn = (ico, title, fn) => { const b = el('button', 'ibtn', ICO[ico]); b.type = 'button'; b.title = title; b.setAttribute('aria-label', title); b.addEventListener('click', fn); t.append(b); return b; };
    this.resetBtn = btn('profile', 'Return to the automatic profile across the dike', () => { V.profile.custom = false; renderProfileAndOverlays(); });
    btn('download', 'Download this panel as PNG', () => exportPanel(this));
    btn(V.maxed === 'D' ? 'shrink' : 'expand', V.maxed === 'D' ? 'Restore layout (Esc)' : 'Enlarge panel', () => toggleMax('D'));
    this.resetBtn.style.display = V.profile.custom ? '' : 'none';
  }
  resize() {
    const r = this.body.getBoundingClientRect(), d = DPR();
    this.w = Math.max(1, r.width); this.h = Math.max(1, r.height);
    for (const c of [this.c, this.o]) { c.width = Math.max(1, Math.round(this.w * d)); c.height = Math.max(1, Math.round(this.h * d)); }
    const L = 56, R = 18, T = 30, B = 34, gap = 16, avail = Math.max(60, this.h - T - B - gap);
    const h1 = Math.round(avail * 0.57), h2 = avail - h1;
    this.r1 = { x: L, y: T, w: Math.max(40, this.w - L - R), h: h1 };
    this.r2 = { x: L, y: T + h1 + gap, w: Math.max(40, this.w - L - R), h: h2 };
  }
  compute() {
    if (!G.ready) return null;
    const pr = profileEnds(), A = pr.A, B = pr.B, len = Math.max(1e-6, Math.hypot(B[0] - A[0], B[1] - A[1]));
    const ux = (B[0] - A[0]) / len, uy = (B[1] - A[1]) / len, ns = 520, src = G.src, vA = G.vA, vD = G.vD;
    const s = new Float64Array(ns), U = new Float64Array(ns), Hp = new Float64Array(ns), LA = new Float64Array(ns), LD = new Float64Array(ns);
    for (let k = 0; k < ns; k++) {
      const t = len * k / (ns - 1), E = A[0] + t * ux, N = A[1] + t * uy;
      Phys.displacement(E, N, src, OUT);
      s[k] = t; U[k] = OUT[2] * 100; Hp[k] = (OUT[0] * ux + OUT[1] * uy) * 100;
      LA[k] = (OUT[0] * vA[0] + OUT[1] * vA[1] + OUT[2] * vA[2]) * 100; LD[k] = (OUT[0] * vD[0] + OUT[1] * vD[1] + OUT[2] * vD[2]) * 100;
    }
    return { A, B, len, ux, uy, s, U, Hp, LA, LD, sec: this.section(G.p, A, [ux, uy], len) };
  }
  section(p, A, u, len) {
    const out = { cut: null, proj: null, mogi: null };
    if (p.dikeOn) {
      const g = Phys.makeDike(p);
      out.proj = hull(Phys.dikeCorners(g).map(c => [(c[0] - A[0]) * u[0] + (c[1] - A[1]) * u[1], c[2]]));
      const a0 = (A[0] - p.xc) * g.sx + (A[1] - p.yc) * g.sy, da = u[0] * g.sx + u[1] * g.sy;
      const b0 = (A[0] - p.xc) * g.nx + (A[1] - p.yc) * g.ny, db = u[0] * g.nx + u[1] * g.ny;
      if (p.dip >= 89.5) {
        if (Math.abs(db) > 1e-9) { const s = -b0 / db, a = a0 + da * s; if (s >= 0 && s <= len && Math.abs(a) <= g.L / 2) out.cut = [[s, g.top], [s, g.bottom]]; }
      } else {
        let lo = 0, hi = len;
        for (const [c0, dc, lim] of [[a0, da, g.L / 2], [b0, db, g.hw / 2]]) {
          if (Math.abs(dc) < 1e-12) { if (Math.abs(c0) > lim) { lo = 1; hi = 0; } }
          else { let s1 = (-lim - c0) / dc, s2 = (lim - c0) / dc; if (s1 > s2) { const t = s1; s1 = s2; s2 = t; } lo = Math.max(lo, s1); hi = Math.min(hi, s2); }
        }
        if (hi > lo) { const tanD = Math.tan(p.dip * D2R), dep = s => g.top + (g.hw / 2 - (b0 + db * s)) * tanD; out.cut = [[lo, dep(lo)], [hi, dep(hi)]]; }
      }
    }
    if (p.mogiOn) {
      const s = (p.mx - A[0]) * u[0] + (p.my - A[1]) * u[1], off = Math.abs(-(p.mx - A[0]) * u[1] + (p.my - A[1]) * u[0]);
      out.mogi = { s, depth: p.md, off, dV: effDV(p) };
    }
    return out;
  }
  render() {
    const sub = $('#profSub');
    if (this.resetBtn) this.resetBtn.style.display = V.profile.custom ? '' : 'none';
    const ctx = this.c.getContext('2d'), d = DPR();
    ctx.setTransform(d, 0, 0, d, 0, 0); ctx.clearRect(0, 0, this.w, this.h);
    const D = this.data = this.compute(); if (!D || !this.r1) return;
    if (sub) sub.textContent = `${V.profile.custom ? 'custom line' : (P.dikeOn ? 'auto · across strike' : 'auto · west–east')} · ${fmt(D.len, 1)} km`;
    const r1 = this.r1, r2 = this.r2, fs = 10.5;
    const X = t => r1.x + t / D.len * r1.w;
    const series = [['U', 'Vertical', TH.cU, []], ['Hp', 'Horizontal along A→B', TH.cH, []], ['LA', 'LOS asc', TH.cA, [5, 4]], ['LD', 'LOS desc', TH.cD, [1.5, 3.5]]];
    let ymax = 0;
    for (const [k] of series) if (this.show[k]) for (const v of D[k]) if (Math.abs(v) > ymax) ymax = Math.abs(v);
    if (!(ymax > 0)) ymax = 1;
    const st = niceStep(2 * ymax, 4); ymax = Math.ceil(ymax / st * 1.02) * st; const dd = decs(st);
    const Y = v => r1.y + r1.h / 2 - v / ymax * r1.h / 2;
    this.X = X; this.Y = Y; this.ymax = ymax;
    ctx.font = `${fs}px ${FONT}`; ctx.lineWidth = 1;
    // grid and axes (top)
    const xs = niceStep(D.len, Math.max(3, Math.round(r1.w / 90))), xd = decs(xs);
    ctx.strokeStyle = TH.line; ctx.fillStyle = TH.muted;
    for (let v = -ymax; v <= ymax + 1e-9; v += st) {
      const py = Math.round(Y(v)) + 0.5;
      ctx.strokeStyle = Math.abs(v) < 1e-9 ? TH.line2 : TH.line; ctx.beginPath(); ctx.moveTo(r1.x, py); ctx.lineTo(r1.x + r1.w, py); ctx.stroke();
      ctx.textAlign = 'right'; ctx.textBaseline = 'middle'; ctx.fillText(Math.abs(v) < 1e-9 ? '0' : fmtS(v, dd), r1.x - 6, py);
    }
    for (let v = 0; v <= D.len + 1e-9; v += xs) {
      const px = Math.round(X(v)) + 0.5; ctx.strokeStyle = TH.line;
      ctx.beginPath(); ctx.moveTo(px, r1.y); ctx.lineTo(px, r1.y + r1.h); ctx.moveTo(px, r2.y); ctx.lineTo(px, r2.y + r2.h); ctx.stroke();
      ctx.fillStyle = TH.muted; ctx.textAlign = 'center'; ctx.textBaseline = 'top'; ctx.fillText(fmt(v, xd), px, r2.y + r2.h + 5);
    }
    ctx.save(); ctx.translate(13, r1.y + r1.h / 2); ctx.rotate(-Math.PI / 2); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = TH.muted; ctx.fillText('Displacement (cm)', 0, 0); ctx.restore();
    // cross-section (bottom)
    const Dmax = depthExtent(G.p), Z = z => r2.y + z / Dmax * r2.h;
    const grd = ctx.createLinearGradient(0, r2.y, 0, r2.y + r2.h); grd.addColorStop(0, TH.crust[0]); grd.addColorStop(1, TH.crust[1]);
    ctx.fillStyle = grd; ctx.fillRect(r1.x, r2.y, r2.w, r2.h);
    const zs = niceStep(Dmax, 4);
    ctx.strokeStyle = TH.line; ctx.fillStyle = TH.muted; ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
    for (let z = 0; z <= Dmax + 1e-9; z += zs) { const py = Math.round(Z(z)) + 0.5; ctx.beginPath(); ctx.moveTo(r2.x, py); ctx.lineTo(r2.x + r2.w, py); ctx.stroke(); ctx.fillText(fmt(z, decs(zs)), r2.x - 6, py); }
    ctx.save(); ctx.translate(13, r2.y + r2.h / 2); ctx.rotate(-Math.PI / 2); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = TH.muted; ctx.fillText('Depth (km)', 0, 0); ctx.restore();
    ctx.save(); ctx.beginPath(); ctx.rect(r2.x, r2.y - 1, r2.w, r2.h + 2); ctx.clip();
    ctx.strokeStyle = TH.ink2; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(r2.x, Z(0) + 0.5); ctx.lineTo(r2.x + r2.w, Z(0) + 0.5); ctx.stroke();
    const sec = D.sec;
    if (sec.proj) {
      ctx.beginPath(); sec.proj.forEach((q, i) => { const px = X(q[0]), py = Z(q[1]); if (i) ctx.lineTo(px, py); else ctx.moveTo(px, py); }); ctx.closePath();
      ctx.fillStyle = `rgba(${G.p.open < 0 ? '154,163,178' : TH.dikeRGB},0.15)`; ctx.fill();
      ctx.setLineDash([4, 3]); ctx.lineWidth = 1; ctx.strokeStyle = `rgba(${G.p.open < 0 ? '154,163,178' : TH.dikeRGB},0.65)`; ctx.stroke(); ctx.setLineDash([]);
    }
    if (sec.cut) {
      ctx.beginPath(); ctx.moveTo(X(sec.cut[0][0]), Z(sec.cut[0][1])); ctx.lineTo(X(sec.cut[1][0]), Z(sec.cut[1][1]));
      ctx.lineCap = 'round'; ctx.lineWidth = 7; ctx.strokeStyle = TH.dikeHalo; ctx.stroke();
      ctx.lineWidth = 3.5; ctx.strokeStyle = G.p.open < 0 ? TH.dikeOpen : TH.dike; ctx.stroke();
    }
    if (sec.mogi) {
      const m = sec.mogi, al = clamp(1 - m.off / (0.25 * D.len), 0.25, 1), px = X(m.s), py = Z(m.depth);
      ctx.globalAlpha = al; ctx.beginPath(); ctx.arc(px, py, 8, 0, 2 * Math.PI); ctx.fillStyle = TH.dike; ctx.fill();
      ctx.lineWidth = 1.6; ctx.strokeStyle = TH.dikeHalo; ctx.stroke();
      ctx.fillStyle = TH.dark ? '#111827' : '#ffffff'; ctx.font = `700 12px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(m.dV >= 0 ? '+' : '−', px, py + 0.5); ctx.globalAlpha = 1;
    }
    ctx.restore();
    ctx.strokeStyle = TH.line2; ctx.lineWidth = 1;
    ctx.strokeRect(r1.x + 0.5, r1.y + 0.5, r1.w - 1, r1.h - 1); ctx.strokeRect(r2.x + 0.5, r2.y + 0.5, r2.w - 1, r2.h - 1);
    // vertical exaggeration of the section
    const ve = (r2.h / Dmax) / (r2.w / D.len);
    ctx.fillStyle = TH.faint; ctx.textAlign = 'right'; ctx.textBaseline = 'bottom'; ctx.font = `${fs - 0.5}px ${FONT}`;
    ctx.fillText(`section V.E. ×${fmt(ve, ve < 10 ? 1 : 0)}`, r2.x + r2.w - 6, r2.y + r2.h - 4);
    ctx.textAlign = 'left'; ctx.fillText('A', r1.x + 2, r2.y + r2.h + 18);
    ctx.textAlign = 'right'; ctx.fillText('B', r1.x + r1.w - 2, r2.y + r2.h + 18);
    ctx.textAlign = 'center'; ctx.fillStyle = TH.muted; ctx.font = `${fs}px ${FONT}`;
    ctx.fillText('Distance along profile (km)', r1.x + r1.w / 2, r2.y + r2.h + 30);
    // curves
    ctx.save(); ctx.beginPath(); ctx.rect(r1.x, r1.y, r1.w, r1.h); ctx.clip();
    for (const [k, , col, dash] of series) {
      if (!this.show[k]) continue;
      const arr = D[k]; ctx.beginPath();
      for (let i = 0; i < arr.length; i++) { const px = X(D.s[i]), py = Y(arr[i]); if (i) ctx.lineTo(px, py); else ctx.moveTo(px, py); }
      ctx.setLineDash(dash); ctx.lineWidth = k === 'U' || k === 'Hp' ? 2.2 : 1.7; ctx.strokeStyle = col; ctx.lineJoin = 'round'; ctx.stroke(); ctx.setLineDash([]);
    }
    if (sec.cut) { const px = Math.round(X((sec.cut[0][0] + sec.cut[1][0]) / 2)) + 0.5; ctx.strokeStyle = `rgba(${TH.dikeRGB},0.45)`; ctx.setLineDash([2, 3]); ctx.beginPath(); ctx.moveTo(px, r1.y); ctx.lineTo(px, r1.y + r1.h); ctx.stroke(); ctx.setLineDash([]); }
    ctx.restore();
    // legend
    this.hit = []; let lx = r1.x; const ly = 14;
    ctx.font = `${fs}px ${FONT}`; ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
    for (const [k, name, col, dash] of series) {
      const w = ctx.measureText(name).width + 30;
      ctx.globalAlpha = this.show[k] ? 1 : 0.35;
      ctx.beginPath(); ctx.moveTo(lx, ly); ctx.lineTo(lx + 18, ly); ctx.setLineDash(dash); ctx.lineWidth = 2.2; ctx.strokeStyle = col; ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = TH.ink2; ctx.fillText(name, lx + 23, ly + 0.5);
      ctx.globalAlpha = 1; this.hit.push({ k, x0: lx - 3, x1: lx + w - 6, y0: ly - 9, y1: ly + 9 });
      lx += w + 4; if (lx > this.w - 60) break;
    }
    ctx.fillStyle = TH.faint; ctx.textAlign = 'right'; ctx.fillText('model, noise-free', this.w - 18, ly + 0.5);
    this.drawOver();
  }
  drawOver() {
    const ctx = this.o.getContext('2d'), d = DPR();
    ctx.setTransform(d, 0, 0, d, 0, 0); ctx.clearRect(0, 0, this.w, this.h);
    const D = this.data; if (!D || !this.r1) return;
    let s = null;
    if (this.hover != null) s = this.hover;
    else if (V.hover && !V.hover.fromProfile) {
      const dx = V.hover.E - D.A[0], dy = V.hover.N - D.A[1], t = dx * D.ux + dy * D.uy, off = Math.abs(-dx * D.uy + dy * D.ux);
      if (t >= 0 && t <= D.len && off < 0.04 * D.len) s = t;
    }
    if (s == null) return;
    const r1 = this.r1, r2 = this.r2, px = Math.round(this.X(s)) + 0.5;
    ctx.strokeStyle = TH.dark ? 'rgba(255,255,255,0.45)' : 'rgba(20,32,52,0.45)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(px, r1.y); ctx.lineTo(px, r1.y + r1.h); ctx.moveTo(px, r2.y); ctx.lineTo(px, r2.y + r2.h); ctx.stroke();
    const i = clamp(Math.round(s / D.len * (D.s.length - 1)), 0, D.s.length - 1);
    const rows = [];
    for (const [k, name, col] of [['U', 'Up', TH.cU], ['Hp', 'Horiz.', TH.cH], ['LA', 'Asc', TH.cA], ['LD', 'Desc', TH.cD]]) {
      if (!this.show[k]) continue;
      const v = D[k][i], py = this.Y(v);
      ctx.beginPath(); ctx.arc(px, py, 3.4, 0, 2 * Math.PI); ctx.fillStyle = col; ctx.fill(); ctx.lineWidth = 1.2; ctx.strokeStyle = TH.panel; ctx.stroke();
      rows.push([name, fmtS(v, 2) + ' cm', col]);
    }
    rows.unshift([`${fmt(s, 2)} km`, '', TH.ink]);
    ctx.font = `10.5px ${FONT}`; const bw = 112, bh = rows.length * 15 + 8;
    let bx = px + 10; if (bx + bw > r1.x + r1.w) bx = px - 10 - bw;
    const by = r1.y + 6;
    pill(ctx, bx, by, bw, bh, 6); ctx.fillStyle = TH.dark ? 'rgba(10,15,24,0.88)' : 'rgba(255,255,255,0.94)'; ctx.fill(); ctx.strokeStyle = TH.line2; ctx.stroke();
    rows.forEach((r, j) => { ctx.textBaseline = 'middle'; ctx.textAlign = 'left'; ctx.fillStyle = r[2]; ctx.fillText(r[0], bx + 8, by + 11 + j * 15); ctx.textAlign = 'right'; ctx.fillStyle = TH.ink; ctx.fillText(r[1], bx + bw - 8, by + 11 + j * 15); });
  }
  onMove(e) {
    const D = this.data; if (!D || !this.r1) return;
    const r = this.o.getBoundingClientRect(), px = e.clientX - r.left, py = e.clientY - r.top;
    const onLegend = this.hit.some(h => px >= h.x0 && px <= h.x1 && py >= h.y0 && py <= h.y1);
    this.o.style.cursor = onLegend ? 'pointer' : 'crosshair';
    if (px >= this.r1.x && px <= this.r1.x + this.r1.w && py >= this.r1.y && py <= this.r2.y + this.r2.h) {
      const s = clamp((px - this.r1.x) / this.r1.w * D.len, 0, D.len); this.hover = s;
      V.hover = { E: D.A[0] + s * D.ux, N: D.A[1] + s * D.uy, fromProfile: true }; setReadout(V.hover);
    } else { this.hover = null; if (V.hover && V.hover.fromProfile) { V.hover = null; setReadout(null); } }
    requestOverlays();
  }
  onClick(e) {
    const r = this.o.getBoundingClientRect(), px = e.clientX - r.left, py = e.clientY - r.top;
    for (const h of this.hit) if (px >= h.x0 && px <= h.x1 && py >= h.y0 && py <= h.y1) { this.show[h.k] = !this.show[h.k]; this.render(); return; }
  }
}
function hull(pts) {
  const p = pts.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo = [], up = [];
  for (const q of p) { while (lo.length >= 2 && cross(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q); }
  for (let i = p.length - 1; i >= 0; i--) { const q = p[i]; while (up.length >= 2 && cross(up[up.length - 2], up[up.length - 1], q) <= 0) up.pop(); up.push(q); }
  up.pop(); lo.pop(); return lo.concat(up);
}

/* =========================================================================
   3D block model (three.js)
   ========================================================================= */
const V3 = (function () {
  let ok = false, renderer, scene, camera, controls, host = null, visible = false, needs = true, resetPending = true;
  let sGeo, sPos, sUv, sMat, tex, texCv, texCtx, tmpCv, tmpData = null, texLo, loCv, loCtx;
  let box = null, kGeo = null, kPos = null, rimGeo = null, rimPos = null, bIdx = null;
  let dikeGeo, dikePos, dikeMat, dikeEdgeGeo, dike, dikeEdge, drops, dropsGeo, mogi, mogiMat, mogiDrop, mogiDropGeo;
  let dikeGhost, dikeGhostEdge, mogiGhost, mogiGhostMat, badgeP, badgeM;
  const SEG = 180; let curH = -1, curD = -1;
  function init() {
    if (!window.THREE || !THREE.OrbitControls) return false;
    try { renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); }
    catch (e) { return false; }
    if (!renderer || !renderer.getContext()) return false;
    renderer.setPixelRatio(DPR()); renderer.outputEncoding = THREE.sRGBEncoding; renderer.setClearColor(0x000000, 0);
    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(32, 1.6, 0.05, 5000);
    controls = new THREE.OrbitControls(camera, renderer.domElement);
    Object.assign(controls, { enableDamping: true, dampingFactor: 0.09, rotateSpeed: 0.8, zoomSpeed: 0.9, screenSpacePanning: true, maxPolarAngle: Math.PI * 0.96, autoRotateSpeed: 1.1 });
    scene.add(new THREE.AmbientLight(0xffffff, 0.3));
    scene.add(new THREE.HemisphereLight(0xffffff, 0x2a3548, 0.18));
    const sun = new THREE.DirectionalLight(0xffffff, 0.8); sun.position.set(-1, 1.1, -0.8); scene.add(sun);
    texCv = document.createElement('canvas'); texCv.width = texCv.height = 1024; texCtx = texCv.getContext('2d'); tmpCv = document.createElement('canvas');
    tex = new THREE.CanvasTexture(texCv); tex.encoding = THREE.sRGBEncoding; tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    tex.minFilter = THREE.LinearMipmapLinearFilter; tex.magFilter = THREE.LinearFilter;
    loCv = document.createElement('canvas'); loCv.width = loCv.height = 512; loCtx = loCv.getContext('2d');
    texLo = new THREE.CanvasTexture(loCv); texLo.encoding = THREE.sRGBEncoding; texLo.generateMipmaps = false; texLo.minFilter = THREE.LinearFilter; texLo.magFilter = THREE.LinearFilter;
    sMat = new THREE.MeshLambertMaterial({ map: tex, side: THREE.DoubleSide });
    const nv = (SEG + 1) * (SEG + 1); sPos = new Float32Array(nv * 3); sUv = new Float32Array(nv * 2);
    const idx = new Uint32Array(SEG * SEG * 6); let t = 0;
    for (let j = 0; j < SEG; j++) for (let i = 0; i < SEG; i++) { const a = j * (SEG + 1) + i, b = a + 1, c = a + SEG + 1, d = c + 1; idx[t++] = a; idx[t++] = c; idx[t++] = b; idx[t++] = b; idx[t++] = c; idx[t++] = d; }
    sGeo = new THREE.BufferGeometry();
    sGeo.setAttribute('position', new THREE.BufferAttribute(sPos, 3)); sGeo.setAttribute('uv', new THREE.BufferAttribute(sUv, 2)); sGeo.setIndex(new THREE.BufferAttribute(idx, 1));
    const surf = new THREE.Mesh(sGeo, sMat); surf.renderOrder = 3; scene.add(surf);
    const B = [];
    for (let i = 0; i <= SEG; i++) B.push(SEG * (SEG + 1) + i);
    for (let j = SEG - 1; j >= 0; j--) B.push(j * (SEG + 1) + SEG);
    for (let i = SEG - 1; i >= 0; i--) B.push(i);
    for (let j = 1; j <= SEG; j++) B.push(j * (SEG + 1));
    bIdx = B;
    dikePos = new Float32Array(12); dikeGeo = new THREE.BufferGeometry(); dikeGeo.setAttribute('position', new THREE.BufferAttribute(dikePos, 3)); dikeGeo.setIndex([0, 1, 2, 0, 2, 3]);
    dikeMat = new THREE.MeshLambertMaterial({ color: 0x2c313a, side: THREE.DoubleSide });
    dike = new THREE.Mesh(dikeGeo, dikeMat); dike.renderOrder = 1; scene.add(dike);
    dikeEdgeGeo = new THREE.BufferGeometry(); dikeEdgeGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(12), 3));
    dikeEdge = new THREE.LineLoop(dikeEdgeGeo, new THREE.LineBasicMaterial({ color: 0x0b0d12 })); dikeEdge.renderOrder = 1; scene.add(dikeEdge);
    dikeGhost = new THREE.Mesh(dikeGeo, new THREE.MeshBasicMaterial({ color: 0x2c313a, transparent: true, opacity: 0.46, depthTest: false, depthWrite: false, side: THREE.DoubleSide })); dikeGhost.renderOrder = 8; scene.add(dikeGhost);
    dikeGhostEdge = new THREE.LineLoop(dikeEdgeGeo, new THREE.LineBasicMaterial({ color: 0x0b0d12, transparent: true, opacity: 0.85, depthTest: false, depthWrite: false })); dikeGhostEdge.renderOrder = 9; scene.add(dikeGhostEdge);
    dropsGeo = new THREE.BufferGeometry(); dropsGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(12), 3));
    drops = new THREE.LineSegments(dropsGeo, new THREE.LineDashedMaterial({ color: 0xa8b4c8, dashSize: 0.2, gapSize: 0.16, transparent: true, opacity: 0.85 })); scene.add(drops);
    mogiMat = new THREE.MeshLambertMaterial({ color: 0x2c313a });
    mogi = new THREE.Mesh(new THREE.SphereGeometry(1, 40, 20), mogiMat); scene.add(mogi);
    mogiGhostMat = new THREE.MeshBasicMaterial({ color: 0x2c313a, transparent: true, opacity: 0.32, depthTest: false, depthWrite: false });
    mogiGhost = new THREE.Mesh(mogi.geometry, mogiGhostMat); mogiGhost.renderOrder = 8; scene.add(mogiGhost);
    mogiDropGeo = new THREE.BufferGeometry(); mogiDropGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3));
    mogiDrop = new THREE.LineSegments(mogiDropGeo, drops.material); scene.add(mogiDrop);
    badgeP = badge('+ΔV'); badgeM = badge('−ΔV'); scene.add(badgeP, badgeM);
    controls.addEventListener('start', () => { if (controls.autoRotate) { /* keep spinning */ } });
    ok = true; loop(); return true;
  }
  function badge(text) {
    const fs = 56, c = document.createElement('canvas'), ctx = c.getContext('2d'), font = `700 ${fs}px ${FONT}`;
    ctx.font = font; const w = Math.ceil(ctx.measureText(text).width) + 40; c.width = w; c.height = fs + 28;
    ctx.fillStyle = 'rgba(17,22,30,0.86)'; pill(ctx, 2, 2, w - 4, c.height - 4, (c.height - 4) / 2); ctx.fill();
    ctx.font = font; ctx.fillStyle = '#ffffff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(text, w / 2, c.height / 2 + 2);
    const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; t.minFilter = THREE.LinearFilter;
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthTest: false, depthWrite: false }));
    s.userData.aspect = w / c.height; s.renderOrder = 21; s.visible = false; return s;
  }
  function lineSegs(arr, color, opacity) {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(arr, 3));
    return new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color, transparent: opacity < 1, opacity, depthWrite: opacity >= 1 }));
  }
  function label(text, color, h, bold) {
    const fs = 64, c = document.createElement('canvas'), ctx = c.getContext('2d'), font = `${bold ? 700 : 500} ${fs}px ${FONT}`;
    ctx.font = font; const w = Math.ceil(ctx.measureText(text).width) + 20; c.width = w; c.height = fs + 20;
    ctx.font = font; ctx.fillStyle = color; ctx.textBaseline = 'middle'; ctx.textAlign = 'center'; ctx.fillText(text, w / 2, c.height / 2 + 2);
    const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; t.minFilter = THREE.LinearFilter;
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthTest: false, depthWrite: false }));
    s.scale.set(h * w / c.height, h, 1); s.renderOrder = 20; return s;
  }
  function buildBox(H, D) {
    if (box) { scene.remove(box); box.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) { if (o.material.map) o.material.map.dispose(); o.material.dispose(); } }); }
    box = new THREE.Group();
    const nb = bIdx.length; kPos = new Float32Array(nb * 6);
    const kI = []; for (let b = 0; b < nb - 1; b++) { const t0 = 2 * b, b0 = 2 * b + 1, t1 = 2 * b + 2, b1 = 2 * b + 3; kI.push(t0, b0, t1, t1, b0, b1); }
    kGeo = new THREE.BufferGeometry(); kGeo.setAttribute('position', new THREE.BufferAttribute(kPos, 3)); kGeo.setIndex(kI);
    const col = new Float32Array(nb * 6), cT = new THREE.Color(TH.dark ? 0x3b4d6b : 0xaebbd0), cB = new THREE.Color(TH.dark ? 0x0b111b : 0xf0f3f8);
    for (let b = 0; b < nb; b++) { col[6 * b] = cT.r; col[6 * b + 1] = cT.g; col[6 * b + 2] = cT.b; col[6 * b + 3] = cB.r; col[6 * b + 4] = cB.g; col[6 * b + 5] = cB.b; }
    kGeo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const skirt = new THREE.Mesh(kGeo, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: TH.dark ? 0.42 : 0.5, side: THREE.DoubleSide, depthWrite: false }));
    skirt.renderOrder = 0; box.add(skirt);
    rimPos = new Float32Array(nb * 3); rimGeo = new THREE.BufferGeometry(); rimGeo.setAttribute('position', new THREE.BufferAttribute(rimPos, 3));
    const lc = new THREE.Color(TH.dark ? 0x7d8ca6 : 0x6c7a90);
    box.add(new THREE.Line(rimGeo, new THREE.LineBasicMaterial({ color: lc })));
    const cs = [[-H, -H], [H, -H], [H, H], [-H, H]], f = [];
    for (const [e, n] of cs) f.push(e, 0, -n, e, -D, -n);
    for (let k = 0; k < 4; k++) { const [e1, n1] = cs[k], [e2, n2] = cs[(k + 1) % 4]; f.push(e1, -D, -n1, e2, -D, -n2); }
    box.add(lineSegs(f, lc, 0.9));
    const step = niceStep(D, 4), gl = [];
    for (let z = step; z < D - 1e-6; z += step) for (let k = 0; k < 4; k++) { const [e1, n1] = cs[k], [e2, n2] = cs[(k + 1) % 4]; gl.push(e1, -z, -n1, e2, -z, -n2); }
    box.add(lineSegs(gl, lc, 0.32));
    const sz = H * 0.05;
    for (let z = 0; z <= D + 1e-6; z += step) { const s = label(`${fmt(z, decs(step))} km`, TH.ink2, sz * 1.45); s.position.set(-H - sz * 2.6, -z, H + sz * 1.2); box.add(s); }
    const nL = label('N', TH.ink, sz * 1.9, true); nL.position.set(0, sz * 0.7, -H - sz * 1.8); box.add(nL);
    const eL = label('E', TH.ink, sz * 1.9, true); eL.position.set(H + sz * 1.8, sz * 0.7, 0); box.add(eL);
    box.visible = P.block; scene.add(box);
    drops.material.dashSize = H * 0.012; drops.material.gapSize = H * 0.009;
  }
  function updateSurface() {
    const g = G, H = g.H, ex = P.exag / 1000, step = 2 * H / SEG;
    let k = 0;
    for (let j = 0; j <= SEG; j++) {
      const N = H - j * step;
      for (let i = 0; i <= SEG; i++, k++) {
        const E = -H + i * step; let u = sampleGrid(g.U, E, N); if (!(u === u)) u = 0;
        sPos[3 * k] = E; sPos[3 * k + 1] = u * ex; sPos[3 * k + 2] = -N; sUv[2 * k] = i / SEG; sUv[2 * k + 1] = 1 - j / SEG;
      }
    }
    sGeo.attributes.position.needsUpdate = true; sGeo.attributes.uv.needsUpdate = true; sGeo.computeVertexNormals(); sGeo.computeBoundingSphere();
    if (kPos) {
      for (let b = 0; b < bIdx.length; b++) {
        const s = bIdx[b], x = sPos[3 * s], y = sPos[3 * s + 1], z = sPos[3 * s + 2];
        kPos[6 * b] = x; kPos[6 * b + 1] = y; kPos[6 * b + 2] = z; kPos[6 * b + 3] = x; kPos[6 * b + 4] = -curD; kPos[6 * b + 5] = z;
        rimPos[3 * b] = x; rimPos[3 * b + 1] = y + H * 0.0005; rimPos[3 * b + 2] = z;
      }
      kGeo.attributes.position.needsUpdate = true; rimGeo.attributes.position.needsUpdate = true; kGeo.computeBoundingSphere(); rimGeo.computeBoundingSphere();
    }
  }
  function updateSources(p) {
    const g = p.dikeOn ? Phys.makeDike(p) : null;
    dike.visible = dikeEdge.visible = drops.visible = dikeGhost.visible = dikeGhostEdge.visible = !!g;
    if (g) {
      const c = Phys.dikeCorners(g);
      for (let k = 0; k < 4; k++) { dikePos[3 * k] = c[k][0]; dikePos[3 * k + 1] = -c[k][2]; dikePos[3 * k + 2] = -c[k][1]; }
      dikeGeo.attributes.position.needsUpdate = true; dikeGeo.computeVertexNormals(); dikeGeo.computeBoundingSphere();
      dikeEdgeGeo.attributes.position.array.set(dikePos); dikeEdgeGeo.attributes.position.needsUpdate = true; dikeEdgeGeo.computeBoundingSphere();
      const dp = dropsGeo.attributes.position.array; let m = 0;
      for (const ci of [2, 3]) { dp[m++] = c[ci][0]; dp[m++] = -c[ci][2]; dp[m++] = -c[ci][1]; dp[m++] = c[ci][0]; dp[m++] = 0; dp[m++] = -c[ci][1]; }
      dropsGeo.attributes.position.needsUpdate = true; drops.computeLineDistances(); dropsGeo.computeBoundingSphere();
      const closing = p.open < 0, dk = TH.dark, fill = closing ? (dk ? 0x7f8898 : 0x9aa3b2) : (dk ? 0xd6dce6 : 0x2c313a), edge = dk ? 0xffffff : 0x0b0d12;
      dikeMat.color.setHex(fill); dikeMat.emissive.setHex(dk ? 0x1a1f28 : 0x000000); dikeEdge.material.color.setHex(edge);
      dikeGhost.material.color.setHex(fill); dikeGhost.material.opacity = dk ? 0.36 : 0.46; dikeGhostEdge.material.color.setHex(edge);
    }
    mogi.visible = mogiDrop.visible = mogiGhost.visible = !!p.mogiOn; badgeP.visible = badgeM.visible = false;
    if (p.mogiOn) {
      const dV = effDV(p), r = clamp(0.2 * Math.cbrt(Math.abs(dV) + 0.01), 0.22, 2.4) * Math.sqrt(Math.max(curH, 4) / 15);
      mogi.scale.setScalar(r); mogi.position.set(p.mx, -p.md, -p.my);
      mogiGhost.scale.setScalar(r); mogiGhost.position.copy(mogi.position);
      const sc = TH.dark ? 0xd6dce6 : 0x2c313a; mogiMat.color.setHex(sc); mogiMat.emissive.setHex(TH.dark ? 0x1a1f28 : 0x000000); mogiGhostMat.color.setHex(sc);
      const bd = dV >= 0 ? badgeP : badgeM, bh = Math.max(curH, 4) * 0.045; bd.visible = true; bd.scale.set(bh * bd.userData.aspect, bh, 1); bd.position.set(p.mx + r * 1.2 + bh * bd.userData.aspect * 0.5, -p.md + r * 1.1, -p.my);
      const mp = mogiDropGeo.attributes.position.array; mp[0] = p.mx; mp[1] = -p.md + r; mp[2] = -p.my; mp[3] = p.mx; mp[4] = 0; mp[5] = -p.my;
      mogiDropGeo.attributes.position.needsUpdate = true; mogiDrop.computeLineDistances(); mogiDropGeo.computeBoundingSphere();
    }
  }
  function paintTexture(q) {
    const res = q === 'draft' ? 512 : 1024, cx = res === 1024 ? texCtx : loCtx, t = res === 1024 ? tex : texLo;
    if (!tmpData || tmpData.width !== res) tmpData = new ImageData(res, res);
    paintField(P.drape, tmpData);
    cx.putImageData(tmpData, 0, 0);
    const H = G.H, toXY = (E, N) => [(E + H) / (2 * H) * res, (H - N) / (2 * H) * res];
    drawProfileLine(cx, toXY, 1.6 * res / 1024);
    drawSources(cx, G.p, toXY, 2 * res / 1024);
    t.needsUpdate = true;
    if (sMat.map !== t) { sMat.map = t; }
  }
  function fit(H, D, prevH) {
    const tgt = new THREE.Vector3(0, -D * 0.36, 0);
    if (prevH > 0 && !resetPending) {
      const off = camera.position.clone().sub(controls.target).multiplyScalar(H / prevH);
      controls.target.copy(tgt); camera.position.copy(tgt).add(off);
    } else { const k = ((camera.aspect || 1.6) < 1.25 ? 1.52 : 1.1) * (1 + 0.012 * D); controls.target.copy(tgt); camera.position.set(H * 1.7 * k, tgt.y + H * 1.78 * k, H * 2.25 * k); resetPending = false; }
    camera.near = H * 0.01; camera.far = H * 50; camera.updateProjectionMatrix(); controls.update();
  }
  function update(q) {
    if (!ok || !G.ready || !G.LA) return;
    const H = G.H, D = depthExtent(G.p);
    if (H !== curH || D !== curD || !box) { const prev = curH; curH = H; curD = D; buildBox(H, D); fit(H, D, prev); }
    else if (resetPending) fit(H, D, -1);
    updateSurface(); updateSources(G.p); paintTexture(q);
    setOpacity(P.opacity); if (box) box.visible = P.block;
    needs = true;
  }
  function setOpacity(o) { const tr = o < 0.999; if (sMat.transparent !== tr) { sMat.transparent = tr; sMat.depthWrite = !tr; sMat.needsUpdate = true; } sMat.opacity = o; needs = true; }
  function loop() { requestAnimationFrame(loop); if (!ok || !visible) return; const moved = controls.update(); if (moved || needs) { renderer.render(scene, camera); needs = false; } }
  function resize() {
    if (!ok || !host) return;
    const r = host.getBoundingClientRect(), w = Math.max(10, r.width), h = Math.max(10, r.height);
    renderer.setPixelRatio(DPR()); renderer.setSize(w, h, false);
    renderer.domElement.style.width = '100%'; renderer.domElement.style.height = '100%';
    camera.aspect = w / h; camera.updateProjectionMatrix(); needs = true;
  }
  function attach(h) { if (!ok) return; host = h; if (renderer.domElement.parentNode !== h) h.prepend(renderer.domElement); visible = true; resize(); needs = true; }
  function detach() { visible = false; }
  function resetView() { if (!ok) return; resetPending = true; fit(curH > 0 ? curH : 15, curD > 0 ? curD : 8, -1); needs = true; }
  function topView() { if (!ok) return; controls.target.set(0, 0, 0); camera.position.set(0, curH * 3.4, 0.001); camera.updateProjectionMatrix(); controls.update(); needs = true; }
  function toggleRotate() { if (!ok) return false; controls.autoRotate = !controls.autoRotate; needs = true; return controls.autoRotate; }
  function themeChanged() { if (!ok) return; curH = -1; }
  function snapshot() { if (!ok) return null; renderer.render(scene, camera); return renderer.domElement; }
  return { init, update, resize, attach, detach, resetView, topView, toggleRotate, themeChanged, snapshot, setOpacity,
    resetOnNext: () => { resetPending = true; }, get ok() { return ok; } };
})();
function update3DLegend() {
  const pa = PANELS.A; if (!pa || !pa.legend3 || !G.ready || !G.stats) return;
  const v = P.drape, kind = viewKind(v);
  let cm, lo, hi, unit = 'cm';
  if (kind === 'wrap') { cm = CM[P.cmapW]; lo = 0; hi = fringeCm(); }
  else if (kind === 'seq') { cm = CM.viridis; lo = 0; hi = G.stats.hmax * 100; }
  else { cm = CM[P.cmapU]; hi = vmaxFor(v) * 100; lo = -hi; }
  const d = kind === 'wrap' ? (hi < 10 ? 2 : 1) : dig(hi);
  pa.legend3.innerHTML = `<div>${VIEW_NAME[v].replace(' (unwrapped)', '')}</div>`;
  const c = el('canvas'); c.width = 256; c.height = 1; c.getContext('2d').drawImage(cmStrip(cm, true), 0, 0); pa.legend3.append(c);
  pa.legend3.append(el('div', 'lr', `<span>${kind === 'div' ? fmtS(lo, d) : fmt(lo, d)}</span><span>${kind === 'div' ? fmtS(hi, d) : fmt(hi, d)} ${unit}</span>`));
  const over = P.exag > exagLimit(G.p) * 1.001, ex = Math.round(P.exag).toLocaleString('en-US');
  pa.note3.classList.toggle('warn', over);
  pa.note3.textContent = over ? `Relief ×${ex} cuts into the intrusion · use Display → Auto exaggeration` : `Relief ×${ex} · depth to scale · drag to rotate, scroll to zoom`;
}

/* =========================================================================
   rendering orchestration, read-out and metrics
   ========================================================================= */
const PANELS = {};
const DBG = { last: null };
window.DikeLab = { debug: DBG, version: '1.1.0' };
let ovRaf = 0;
function requestOverlays() {
  if (ovRaf) return;
  ovRaf = requestAnimationFrame(() => { ovRaf = 0; for (const k of ['A', 'B', 'C']) if (PANELS[k]) PANELS[k].drawOver(); if (PANELS.D) PANELS.D.drawOver(); });
}
function renderAll(q, T) {
  if (!G.ready) return;
  T = T || {}; let t0 = performance.now();
  for (const k of ['A', 'B', 'C']) { const p = PANELS[k]; if (p && p.sec.offsetParent !== null) { p.render(q); T['panel' + k] = performance.now() - t0; t0 = performance.now(); } }
  if (PANELS.D && PANELS.D.sec.offsetParent !== null) { PANELS.D.render(); T.profile = performance.now() - t0; t0 = performance.now(); }
  updateMetrics(); T.metrics = performance.now() - t0;
  if (q === 'draft') setPerf(`grid ${G.n}² · preview`);
}
function renderProfileAndOverlays() {
  for (const k of ['A', 'B', 'C']) { const p = PANELS[k]; if (p && p.sec.offsetParent !== null) p.render(gridQ === 'fine' ? 'fine' : 'draft'); }
  if (PANELS.D) { PANELS.D.render(); PANELS.D.buildTools(); }
}
function setReadout(h) {
  const r = $('#readout'); if (!r) return;
  if (!h || !G.ready) { r.innerHTML = 'Hover over a map to read displacements · drag on a map to draw a profile · Shift-click to move the source'; return; }
  Phys.displacement(h.E, h.N, G.src, OUT);
  const e = OUT[0] * 100, n = OUT[1] * 100, u = OUT[2] * 100, vA = G.vA, vD = G.vD;
  const la = e * vA[0] + n * vA[1] + u * vA[2], ld = e * vD[0] + n * vD[1] + u * vD[2];
  r.innerHTML = `E <b>${fmt(h.E, 2)}</b> km · N <b>${fmt(h.N, 2)}</b> km │ east <b>${fmtS(e, 2)}</b> · north <b>${fmtS(n, 2)}</b> · up <b>${fmtS(u, 2)}</b> cm │ LOS asc <b>${fmtS(la, 2)}</b> · desc <b>${fmtS(ld, 2)}</b> cm`;
}
const METRICS = [
  ['vol', 'Dike volume', '×10⁶ m³', 'Length × height × opening'],
  ['res', 'Reservoir ΔV', '×10⁶ m³', 'Volume change of the point source'],
  ['up', 'Max uplift', 'cm', 'Largest vertical displacement on the map'],
  ['down', 'Max subsidence', 'cm', 'Most negative vertical displacement on the map'],
  ['hor', 'Max horizontal', 'cm', 'Largest horizontal displacement on the map'],
  ['fr', 'Fringes asc / desc', '', 'Number of colour cycles across each noise-free interferogram'],
  ['lobe', 'Lobe spacing', 'km', 'Distance between the two uplift peaks across the dike (dike alone)'],
  ['bot', 'Lower edge', 'km', 'Depth of the lower edge of the dike']
];
function buildMetrics() {
  const m = $('#metrics');
  for (const [id, k, u, tip] of METRICS) { const d = el('div', 'metric', `<span class="mk">${k}</span><span class="mv" id="m-${id}">–<small>${u}</small></span>`); d.id = 'mc-' + id; d.title = tip; m.append(d); }
}
function lobeSpacing(p) {
  if (!p.dikeOn || p.dip < 45 || !(p.open > 0)) return null;
  const g = Phys.makeDike(p), st = p.strike * D2R, u = [Math.cos(st), -Math.sin(st)];
  const tE = p.xc + g.nx * g.hw / 2, tN = p.yc + g.ny * g.hw / 2, span = Math.max(3.5 * g.bottom + 6, 15), n = 1201;
  const src = { nu: p.nu, dike: g, mogi: null };
  let bL = -Infinity, sL = 0, bR = -Infinity, sR = 0; const Us = new Float64Array(n), S = new Float64Array(n);
  for (let k = 0; k < n; k++) {
    const s = -span + 2 * span * k / (n - 1); S[k] = s;
    Phys.displacement(tE + s * u[0], tN + s * u[1], src, OUT); Us[k] = OUT[2];
    if (s < -1e-6 && OUT[2] > bL) { bL = OUT[2]; sL = s; }
    if (s > 1e-6 && OUT[2] > bR) { bR = OUT[2]; sR = s; }
  }
  if (sL <= -span * 0.98 || sR >= span * 0.98) return null;
  let tr = Infinity; for (let k = 0; k < n; k++) if (S[k] >= sL && S[k] <= sR && Us[k] < tr) tr = Us[k];
  if (!(bL > tr + 1e-7 && bR > tr + 1e-7)) return null;
  return { sep: sR - sL, trough: tr };
}
const METRIC_UNIT = Object.fromEntries(METRICS.map(m => [m[0], m[2]]));
function updateMetrics() {
  if (!G.ready || !G.stats) return;
  const p = G.p, s = G.stats, set = (id, v, on) => {
    const e = $('#m-' + id); if (!e) return;
    e.innerHTML = `${v}<small>${METRIC_UNIT[id]}</small>`;
    const c = $('#mc-' + id); if (c) c.classList.toggle('dim', !on);
  };
  const vol = p.L * p.W * p.open, dv = effDV(p), f = fringeCm() / 100;
  set('vol', p.dikeOn ? fmt(vol, dig(vol)) : '–', p.dikeOn);
  set('res', p.mogiOn ? fmtS(dv, dig(dv)) : '–', p.mogiOn);
  set('up', isFinite(s.uMax) ? fmtS(Math.max(0, s.uMax) * 100, 1) : '–', true);
  set('down', isFinite(s.uMin) ? fmt(Math.min(0, s.uMin) * 100, 1) : '–', true);
  set('hor', fmt(s.hmax * 100, 1), true);
  set('fr', `${Math.round((s.losA[1] - s.losA[0]) / f)} / ${Math.round((s.losD[1] - s.losD[0]) / f)}`, true);
  const lb = lobeSpacing(p);
  set('lobe', lb ? fmt(lb.sep, 1) : '–', !!lb);
  set('bot', p.dikeOn ? fmt(Phys.makeDike(p).bottom, 2) : '–', p.dikeOn);
}

/* =========================================================================
   propagation animation
   ========================================================================= */
const A = { playing: false, t: 1, t0: 0 };
function animState(t) {
  const p = Object.assign({}, P), f = 0.04 + 0.96 * t;
  if (!p.dikeOn) { if (p.mogiOn) p.dV = P.dV * t; return p; }
  const st = P.strike * D2R;
  switch (P.animMode) {
    case 'lat1': case 'lat2': {
      const L1 = P.L * f, sh = (P.animMode === 'lat1' ? 1 : -1) * (P.L - L1) / 2;
      p.L = L1; p.xc = P.xc - sh * Math.sin(st); p.yc = P.yc - sh * Math.cos(st); break;
    }
    case 'bi': p.L = P.L * f; break;
    case 'up': {
      if (P.dip < 15) { p.L = P.L * Math.sqrt(f); p.W = P.W * Math.sqrt(f); break; }
      const sd = Math.sin(P.dip * D2R), cd = Math.cos(P.dip * D2R), bottom = P.top + P.W * sd;
      const top = bottom - (bottom - P.top) * f; p.top = top; p.W = (bottom - top) / sd;
      const sh = (P.W - p.W) * cd / 2, nx = -Math.cos(st), ny = Math.sin(st);
      p.xc = P.xc - sh * nx; p.yc = P.yc - sh * ny; break;
    }
    case 'open': p.open = P.open * t; break;
  }
  return p;
}
function syncAnimUI() {
  const b = $('#btnPlay'), tr = $('#animT'), pc = $('#animPct');
  if (b) b.textContent = A.playing ? '❚❚ Pause' : '▶ Play';
  if (tr) { tr.value = Math.round(A.t * 1000); tr.style.setProperty('--pct', (A.t * 100).toFixed(1) + '%'); }
  if (pc) pc.textContent = Math.round(A.t * 100) + '%';
}
function animFrame(t) {
  const p = animState(t); setGrid(computeSync(N_ANIM, p)); gridQ = 'draft'; derive(); renderAll('draft');
  setPerf(`propagation · ${Math.round(t * 100)}%`);
}
function togglePlay() { if (A.playing) pauseAnim(); else playAnim(); }
function playAnim() {
  if (!P.dikeOn && !P.mogiOn) return;
  if (A.t >= 1) A.t = 0;
  A.playing = true; A.t0 = performance.now() - A.t * P.animDur * 1000; syncAnimUI();
  const tick = () => {
    if (!A.playing) return;
    let t = (performance.now() - A.t0) / (P.animDur * 1000);
    if (t >= 1) { if (P.loop) { A.t0 = performance.now(); t = 0; } else { t = 1; A.playing = false; } }
    A.t = t; animFrame(t); syncAnimUI();
    if (A.playing) requestAnimationFrame(tick); else refineAnim();
  };
  requestAnimationFrame(tick);
}
function pauseAnim() { A.playing = false; syncAnimUI(); refineAnim(); }
function refineAnim() { scheduleRefine(true); }
function scrubTo(t) { A.playing = false; A.t = clamp(t, 0, 1); syncAnimUI(); animFrame(A.t); scheduleRefine(true); }
function stopAnim(reset) { A.playing = false; if (reset) A.t = 1; syncAnimUI(); }

/* =========================================================================
   layout, export, sharing, guide
   ========================================================================= */
function toggleMax(pid) {
  const dash = $('#dash');
  if (V.maxed === pid || pid == null) { V.maxed = null; dash.classList.remove('maxed'); $$('#dash .panel').forEach(s => s.classList.remove('max')); }
  else { V.maxed = pid; dash.classList.add('maxed'); $$('#dash .panel').forEach(s => s.classList.toggle('max', s.dataset.pid === pid)); }
  for (const k of ['A', 'B', 'C', 'D']) PANELS[k].buildTools();
  requestAnimationFrame(() => { resizeAll(); renderAll(gridQ === 'fine' ? 'fine' : 'draft'); });
}
function resizeAll() { for (const k of ['A', 'B', 'C', 'D']) { const p = PANELS[k]; if (p && p.sec.offsetParent !== null) p.resize(); } }
function summary() {
  const parts = [];
  if (P.dikeOn) parts.push(`Dike: length ${fmt(P.L, 1)} km, height ${fmt(P.W, 1)} km, top ${fmt(P.top, 2)} km, strike ${P.strike}°, dip ${P.dip}°, opening ${fmt(P.open, 2)} m`);
  if (P.mogiOn) parts.push(`Reservoir: depth ${fmt(P.md, 1)} km, ΔV ${fmtS(effDV(P), 1)} ×10⁶ m³`);
  parts.push(`${MISSIONS[P.mission].label.split(' · ')[0]} λ ${fmt(P.wl, 2)} cm; asc ${P.headA}°/${P.incA}°, desc ${P.headD}°/${P.incD}°`);
  return parts.join(' · ');
}
function download(blob, name) {
  const url = URL.createObjectURL(blob), a = el('a'); a.href = url; a.download = name; document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}
function canvasToFile(c, name) { if (c.toBlob) c.toBlob(b => { if (b) download(b, name); }, 'image/png'); }
function panelTitle(pn) { return pn.view === 'profile' ? 'Profile and cross-section' : VIEW_NAME[pn.view]; }
function drawPanelInto(ctx, pn, x, y, w, h) {
  if (pn.view === '3d') { const cv = V3.snapshot(); if (cv) ctx.drawImage(cv, x, y, w, h); }
  else if (pn.view === 'profile') ctx.drawImage(pn.c, x, y, w, h);
  else ctx.drawImage(pn.base, x, y, w, h);
}
function draw3DExtras(ctx, pn, ox, oy) {
  const r = pn.body.getBoundingClientRect(), lg = pn.legend3.getBoundingClientRect();
  if (lg.width < 2) return;
  const bx = ox + lg.left - r.left, by = oy + lg.top - r.top;
  ctx.save();
  pill(ctx, bx, by, lg.width, lg.height, 8); ctx.fillStyle = TH.pill; ctx.fill();
  const kind = viewKind(P.drape), cm = kind === 'wrap' ? CM[P.cmapW] : kind === 'seq' ? CM.viridis : CM[P.cmapU];
  ctx.imageSmoothingEnabled = true; ctx.drawImage(cmStrip(cm, true), bx + 8, by + 23, lg.width - 16, 10);
  ctx.fillStyle = TH.ink2; ctx.font = `10.5px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(pn.legend3.firstChild.textContent, bx + lg.width / 2, by + 12);
  const lr = pn.legend3.querySelectorAll('.lr span');
  if (lr.length === 2) { ctx.fillStyle = TH.muted; ctx.textAlign = 'left'; ctx.fillText(lr[0].textContent, bx + 8, by + 43); ctx.textAlign = 'right'; ctx.fillText(lr[1].textContent, bx + lg.width - 8, by + 43); }
  ctx.textAlign = 'left'; ctx.fillStyle = TH.muted; ctx.fillText(pn.note3.textContent, ox + 12, oy + r.height - 14);
  ctx.restore();
}
function exportPanel(pn) {
  const r = pn.body.getBoundingClientRect(), d = Math.max(2, DPR()), head = 34;
  const c = el('canvas'); c.width = Math.round(r.width * d); c.height = Math.round((r.height + head) * d);
  const ctx = c.getContext('2d'); ctx.scale(d, d);
  ctx.fillStyle = TH.panel; ctx.fillRect(0, 0, r.width, r.height + head);
  if (pn.view === '3d') { const g = ctx.createRadialGradient(r.width / 2, head + r.height * 0.2, 10, r.width / 2, head + r.height * 0.2, r.width); g.addColorStop(0, TH.panel2); g.addColorStop(1, TH.panel); ctx.fillStyle = g; ctx.fillRect(0, head, r.width, r.height); }
  ctx.fillStyle = TH.ink; ctx.font = `600 13px ${FONT}`; ctx.textBaseline = 'middle'; ctx.fillText(panelTitle(pn), 12, 13);
  ctx.fillStyle = TH.muted; ctx.font = `10.5px ${FONT}`; ctx.fillText(summary(), 12, 27);
  drawPanelInto(ctx, pn, 0, head, r.width, r.height);
  if (pn.view === '3d') draw3DExtras(ctx, pn, 0, head);
  canvasToFile(c, `dike-insar-lab_${pn.view}.png`);
}
function exportDashboard() {
  const dash = $('#dash'), dr = dash.getBoundingClientRect(), d = Math.max(2, DPR()), head = 50;
  const c = el('canvas'); c.width = Math.round(dr.width * d); c.height = Math.round((dr.height + head) * d);
  const ctx = c.getContext('2d'); ctx.scale(d, d);
  ctx.fillStyle = TH.bg; ctx.fillRect(0, 0, dr.width, dr.height + head);
  ctx.fillStyle = TH.ink; ctx.font = `700 15px ${FONT}`; ctx.textBaseline = 'middle'; ctx.fillText('Dike InSAR Lab', 4, 15);
  ctx.fillStyle = TH.muted; ctx.font = `11px ${FONT}`; ctx.fillText(summary(), 4, 34);
  for (const k of ['A', 'B', 'C', 'D']) {
    const pn = PANELS[k]; if (pn.sec.offsetParent === null) continue;
    const r = pn.sec.getBoundingClientRect(), br = pn.body.getBoundingClientRect();
    const x = r.left - dr.left, y = r.top - dr.top + head;
    pill(ctx, x, y, r.width, r.height, 12); ctx.fillStyle = TH.panel; ctx.fill(); ctx.strokeStyle = TH.line; ctx.lineWidth = 1; ctx.stroke();
    ctx.fillStyle = TH.ink; ctx.font = `600 12.5px ${FONT}`; ctx.fillText(panelTitle(pn), x + 14, y + 18);
    ctx.save(); pill(ctx, x, y, r.width, r.height, 12); ctx.clip();
    const bx = br.left - dr.left, by = br.top - dr.top + head;
    if (pn.view === '3d') { const g = ctx.createRadialGradient(bx + br.width / 2, by + br.height * 0.2, 10, bx + br.width / 2, by + br.height * 0.2, br.width); g.addColorStop(0, TH.panel2); g.addColorStop(1, TH.panel); ctx.fillStyle = g; ctx.fillRect(bx, by, br.width, br.height); }
    drawPanelInto(ctx, pn, bx, by, br.width, br.height);
    if (pn.view === '3d') draw3DExtras(ctx, pn, bx, by);
    ctx.restore();
  }
  canvasToFile(c, 'dike-insar-lab_dashboard.png');
}
function ensureFine(cb) {
  if (gridQ === 'fine' && A.t >= 1) { cb(); return; }
  setGrid(computeSync(N_FINE, A.t < 1 ? animState(A.t) : P)); gridQ = 'fine'; derive(); renderAll('fine'); cb();
}
function exportCSV() {
  ensureFine(() => {
    const g = G, n = g.n, H = g.H, st = 2 * H / n, lines = [];
    lines.push('# Dike InSAR Lab model grid', '# ' + summary(), '# coordinates in km; displacements in m; LOS positive toward the satellite');
    lines.push('east_km,north_km,east_m,north_m,up_m,los_asc_m,los_desc_m');
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const k = j * n + i;
      lines.push([(-H + (i + 0.5) * st).toFixed(4), (H - (j + 0.5) * st).toFixed(4), g.E[k].toExponential(5), g.N[k].toExponential(5), g.U[k].toExponential(5), g.LA[k].toExponential(5), g.LD[k].toExponential(5)].join(','));
    }
    download(new Blob([lines.join('\n')], { type: 'text/csv' }), 'dike-insar-lab_grid.csv');
    toast(`Saved a ${n} × ${n} grid`);
  });
}
function exportJSON() {
  const o = {}; for (const k of HASH_KEYS) o[k] = P[k];
  o.effective_reservoir_dV_1e6m3 = effDV(P); o.fringe_cm = fringeCm();
  download(new Blob([JSON.stringify({ app: 'Dike InSAR Lab', created: new Date().toISOString(), parameters: o }, null, 2)], { type: 'application/json' }), 'dike-insar-lab_parameters.json');
}
const HASH_KEYS = Object.keys(DEFAULTS);
function validChoice(k, v) {
  const sets = { mission: Object.keys(MISSIONS), fringeMode: ['phys', 'custom'], look: ['R', 'L'], cmapW: ['classic', 'twilight', 'phase', 'mono'], cmapU: ['rdbu', 'balance'], drape: VIEWS.map(x => x[0]).filter(x => x !== '3d'), animMode: ['lat1', 'lat2', 'bi', 'up', 'open'], theme: ['dark', 'light'], viewA: VIEWS.map(x => x[0]), viewB: VIEWS.map(x => x[0]).filter(x => x !== '3d'), viewC: VIEWS.map(x => x[0]).filter(x => x !== '3d') };
  return !sets[k] || sets[k].includes(v);
}
function writeHash() {
  const parts = [];
  for (const k of HASH_KEYS) {
    const v = P[k]; if (v === DEFAULTS[k]) continue;
    parts.push(k + '=' + (typeof v === 'boolean' ? (v ? 1 : 0) : typeof v === 'number' ? String(+v.toFixed(4)) : encodeURIComponent(v)));
  }
  try { history.replaceState(null, '', parts.length ? '#' + parts.join('&') : location.pathname + location.search); } catch (e) { /* sandboxed */ }
  return parts.join('&');
}
function readHash() {
  let h = ''; try { h = (location.hash || '').slice(1); } catch (e) { return false; }
  if (!h) return false;
  for (const kv of h.split('&')) {
    const i = kv.indexOf('='); if (i < 0) continue;
    const k = kv.slice(0, i), raw = kv.slice(i + 1); if (!(k in DEFAULTS)) continue;
    const def = DEFAULTS[k]; let v;
    if (typeof def === 'boolean') v = raw === '1' || raw === 'true';
    else if (typeof def === 'number') { v = parseFloat(raw); if (!isFinite(v)) continue; if (PD[k]) v = clamp(v, PD[k].min, PD[k].max); }
    else { try { v = decodeURIComponent(raw); } catch (e) { continue; } if (!validChoice(k, v)) continue; }
    P[k] = v;
  }
  return true;
}
function share() {
  const q = writeHash();
  let url = location.href.split('#')[0] + (q ? '#' + q : '');
  const done = () => toast('Link copied – it reopens this exact scenario');
  const fail = () => { window.prompt('Copy this link:', url); };
  if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(url).then(done, () => { legacyCopy(url) ? done() : fail(); });
  else legacyCopy(url) ? done() : fail();
}
function legacyCopy(t) { try { const ta = el('textarea'); ta.value = t; ta.style.position = 'fixed'; ta.style.opacity = '0'; document.body.append(ta); ta.select(); const ok = document.execCommand('copy'); ta.remove(); return ok; } catch (e) { return false; } }
let toastT = 0;
function toast(msg, ms) { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), ms || 2600); }
function openGuide(tab) { $('#guide').classList.remove('hidden'); if (tab) selectTab(tab); $('#guideClose').focus(); }
function closeGuide() { $('#guide').classList.add('hidden'); }
function selectTab(name) { $$('.modal-tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === name)); $$('.modal-body .tab').forEach(t => t.classList.toggle('on', t.dataset.tab === name)); $('.modal-body').scrollTop = 0; }

/* =========================================================================
   start-up
   ========================================================================= */
function init() {
  readHash();
  setTheme(P.theme);
  buildSidebar();
  buildMetrics();
  const v3 = V3.init();
  for (const sec of $$('#dash .panel')) { const pid = sec.dataset.pid; PANELS[pid] = pid === 'D' ? new ProfilePanel(sec) : new MapPanel(sec, pid); }
  if (!v3) { const o = PANELS.A.sel.querySelector('option[value="3d"]'); if (o) o.remove(); if (P.viewA === '3d') P.viewA = 'U'; }
  $('#btnGuide').addEventListener('click', () => openGuide());
  $('#guideClose').addEventListener('click', closeGuide);
  $('#guide').addEventListener('click', e => { if (e.target.id === 'guide') closeGuide(); });
  $$('.modal-tabs button').forEach(b => b.addEventListener('click', () => selectTab(b.dataset.tab)));
  $('#btnShare').addEventListener('click', share);
  const em = $('#exportMenu');
  $('#btnExport').addEventListener('click', e => { e.stopPropagation(); em.classList.toggle('open'); });
  document.addEventListener('click', () => em.classList.remove('open'));
  $$('#exportMenu [data-export]').forEach(b => b.addEventListener('click', () => { em.classList.remove('open'); const k = b.dataset.export; if (k === 'dashboard') exportDashboard(); else if (k === 'csv') exportCSV(); else exportJSON(); }));
  $('#btnTheme').addEventListener('click', () => { setTheme(P.theme === 'dark' ? 'light' : 'dark'); V3.themeChanged(); renderAll(gridQ === 'fine' ? 'fine' : 'draft'); scheduleHash(); });
  document.addEventListener('keydown', e => {
    const tag = (e.target && e.target.tagName) || '';
    const typing = tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA';
    if (e.key === 'Escape') { if (!$('#guide').classList.contains('hidden')) closeGuide(); else if (V.maxed) toggleMax(null); return; }
    if (typing) return;
    if (e.key === '?') { openGuide(); e.preventDefault(); }
    else if (e.key === ' ' && tag !== 'BUTTON') { togglePlay(); e.preventDefault(); }
  });
  let roRaf = 0;
  const ro = new ResizeObserver(() => { if (roRaf) return; roRaf = requestAnimationFrame(() => { roRaf = 0; resizeAll(); renderAll(gridQ === 'fine' ? 'fine' : 'draft'); }); });
  for (const k of ['A', 'B', 'C', 'D']) ro.observe(PANELS[k].body);
  setGrid(computeSync(N_DRAFT, P)); gridQ = 'draft'; derive();
  if (!location.hash || !/exag=/.test(location.hash)) { P.exag = autoExag(); syncCtrl('exag'); }
  for (const k of ['A', 'B', 'C']) PANELS[k].setView(P['view' + k]);
  resizeAll(); renderAll('draft'); scheduleRefine(true);
  if (!location.hash) markPreset('vertical');
  booting = false;
  setTimeout(() => toast('Drag on a map to draw a profile · rotate the 3D block with the mouse · press ? for the guide', 5200), 900);
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
