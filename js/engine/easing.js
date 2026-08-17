/**
 * THE easing table (merge plan §2.2).
 *
 * The merge deleted four of these: source B kept one copy in scroll.js, another
 * in overlays.js and a third in swoosh/scroll.js, plus GSAP's own string eases;
 * source A kept its curves in CSS. This file is the only one left, and it
 * mirrors css/motion.css 1:1 — if a curve changes there it changes here.
 */

export const clamp01 = (n) => (n < 0 ? 0 : n > 1 ? 1 : n);
export const lerp = (a, b, t) => a + (b - a) * t;

/** Map x from [a,b] to [0,1], clamped. The workhorse of every beat window. */
export const range = (x, a, b) => clamp01((x - a) / (b - a || 1e-6));

/* — curves. Names match the --ease-* tokens in css/motion.css. — */

/** --ease-in-out-cubic · the wavefront ramp the brief names (§3). */
export const easeInOutCubic = (t) => (t < 0.5
  ? 4 * t * t * t
  : 1 - ((-2 * t + 2) ** 3) / 2);

/** --ease-in-out-quad · source B's power2.inOut, the travel curve. */
export const easeInOutQuad = (t) => (t < 0.5
  ? 2 * t * t
  : 1 - ((-2 * t + 2) ** 2) / 2);

/** --ease-out · the design system's arrival curve. */
export const easeOut = (t) => 1 - (1 - t) ** 3;

/** --ease-in · source A's dissolve curve. */
export const easeIn = (t) => t * t * t;

/** Hermite smoothstep — used where a curve has to be flat at both ends. */
export const smoothstep = (t) => t * t * (3 - 2 * t);

/**
 * The settle: a decaying wobble that stands in for source A's spring/friction
 * pair without integrating it. A returns to rest at t=1 for every input, which
 * is what lets the whole field be evaluated at an arbitrary progress instead of
 * accumulated frame by frame (merge plan §5.1).
 *
 * `spring` and `friction` keep the study's meaning: spring sets the frequency,
 * friction how long it rings.
 */
export function settle(t, spring = 0.055, friction = 0.86) {
  if (t <= 0) return 0;
  if (t >= 1) return 1;
  const freq = Math.PI * 2 * (1 + spring * 40);
  const decay = Math.exp(-t * (14 - friction * 10));
  return 1 - Math.cos(t * freq) * decay * (1 - t);
}
