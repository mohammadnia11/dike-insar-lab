/* Dike InSAR Lab - physics core.
   Okada (1985) surface displacement for a rectangular tensile dislocation in an
   elastic half-space, a Mogi point source, and radar line-of-sight projection.
   Units: horizontal coordinates and depths in km, opening in m, volume change in
   10^6 m^3, displacements returned in m. */
const Phys = (function () {
  'use strict';
  const D2R = Math.PI / 180;
  let ux = 0, uy = 0, uz = 0;

  // One corner term of Chinnery's notation f(xi, eta). R + a is evaluated in the
  // cancellation-free form (R^2 - a^2)/(R - a) when a < 0 (same quantity).
  function chin(xi, eta, q, cs, sn, K, w) {
    const xi2 = xi * xi, eta2 = eta * eta, q2 = q * q;
    const R = Math.sqrt(xi2 + eta2 + q2);
    const X = Math.sqrt(xi2 + q2);
    const yt = eta * cs + q * sn, dt = eta * sn - q * cs;
    const Re = eta >= 0 ? R + eta : (xi2 + q2) / (R - eta);
    const Rx = xi >= 0 ? R + xi : (eta2 + q2) / (R - xi);
    const Rd = dt >= 0 ? R + dt : (xi2 + yt * yt) / (R - dt);
    const lnRe = Math.log(Re);
    let I1, I3, I5;
    if (cs !== 0) {
      I5 = Math.abs(xi) < 1e-12 ? 0 :
        (2 * K / cs) * Math.atan((eta * (X + q * cs) + X * (R + X) * sn) / (xi * (R + X) * cs));
      const I4 = (K / cs) * (Math.log(Rd) - sn * lnRe);
      I3 = K * (yt / (cs * Rd) - lnRe) + (sn / cs) * I4;
      I1 = -K * xi / (cs * Rd) - (sn / cs) * I5;
    } else {
      I1 = -0.5 * K * xi * q / (Rd * Rd);
      I3 = 0.5 * K * (eta / Rd + yt * q / (Rd * Rd) - lnRe);
      I5 = -K * xi * sn / Rd;
    }
    const th = Math.atan(xi * eta / (q * R));
    const s2 = sn * sn, A = xi * q / (R * Re) - th;
    ux += w * (q2 / (R * Re) - I3 * s2);
    uy += w * (-dt * q / (R * Rx) - sn * A - I1 * s2);
    uz += w * (yt * q / (R * Rx) + cs * A - I5 * s2);
  }

  // Okada frame: x along strike, y up-dip (horizontal), origin at the bottom-left
  // corner, which lies at depth d. Fault spans 0<=xi<=L, 0<=eta<=W.
  // K = mu/(lambda+mu) = 1 - 2*nu. Writes [ux, uy, uz] into out.
  function okada(x, y, d, dip, L, W, U, K, out) {
    const dr = dip * D2R;
    let cs = Math.cos(dr), sn = Math.sin(dr);
    if (Math.abs(cs) < 1e-9) { cs = 0; sn = 1; }
    const p = y * cs + d * sn;
    let q = y * sn - d * cs;
    if (Math.abs(q) < 1e-10) q = q < 0 ? -1e-10 : 1e-10;
    ux = 0; uy = 0; uz = 0;
    chin(x, p, q, cs, sn, K, 1);
    chin(x, p - W, q, cs, sn, K, -1);
    chin(x - L, p, q, cs, sn, K, -1);
    chin(x - L, p - W, q, cs, sn, K, 1);
    const k = U / (2 * Math.PI);
    out[0] = k * ux; out[1] = k * uy; out[2] = k * uz;
  }

  // Geographic dike: (xc, yc) = horizontal centroid of the plane, strike clockwise
  // from north, dip to the right of strike, top = depth of the upper edge.
  function makeDike(p) {
    const st = p.strike * D2R, dr = p.dip * D2R;
    const sx = Math.sin(st), sy = Math.cos(st);      // along strike (E, N)
    const nx = -Math.cos(st), ny = Math.sin(st);     // up-dip, horizontal (left of strike)
    const hw = p.W * Math.cos(dr);
    const bottom = p.top + p.W * Math.sin(dr);
    return {
      L: p.L, W: p.W, top: p.top, dip: p.dip, U: p.open, strike: p.strike, xc: p.xc, yc: p.yc,
      sx, sy, nx, ny, hw, bottom,
      x0E: p.xc - 0.5 * p.L * sx - 0.5 * hw * nx,
      x0N: p.yc - 0.5 * p.L * sy - 0.5 * hw * ny
    };
  }
  const tmp = new Float64Array(3);
  function addDike(E, N, g, K, out) {
    const dE = E - g.x0E, dN = N - g.x0N;
    okada(dE * g.sx + dN * g.sy, dE * g.nx + dN * g.ny, g.bottom, g.dip, g.L, g.W, g.U, K, tmp);
    out[0] += tmp[0] * g.sx + tmp[1] * g.nx;
    out[1] += tmp[0] * g.sy + tmp[1] * g.ny;
    out[2] += tmp[2];
  }
  // Mogi point source: u = (1 - nu) dV / pi * (x, y, d) / R^3 (SI units inside).
  function addMogi(E, N, m, nu, out) {
    const dx = (E - m.xc) * 1e3, dy = (N - m.yc) * 1e3, d = m.depth * 1e3;
    const R2 = dx * dx + dy * dy + d * d;
    const k = (1 - nu) * m.dV * 1e6 / (Math.PI * R2 * Math.sqrt(R2));
    out[0] += k * dx; out[1] += k * dy; out[2] += k * d;
  }
  function displacement(E, N, src, out) {
    out[0] = 0; out[1] = 0; out[2] = 0;
    if (src.dike) addDike(E, N, src.dike, 1 - 2 * src.nu, out);
    if (src.mogi) addMogi(E, N, src.mogi, src.nu, out);
  }
  // Corners [E, N, depth]: 0,1 = bottom edge, 2,3 = top edge.
  function dikeCorners(g) {
    const s = Math.sin(g.dip * D2R), out = [];
    for (const ab of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
      const a = ab[0], b = ab[1];
      out.push([g.x0E + a * g.L * g.sx + b * g.hw * g.nx,
                g.x0N + a * g.L * g.sy + b * g.hw * g.ny,
                g.bottom - b * g.W * s]);
    }
    return out;
  }
  // Ground-to-satellite unit vector (E, N, U). heading = flight direction
  // (deg clockwise from north), look = +1 right-looking, -1 left-looking.
  function losVec(heading, inc, look) {
    const az = (heading + 90 * look + 180) * D2R, i = inc * D2R;
    return [Math.sin(i) * Math.sin(az), Math.sin(i) * Math.cos(az), Math.cos(i)];
  }
  return { okada, makeDike, addDike, addMogi, displacement, dikeCorners, losVec };
})();
if (typeof module !== 'undefined') module.exports = Phys;
