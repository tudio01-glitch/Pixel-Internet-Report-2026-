/**
 * The beat table — source B's choreography, and nothing else of source B.
 *
 * B parked content on a "rail of stations" and moved a 3D world past a fixed
 * camera. The world is gone; what survives is the part that was worth keeping —
 * the MOVE VOCABULARY and the RHYTHM that sequences it, so the direction of
 * travel changes from beat to beat and the eye never settles into one repeated
 * gesture (merge plan §3.2).
 *
 * z is no longer a camera axis, so each move's depth component becomes a dolly
 * scalar, exactly as B's own overlays already treated it (`scale: 1/(1-oz)`).
 */

import { clamp01, easeInOutQuad } from './easing.js';

/** Phase lengths in viewport heights. */
const SPAN = {
  hold: { load: 0.9, dissolve: 1.5, point: 0.6 },
  /* ← source B TRAVEL was 0.62. Nearly doubled: the transition is where the
     material comes apart, and at 0.62vh the fully-mosaic stretch went past in
     about a tenth of a viewport — too fast to read as anything but a flicker.
     This is the beat the page is named for, so it gets the scroll distance. */
  travel: 1.05,
};

/** One stride, in viewport widths. ← source B STRIDE_VW */
export const STRIDE_VW = 1.05;

/**
 * The move vocabulary. Offsets from one beat to the next, in viewport units:
 * x = viewport widths, y = viewport heights, dolly = depth screens.
 * ← source B MOVES, with z renamed and `depth` retuned (merge plan §3.2): −2.1
 * screens was calibrated against a perspective camera that no longer exists.
 */
const MOVES = {
  slide: { x: STRIDE_VW, y: 0, dolly: 0 },     // the carousel — content passes sideways
  rise: { x: 0, y: 0.88, dolly: 0 },           // content descends through frame: the climb
  swoop: { x: 0.62, y: 0.86, dolly: -0.22 },   // diagonal, with a dip into depth
  depth: { x: 0.5, y: -0.12, dolly: -0.62 },   // the next beat surfaces out of the dark
  lift: { x: 0, y: -0.85, dolly: 0 },          // the next beat rises in from the bottom
};

/**
 * Which move carries each transition. Slide is the spine; the others punctuate
 * it so no gesture repeats back to back. ← source B RHYTHM, verbatim.
 */
const RHYTHM = [
  'slide', 'slide', 'rise', 'slide', 'depth', 'slide',
  'rise', 'slide', 'swoop', 'depth', 'rise', 'lift',
];

/**
 * Composition variants — where the icons sit and where the type answers them.
 * ← source B LAYOUTS, converted from world units to viewport fractions relative
 * to the beat's centre. The text always holds the upper band (brief §3), so what
 * varies between points is the structure around it.
 */
export const COMPOSITIONS = [
  { key: 'wide', icons: [0, 0.16], iconScale: 1.0, spread: 0.19, textPar: 0.07 },
  { key: 'side', icons: [-0.24, 0.10], iconScale: 0.86, spread: 0.15, textPar: 0.11 },
  { key: 'near', icons: [0.23, -0.06], iconScale: 0.72, spread: 0.13, textPar: 0.05 },
  { key: 'low', icons: [0.18, 0.20], iconScale: 0.92, spread: 0.17, textPar: 0.13 },
];

export const compositionFor = (i) => COMPOSITIONS[i % COMPOSITIONS.length];

/** The move carrying the transition INTO beat i. */
export function moveInto(i) {
  if (i <= 0) return MOVES.slide;
  return MOVES[RHYTHM[(i - 1) % RHYTHM.length]] || MOVES.slide;
}

/** The move carrying the transition OUT of beat i. */
export const moveOutOf = (i) => moveInto(i + 1);

export const moveNameInto = (i) => (i <= 0 ? 'slide' : RHYTHM[(i - 1) % RHYTHM.length]);

/* ————— the plan ————— */

/**
 * Lay out the beats. Beat 0 is the crisp load, beat 1 the dissolve, beats 2..N
 * the content points. Every span is in viewport heights and resolved to pixels
 * only when read, so a resize needs no rebuild.
 *
 * @param {number} pointCount how many content points follow the dissolve
 */
export function buildPlan(pointCount) {
  const kinds = ['load', 'dissolve', ...Array(pointCount).fill('point')];
  const beats = [];
  let cursor = 0;
  let pointIndex = 0;

  kinds.forEach((kind, index) => {
    if (index > 0) cursor += SPAN.travel;
    const hold = SPAN.hold[kind];
    beats.push({
      index,
      kind,
      pointIndex: kind === 'point' ? pointIndex++ : -1,
      travelStart: index > 0 ? cursor - SPAN.travel : 0,
      holdStart: cursor,
      holdEnd: cursor + hold,
    });
    cursor += hold;
  });

  // one extra viewport of tail, so the last beat finishes before the page ends
  return { beats, totalVh: cursor, runwayVh: cursor + 1 };
}

/**
 * Resolve the beat state at a normalised page progress.
 *
 * Returns the beat index, the local progress inside it, the travel direction
 * carrying it and its dolly. Pure: the same `progress` always gives the same
 * answer, which is what makes reverse scroll identical to forward scroll.
 *
 * @param {number} progress 0..1 across the runway
 * @param {{beats:Array, totalVh:number}} plan
 * @param {boolean} snap reduced motion — land on beats instead of easing between
 */
export function beatAt(progress, plan, snap = false) {
  const { beats, totalVh } = plan;
  const u = clamp01(progress) * totalVh;

  for (let k = 0; k < beats.length; k++) {
    const b = beats[k];
    if (u > b.holdEnd) continue;

    if (u >= b.holdStart) {
      const span = b.holdEnd - b.holdStart || 1e-6;
      return state(b, k, (u - b.holdStart) / span, 'hold', 0, k);
    }

    // travelling into this beat, out of the previous one
    const prev = beats[k - 1];
    if (!prev) return state(b, k, 0, 'hold', 0, k);

    const t = clamp01((u - prev.holdEnd) / SPAN.travel);
    if (snap) {
      const near = t < 0.5 ? k - 1 : k;
      return state(beats[near], near, t < 0.5 ? 1 : 0, 'travel', t, near);
    }
    /* beatPosition runs CONTINUOUSLY across the transition — (k−1) → k on the
       travel curve — because every content point reads its own distance from it.
       `index` is the beat that owns the moment for anything that needs a single
       answer (the nav, the swoosh choice); it flips at the halfway point. */
    const position = (k - 1) + easeInOutQuad(t);
    const owner = t < 0.5 ? k - 1 : k;
    return state(beats[owner], position, t < 0.5 ? 1 : 0, 'travel', t, owner);
  }

  const last = beats[beats.length - 1];
  return state(last, beats.length - 1, 1, 'hold', 0, beats.length - 1);
}

function state(beat, beatPosition, local, phase, travelT, index) {
  const into = moveInto(index);
  const out = moveOutOf(index);
  return {
    beat,
    index,
    /** Continuous beat coordinate: exactly `index` while a beat is locked. */
    beatPosition,
    kind: beat.kind,
    pointIndex: beat.pointIndex,
    /** 0..1 through the hold. Not meaningful mid-travel — use travelT there. */
    local,
    phase,
    travelT,
    travelDirection: { x: into.x, y: into.y },
    travelDolly: into.dolly,
    exitDirection: { x: out.x, y: out.y },
    exitDolly: out.dolly,
  };
}
