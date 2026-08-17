/**
 * The ladder — canvas 2D fallback for machines with no usable WebGL, and for
 * saveData / low-end, where the shader is skipped on purpose (brief §4).
 *
 * Seven pre-rendered pixelation steps per layer, cross-faded by progress and
 * masked on the SAME top-right → bottom-left front the shader uses, so the
 * direction and the timing are identical and only the resolution is coarser.
 * No per-cell displacement here: that is the one thing the shader buys, and
 * faking it on the CPU is exactly the frame budget this path does not have.
 *
 * The steps are rebuilt only when a layer repaints or the stage resizes.
 */

import { clamp01, lerp } from '../engine/easing.js';

/** Cell size in CSS px for each rung, coarsening. */
const STEPS = [2, 3, 4, 6, 9, 13, 18];

export function createLadderRenderer(canvas) {
  const ctx = canvas.getContext('2d', { alpha: true });
  if (!ctx) return null;

  const scratch = document.createElement('canvas');
  const sctx = scratch.getContext('2d', { alpha: true });
  const ladders = new Map();   // layer.name → { version, steps: [canvas] }

  let cssW = 1;
  let cssH = 1;
  let dpr = 1;
  let maxPixelSize = 8;
  let band = 0.18;
  let reach = 150;
  let disposed = false;
  const pointer = { x: -9, y: -9 };

  /** One rung: average down to the cell grid, then blow it back up unsmoothed. */
  function buildStep(layer, cell) {
    const w = Math.max(1, Math.round(cssW / cell));
    const h = Math.max(1, Math.round(cssH / cell));
    const small = document.createElement('canvas');
    small.width = w;
    small.height = h;
    const sm = small.getContext('2d', { alpha: true });
    sm.imageSmoothingEnabled = true;   // averaging down is what samples the cell
    sm.drawImage(layer.canvas, 0, 0, w, h);

    const out = document.createElement('canvas');
    out.width = Math.max(1, Math.round(cssW * dpr));
    out.height = Math.max(1, Math.round(cssH * dpr));
    const oc = out.getContext('2d', { alpha: true });
    oc.imageSmoothingEnabled = false;  // and this is what makes it a mosaic
    oc.drawImage(small, 0, 0, out.width, out.height);
    return out;
  }

  function ladderFor(layer, version) {
    const entry = ladders.get(layer.name);
    if (entry && entry.version === version) return entry;
    const next = { version, steps: STEPS.map((cell) => buildStep(layer, cell)) };
    ladders.set(layer.name, next);
    return next;
  }

  /**
   * The front, as a mask, in the same terms as the shader: the origin is the
   * top-right corner and the radius is a share of the stage diagonal. Behind the
   * front (near the corner) is opaque; ahead of it is transparent.
   *
   * @param {boolean} invert return the complement — the crisp region instead
   */
  function frontMask(front, invert) {
    const diag = Math.hypot(cssW, cssH);
    const inner = Math.max(0, (front - band) * diag);
    const outer = Math.max(inner + 1, front * diag);
    const g = sctx.createRadialGradient(cssW, 0, inner, cssW, 0, outer);
    g.addColorStop(0, invert ? 'rgba(0,0,0,0)' : 'rgba(0,0,0,1)');
    g.addColorStop(1, invert ? 'rgba(0,0,0,1)' : 'rgba(0,0,0,0)');
    return g;
  }

  /** Fill the scratch with `paint`, then keep only the masked region. */
  function maskInto(paint, front, invert) {
    sctx.setTransform(1, 0, 0, 1, 0, 0);
    sctx.globalCompositeOperation = 'source-over';
    sctx.globalAlpha = 1;
    sctx.clearRect(0, 0, scratch.width, scratch.height);
    paint(sctx);
    sctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    sctx.globalAlpha = 1;
    sctx.globalCompositeOperation = 'destination-in';
    sctx.fillStyle = frontMask(front, invert);
    sctx.fillRect(0, 0, cssW, cssH);
    sctx.globalCompositeOperation = 'source-over';
    sctx.setTransform(1, 0, 0, 1, 0, 0);
  }

  return {
    kind: 'ladder',

    resize(w, h, ratio) {
      cssW = Math.max(1, Math.round(w));
      cssH = Math.max(1, Math.round(h));
      dpr = ratio;
      canvas.width = Math.max(1, Math.round(cssW * dpr));
      canvas.height = Math.max(1, Math.round(cssH * dpr));
      canvas.style.width = `${cssW}px`;
      canvas.style.height = `${cssH}px`;
      scratch.width = canvas.width;
      scratch.height = canvas.height;
      ladders.clear();
    },

    upload(layer, version) {
      if (disposed) return;
      ladderFor(layer, version);
    },

    setConfig(cfg) {
      maxPixelSize = cfg.maxPixelSize;
      band = cfg.waveBandWidth;
      reach = cfg.reach;
      ladders.clear();
    },

    /**
     * The cursor's field, within what this path can afford. Per-cell
     * displacement is the one thing the shader buys and the CPU cannot, so the
     * cursor instead COARSENS the mosaic under it: a disc of the roughest rung
     * over the normal one. The material still visibly reacts to the pointer,
     * which is the point of the stage, and it costs one extra clipped draw.
     */
    setPointer(x, y) {
      pointer.x = x;
      pointer.y = y;
    },

    beginFrame() {
      if (disposed) return;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalAlpha = 1;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    },

    /**
     * Pixelated underneath, crisp on top masked to the region the front has not
     * reached yet. Painting it in this order is what keeps the crisp silhouette
     * from showing through the mosaic's gutters behind the front.
     */
    drawLayer(layer, at) {
      if (disposed || at.alpha <= 0.001) return;
      const entry = ladders.get(layer.name);
      if (!entry) return;

      ctx.save();
      ctx.globalAlpha = at.alpha;

      if (at.front > 0) {
        // pixelSize = mix(1, maxPixelSize, reach) — the same ramp the shader
        // runs, resolved onto the nearest two rungs and cross-faded
        const reach = clamp01(at.front / (1 + band));
        const target = lerp(1, maxPixelSize, reach);
        let i = 0;
        while (i < STEPS.length - 1 && STEPS[i + 1] <= target) i++;
        const j = Math.min(STEPS.length - 1, i + 1);
        const f = STEPS[j] === STEPS[i] ? 0
          : clamp01((target - STEPS[i]) / (STEPS[j] - STEPS[i]));

        maskInto((c) => {
          c.drawImage(entry.steps[i], 0, 0);
          if (j !== i && f > 0) {
            c.globalAlpha = f;
            c.drawImage(entry.steps[j], 0, 0);
            c.globalAlpha = 1;
          }
        }, at.front, false);
        ctx.drawImage(scratch, 0, 0);

        // the cursor's disc: the roughest rung, clipped to its reach, over the
        // part of the layer the front has already taken apart
        if (pointer.x > -1 && reach > 0) {
          const px = pointer.x * cssW;
          const py = pointer.y * cssH;
          sctx.setTransform(1, 0, 0, 1, 0, 0);
          sctx.globalCompositeOperation = 'source-over';
          sctx.clearRect(0, 0, scratch.width, scratch.height);
          sctx.drawImage(entry.steps[STEPS.length - 1], 0, 0);
          sctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          sctx.globalCompositeOperation = 'destination-in';
          const g = sctx.createRadialGradient(px, py, 0, px, py, reach);
          g.addColorStop(0, 'rgba(0,0,0,1)');
          g.addColorStop(0.62, 'rgba(0,0,0,.85)');
          g.addColorStop(1, 'rgba(0,0,0,0)');
          sctx.fillStyle = g;
          sctx.fillRect(0, 0, cssW, cssH);
          // and only where the front has actually reached
          sctx.fillStyle = frontMask(at.front, false);
          sctx.fillRect(0, 0, cssW, cssH);
          sctx.globalCompositeOperation = 'source-over';
          sctx.setTransform(1, 0, 0, 1, 0, 0);
          ctx.drawImage(scratch, 0, 0);
        }

        maskInto((c) => c.drawImage(layer.canvas, 0, 0, scratch.width, scratch.height),
          at.front, true);
        ctx.drawImage(scratch, 0, 0);
      } else {
        ctx.drawImage(layer.canvas, 0, 0, canvas.width, canvas.height);
      }

      ctx.restore();
    },

    destroy() {
      disposed = true;
      ladders.clear();
    },
  };
}
