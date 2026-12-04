/* Physics tests for Dike InSAR Lab.  Run:  node tests/physics.test.js
   No dependencies. Exits with status 1 if any check fails. */
'use strict';
const path = require('path');
const Phys = require(path.join(__dirname, '..', 'src', 'physics.js'));
const ref = require(path.join(__dirname, 'reference_okada.json'));

let failed = 0;
function check(name, fn) {
  try { const note = fn(); console.log(`  ✓ ${name}${note ? '  (' + note + ')' : ''}`); }
  catch (e) { failed++; console.log(`  ✗ ${name}\n      ${e.message}`); }
}
function assert(cond, msg) { if (!cond) throw new Error(msg); }
const out = new Float64Array(3);
const disp = (E, N, src) => { Phys.displacement(E, N, src, out); return [out[0], out[1], out[2]]; };

console.log('Dike InSAR Lab · physics tests');

check('Okada routine matches the independent NumPy implementation', () => {
  let worst = 0, n = 0;
  for (const c of ref.cases) {
    for (const [x, y, ux, uy, uz] of c.points) {
      Phys.okada(x, y, c.d, c.dip, c.L, c.W, c.U, 1 - 2 * c.nu, out);
      worst = Math.max(worst, Math.abs(out[0] - ux), Math.abs(out[1] - uy), Math.abs(out[2] - uz));
      n++;
    }
  }
  assert(worst < 1e-9, `largest difference ${worst.toExponential(2)} m`);
  return `${n} points, largest difference ${worst.toExponential(1)} m`;
});

check('Sill: surface uplift volume equals the opening volume', () => {
  const sill = Phys.makeDike({ L: 6, W: 6, top: 3, strike: 0, dip: 0, open: 1, xc: 0, yc: 0 });
  const src = { nu: 0.25, dike: sill, mogi: null };
  const n = 600, H = 60, st = 2 * H / n; let s = 0;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) s += disp(-H + (i + 0.5) * st, H - (j + 0.5) * st, src)[2];
  const ratio = s * st * st / 36;
  assert(Math.abs(ratio - 1) < 0.005, `ratio ${ratio.toFixed(4)}`);
  return `ratio ${ratio.toFixed(4)}`;
});

check('Mogi source matches the analytical solution', () => {
  const m = { xc: 0, yc: 0, depth: 4, dV: 10 }, nu = 0.25, src = { nu, dike: null, mogi: m };
  let worst = 0;
  for (const r of [0, 1, 2.5, 5, 12]) {
    const [ue, , uz] = disp(r, 0, src), R3 = Math.pow((r * 1e3) ** 2 + 4e3 ** 2, 1.5), k = (1 - nu) * 10e6 / Math.PI;
    worst = Math.max(worst, Math.abs(uz - k * 4e3 / R3), Math.abs(ue - k * r * 1e3 / R3));
  }
  assert(worst < 1e-12, `largest difference ${worst}`);
  return 'exact to machine precision';
});

check('Vertical dike: symmetric uplift, antisymmetric opening, reference values', () => {
  const dike = Phys.makeDike({ L: 10, W: 5, top: 1, strike: 0, dip: 90, open: 1, xc: 0, yc: 0 });
  const src = { nu: 0.25, dike, mogi: null };
  let peak = -Infinity, at = 0, asym = 0;
  for (let k = 1; k <= 1500; k++) {
    const x = k * 0.01, a = disp(x, 0, src), b = disp(-x, 0, src);
    asym = Math.max(asym, Math.abs(a[2] - b[2]), Math.abs(a[0] + b[0]));
    if (a[2] > peak) { peak = a[2]; at = x; }
  }
  const trough = disp(0, 0, src)[2];
  assert(asym < 1e-12, `asymmetry ${asym}`);
  assert(Math.abs(peak - 0.1500) < 0.001, `peak uplift ${peak.toFixed(4)} m`);
  assert(Math.abs(trough + 0.0729) < 0.0005, `trough ${trough.toFixed(4)} m`);
  assert(Math.abs(2 * at - 4.78) < 0.05, `lobe spacing ${(2 * at).toFixed(2)} km`);
  return `peak +${(peak * 100).toFixed(1)} cm, trough ${(trough * 100).toFixed(1)} cm, lobes ${(2 * at).toFixed(2)} km apart`;
});

check('Dip direction: a dike dipping east lifts its hanging wall (east side) more', () => {
  const dike = Phys.makeDike({ L: 40, W: 5, top: 1, strike: 0, dip: 60, open: 1, xc: 0, yc: 0 });
  const src = { nu: 0.25, dike, mogi: null };
  const xTop = -dike.hw / 2;  // surface trace of the upper edge (west of the centroid for an east dip)
  let east = -Infinity, west = -Infinity;
  for (let k = 1; k <= 400; k++) { const s = k * 0.05; east = Math.max(east, disp(xTop + s, 0, src)[2]); west = Math.max(west, disp(xTop - s, 0, src)[2]); }
  assert(east > 2 * west, `hanging wall ${east.toFixed(3)} m, footwall ${west.toFixed(3)} m`);
  return `hanging wall ${(east * 100).toFixed(1)} cm vs footwall ${(west * 100).toFixed(1)} cm`;
});

check('Line of sight: right-looking ascending pass sees eastward motion as range increase', () => {
  const a = Phys.losVec(348, 39, 1), d = Phys.losVec(192, 39, 1), l = Phys.losVec(348, 39, -1);
  const norm = v => Math.hypot(v[0], v[1], v[2]);
  assert(Math.abs(norm(a) - 1) < 1e-12 && Math.abs(norm(d) - 1) < 1e-12, 'LOS vectors are not unit vectors');
  assert(a[0] < -0.5 && d[0] > 0.5, `east components asc ${a[0].toFixed(3)}, desc ${d[0].toFixed(3)}`);
  assert(l[0] > 0.5, 'left-looking ascending should look west');
  assert(Math.abs(a[2] - Math.cos(39 * Math.PI / 180)) < 1e-12, 'vertical component should be cos(incidence)');
  return `asc (${a.map(v => v.toFixed(3)).join(', ')}), desc (${d.map(v => v.toFixed(3)).join(', ')})`;
});

check('Surface-breaking and far-field cases stay finite', () => {
  const dike = Phys.makeDike({ L: 8, W: 4, top: 0, strike: 30, dip: 75, open: 2, xc: 0.3, yc: -0.2 });
  const src = { nu: 0.25, dike, mogi: { xc: -5, yc: 4, depth: 3, dV: -20 } };
  let bad = 0, n = 0;
  for (let j = 0; j < 161; j++) for (let i = 0; i < 161; i++) { const u = disp(-40 + i * 0.5 + 0.013, 40 - j * 0.5 - 0.007, src); n++; if (!u.every(Number.isFinite)) bad++; }
  for (const r of [100, 500, 2000]) { const u = disp(r, -r, src); n++; if (!u.every(Number.isFinite)) bad++; }
  assert(bad === 0, `${bad} of ${n} points not finite`);
  return `${n} points`;
});

console.log(failed ? `\n${failed} check(s) failed` : '\nall checks passed');
process.exit(failed ? 1 : 0);
