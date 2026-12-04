#!/usr/bin/env python3
"""Write tests/reference_okada.json with an independent NumPy implementation of
Okada (1985), used to cross-check the JavaScript routine in src/physics.js.

Both codes follow Okada (1985, BSSA 75, 1135-1154): surface displacement of a
rectangular tensile dislocation in an elastic half-space, Chinnery notation.
Frame: x along strike, y perpendicular (up-dip side positive), origin at the
lower-left corner of the fault at depth d; 0 <= xi <= L, 0 <= eta <= W.

Requires: numpy.   Usage: python3 tests/make_reference.py
"""
import json
import pathlib

import numpy as np


def okada_tensile(x, y, d, dip, L, W, U, nu=0.25):
    a = 1 - 2 * nu  # mu / (lambda + mu)
    dr = np.deg2rad(dip)
    cs, sn = np.cos(dr), np.sin(dr)
    if abs(cs) < 1e-6:
        cs, sn = 0.0, np.sign(sn)
    p = y * cs + d * sn
    q = y * sn - d * cs

    def f(xi, eta):
        yt = eta * cs + q * sn
        dt = eta * sn - q * cs
        R = np.sqrt(xi ** 2 + eta ** 2 + q ** 2)
        X = np.sqrt(xi ** 2 + q ** 2)
        Re, Rx = R + eta, R + xi
        lnRe = np.log(Re)
        if cs != 0:
            I5 = a * 2 / cs * np.arctan((eta * (X + q * cs) + X * (R + X) * sn) / (xi * (R + X) * cs))
            I5 = np.where(np.abs(xi) < 1e-12, 0.0, I5)
            I4 = a / cs * (np.log(R + dt) - sn * lnRe)
            I3 = a * (yt / (cs * (R + dt)) - lnRe) + sn / cs * I4
            I1 = a * (-xi / (cs * (R + dt))) - sn / cs * I5
        else:
            I1 = -a / 2 * xi * q / (R + dt) ** 2
            I3 = a / 2 * (eta / (R + dt) + yt * q / (R + dt) ** 2 - lnRe)
            I5 = -a * xi * sn / (R + dt)
        th = np.arctan(xi * eta / (q * R))
        ux = q ** 2 / (R * Re) - I3 * sn ** 2
        uy = -dt * q / (R * Rx) - sn * (xi * q / (R * Re) - th) - I1 * sn ** 2
        uz = yt * q / (R * Rx) + cs * (xi * q / (R * Re) - th) - I5 * sn ** 2
        return np.array([ux, uy, uz])

    u = f(x, p) - f(x, p - W) - f(x - L, p) + f(x - L, p - W)
    return U / (2 * np.pi) * u


def main() -> None:
    rng = np.random.default_rng(2026)
    cases = [  # (depth of lower edge d [km], dip [deg], L [km], W [km], opening [m])
        (6.0, 90.0, 10.0, 5.0, 1.0),   # vertical dike
        (5.2, 60.0, 8.0, 4.0, 0.7),    # dipping dike
        (3.0, 0.0, 6.0, 6.0, 0.5),     # horizontal sill
        (8.0, 30.0, 12.0, 6.0, 2.0),   # shallow-dipping sheet
    ]
    out = []
    for d, dip, L, W, U in cases:
        pts = rng.uniform(-25.0, 25.0, size=(60, 2))
        ux, uy, uz = okada_tensile(pts[:, 0], pts[:, 1], d, dip, L, W, U)
        out.append({"d": d, "dip": dip, "L": L, "W": W, "U": U, "nu": 0.25,
                    "points": [[float(x), float(y), float(a), float(b), float(c)]
                               for (x, y), a, b, c in zip(pts, ux, uy, uz)]})
    path = pathlib.Path(__file__).with_name("reference_okada.json")
    path.write_text(json.dumps({"source": "tests/make_reference.py (NumPy, Okada 1985)", "cases": out}, indent=1))
    print(f"wrote {path}")


if __name__ == "__main__":
    main()
