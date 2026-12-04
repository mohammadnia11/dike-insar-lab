#!/usr/bin/env python3
"""Assemble the single-file app (index.html) from src/ and vendor/.

The page layout and styles live in src/shell.html; every JavaScript file below is
inlined, in order, at its <!--SCRIPTS--> marker, so the result runs offline from
one file. Uses only the Python standard library.

Usage:
    python3 tools/build.py              # writes index.html in the repository root
    python3 tools/build.py --out FILE   # writes somewhere else (used by the CI check)
"""
import argparse
import pathlib
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
SHELL = "src/shell.html"
PARTS = [
    "vendor/three.min.js",        # three.js r147 (MIT), 3D rendering
    "vendor/OrbitControls.js",    # three.js orbit camera controls (MIT)
    "src/physics.js",             # Okada (1985), Mogi and line-of-sight projection
    "src/colormaps.js",           # colour tables
    "src/app.js",                 # interface, rendering, 3D scene, animation, export
]
MARKER = "<!--SCRIPTS-->"


def build(out_path: pathlib.Path) -> int:
    shell = (ROOT / SHELL).read_text(encoding="utf-8")
    if MARKER not in shell:
        sys.exit(f"{SHELL} has no {MARKER} marker")
    blocks = []
    for rel in PARTS:
        code = (ROOT / rel).read_text(encoding="utf-8")
        if "</script" in code.lower():
            sys.exit(f"{rel} contains '</script', which would end the inline script early")
        blocks.append(f"<script>\n{code}\n</script>")
    html = shell.replace(MARKER, "\n".join(blocks))
    out_path.write_text(html, encoding="utf-8")
    return len(html.encode("utf-8"))


def main() -> None:
    ap = argparse.ArgumentParser(description="Build the single-file Dike InSAR Lab page.")
    ap.add_argument("--out", default=str(ROOT / "index.html"), help="output file (default: index.html)")
    args = ap.parse_args()
    out = pathlib.Path(args.out)
    size = build(out)
    print(f"wrote {out} ({size / 1024:.0f} kB)")


if __name__ == "__main__":
    main()
