/**
 * The wavefront — source A's conversion front, re-timed and re-scoped.
 *
 * Source A normalised the diagonal against the ARTWORK's own box, which is right
 * for one lone glyph and wrong here: the brief wants the swoosh, the type and
 * the icons taken apart by one continuous field rather than three separate
 * effects. So the coordinate is measured on the STAGE, in true screen
 * proportions, and every layer reads the same front (merge plan §2.1).
 *
 * The origin is the top-right corner and the axis runs to the bottom-left. That
 * is corner-anchored rather than a rotated band, which is why the direction
 * survives every breakpoint with no per-breakpoint code — the brief's §5
 * requirement that the diagonal must not become vertical on mobile.
 *
 * There is exactly one definition of the ramp curve. The GLSL below is compiled
 * into the shader and `cellRamp` is its JS twin for the ladder path; if one
 * changes the other has to.
 */

import { clamp01, easeInOutCubic } from '../engine/easing.js';

/**
 * Normalised position along the front's axis, 0 at the top-right corner and 1
 * at the far bottom-left, in screen proportions.
 *
 * @param {number} x 0..1 across the stage, 0 = inline-start edge (left)
 * @param {number} y 0..1 down the stage, 0 = top
 * @param {number} aspect stage width / height
 */
export function diagonalAt(x, y, aspect) {
  const dx = (1 - x) * aspect;
  const dy = y;
  return clamp01(Math.hypot(dx, dy) / Math.hypot(aspect, 1));
}

/**
 * How far a cell has been taken apart: 0 crisp, 1 fully pixelated.
 * Cells ahead of the front are untouched, cells behind it are at full pixel
 * size, and the band between them is the ramp.
 */
export function cellRamp(diag, front, band) {
  return easeInOutCubic(clamp01((front - diag) / band));
}

/**
 * The shared GLSL. Compiled into renderer-gl.js so the shader and the JS above
 * cannot drift apart.
 */
export const WAVEFRONT_GLSL = /* glsl */`
// 0 at the top-right corner, 1 at the far bottom-left — in screen proportions,
// so the front stays diagonal at every aspect ratio.
float diagonalAt(vec2 uv, float aspect) {
  vec2 d = vec2((1.0 - uv.x) * aspect, uv.y);
  return clamp(length(d) / length(vec2(aspect, 1.0)), 0.0, 1.0);
}

// --ease-in-out-cubic, the ramp curve the brief names.
float easeInOutCubic(float t) {
  return t < 0.5 ? 4.0 * t * t * t : 1.0 - pow(-2.0 * t + 2.0, 3.0) * 0.5;
}

float cellRamp(float diag, float front, float band) {
  return easeInOutCubic(clamp((front - diag) / band, 0.0, 1.0));
}
`;

/**
 * The displacement — source A's collapse, in closed form.
 *
 * A integrated velocity per frame and rolled cells into a shared heap, so the
 * same scroll position rendered differently on the way back. Every term here is
 * evaluated from the ramp instead: the per-cell randomness comes from a stable
 * hash of the cell's own coordinates, the fall is the analytic parabola rather
 * than an accumulated one, and the settle is a decaying wobble that is exactly
 * zero at both ends. Same stagger, same scatter, same gravity, same ring — and
 * reversible at any stopping point (merge plan §5.1).
 */
export const DISPLACE_GLSL = /* glsl */`
// stable per-cell pseudo-random — source A′'s sampler hash, so a cell's jitter
// is a fixed property of the mosaic and never reshuffles
float hash11(vec2 p) {
  return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453);
}

vec2 displaceCell(vec2 cell, float ramp, vec2 travel, float scatter,
                  float gravity, float stagger, float spring, float friction) {
  float h1 = hash11(cell);
  float h2 = hash11(cell + 17.31);

  // cells break loose on a staggered delay, so the field crumbles rather than
  // switching state all at once
  float delay = h1 * stagger;
  float t = clamp((ramp - delay) / max(1e-3, 1.0 - delay), 0.0, 1.0);
  if (t <= 0.0) return vec2(0.0);

  vec2 d = vec2(0.0);
  d.x += (h2 - 0.5) * 2.0 * scatter * t;          // sideways spread
  d.y += gravity * t * t * 40.0;                  // the fall, evaluated not integrated
  d += travel * t * 18.0;                         // carried by the beat's direction

  // the settle: rings and dies, zero at t=0 and t=1
  float ring = 1.0 + 0.16 * exp(-t * (14.0 - friction * 10.0))
                    * sin(t * 6.2831853 * (1.0 + spring * 40.0)) * (1.0 - t);
  return d * ring;
}

/**
 * The cursor's field — source A′'s repel, scaled by how far the cell has come
 * apart. A crisp cell is still part of a picture and does not move; a cell the
 * front has already reached is a loose object and gets pushed. That is the
 * whole rule, and it is what makes the effect read as the mosaic being touched
 * rather than as a lens over the artwork.
 *
 * pointer and centre are in stage uv; aspect corrects the falloff so the radius
 * of influence is a circle on screen rather than an ellipse.
 */
vec2 repelFromPointer(vec2 centre, vec2 pointer, float reach, float force,
                      float aspect, float ramp) {
  if (reach <= 0.0 || ramp <= 0.0) return vec2(0.0);
  vec2 away = (centre - pointer) * vec2(aspect, 1.0);
  float dist = length(away);
  if (dist >= reach || dist < 1e-5) return vec2(0.0);
  // squared falloff — a firm push at the centre that runs out well before the
  // edge, so there is no visible rim where the influence stops
  float k = 1.0 - dist / reach;
  return (away / dist) * (k * k) * force * ramp;
}
`;
