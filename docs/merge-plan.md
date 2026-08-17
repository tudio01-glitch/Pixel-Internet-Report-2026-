# דוח האינטרנט 2026 — merge plan

Required first output per the brief §0. **No production code is written until this is approved.**

---

## 0 · Sources — where they actually are

This repository was empty (no commits, no files, nothing on the remote). The two source
projects were located on the account and attached to the session:

| Brief | Repository | Clone | Status |
|---|---|---|---|
| **A** · pixel field artifact | `tudio01-glitch/from-swoosh-to-pixels` | `/workspace/from-swoosh-to-pixels` | read ✓ |
| **A′** · packaged form of the same engine | `tudio01-glitch/internet-report-2026` → `swoosh-pixel/` | `/workspace/internet-report-2026` | read ✓ |
| **B** · internet report vertical | `tudio01-glitch/internet-report-2026` | `/workspace/internet-report-2026` | read ✓ |
| **C** · swoosh asset | *not supplied* | — | **blocked — see §5.3** |

A fourth repo, `tudio01-glitch/-Internet-Report-2026-2-`, exists but is **empty** — no commits. Ignored.

**Source A exists in two forms and the merge needs both.** `swoosh-pixels.html` is the
scroll-driven study: it already has the diagonal top-right → bottom-left conversion front,
the ramp band, gravity, stagger and settle. `swoosh-pixel/` is the same lineage packaged as
a three-part component (sampler · field · renderer) with a clamped parameter schema, and its
`SPEC.md` states outright that it "shares the sampler" with the hero's crumble. We take the
**wavefront maths and physics from the study** and the **module split, schema and clamping
from the package**.

---

## 1 · File-level inventory

### 1.1 Source A — `from-swoosh-to-pixels`

| File | What it does | Survives? |
|---|---|---|
| `swoosh-pixels.html` | **The engine.** 1067 lines. Scroll-driven digitize → collapse → socket. Diagonal front normalised `0` at top-right tip → `1` at bottom-left tail; ramp band; per-cell gravity/scatter/stagger/bounce; heap stacking; spring+friction cursor repulsion; rAF ticker gated by IntersectionObserver; every number read from CSS custom properties via `getComputedStyle` | **Extracted** — sampler, wavefront, ramp, displacement feel. Layout/socket/heap discarded |
| `swoosh.svg` | 558×497, 303 **filled** paths, `#000639`. The Bezeq swoosh glyph | **Candidate for C** (§5.3) |
| `swoosh-rotated.svg` | Same glyph, rotated | No |
| `swoosh-dissolve.html` | Sibling study — SMIL dissolve to smoke. Contributes two easing tokens only | Easings only |
| `swoosh-stream.html` | Sibling study — infinite pixel stream. Origin of the `spring`/`friction` pair (0.055 / 0.86) documented in `swoosh-pixel/SPEC.md` | Values only, via A′ |
| `flip-card*.html`, `stack-cards*.html`, `*.tsx` | Unrelated card prototypes; the `.tsx` files import `@/lib/utils` + `motion/react`, which do not exist in either repo | No |
| `tools/build-standalone.mjs` | Font-inlining build | No |
| `PROTOTYPES.md`, `.claude/` | Index + session hooks | No |

### 1.2 Source A′ — `internet-report-2026/swoosh-pixel/`

| File | What it does | Survives? |
|---|---|---|
| `language.js` | `INVARIANTS` + `VARIANT_SCHEMA` + `BASE` + `CANONICAL` + `clampConfig()`. 14 named parameters with min/max/base | **Yes** — becomes the unified parameter schema and the §6 tunable-props contract |
| `pixel-field.js` | `sample()` (centre-sampled lattice, stable per-cell hash, alpha threshold) · `FIELDS` (repel/attract/swirl/wave/none) · `makeTilePainter()` · `mount()` | **Sampler yes.** `FIELDS` are pointer-driven → replaced by the wavefront. `mount()`'s own rAF + listeners → deleted (§2.2) |
| `SPEC.md` | The language doc | Rewritten for the merged engine |
| `lab.html` | 100K standalone parameter lab | No (its parameter surface moves to §6 props) |

### 1.3 Source B — `internet-report-2026`

| File | What it does | Survives? |
|---|---|---|
| `js/scroll.js` | **The choreography.** `MOVES` (slide/rise/swoop/depth/lift) · `RHYTHM` (per-beat sequence) · `LAYOUTS` (wide/side/near/low) · `buildPlan()` travel/hold phases · `railAt()` · `stationOffset()`/`transportAt()` · **plus** `ScrollSmoother.create()`, anchor binding, resize | **Split.** `MOVES`/`RHYTHM`/`LAYOUTS`/plan/`railAt` → `ScrollDirector`. `ScrollSmoother` and the rest → deleted |
| `js/overlays.js` | `sync(y)` resolves every overlay purely from scroll — the icon/card **entrance & exit motion** (`ARRIVE_AT`, `OUT_START`, `ENTER`/`LEAVE`, `ENTER_Z`/`LEAVE_Z`, `EMERGE_PX`/`DEPART_PX`, borrowed in/out move). Also `buildRailNav()` keyboard nav. Also 3 `ScrollTrigger.create`, GSAP tweens, glows, magnetic pills, hover previews, summary reveals | **Entrance/exit maths + `buildRailNav` yes.** Everything else deleted |
| `assets/icons/*.webp` | **The icon set** — 10 icons: ai, calendar, chat, folder, hearts, home, search, settings, shield, wifi | **Yes** (see §5.2) |
| `js/scene.js` | three.js scene, static camera, world travels on X, GLB platforms, troika 3D words, bobber idle + pointer parallax, lazy GLB loading | **No** — this is B's background and section chrome. *Idle-bob and parallax constants noted for reference only* |
| `js/gradient-wave.js` | 28K animated mesh-gradient background | **No** — explicitly excluded by the brief |
| `swoosh/` (12 modules + `sdf.frag` + 2 test files) | B's leading swoosh **tube** — raymarched SDF, spine, chain welding, camera rider, its own station table and its own scroll binder | **No** — explicitly excluded by the brief |
| `js/main.js` | Capability detection (`pickMode`: mobile / saveData / WebGL / software-renderer sniff), boot orchestration, teardown ledger | **Detection logic + teardown ledger pattern yes**, rewritten around the new systems |
| `js/mobile.js` | Flat DOM fallback. Directional card reveals via IntersectionObserver | **No** — `io.unobserve()` after reveal is a one-shot; violates §2's reversibility rule |
| `js/preloader.js` | Progress plate gating on fonts + platform GLB + first 3 findings | **No** — the assets it gates are gone |
| `css/tokens.css` | Bezeq Private tokens: navy/blue/sky/pink, `--stroke*`, radius, type scale, `--ease-out`, `--dur-fast`, `--dur-med`, SimplerPro `@font-face` block (commented, awaiting the woff2 files) | **Yes** — the token base. Extended, not replaced |
| `css/base.css` | RTL shell, header, layer stack, focus rings, reduced-motion block | **Partially** — shell/a11y kept, scene chrome stripped |
| `css/intro.css`, `css/scene-overlays.css`, `css/mobile.css` | Preloader / 3D overlay chrome / flat-mode cards | **No** |
| `data/findings.js` | 10 findings + `BIG_NUMBERS` + `COPY` (hero word, tagline) | **Yes** — the content spine |
| `index.html` | RTL shell, import map, SEO copy, fixed layer stack | Rebuilt; SEO copy + landmarks carried over |
| `js/vendor/*` | three.js (740K), GLTFLoader (116K), troika (124K), DRACO, GSAP + ScrollTrigger + ScrollSmoother (132K) | **No — all of it** |
| `assets/models/*.glb` (17), `assets/draco/`, `assets/video/`, `assets/fallback/*.webp` (10) | 3D + video + pre-rendered scene frames | **No** |
| `assets/fonts/heebo-var-*.woff2` | Heebo variable, hebrew + latin subsets, standing in for SimplerPro | **Yes** (the `.ttf` pair was troika-only → deleted) |
| `assets/swoosh.svg` | 1416×620, 564 **stroked** paths — "canonical instance of the swoosh **tube** language" | **No** — belongs to the excluded tube (§5.3) |
| `scripts/*` | Model/fallback/lab generators, Playwright QA shots | Only `qa-shots.mjs` survives, retargeted at the new beats |

---

## 2 · Merge plan

### 2.1 Unified architecture

One listener → one damped progress → one director → pure-function systems, all driven by one loop.

```
                 ┌─────────────────────────────────────────────┐
  scroll (×1) ──►│ ScrollDirector                              │
                 │   raw → damped (lerp, scrollDamping)        │
                 │   progress 0..1                             │
                 │   ├── beatIndex + localProgress             │
                 │   ├── travelDirection (vec2) + travelDolly  │
                 │   └── waveFront                             │
                 └───────────────────┬─────────────────────────┘
                                     │ read-only snapshot
   rAF (×1) ─────────────────────────┼───────────────────────────
   frame-loop.js                     │
     ├── pixel-field   pixelAmount(el) = f(waveFront, el.anchor)
     ├── icon-system   iconState(icon) = f(beatIndex, localProgress)
     ├── camera-pan    cameraPan()     = f(travelDirection, localProgress)
     └── hero-idle     f(progress) only — no wall clock
```

```
index.html                  RTL shell · real reading order · no canvas content
css/
  tokens.css                B's tokens — the base, unchanged values
  motion.css                THE motion token file (§2.3)
  base.css                  shell · header · focus · reduced-motion
  hero.css · beats.css
js/
  engine/
    frame-loop.js           THE rAF loop. subscribe(fn) → unsubscribe. One cleanup owner
    scroll-director.js      THE scroll listener + damping + beat resolution
    beats.js                beat table — direction + spans (from B's MOVES/RHYTHM)
    easing.js               THE easing table (mirrors motion.css 1:1)
  pixel/
    schema.js               from A′ language.js — VARIANT_SCHEMA + clampConfig
    sampler.js              from A′ pixel-field.js sample() — centre-sampled lattice
    wavefront.js            from A — diagonal normalisation + ramp
    displace.js             from A — closed-form, deterministic (§5.1)
    renderer-gl.js          WebGL single pass — the preferred path
    renderer-ladder.js      6–8 raster steps, cross-faded — no-WebGL / saveData
  systems/
    hero.js · icons.js · camera-pan.js
  a11y/
    beat-nav.js             from B's buildRailNav — real <button>s, aria-current
  boot.js                   capability detection (from B's pickMode) + teardown ledger
assets/
  swoosh.svg                source C — pending (§5.3)
  icons/*.webp              from B
  fonts/heebo-var-*.woff2   until SimplerPro woff2 lands
data/findings.js            from B
```

**The wavefront replaces two mechanisms at once.** In source A the vector was hidden by a CSS
radial mask while the canvas cells grew in on the same front — two systems that had to be kept
from drifting. In the shader both are one term, so the mask, the `lastFront` cache and the
vector/canvas handoff all disappear.

**Direction survives every breakpoint for free.** A's front is *radial from the top-right corner*
(`s = √(dxr² + dyr²) / √2`, `dxr` measured from the right edge, `dyr` from the top) — not a linear
diagonal band. Because it is corner-anchored it stays top-right → bottom-left at any aspect ratio,
which is exactly what §5 demands ("do not rotate it to vertical"). Keeping A's formulation
satisfies that gate with no breakpoint-specific code.

### 2.2 Delete list

**Scroll listeners — 4 removed, 1 remains**

| # | Location | Why it goes |
|---|---|---|
| 1 | `js/gradient-wave.js:727` `addEventListener('scroll')` | background excluded |
| 2 | `js/main.js:213` `initFlatHero` `addEventListener('scroll')` | flat hero replaced |
| 3 | `swoosh/scroll.js:152` `bindPageProgress` `addEventListener('scroll')` | tube excluded |
| 4 | `swoosh/fallback.js:144` `addEventListener('scroll')` | tube fallback excluded |
| — | `js/scroll.js:283` **`ScrollSmoother.create()`** | **B's scroll engine — removed, not wrapped** (§1 of the brief). Its `smooth: 1.5` becomes `scrollDamping` |
| — | `swoosh-pixels.html:809` `progress()` reading `getBoundingClientRect()` per frame | replaced by `ScrollDirector` |
| ✔ | **`engine/scroll-director.js` — one passive listener** | the survivor |

**ScrollTrigger instances — 6+ removed, 0 remain** (GSAP leaves the build entirely):
`js/overlays.js:243` (rail drive) · `:260` (scroll hint) · `:274` (header hide/show) ·
`js/scene.js:316` (scene drive) · `:326` (canvas fade-out) · one per `.summary-row` in
`summaryReveals()` · one per `.anim-line > span`.

**rAF loops — 7 removed, 1 remains**

| # | Location | Why it goes |
|---|---|---|
| 1 | `js/gradient-wave.js:612,618` | background excluded |
| 2 | `swoosh/index.js:169,189,238` | tube excluded |
| 3 | `swoosh/fallback.js:134` | tube fallback excluded |
| 4 | `swoosh/scroll.js:148` | tube scroll excluded |
| 5 | `swoosh-pixel/pixel-field.js:241,248` | field re-driven by the shared loop |
| 6 | `swoosh-pixels.html:915` `frame()` | engine re-driven by the shared loop |
| 7 | `js/scene.js:379` `gsap.ticker.add(tick)` | a 7th driver in all but name |
| ✔ | **`engine/frame-loop.js` — one rAF** | every system subscribes |

**Easing tables — 5 removed, 1 remains**

| # | Location | Contents |
|---|---|---|
| 1 | `js/scroll.js:156` | `easeInOut` (power2.inOut, hand-copied) |
| 2 | `js/overlays.js:29` | `easeOut` (cubic) |
| 3 | `swoosh/scroll.js:36-39` | `clamp01`/`lerp`/`smooth`/`easeInOut` — a fourth copy |
| 4 | `js/overlays.js` GSAP strings | `power2.out`, `power3.out`, `power2.in`, `elastic.out(1, 0.4)` |
| 5 | A's CSS | `--swoosh-pixels-socket-ease`, `--swoosh-dissolve-ease-in/out` |
| ✔ | **`engine/easing.js` + `css/motion.css`** | one table, JS mirrors CSS 1:1 |

**State stores — 6 removed, 1 remains**

| # | Location | Contents |
|---|---|---|
| 1 | `js/scroll.js` | module-level `plan`, `planTotal`, `smoother`, `resizeRaf`, `anchorHandler` |
| 2 | `js/overlays.js` | `triggers[]`, `listeners[]`, `hoverFig`, per-item `dataset.on` |
| 3 | `js/scene.js` | `lastUnit`, `bobbers[]`, `parallaxGroups[]`, `needsRender`, `words[]` |
| 4 | `swoosh-pixels.html` | `falling`, `returning`, `fallT0`, `settledCount`, `arrived`, `stacks`, `floorCol`, `lastFront`, `lastMoving` — **the `hasPlayed` family the brief forbids** |
| 5 | `js/mobile.js` | `observers[]` + `is-in` class + `io.unobserve()` — one-shot reveal |
| 6 | `swoosh-pixel/pixel-field.js` | `running`, `visible`, `pointer` |
| ✔ | **`ScrollDirector` snapshot** — `{ raw, damped, progress, beatIndex, localProgress, travelDirection, travelDolly, waveFront }`, recomputed every frame from `progress` alone | the survivor |

**Whole files/directories deleted:** `js/vendor/*` (all 9 — ~1.1 MB) · `js/scene.js` ·
`js/gradient-wave.js` · `js/mobile.js` · `js/preloader.js` · `swoosh/` (all 12 modules +
`sdf.frag` + `tests/`) · `swoosh-pixel/lab.html` · `css/intro.css` · `css/scene-overlays.css` ·
`css/mobile.css` · `assets/models/` (17 GLB) · `assets/draco/` · `assets/video/` ·
`assets/fallback/` · `assets/fonts/heebo-{bold,black}.ttf` · `assets/swoosh.svg` (tube glyph) ·
`scripts/{generate-models,render-fallbacks,build-swoosh-art,build-pixel-lab}.mjs` ·
all `flip-card*`/`stack-card*` prototypes.

### 2.3 One motion token file

`css/motion.css` holds every duration and easing; `engine/easing.js` mirrors it exactly.
Existing tokens keep their values — `--ease-out: cubic-bezier(0.22, 1, 0.36, 1)`,
`--dur-fast: 0.25s`, `--dur-med: 0.6s`. Added: `--ease-in-out-cubic`
(`cubic-bezier(0.65, 0, 0.35, 1)`, the brief's named ramp curve), `--ease-in`
(from A's `--swoosh-dissolve-ease-in`), and `--dur-slow: 0.9s` (absorbs the four GSAP
durations 0.7/0.8/0.9 currently hardcoded in `overlays.js`).

### 2.4 Naming

`role-variant-state`, kebab-case, throughout. A's `.swoosh-pixels__stage` /
`--swoosh-pixels--fallen` already conforms; B's `.item__stat`, `.m-case`, `.rail-nav__dot`,
`.hero-bore` do not and are renamed (`pixel-hero-*`, `beat-point-*`, `beat-nav-*`).

---

## 3 · Parameter mapping

### 3.1 Source A → unified

| A (`swoosh-pixels.html` CSS token) | Value | A′ (`VARIANT_SCHEMA`) | Unified name | Notes |
|---|---|---|---|---|
| `--swoosh-pixels-cell` | 7 | `cell` 3–40, base **8** | `--pixel-cell-size` / shader `grid` | Unify on **8** (A′ canonical). Becomes `clamp()`-fluid per §5 |
| `--swoosh-pixels-gap` | 1 | `gutter` 0.5–6, base 1 | `--pixel-cell-gutter` | Agree already |
| `--swoosh-pixels-alpha-min` | 28 | `alphaMin` 1–200, base **26** | `--pixel-alpha-min` | Unify on **26** |
| `--swoosh-pixels-reveal-window` | 0.30 | — | **`waveBandWidth`** | **Retuned to 0.15–0.20** per brief §3 |
| `--swoosh-pixels-pixelate-end` | 0.5 | — | *(dropped)* | Beat-1 span now owned by the beat table |
| `--swoosh-pixels-track-height` | 320vh | — | *(dropped)* | Runway computed from the beat plan |
| — | — | — | **`maxPixelSize`** | **New.** A ramps tile size `0 → cell`; the brief ramps `1 → maxPixelSize`. Default = `cell` (8) so A's look is the default |
| `--swoosh-pixels-gravity` | 0.3 | — | `displacementStrength` (y bias) | Closed-form, not integrated (§5.1) |
| `--swoosh-pixels-scatter` | 2.1 | — | `displacementStrength` (x spread) | Same |
| `--swoosh-pixels-break-stagger` | 0.75 s | — | `--pixel-settle-stagger` | **Seconds → beat-local progress fraction** |
| `--swoosh-pixels-spring` | 0.055 | `spring` base 0.055 | `--pixel-settle-spring` | Identical in both sources ✓ |
| `--swoosh-pixels-friction` | 0.86 | `friction` base 0.86 | `--pixel-settle-friction` | Identical in both sources ✓ |
| `--swoosh-pixels-repel-radius` | 110 | `reach` base 110 | `--pixel-idle-reach` | Beat-0 idle life only |
| `--swoosh-pixels-repel-strength` | 3.2 | `force` base 3.2 | `--pixel-idle-force` | Beat-0 idle life only |
| `--swoosh-pixels-bounce` | 0.26 | — | **dropped** | Restitution needs frame integration — unreversible |
| `--swoosh-pixels-return-speed` | 0.19 | — | **dropped** | Reversal is now *evaluation*, not a recall animation |
| `--swoosh-pixels-roll-span` / `-floor-arc` / `-floor-inset` | 3 / 58 / 0 | — | **dropped** | Heap stacking is order-dependent accumulation |
| `--swoosh-pixels-socket-*` (4 values) | `#00042A` `#000009` `#2B4A9E` | — | **dropped** | Socket is not in the brief; removes 3 non-token hex values |
| `--swoosh-pixels-bg` | `#010636` | — | `--bp-navy` | **Exact match** to the existing token ✓ |
| — | — | `opacity` base 0.85 | `--pixel-field-opacity` | Kept |
| — | — | `tile`/`radius`/`jitter`/`swell`/`lift` | kept in schema | `swell`/`lift` read displacement — free in the shader |
| — | — | `field` (repel/attract/swirl/wave/none) | **dropped** | Pointer-driven; the wavefront replaces it |
| `--motion-scalar` | 1 | — | `--motion-scalar` | Kept — 0 under reduced motion |

### 3.2 Source B → unified

| B | Value | Unified name | Notes |
|---|---|---|---|
| `TRAVEL` (`js/scroll.js:24`) | 0.62 vh | `beat.travelSpan` | |
| `HOLD` | hero 2.2 / finding 0.55 vh | `beat.holdSpan` | hero hold shrinks — it carried the tube's act 0, which is gone |
| `STRIDE_VW` | 1.05 | `cameraPanStride` | |
| `MOVES.slide` | x 1.05 | `travelDirection` `(1.05, 0)` | |
| `MOVES.rise` | y 0.88 | `(0, 0.88)` | |
| `MOVES.swoop` | x 0.62 y 0.86 z −0.22 | `(0.62, 0.86)` + `travelDolly` −0.22 | z has no 3D camera to move → becomes scale, as `overlays.js:231` already does (`1/(1−oz)`) |
| `MOVES.depth` | x 0.5 y −0.12 z −2.1 | `(0.5, −0.12)` + `travelDolly` −2.1 | **Needs retuning** — −2.1 screens was calibrated against a perspective camera |
| `MOVES.lift` | y −0.85 | `(0, −0.85)` | |
| `RHYTHM` | 10 entries | `beats[].direction` | Verbatim |
| `LAYOUTS` (wide/side/near/low) | 4 variants | `beats[].composition` | `obj`/`objScale` → icon cluster anchor; `word`/`wordFit` → text anchor; `wordPar` → text lag |
| `ARRIVE_AT` | 0.45 | `iconEnterAt` | |
| `OUT_START` | 0.88 | `iconExitAt` | |
| `ENTER` / `LEAVE` | 0.10 / 0.08 | `iconEnterOffset` / `iconExitOffset` | |
| `ENTER_Z` / `LEAVE_Z` | 0.55 / 0.45 | `iconEnterDolly` / `iconExitDolly` | |
| `EMERGE_PX` / `DEPART_PX` | 44 / 34 | `--icon-emerge` / `--icon-depart` | Raw px → spacing tokens |
| `NEAR` | 1.2 | `beatCullRadius` | |
| `ScrollSmoother smooth` | 1.5 | **`scrollDamping`** | The engine goes; the number becomes our lerp coefficient |
| `easeInOut` (`scroll.js:156`) | power2.inOut | `easing.inOutQuad` | |
| bobber `period`/`phase`/`spin` (`scene.js:242`) | 5+(i%4) / i·1.3 / 0.13 | `--icon-idle-*` | **Wall-clock driven — must be re-expressed against `progress`** |
| pointer parallax (`scene.js:365`) | ±16px xy, −20 z | `--icon-parallax-*` | Pointer, not scroll — permitted as idle life |

### 3.3 §6 tunable props → source

| Prop | Default | Origin |
|---|---|---|
| `smoothScroll` | `true` | new — gates the damping stage |
| `scrollDamping` | 0.08 (≈ ScrollSmoother `smooth: 1.5`) | B |
| `maxPixelSize` | 8 px | A `cell` 7 / A′ `cell` 8 |
| `waveBandWidth` | 0.18 | A `reveal-window` 0.30, retuned |
| `displacementStrength` | 1.0 | A `gravity` 0.3 + `scatter` 2.1 |
| `beatCount` | 12 (beat 0 + beat 1 + 10 points) | B — 10 findings |
| `iconsPerPoint` | 3 desktop / 2 mobile | brief §3 / §5 — **B ships 1 (see §5.2)** |

Persistence is Keystone bake-in: every prop saves per breakpoint, as-is.

---

## 4 · Acceptance gates → where each is met

| Gate | Met by |
|---|---|
| Inventory + plan + delete list before code | this document |
| Exactly one scroll listener, one rAF loop | §2.2 — 4+1 listeners and 7 loops deleted |
| Reverse returns to fully crisp at any stopping point | §5.1 — closed-form displacement, no accumulators |
| Top-right → bottom-left at every breakpoint | §2.1 — A's corner-anchored radial front |
| B contributes choreography + icons only | §1.3 — `scene.js`, `gradient-wave.js`, `swoosh/` all deleted |
| Reduced-motion / saveData / no-WebGL paths | `boot.js` (from B's `pickMode`) + `renderer-ladder.js` |
| All values map to existing tokens | §3 — 3 socket hex values dropped; `--swoosh-pixels-bg` already `--bp-navy` |
| 60fps desktop / ≥45fps mobile; cleanup verified | one loop + one listener, each with a declared owner; `qa-shots.mjs` retargeted |

---

## 5 · Conflicts that need a decision before code

### 5.1 A's collapse physics is not a pure function of progress — and §2 forbids that

This is the one real architectural conflict, and it is worth being explicit about.
`swoosh-pixels.html` does three things the brief's hard rule rules out:

1. `beginFall()` (line 817) seeds `Math.random()` per cell for `delay`, `vx` and `vy` — a fresh
   roll on every crossing, so the same scroll position renders differently each time.
2. `frame()` (line 965) **integrates**: `q.vy += GRAV; q.y += q.vy`. State is the accumulation of
   every prior frame, not a value derived from `progress`.
3. `land()` (line 881) mutates a shared `stacks[]` accumulator — cell *n*'s resting height depends
   on which cells landed before it.

Its reversal (`beginReturn`, `RETURN = 0.19`) is an *animated recall* toward home, not the same
function evaluated lower. Scrolling back up therefore does **not** retrace the same states, and
`falling`/`returning` are exactly the `hasPlayed` flags the brief bans.

**Proposed resolution — keeps the feel, satisfies the rule.** Re-express displacement in closed
form as `displace(cell, waveFront) → (dx, dy)`:

- `Math.random()` → the stable per-cell hash **already shipping in A′'s sampler**
  (`sin(x·12.9898 + y·78.233) · 43758.5453`), which was written for precisely this reason:
  "so jitter is a fixed property of the mosaic rather than something that reshuffles".
- Integrated gravity → the analytic ballistic `dy = ½·g·t²` with `t` = beat-local progress past
  the cell's own stagger. Same parabola, evaluated rather than accumulated.
- Bounce and heap stacking → **dropped.** Restitution and order-dependent stacking cannot be
  evaluated at an arbitrary progress. Gravity survives as a directional bias on the settle, which
  is what reads on screen during a dissolve; the floor pile only ever mattered for the socket
  ending, which this brief does not have.

Net: the stagger, the scatter, the gravity arc and the spring/friction settle all survive.
The heap, the bounce, the socket and the recall animation do not.

**Confirm:** dropping the bounce + heap + socket is acceptable.

### 5.2 Icons: the brief wants 2–3 per point; source B ships exactly 1

`data/findings.js:13` states it as a design requirement — *"One large icon per point (design
requirement: exactly one)"* — and `scene.js:227` implements it. The set is **10 raster `.webp`
files** (~30 KB each), used as three.js textures. The brief asks for 2–3 per point across ~10
points, i.e. 20–30 slots.

Three ways forward:

- **(a) Reuse across points** — pair each finding's primary icon with 1–2 thematically adjacent
  ones from the same 10. No new assets, some repetition across the page. *Recommended.*
- **(b) Expand the set** to ~24 icons in the same style. Needs design.
- **(c) Keep one per point**, overriding the brief's §3.

Also: with three.js gone the icons become DOM `<img>` elements above the pixel canvas — which is
what §3 requires anyway ("icons render above the pixel field"). They stay raster; that is fine
above the canvas, but they cannot be fed into the pixel sampler (it needs vector alpha), so icons
are never pixelated. **Confirm that is intended** — the brief pixelates the swoosh and the text,
and lists icons only as "entering with the direction of travel".

### 5.3 Source C was not supplied

Two candidates exist and they are not interchangeable:

- `from-swoosh-to-pixels/swoosh.svg` — **558×497, 303 filled paths, `#000639`.**
- `internet-report-2026/assets/swoosh.svg` — 1416×620, 564 **stroked** paths, titled
  *"canonical instance of the swoosh tube language"* — i.e. it belongs to B's leading swoosh,
  which the brief explicitly excludes.

**Proposal: use A's filled `swoosh.svg` until C arrives.** Beyond the exclusion, it is the
technically correct one: the sampler thresholds on source alpha (`alphaMin`), and hairline strokes
sample as a sparse, broken lattice. Filled paths are what the engine was built against.

### 5.4 Smaller items

- **`depth` move retune.** `MOVES.depth.z = −2.1` (two full depth-screens) was calibrated against
  a perspective camera that no longer exists. As a 2D scale it would shrink a point to ~⅓ size.
  Will retune to read as the same gesture; flagging so it is not mistaken for a lost value.
- **Idle life must leave the wall clock.** B's bobbers (`scene.js:359`) and A's beat-0 breathing
  both run on `performance.now()`. The brief allows "barely-there breathing" as idle life, but
  §2 says every visual system is a function of `progress`. Proposal: pointer-driven parallax and
  breathing stay on the clock (they are not scroll-state and reverse trivially); **everything
  keyed to a beat is progress-driven.** Flagging the boundary rather than assuming it.
- **SimplerPro is not in either repo.** `tokens.css:62-77` has the `@font-face` block ready and
  commented out, awaiting `SimplerPro-{Regular,Bold,Black}.woff2`. Heebo variable stands in.
  Text pixelation quality depends on the real face — worth landing before final tuning.
- **`beatCount` = 12** by default (beat 0 + beat 1 + 10 content points), from B's 10 findings.

---

## 6 · On approval

Build order: `engine/` (loop, director, easing, beats) → `pixel/` (schema, sampler, wavefront,
displace) → `renderer-gl.js` → `renderer-ladder.js` → `systems/` → `a11y/` → responsive pass →
QA gates. Copy per `hebrew-positive-microcopy`; no emojis; RTL reading order independent of
travel direction throughout.
