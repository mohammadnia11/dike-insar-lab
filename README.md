<div align="center">

<img src="docs/images/logo.svg" width="78" alt="Dike InSAR Lab logo">

# Dike InSAR Lab

### See what a magmatic dike does to the ground — and to an interferogram — in real time

An interactive, browser-based forward model of the surface deformation produced by **dikes, sills and magma reservoirs**, with **synthetic Sentinel-1, NISAR, ALOS-2 and TerraSAR-X interferograms** and a live **3D block model**.
No installation, no server, no data upload: the whole lab is **one HTML file**.

**[▶ Open the live lab](https://mohammadnia11.github.io/dike-insar-lab/)** &nbsp;·&nbsp; **[⬇ Download the app](#option-2--download-it-and-run-it-offline)** &nbsp;·&nbsp; [How it works](#%EF%B8%8F-how-it-works) &nbsp;·&nbsp; [Cite](#-citation)

[![tests](https://github.com/mohammadnia11/dike-insar-lab/actions/workflows/tests.yml/badge.svg)](https://github.com/mohammadnia11/dike-insar-lab/actions/workflows/tests.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-2ea44f.svg)](LICENSE)
![Single HTML file](https://img.shields.io/badge/app-one%20HTML%20file-5fb6ff)
![Works offline](https://img.shields.io/badge/works-offline-7ce0c3)
![Model](https://img.shields.io/badge/model-Okada%20(1985)%20%2B%20Mogi-ff7a45)

<br>

<img src="docs/images/dashboard.png" alt="Dike InSAR Lab: controls on the left; a 3D block model, ascending and descending interferograms and a profile with a cross-section of the dike on the right" width="100%">

</div>

---

> ### 👉 Who is this for?
>
> - **Students and teachers** in volcanology, geodesy and geophysics who want an intuition for *why* dikes look the way they do in InSAR.
> - **InSAR analysts** who want to check, in seconds, what a candidate source would produce in ascending and descending data before setting up an inversion.
> - **Observatory and hazard scientists** who need to show colleagues or the public how an intrusion deforms the ground and where it may be heading.
>
> Change a slider and every view updates at once: no coding, no data, no waiting.

---

## Contents

- [What you can do](#-what-you-can-do)
- [A dike on the move](#-a-dike-on-the-move)
- [Quick start](#-quick-start)
- [A tour of the lab](#-a-tour-of-the-lab)
- [Gallery](#%EF%B8%8F-gallery)
- [Reading a dike in InSAR](#-reading-a-dike-in-insar)
- [Six experiments to try](#-six-experiments-to-try)
- [How it works](#%EF%B8%8F-how-it-works)
- [Validation](#-validation)
- [Share a scenario with a link](#-share-a-scenario-with-a-link)
- [Build from source](#%EF%B8%8F-build-from-source)
- [Limitations](#%EF%B8%8F-limitations)
- [References](#-references)
- [Citation](#-citation)
- [Acknowledgements and licence](#-acknowledgements-and-licence)

---

## ✨ What you can do

- 🧱 **Build an intrusion and watch the ground respond.** Vertical, dipping or surface-breaking dikes, horizontal sills, and inflating or draining reservoirs, all editable with sliders or exact values.
- 🌈 **See the interferograms a satellite would record.** Ascending and descending passes for Sentinel-1 (C-band), NISAR (L- and S-band), ALOS-2 (L-band), TerraSAR-X (X-band) or any wavelength, with your own heading, incidence and look side.
- 🔍 **Crisp fringes at any zoom.** Line-of-sight displacement is interpolated to screen resolution *before* it is wrapped, so fringes stay sharp; where they become too dense to resolve, they fade out instead of producing moiré.
- 🧊 **Explore a 3D block model.** The deformed surface with any map draped on it, the dike and reservoir at their true depth (visible through the surface), and a crust block with a depth scale. Rotate, pan, zoom, look from above or make the surface see-through.
- 📈 **Read profiles and cross-sections.** Vertical, horizontal and both line-of-sight components along an automatic profile across the dike, or along any line you draw on a map, with the intrusion drawn to scale underneath.
- ▶️ **Animate dike propagation.** Lateral growth in either direction, lengthening both ways, upward growth or inflation, played as a loop or scrubbed frame by frame. A linked reservoir deflates as the dike fills.
- 🌫️ **Make it look like real data.** Add a power-law atmospheric phase screen and the gradient decorrelation that blanks the near field of shallow dikes.
- 🔢 **Get numbers, not just pictures.** Live cards for intrusion volume, reservoir volume change, peak uplift and subsidence, peak horizontal motion, fringe counts, uplift-lobe spacing and lower-edge depth, plus a hover read-out of every component at any point.
- 🔗 **Share and export.** A link that reopens the exact scenario, PNG images of the dashboard or any single panel, the model grid as CSV and every parameter as JSON.
- 🌓 **Comfortable to use.** Light and dark themes, enlarge-any-panel, keyboard shortcuts, a responsive layout for tablets and phones, and a built-in guide with experiments, equations and references.

---

## 🎬 A dike on the move

A 16 km dike propagates north-east from a reservoir that deflates as the dike fills (scenario *Dike + reservoir*, mode *Lateral, tip along strike*). Left: the 3D block model with the ascending interferogram draped on the surface. Right: the ascending Sentinel-1 interferogram.

<p align="center"><img src="docs/images/propagation.gif" alt="Animation of a laterally propagating dike fed by a draining reservoir, in 3D and as an ascending interferogram" width="100%"></p>

---

## 🚀 Quick start

### Option 1 — Use it online

Open **<https://mohammadnia11.github.io/dike-insar-lab/>** in any modern browser (Chrome, Edge, Firefox or Safari). All computations run on your own computer; nothing is uploaded.

### Option 2 — Download it and run it offline

1. Open [**`index.html`**](index.html) in this repository and click **Download raw file** (the ⬇ button at the top right of the file view). The file is about 0.8 MB. You can also right-click [this direct link](https://raw.githubusercontent.com/mohammadnia11/dike-insar-lab/main/index.html) and choose *Save link as…*, or press <kbd>Ctrl</kbd>/<kbd>⌘</kbd> + <kbd>S</kbd> on the live lab.
2. Double-click the downloaded file.

That is all. The file contains the complete application, including the 3D engine, so it works without an internet connection, from a USB stick or in a classroom without Wi-Fi.

### Option 3 — Put it on your own website

Upload `index.html` (or the downloaded file) to any web host, or embed the hosted version in a page:

```html
<iframe src="https://mohammadnia11.github.io/dike-insar-lab/" width="100%" height="860" style="border:0" loading="lazy" title="Dike InSAR Lab"></iframe>
```

### Option 4 — Clone the repository

```bash
git clone https://github.com/mohammadnia11/dike-insar-lab.git
```

Then open `index.html` in your browser. To change the code, see [Build from source](#%EF%B8%8F-build-from-source).

---

## 🧭 A tour of the lab

Everything fits on one screen: the controls sit on the left, the views on the right, and the page never needs scrolling on a laptop or desktop monitor.

| Area | What it does |
| --- | --- |
| **Scenarios** | Eight ready-made intrusions: vertical, shallow, deep and dipping dikes, a vertical dike striking east–west, a sill, an inflating reservoir, and a dike fed by a draining reservoir. |
| **Dike** | Length, down-dip height, depth to the top, strike, dip, opening and position. The info box gives the lower-edge depth, volume and top-edge position. |
| **Reservoir** | Position, depth and volume change of a Mogi point source, optionally linked to the dike volume through a volume ratio. |
| **Propagation** | Play, pause or scrub kinematic dike growth in five modes. |
| **Satellite** | Mission (wavelength), fringe interval, look side, and the heading and incidence of each pass. |
| **Display** | Interferogram and displacement colour maps, shared colour scale, contours, relief shading, map size, 3D exaggeration (the automatic value keeps the relief clear of the intrusion) and surface opacity. |
| **Noise and coherence** | Atmospheric noise level, new noise realisations, and gradient decorrelation for a chosen radar pixel size. |
| **Metric cards** | Volume, peak uplift and subsidence, peak horizontal motion, fringe counts, uplift-lobe spacing and lower-edge depth, updated live. |
| **Three view panels** | Each can show the 3D block model, either interferogram, the unwrapped line-of-sight maps, or the east, north, vertical and horizontal displacement. |
| **Profile panel** | Displacement along the profile above, intrusion cross-section below, with a hover read-out. Click the legend to hide or show a curve. |

**Mouse and keyboard**

- **Hover** over a map to read east, north, up and both line-of-sight components at that point (bottom bar).
- **Drag** on any map to draw your own profile; **double-click** to return to the automatic profile across the dike.
- **Shift-click** on a map to move the dike (or the reservoir, if the dike is off) to that point.
- **3D view:** drag to rotate, right-drag or two fingers to pan, scroll to zoom. The header buttons reset the view, look from above, auto-rotate and make the surface see-through.
- **⤢** enlarges any panel; <kbd>Esc</kbd> restores the layout. <kbd>Space</kbd> plays or pauses the propagation, <kbd>?</kbd> opens the guide.
- **Double-click** a slider's name to restore its default value.

---

## 🖼️ Gallery

<table>
  <tr>
    <td width="50%"><img src="docs/images/3d-block.png" alt="Enlarged 3D block model with a dike and a deflating reservoir beneath an interferogram draped on the deformed surface"></td>
    <td width="50%"><img src="docs/images/dark-theme.png" alt="Dark theme with the twilight colour map, showing a dike dipping at 60 degrees"></td>
  </tr>
  <tr>
    <td><b>3D block model.</b> A dike and a deflating reservoir at true depth beneath the deformed surface, with the ascending interferogram draped on it.</td>
    <td><b>Dark theme, dipping dike.</b> A dike dipping 60° to the east: asymmetric fringes, and the cross-section shows why.</td>
  </tr>
  <tr>
    <td><img src="docs/images/real-data-look.png" alt="Shallow dike with atmospheric noise and gradient decorrelation"></td>
    <td><img src="docs/images/displacement-maps.png" alt="Vertical displacement with contours and horizontal displacement with arrows for a dike fed by a reservoir"></td>
  </tr>
  <tr>
    <td><b>Real-data look.</b> A shallow dike with 1 cm of atmospheric noise and gradient decorrelation in the near field.</td>
    <td><b>Displacement maps.</b> Vertical displacement with contours, and horizontal displacement with arrows, for a dike fed by a draining reservoir.</td>
  </tr>
</table>

<p align="center"><img src="docs/images/mobile.png" alt="The lab on a phone" width="260"><br><sub>On phones and narrow screens the panels stack vertically.</sub></p>

---

## 🔬 Reading a dike in InSAR

- **Horizontal opening.** The two walls of the dike push the crust apart, so the ground moves away from the dike on both sides. The motion perpendicular to the dike is antisymmetric and largest a few kilometres from it.
- **Two uplift lobes and a central trough.** The flanks rise while the ground directly above the upper edge subsides. The trough is the clearest fingerprint of a dike; when the top is shallow it narrows and, in nature, often becomes a graben.
- **Depth to the top.** The deeper the upper edge, the farther apart the uplift peaks and the broader and shallower the trough. For a vertical dike 5 km tall, the peaks are about 4.8 km apart when the top is at 1 km and about 12 km apart when it is at 4 km. That is wider than the common "twice the depth" rule of thumb, because the spacing also depends on the dike's height, so estimate depth by inversion rather than by eye.
- **Dip.** A dipping dike lifts its hanging wall (the side it dips toward) much more than its footwall.
- **Ascending versus descending.** For a north–south dike, eastward and westward motion project with opposite signs into the two look directions, so the two interferograms are close to mirror images. Their difference isolates the east component; their sum isolates the vertical.
- **The polar-orbit blind spot.** Radar satellites in near-polar orbits barely see north–south motion. A vertical dike striking east–west (scenario *Vertical E–W dike*) hides most of its horizontal opening, and its interferograms are dominated by the vertical component.
- **Dike, sill or reservoir?** A sill or a point source gives concentric fringes without a central trough. For a sill, the uplift volume at the surface equals the intrusion volume; a dike shows only part of its volume as uplift.
- **Near-field decorrelation.** An interferogram cannot record more than about half a fringe of phase change between neighbouring pixels, so the dense fringes next to a shallow dike lose coherence.

---

## 🧪 Six experiments to try

1. **Depth.** Load *Vertical dike* and move *Depth to top* from 0.25 to 4 km. Watch the uplift peaks separate in the profile and the trough fade; the *Lobe spacing* card reports the distance.
2. **Ascending versus descending.** Compare the two interferograms of the vertical dike: the dense fringes switch sides. Then set *Strike* to 90° and watch the horizontal signal vanish from both.
3. **Dip.** Load *Dipping dike* and move *Dip* between 50° and 90°. The uplift grows on the hanging-wall side, and the cross-section shows the geometry behind it.
4. **Wavelength.** Under *Satellite*, switch from Sentinel-1 to NISAR L-band. The line-of-sight maps do not change, but each fringe now represents 12 cm instead of 2.8 cm, so the dense near field becomes readable.
5. **Feeding reservoir.** Load *Dike + reservoir*. Its deflation is linked to the dike volume: change the volume ratio, or switch the link off and set ΔV yourself.
6. **Propagation and noise.** Press *Play* in a lateral mode and watch where the fringes end: that is the tip. Then add 1 cm of atmospheric noise and switch on gradient decorrelation to see how much of the signal a real interferogram would keep.

---

## ⚙️ How it works

### Sources

- **Dike, inclined sheet or sill:** the closed-form surface displacement of a rectangular **tensile dislocation** with uniform opening in a homogeneous, isotropic, elastic half-space (**Okada, 1985**). The medium enters only through Poisson's ratio ν, via μ/(λ+μ) = 1 − 2ν. The routine uses the cancellation-free forms of R + η, R + ξ and R + d̃ for numerical stability far from the source.
- **Reservoir:** a **Mogi** point source,

  $$\mathbf{u} = \frac{(1-\nu)\,\Delta V}{\pi}\,\frac{(x,\;y,\;d)}{R^{3}},\qquad R^{2}=x^{2}+y^{2}+d^{2},$$

  with ΔV the volume change of the source and d its depth.
- The two sources **add linearly**. When the reservoir is linked to the dike, ΔV = −V<sub>dike</sub> / r, with V<sub>dike</sub> = length × height × opening and r the volume ratio (r > 1 accounts for magma compressibility).

### Geometry

- East and north in km, depth positive downward, a flat free surface at depth 0.
- **Strike** is measured clockwise from north; the dike **dips to the right** of the strike direction (90° = vertical, 0° = horizontal sill).
- The **centre** is the horizontal centroid of the dike plane, and the **height** is its extent down the dip, so the lower edge lies at depth top + height · sin(dip).

### Radar line of sight

The ground-to-satellite unit vector is built from the flight direction (heading *h*, clockwise from north), the look side and the incidence angle θ:

$$\mathrm{LOS} = E\,\sin\theta\,\sin a_s + N\,\sin\theta\,\cos a_s + U\cos\theta,\qquad a_s = h \pm 90^{\circ} + 180^{\circ}$$

(+ for right-looking, − for left-looking). **Positive LOS is motion toward the satellite** (range decrease). The wrapped interferogram shows LOS modulo the fringe interval, λ/2 by default, so one full colour cycle corresponds to λ/2 of line-of-sight motion. Processing packages differ in their phase sign convention; here the colour advances as the ground moves toward the satellite. Default headings (348° ascending, 192° descending) and incidence (39°) are typical of Sentinel-1 at mid latitudes.

### Noise and coherence

- **Atmospheric noise:** a random phase screen with a power-law spectrum (exponent −8/3, outer scale 60 km), generated by FFT and scaled to the chosen RMS. Ascending and descending use independent screens.
- **Gradient decorrelation:** where the line-of-sight gradient exceeds about half a fringe per radar pixel (Massonnet and Feigl, 1998), the phase is replaced by random values, mimicking the incoherent near field of shallow dikes.

### Numerics

Displacements are computed on a grid of up to 400 × 400 points (120 × 120 while a slider moves, refined as soon as it stops) and bilinearly interpolated to screen resolution before wrapping. Profiles, metric cards and the hover read-out are computed exactly at each point. The heavy grid is computed in small time slices, so the interface stays responsive.

---

## ✅ Validation

The physics core (`src/physics.js`) is covered by automated tests (`tests/physics.test.js`), run on every push:

| Check | Result |
| --- | --- |
| Okada routine against an independent NumPy implementation of the same equations ([`tests/make_reference.py`](tests/make_reference.py)), 240 points in four geometries (vertical, dipping and shallow-dipping dikes, a sill) | largest difference 7.5 × 10⁻¹⁵ m |
| Volume balance of a horizontal sill: surface uplift volume / opening volume | 0.9999 |
| Mogi source against the analytical solution | exact to machine precision |
| Vertical dike (top 1 km, height 5 km, length 10 km, opening 1 m, ν = 0.25) | peak uplift +15.0 cm, trough −7.3 cm, uplift lobes 4.78 km apart; symmetric uplift and antisymmetric opening |
| Dipping dike (60° east): hanging wall versus footwall uplift | 46.3 cm versus 4.2 cm |
| Line-of-sight vectors for right- and left-looking passes | unit length, correct signs |
| Surface-breaking dike plus reservoir, near and far field (to 2,000 km) | all values finite |

Run the tests yourself (Node.js 18 or newer, no packages needed):

```bash
node tests/physics.test.js
```

---

## 🔗 Share a scenario with a link

The lab writes every setting that differs from its default into the address bar, so the **Share** button copies a link that reopens the exact scenario. You can also write links by hand, for teaching material or a paper's supplement:

```text
https://mohammadnia11.github.io/dike-insar-lab/#top=0.5&dip=70&open=2&mission=nisarL
```

| Key | Meaning | Unit or values |
| --- | --- | --- |
| `L`, `W`, `top` | Dike length, down-dip height, depth to top | km |
| `strike`, `dip` | Dike orientation | degrees |
| `open` | Opening (negative closes the dike) | m |
| `xc`, `yc` | Dike centre (east, north) | km |
| `mogiOn`, `mx`, `my`, `md`, `dV` | Reservoir on/off (`1`/`0`), centre, depth, volume change | km, 10⁶ m³ |
| `link`, `ratio` | Link the reservoir to the dike volume, volume ratio | `1`/`0`, number |
| `nu` | Poisson's ratio | 0.15–0.40 |
| `mission`, `wl` | `s1`, `nisarL`, `nisarS`, `alos2`, `tsx` or `custom`; wavelength | cm |
| `headA`, `incA`, `headD`, `incD`, `look` | Heading and incidence of each pass; look side `R` or `L` | degrees |
| `H` | Half-width of the mapped area | km |
| `aps`, `decor`, `pix` | Atmospheric noise RMS, gradient decorrelation on/off, radar pixel size | cm, `1`/`0`, m |
| `cmapW`, `cmapU` | `classic`, `twilight`, `phase`, `mono`; `rdbu`, `balance` | — |
| `viewA`, `viewB`, `viewC`, `drape` | Panel contents: `3d`, `ifgA`, `ifgD`, `losA`, `losD`, `U`, `E`, `N`, `H` | — |
| `theme` | Colour theme | `light` (default) or `dark` |

---

## 🛠️ Build from source

`index.html` is generated: the page layout lives in `src/shell.html`, and the JavaScript files are inlined into it so the result runs offline from a single file.

```text
dike-insar-lab/
├── index.html               ← the complete app (generated; this is what GitHub Pages serves)
├── src/
│   ├── shell.html           ← page layout, styles and the built-in guide
│   ├── physics.js           ← Okada (1985) tensile dislocation, Mogi source, line of sight
│   ├── app.js               ← interface, map rendering, 3D scene, animation, sharing, export
│   └── colormaps.js         ← colour tables (generated by tools/make_colormaps.py)
├── vendor/                  ← three.js r147 and OrbitControls (MIT)
├── tools/
│   ├── build.py             ← assembles index.html (Python 3, standard library only)
│   └── make_colormaps.py    ← regenerates src/colormaps.js (needs Matplotlib and cmocean)
├── tests/
│   ├── physics.test.js      ← physics tests (Node.js, no packages)
│   ├── make_reference.py    ← independent NumPy implementation of Okada (1985)
│   └── reference_okada.json ← reference values written by make_reference.py
└── docs/images/             ← screenshots used in this README
```

After editing anything in `src/`, rebuild the page:

```bash
python3 tools/build.py
```

Then run the tests:

```bash
node tests/physics.test.js
```

The continuous-integration workflow runs the same tests and checks that the committed `index.html` matches the sources. Issues and pull requests are welcome.

---

## ⚠️ Limitations

- The free surface is **flat**: topography changes both the deformation and the radar geometry on steep volcanoes.
- The half-space is **homogeneous and purely elastic**: no layering, lateral heterogeneity or viscoelastic relaxation.
- The opening is **uniform**; real dikes taper toward their edges, so near-edge gradients are exaggerated.
- **Dike-induced normal faulting** and graben collapse are not modelled.
- Reservoirs are **points**, not finite bodies; magma flow and pressure evolution are not modelled beyond the optional volume link.
- The propagation sequence is **kinematic**: it rescales the final geometry and is not a fluid-dynamic simulation of dike growth.
- Synthetic interferograms omit orbital ramps, DEM errors, ionospheric effects, phase unwrapping and the timing of real acquisitions.

Use the lab to build intuition and to design or sanity-check inversions, not to forecast a specific eruption.

---

## 📚 References

**Methods**

- Okada, Y. (1985). Surface deformation due to shear and tensile faults in a half-space. *Bulletin of the Seismological Society of America*, 75(4), 1135–1154. <https://doi.org/10.1785/BSSA0750041135>
- Mogi, K. (1958). Relations between the eruptions of various volcanoes and the deformations of the ground surfaces around them. *Bulletin of the Earthquake Research Institute*, 36, 99–134.
- Massonnet, D. & Feigl, K. L. (1998). Radar interferometry and its application to changes in the Earth's surface. *Reviews of Geophysics*, 36(4), 441–500. <https://doi.org/10.1029/97RG03139>
- Bagnardi, M. & Hooper, A. (2018). Inversion of surface deformation data for rapid estimates of source parameters and uncertainties: a Bayesian approach. *Geochemistry, Geophysics, Geosystems*, 19, 2194–2211. <https://doi.org/10.1029/2018GC007585>

**Dikes and their surface signature**

- Pollard, D. D., Delaney, P. T., Duffield, W. A., Endo, E. T. & Okamura, A. T. (1983). Surface deformation in volcanic rift zones. *Tectonophysics*, 94, 541–584. <https://doi.org/10.1016/0040-1951(83)90034-3>
- Rivalta, E., Taisne, B., Bunger, A. P. & Katz, R. F. (2015). A review of mechanical models of dike propagation: schools of thought, results and future directions. *Tectonophysics*, 638, 1–42. <https://doi.org/10.1016/j.tecto.2014.10.003>
- Rivalta, E. et al. (2019). Stress inversions to forecast magma pathways and eruptive vent location. *Science Advances*, 5, eaau9784. <https://doi.org/10.1126/sciadv.aau9784>

**Observed dike intrusions**

- Wright, T. J. et al. (2006). Magma-maintained rift segmentation at continental rupture in the 2005 Afar dyking episode. *Nature*, 442, 291–294. <https://doi.org/10.1038/nature04978>
- Sigmundsson, F. et al. (2015). Segmented lateral dyke growth in a rifting event at Bárðarbunga volcanic system, Iceland. *Nature*, 517, 191–195. <https://doi.org/10.1038/nature14111>
- Sigmundsson, F. et al. (2024). Fracturing and tectonic stress drive ultrarapid magma flow into dikes. *Science*, 383, 1228–1235. <https://doi.org/10.1126/science.adn2838>

---

## 📝 Citation

If you use Dike InSAR Lab in teaching, outreach or research, please cite it. GitHub's **"Cite this repository"** button (right-hand sidebar) gives APA and BibTeX from [`CITATION.cff`](CITATION.cff), or use:

```bibtex
@software{mohammadnia_dike_insar_lab_2026,
  author  = {Mohammadnia, Mohammadhossein},
  title   = {Dike InSAR Lab: an interactive forward model of dike-induced surface deformation and synthetic interferograms},
  year    = {2026},
  version = {1.1.0},
  url     = {https://github.com/mohammadnia11/dike-insar-lab},
  license = {MIT}
}
```

---

## 🙏 Acknowledgements and licence

- 3D rendering by [three.js](https://threejs.org) (MIT licence), bundled in `vendor/`.
- Colour maps from [Matplotlib](https://matplotlib.org) (classic rainbow, *twilight*, *RdBu*, *viridis*) and [cmocean](https://matplotlib.org/cmocean/) (*phase*, *balance*; MIT licence, Thyng et al., 2016). Full notices in [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md).
- The surface-deformation solution follows Okada (1985).

Dike InSAR Lab is released under the [MIT licence](LICENSE).

**Author:** Mohammadhossein Mohammadnia · [ORCID 0009-0000-2193-2980](https://orcid.org/0009-0000-2193-2980) · [GitHub](https://github.com/mohammadnia11)
