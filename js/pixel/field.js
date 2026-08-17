/**
 * The field — layers, the renderer choice, and the per-frame draw.
 *
 * This is the merge point. Source A′ gave the three-part split (sampler · force
 * · renderer) and the clamped parameter schema; source A gave the wavefront and
 * the physics feel. What is new is that the force is the scroll, so nothing here
 * holds state between frames: `draw()` is handed a list of layers with a front
 * apiece and paints exactly that. Evaluate it at a lower progress and you get
 * the earlier picture back, identically (brief §2).
 *
 * The canvas is decorative — every word it paints also exists as real DOM text.
 */

import { createLayer } from './sampler.js';
import { createGLRenderer } from './renderer-gl.js';
import { createLadderRenderer } from './renderer-ladder.js';
import { clampConfig, CANONICAL } from './schema.js';

/**
 * @param {HTMLCanvasElement} canvas
 * @param {object} opts
 * @param {object} [opts.config] variant overrides
 * @param {boolean} [opts.forceLadder] skip the shader (saveData / low-end / no WebGL)
 */
export function createPixelField(canvas, { config = CANONICAL, forceLadder = false } = {}) {
  let cfg = clampConfig(config, { log: true });

  const renderer = (!forceLadder && createGLRenderer(canvas)) || createLadderRenderer(canvas);
  if (!renderer) return null;

  const layers = new Map();
  let cssW = 0;
  let cssH = 0;
  let disposed = false;

  /**
   * Cells are sized in CSS px and scale with the viewport, so the mosaic reads
   * the same at every width (brief §5). The token is registered via @property,
   * which is what makes the clamp() resolve to a length here.
   */
  function readCellSize() {
    const styles = getComputedStyle(document.documentElement);
    const px = parseFloat(styles.getPropertyValue('--pixel-cell-size'));
    if (Number.isFinite(px) && px > 0) return px;
    // @property unsupported: mirror the token's own clamp so the lattice still
    // tracks the viewport rather than silently pinning to the base
    return Math.max(6, Math.min(10, window.innerWidth * 0.0062));
  }

  function applyConfig() {
    renderer.setConfig(cfg, cssW, cssH);
  }

  function resize() {
    if (disposed) return;
    const w = window.innerWidth;
    const h = window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);   // capped, per the budget
    cssW = w;
    cssH = h;
    renderer.resize(w, h, dpr);
    // the lattice tracks the viewport so the grid reads the same at every width
    cfg = clampConfig({ ...cfg, maxPixelSize: readCellSize() });
    layers.forEach((entry) => {
      entry.layer.resize(w, h);
      entry.dirty = true;
    });
    applyConfig();
  }

  /* — the cursor's field —
       Source A′ ran a spring per cell so the push lagged the pointer and rang
       as it settled. Cells hold no state now, so the LAG lives in the pointer
       instead: the influence point eases toward the real cursor, which gives
       the same weight for one lerp a frame. Leaving the stage parks it far
       enough away that no cell is in reach, so the field returns to rest with
       no flag to unset. — */
  const pointer = { x: -9, y: -9, tx: -9, ty: -9 };

  const onPointerMove = (e) => {
    const rect = canvas.getBoundingClientRect();
    pointer.tx = (e.clientX - rect.left) / Math.max(1, rect.width);
    pointer.ty = (e.clientY - rect.top) / Math.max(1, rect.height);
  };
  const onPointerLeave = () => { pointer.tx = -9; pointer.ty = -9; };

  // the canvas never takes pointer events, so the listeners go on the window
  window.addEventListener('pointermove', onPointerMove, { passive: true });
  window.addEventListener('pointerleave', onPointerLeave, { passive: true });
  document.addEventListener('pointercancel', onPointerLeave, { passive: true });

  resize();

  return {
    kind: renderer.kind,
    get config() { return { ...cfg }; },
    get size() { return { width: cssW, height: cssH }; },

    /** Declare a layer so it exists before anything asks to draw it. */
    layer(name) {
      let entry = layers.get(name);
      if (!entry) {
        entry = { layer: createLayer(name).resize(cssW, cssH), version: 0, dirty: true, paint: null, key: undefined };
        layers.set(name, entry);
      }
      return entry;
    },

    /**
     * Set what a layer holds. The paint callback runs only when the KEY changes
     * — never per frame, and never because a caller handed over a fresh closure
     * for the same content.
     *
     * @param {string} name
     * @param {(ctx:CanvasRenderingContext2D, w:number, h:number) => void} paint
     * @param {string} key identity of the content; a new key forces a repaint
     */
    setLayer(name, paint, key = '') {
      const entry = this.layer(name);
      entry.paint = paint;
      if (entry.key === key) return;
      entry.key = key;
      entry.dirty = true;
    },

    /** Drop a layer's content without removing it — used when a point leaves. */
    clearLayer(name) {
      const entry = layers.get(name);
      if (!entry || entry.key === null) return;
      entry.paint = null;
      entry.key = null;
      entry.dirty = true;
    },

    /**
     * Paint one frame. The list IS the stacking order — a layer later in the
     * list composites above one earlier, which is how the icons stay clear of
     * the swoosh's cells (brief §3).
     *
     * @param {Array<{name:string, front:number, direction:{x,y}, displacement:number, alpha:number}>} list
     */
    draw(list) {
      if (disposed) return;

      // ease the influence point toward the cursor, then hand it to the renderer
      const k = pointer.tx < -1 ? 0.22 : 0.16;
      pointer.x += (pointer.tx - pointer.x) * k;
      pointer.y += (pointer.ty - pointer.y) * k;
      renderer.setPointer?.(pointer.x, pointer.y);

      renderer.beginFrame();
      for (const item of list) {
        const entry = layers.get(item.name);
        if (!entry || item.alpha <= 0.001) continue;
        if (entry.dirty) {
          entry.dirty = false;
          entry.version++;
          if (entry.paint) entry.layer.paint(entry.paint);
          else entry.layer.clear();
          renderer.upload(entry.layer, entry.version);
        }
        // the per-layer displacement is a SHARE of the tunable strength, so the
        // §6 prop reaches every layer without each system knowing about it
        renderer.drawLayer(entry.layer, {
          ...item,
          displacement: item.displacement * cfg.displacementStrength,
        });
      }
    },

    setConfig(next) {
      cfg = clampConfig({ ...cfg, ...next }, { log: true });
      applyConfig();
      layers.forEach((entry) => { entry.dirty = true; });
      return cfg;
    },

    resize,

    /** What this dialect costs: layers held, and which renderer is carrying them. */
    get stats() {
      return { renderer: renderer.kind, layers: layers.size, cell: cfg.maxPixelSize };
    },

    destroy() {
      disposed = true;
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerleave', onPointerLeave);
      document.removeEventListener('pointercancel', onPointerLeave);
      layers.clear();
      renderer.destroy();
    },
  };
}
