/**
 * The pixel field's authoring surface — source A′'s language, kept whole.
 *
 * INVARIANTS are what makes this the same component across both sources; the
 * schema is everything that is safe to move. Two entries changed in the merge
 * and both are recorded in the merge plan §3.1: `field` is gone, because the
 * force is the scroll wavefront rather than the pointer, and `maxPixelSize` is
 * new, because the brief ramps pixel size up where source A ramped tile size in.
 */

export const INVARIANTS = Object.freeze({
  lattice: Object.freeze({
    /* One sample per cell, taken at the cell's CENTRE. Sampling a corner frays
       the silhouette by half a cell on every curve. */
    sampleAt: 'cell-centre',
    /* The tile is always SMALLER than the cell. The gutter is the signature:
       without it the field reads as a blurry bitmap, with it as a mosaic of
       discrete objects. */
    tileSmallerThanCell: true,
    grid: 'square-axis-aligned',
  }),
  colour: Object.freeze({
    /* Colour comes from the source art, per cell, and is never invented. The
       supplied swoosh library ramps between --bp-blue and --bp-sky, so sampling
       is also what keeps the page inside the design system's palette. */
    source: 'sampled-only',
    tintIsShadeOfSource: true,
  }),
  home: Object.freeze({
    /* Every cell returns home. There is no progress at which the picture is
       unrecoverable — which is the same statement as full reversibility. */
    alwaysReturns: true,
    restStateIsTheArtwork: true,
  }),
  loop: Object.freeze({
    sleepsWhenSettled: true,
    pausesOffScreen: true,
    stillUnderReducedMotion: true,
  }),
  progress: Object.freeze({
    /* Added by the merge. Every visual is evaluated from progress, never
       accumulated across frames (brief §2). */
    pureFunctionOfProgress: true,
    noOneShotTriggers: true,
  }),
});

export const VARIANT_SCHEMA = Object.freeze({
  /* — the lattice — */
  cell: { min: 3, max: 40, base: 8, unit: 'px', note: 'grid pitch — the mosaic\'s coarseness' },
  gutter: { min: 0.5, max: 6, base: 1, unit: 'px', note: 'cell − tile; the gap that makes tiles read as objects' },
  alphaMin: { min: 1, max: 200, base: 26, note: 'source alpha below this leaves no cell — the silhouette threshold' },
  opacity: { min: 0.1, max: 1, base: 0.85, note: 'the field against its ground' },
  maxPixelSize: { min: 2, max: 64, base: 8, unit: 'px', note: 'pixel size at full dissolve — mix(1, this, ease(front))' },

  /* — the cursor's field —
     Source A′'s `reach` and `force`, restored. The wavefront decides WHICH
     cells have come apart; the cursor pushes the ones that already have. The
     unit of `force` changed with the merge: A integrated it as an acceleration
     per frame, and the field is evaluated rather than accumulated now, so it is
     a direct displacement in pixels at the cursor's centre. */
  reach: { min: 20, max: 400, base: 150, unit: 'px', note: 'the cursor\'s radius of influence' },
  force: { min: 0, max: 120, base: 26, unit: 'px', note: 'push at the cursor\'s centre' },

  /* — the wavefront — */
  waveBandWidth: { min: 0.05, max: 0.6, base: 0.18, note: 'ramp band, as a share of the diagonal' },
  displacementStrength: { min: 0, max: 4, base: 1, note: 'overall scale on the per-cell displacement' },
  scatter: { min: 0, max: 6, base: 2.1, note: 'sideways spread as cells break loose' },
  gravity: { min: 0, max: 2, base: 0.3, note: 'downward bias through the dissolve' },
  stagger: { min: 0, max: 0.9, base: 0.42, note: 'share of the ramp over which cells break loose' },

  /* — the return — */
  spring: { min: 0.005, max: 0.3, base: 0.055, note: 'settle frequency — the swoosh-stream study\'s pair' },
  friction: { min: 0.5, max: 0.98, base: 0.86, note: 'how long the settle rings' },

  /* — expression — */
  swell: { min: 0, max: 1.5, base: 0, note: 'tile grows with displacement — disturbance reads as depth' },
  lift: { min: 0, max: 1, base: 0, note: 'displaced cells lighten toward their own highlight' },
});

export const BASE = Object.freeze(
  Object.fromEntries(Object.entries(VARIANT_SCHEMA).map(([k, s]) => [k, s.base])),
);

/** The canonical preset — the report page as it ships. */
export const CANONICAL = Object.freeze({ ...BASE });

const clampNum = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

/** Clamp a config into the schema. Unknown keys are dropped, not honoured. */
export function clampConfig(input = {}, { log = false } = {}) {
  const out = { ...BASE };
  for (const [key, spec] of Object.entries(VARIANT_SCHEMA)) {
    const v = input[key];
    if (v === undefined) continue;
    if (spec.options) {
      if (spec.options.includes(v)) out[key] = v;
      continue;
    }
    const n = Number(v);
    if (!Number.isFinite(n)) continue;
    const c = clampNum(n, spec.min, spec.max);
    if (log && c !== n) console.warn(`[pixel] ${key}=${n} clamped to ${c}`);
    out[key] = c;
  }
  return out;
}
