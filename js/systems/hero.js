/**
 * Beat 0 and beat 1 — the swoosh, the headline, and the dissolve that takes
 * them apart together.
 *
 * The swoosh and the type are painted into the field as two layers of ONE
 * field, not two effects: they share the stage's front, and the only thing that
 * separates them is a lag on the type, so the glyphs stay readable while the
 * swoosh is already coming apart (brief §3).
 *
 * Every word here also exists as real DOM text in index.html. Under reduced
 * motion that DOM copy is what is shown, crisp, and this module paints nothing.
 */

import { loadArt, drawCovering, drawLines, measureLine, wrapLines, token } from '../pixel/sampler.js';
import { clamp01, range, easeOut } from '../engine/easing.js';

/** Interpolate a size the way clamp() does, so canvas type tracks the CSS scale. */
const fluid = (min, vwShare, max) => Math.max(min, Math.min(max, window.innerWidth * vwShare));

/**
 * How far into the hero's front the type starts coming apart. The swoosh is
 * already dissolving by then; the headline is still readable, which is the
 * point — the report names itself before it is taken apart.
 */
const TEXT_LAG = 0.45;

export function createHero({ field, director, copy, swooshUrl, reduced }) {
  const root = document.getElementById('hero');
  const cleanups = [];
  let art = null;

  /** The hero's geometry. One source of truth for the canvas and the DOM alike. */
  function layout() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    // the title block sits ABOVE centre, not on it (brief §3)
    const anchorY = h * 0.42;
    const titleSize = fluid(46, 0.098, 132);
    const subSize = fluid(16, 0.0165, 24);
    return {
      w,
      h,
      anchorY,
      titleSize,
      subSize,
      lineHeight: 0.92,          // ← --lh-display
      // the swoosh is the dominant element on screen, and stays dominant on
      // mobile by taking a LARGER share of a narrower viewport
      swoosh: {
        x: w * 0.02,
        y: anchorY - h * (w < 768 ? 0.30 : 0.26),
        w: w * (w < 768 ? 0.96 : 0.9),
        h: h * (w < 768 ? 0.52 : 0.56),
      },
    };
  }

  /** The swoosh layer — drawn first, so everything else composites above it. */
  function paintSwoosh(ctx) {
    if (!art) return null;
    const L = layout();
    return drawCovering(ctx, art, L.swoosh);
  }

  /** The type layer. Fitted to the viewport so the headline never clips. */
  function paintText(ctx, w) {
    const L = layout();
    const cx = w / 2;
    let size = L.titleSize;
    // shrink to fit rather than wrap: the headline is two lines by design
    for (const line of copy.titleLines) {
      const measured = measureLine(ctx, line, size, 900);
      if (measured > w * 0.9) size *= (w * 0.9) / measured;
    }

    drawLines(ctx, copy.titleLines, {
      x: cx,
      y: L.anchorY,
      size,
      weight: 900,
      lineHeight: L.lineHeight,
      colour: token('--fg'),
      track: size * -0.02,        // ← --track-display
    });

    const subY = L.anchorY + size * L.lineHeight * (copy.titleLines.length - 1) + size * 0.92;
    const subLines = wrapLines(ctx, copy.subtitle, {
      size: L.subSize,
      weight: 400,
      maxWidth: Math.min(w * 0.86, 640),
    });
    drawLines(ctx, subLines, {
      x: cx,
      y: subY,
      size: L.subSize,
      weight: 400,
      lineHeight: 1.3,            // ← --lh-desc
      colour: token('--fg-muted'),
    });

    // the block the type occupies: from the cap line of the first row down to
    // the last subtitle row's descender
    const bottom = subY + L.subSize * 1.3 * (subLines.length - 1) + L.subSize * 0.4;
    return { x: w * 0.04, y: L.anchorY - size, w: w * 0.92, h: bottom - (L.anchorY - size) };
  }

  /* — reduced motion: the DOM hero is the hero. Nothing is rasterised. — */
  if (reduced) {
    root?.classList.add('hero--static');
    const unsub = director.subscribe((state) => {
      /* A plain crossfade instead of the dissolve — and it OVERLAPS the first
         point's arrival on purpose. Handing the stage over cleanly would leave
         a stretch of scroll with the hero gone and the point not yet in, which
         is exactly the blank area the brief rules out. */
      const out = 1 - range(state.beatPosition, 1.25, 1.9);
      root?.style.setProperty('--hero-opacity', out.toFixed(3));
    });
    cleanups.push(unsub);
    return { destroy() { while (cleanups.length) cleanups.pop()(); } };
  }

  /* — the shader path — */
  field.layer('hero-swoosh');
  field.layer('hero-text');

  loadArt(swooshUrl).then((img) => {
    art = img;
    if (!art) console.warn('[hero] the swoosh did not decode; the type carries the beat alone');
    field.setLayer('hero-swoosh', paintSwoosh, `swoosh:${swooshUrl}`);
  });
  field.setLayer('hero-text', paintText, `text:${copy.titleLines.join('|')}`);

  const onResize = () => {
    field.setLayer('hero-swoosh', paintSwoosh, `swoosh:${swooshUrl}:${window.innerWidth}`);
    field.setLayer('hero-text', paintText, `text:${window.innerWidth}`);
  };
  window.addEventListener('resize', onResize, { passive: true });
  cleanups.push(() => window.removeEventListener('resize', onResize));

  /* — idle life. A breath, not an effect: under half a percent of scale and a
       couple of pixels of drift, on the compositor, fading out the moment the
       dissolve starts. It is the one thing on the page keyed to the clock
       rather than to progress, because it is not scroll state. — */
  const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
  const onPointer = (e) => {
    pointer.tx = (e.clientX / window.innerWidth) * 2 - 1;
    pointer.ty = (e.clientY / window.innerHeight) * 2 - 1;
  };
  window.addEventListener('pointermove', onPointer, { passive: true });
  cleanups.push(() => window.removeEventListener('pointermove', onPointer));

  const t0 = performance.now();

  return {
    /**
     * The two hero layers for this frame. Pure: same state in, same layers out.
     */
    layersAt(state, now = performance.now()) {
      const span = 1 + state.band;
      const front = state.waveFront;

      // the type lags the swoosh, then completes with it
      const textFront = clamp01((front / span - TEXT_LAG) / (1 - TEXT_LAG)) * span;

      // the hero leaves the stage once its front has run its course
      const alpha = 1 - range(state.beatPosition, 1.15, 1.95);

      const idle = clamp01(1 - front / (span * 0.25));
      if (idle > 0.001) {
        const t = (now - t0) / 1000;
        pointer.x += (pointer.tx - pointer.x) * 0.05;
        pointer.y += (pointer.ty - pointer.y) * 0.05;
        const breathe = 1 + Math.sin(t * 0.42) * 0.004 * idle;
        const dx = pointer.x * 6 * idle;
        const dy = (pointer.y * 6 + Math.sin(t * 0.31) * 3) * idle;
        root?.style.setProperty('--hero-idle',
          `translate3d(${dx.toFixed(2)}px, ${dy.toFixed(2)}px, 0) scale(${breathe.toFixed(4)})`);
      } else {
        root?.style.setProperty('--hero-idle', 'none');
      }

      const direction = { x: 0.35, y: 1 };   // the dissolve falls with the front
      return [
        { name: 'hero-swoosh', front, direction, displacement: 1, alpha },
        { name: 'hero-text', front: textFront, direction, displacement: 0.72, alpha },
      ];
    },

    /** Fade the DOM hero's own chrome (the scroll hint) out with the beat. */
    syncDom(state) {
      const hint = document.getElementById('hero-hint');
      if (hint) hint.style.opacity = String(easeOut(clamp01(1 - state.beatPosition * 3)));
    },

    destroy() {
      while (cleanups.length) cleanups.pop()();
      root?.style.removeProperty('--hero-idle');
    },
  };
}
