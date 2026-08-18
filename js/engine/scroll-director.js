/**
 * THE scroll engine (merge plan §2.1, §2.2).
 *
 * One passive listener, damped on the shared rAF loop, feeding one normalised
 * timeline. Five scroll bindings were deleted to get here — the gradient
 * background's, the flat hero's, the swoosh tube's, its fallback's, and source
 * A's own per-frame getBoundingClientRect — along with source B's ScrollSmoother,
 * which is removed rather than wrapped: its `smooth: 1.5` survives only as the
 * `scrollDamping` number below.
 *
 *   rawScroll → damped (lerp) → progress 0..1 → beat · direction · waveFront
 *
 * Every field of the published state is a pure function of `progress`. There are
 * no one-shot triggers and no hasPlayed flags anywhere downstream, which is what
 * makes scrolling back up the same function evaluated lower rather than a
 * replay (brief §2).
 */

import { subscribe as subscribeFrame } from './frame-loop.js';
import { buildPlan, beatAt } from './beats.js';
import { clamp01, range, easeInOutCubic } from './easing.js';

const DEFAULTS = {
  smoothScroll: true,
  scrollDamping: 0.08,   // ← source B ScrollSmoother smooth: 1.5
  waveBandWidth: 0.18,   // ← source A reveal-window 0.30, retuned per brief §3
  pointCount: 10,
  snap: false,           // reduced motion lands on beats instead of easing
};

export function createScrollDirector(options = {}) {
  const opts = { ...DEFAULTS, ...options };
  const plan = buildPlan(opts.pointCount);
  const listeners = new Set();
  const cleanups = [];

  let raw = 0;
  let damped = 0;
  let dirty = true;
  let disposed = false;
  let state = null;

  /* — the runway. One extra viewport of tail so the last beat finishes before
       the flowing sections arrive. Recomputed on resize, never hardcoded. — */
  const applyRunway = () => {
    document.documentElement.style.setProperty(
      '--runway-h', `${Math.round(plan.runwayVh * window.innerHeight)}px`,
    );
  };

  const maxScroll = () => Math.max(
    1, document.documentElement.scrollHeight - window.innerHeight,
  );

  /* — THE scroll listener — */
  const onScroll = () => { dirty = true; };
  window.addEventListener('scroll', onScroll, { passive: true });
  cleanups.push(() => window.removeEventListener('scroll', onScroll));

  let resizeRaf = 0;
  const onResize = () => {
    cancelAnimationFrame(resizeRaf);
    resizeRaf = requestAnimationFrame(() => {
      applyRunway();
      dirty = true;
    });
  };
  window.addEventListener('resize', onResize, { passive: true });
  cleanups.push(() => {
    window.removeEventListener('resize', onResize);
    cancelAnimationFrame(resizeRaf);
  });

  /**
   * Resolve everything from one number.
   * @param {number} progress 0..1 across the runway
   */
  function resolve(progress) {
    const at = beatAt(progress, plan, opts.snap);
    return {
      raw,
      damped,
      progress,
      ...at,
      /** The hero's wavefront — see heroWaveFront below. */
      waveFront: heroWaveFront(at, opts.waveBandWidth),
      band: opts.waveBandWidth,
      beats: plan.beats,
    };
  }

  function update(now, dt) {
    if (disposed) return;

    if (dirty) {
      raw = clamp01(window.scrollY / maxScroll());
      dirty = false;
    }

    if (opts.smoothScroll) {
      // frame-rate independent lerp: the same damping at 60fps and at 144fps
      const k = 1 - (1 - opts.scrollDamping) ** (dt / 16.67);
      damped += (raw - damped) * k;
      if (Math.abs(raw - damped) < 1e-5) damped = raw;
    } else {
      damped = raw;
    }

    state = resolve(damped);
    for (const fn of [...listeners]) fn(state);
  }

  applyRunway();
  raw = clamp01(window.scrollY / maxScroll());
  damped = raw;
  state = resolve(damped);

  cleanups.push(subscribeFrame(update));

  return {
    /** Register a per-frame reader. Called with the state right after it resolves. */
    subscribe(fn) {
      listeners.add(fn);
      if (state) fn(state);
      return () => listeners.delete(fn);
    },
    get state() { return state; },
    get plan() { return plan; },
    get options() { return { ...opts }; },
    /** Live-tune a prop (the §6 surface). Takes effect on the next frame. */
    setOption(key, value) {
      if (!(key in opts)) return;
      opts[key] = value;
      dirty = true;
    },
    /** Scroll so a beat sits locked. Used by the keyboard controls. */
    scrollToBeat(index) {
      const b = plan.beats[Math.max(0, Math.min(plan.beats.length - 1, index))];
      if (!b) return;
      const vh = window.innerHeight;
      const y = ((b.holdStart + b.holdEnd) / 2) * vh;
      window.scrollTo({ top: y, behavior: opts.snap ? 'auto' : 'smooth' });
    },
    destroy() {
      disposed = true;
      listeners.clear();
      while (cleanups.length) cleanups.pop()();
      document.documentElement.style.setProperty('--runway-h', '0px');
    },
  };
}

/**
 * The hero's wavefront position.
 *
 * Beat 0 is crisp. The front sets off as the scroll leaves beat 0 and completes
 * across beat 1's hold — the longest hold on the runway, because the dissolve is
 * the thing being watched there rather than something to scroll past. Past beat
 * 1 it stays pinned open, so the hero never redraws itself behind later content.
 *
 * Monotonic in progress, so reversing retraces it exactly.
 */
export function heroWaveFront(at, band) {
  const span = 1 + band;
  // beat 1's hold — the long one, where most of the traverse happens
  if (at.index === 1 && at.phase === 'hold') {
    return (0.34 + easeInOutCubic(clamp01(at.local)) * 0.66) * span;
  }
  // past it, the front stays pinned open so the hero never redraws itself
  if (at.beatPosition >= 1) return span;
  // beat 0 into beat 1: the front sets off as the scroll does, covering a third
  return easeInOutCubic(clamp01(at.beatPosition)) * span * 0.34;
}

/**
 * A content point's wavefront, from its distance to the locked position.
 *
 * `delta` is `beatPosition − pointBeatIndex`: 0 while the point is centred and
 * crisp, ±1 when a neighbour holds the stage. The outgoing point pixelates out
 * and the incoming pixelates in through exactly the same function, which is what
 * makes a transition one gesture rather than two effects.
 */
export function pointWaveFront(delta, band) {
  /* The front has to COMPLETE while the point is still fully opaque. It used to
     run out to 0.92 while the fade started at 0.5, so a point was already
     invisible by the time it finished coming apart and the pixelation was never
     actually seen. Finishing by 0.30 leaves 0.30 → 0.60 fully mosaic at full
     opacity before the fade starts at all — with the longer travel that is
     about a third of a viewport of scroll on each side of a transition. */
  return range(Math.abs(delta), 0.03, 0.30) * (1 + band);
}

/** Is this point close enough to the stage to be worth drawing at all? */
export const pointIsNear = (delta) => Math.abs(delta) < 1.2;   // ← source B NEAR
