/**
 * Boot — capability detection, then one director, one loop, three systems.
 *
 * The detection is source B's `pickMode`, kept because it was already testing
 * the right things; what changed is what it selects. B chose between a 3D climb
 * and a flat DOM page — two experiences to maintain. Here every path is the same
 * page and the same beats, and the only question is which renderer paints the
 * field (brief §4):
 *
 *   reduced motion   nothing is rasterised; the page stays crisp and the beats
 *                    cross-fade. Never a blank area.
 *   no WebGL         the ladder — same direction, coarser, no displacement
 *   saveData / low   the ladder, and maxPixelSize is reduced
 *   otherwise        the shader
 *
 * Teardown is a ledger: every step is registered as it comes up, so a boot that
 * fails half-way can still be unwound completely.
 *
 * Dev overrides: ?render=gl | ladder | none
 */

import { FINDINGS, COPY } from '../data/findings.js';
import { createScrollDirector } from './engine/scroll-director.js';
import { destroyFrameLoop } from './engine/frame-loop.js';
import { createPixelField } from './pixel/field.js';
import { fontsReady } from './pixel/sampler.js';
import { createHero } from './systems/hero.js';
import { createPoints } from './systems/points.js';
import { createBeatNav } from './a11y/beat-nav.js';
import { cameraPanAt, applyCameraPan } from './systems/camera-pan.js';

const mqReduced = window.matchMedia('(prefers-reduced-motion: reduce)');

function webglSupport() {
  try {
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl2') || c.getContext('webgl');
    if (!gl) return { ok: false, renderer: '' };
    const info = gl.getExtension('WEBGL_debug_renderer_info');
    const renderer = info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : '';
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return { ok: true, renderer: String(renderer || '') };
  } catch {
    return { ok: false, renderer: '' };
  }
}

function pickRenderPath() {
  const forced = new URLSearchParams(location.search).get('render');
  if (forced === 'gl' || forced === 'ladder' || forced === 'none') return forced;

  if (mqReduced.matches) return 'none';
  if (navigator.connection?.saveData) return 'ladder';
  if (navigator.deviceMemory && navigator.deviceMemory <= 2) return 'ladder';

  const { ok, renderer } = webglSupport();
  if (!ok) return 'ladder';
  // a software rasteriser cannot hold a fullscreen pass at 60fps
  if (/swiftshader|llvmpipe|software|basic render/i.test(renderer)) return 'ladder';
  return 'gl';
}

let app = null;

async function boot() {
  const path = pickRenderPath();
  const reduced = path === 'none';
  const teardown = [];
  app = {
    path,
    destroy() {
      while (teardown.length) {
        try { teardown.pop()(); } catch (err) { console.warn('[boot] teardown step failed:', err); }
      }
    },
  };

  document.documentElement.dataset.render = path;

  const director = createScrollDirector({
    pointCount: FINDINGS.length,
    snap: reduced,
    smoothScroll: !reduced,
  });
  teardown.push(() => director.destroy());

  /* the type has to be resident before anything is rasterised, or the field
     bakes a fallback face into the texture and re-rasterises on font swap */
  if (!reduced) await fontsReady();

  let field = null;
  if (!reduced) {
    const canvas = document.getElementById('pixel-field');
    field = createPixelField(canvas, {
      forceLadder: path === 'ladder',
      // saveData buys a coarser lattice, which is most of the fill-rate saving
      config: path === 'ladder' ? { maxPixelSize: 12 } : {},
    });
    if (field) {
      teardown.push(() => field.destroy());
      const onResize = () => field.resize();
      window.addEventListener('resize', onResize, { passive: true });
      teardown.push(() => window.removeEventListener('resize', onResize));
      document.documentElement.dataset.render = field.kind === 'webgl' ? 'gl' : 'ladder';
    }
  }

  const hero = createHero({
    field,
    director,
    copy: COPY,
    swooshUrl: `assets/swoosh/${COPY.heroSwoosh}.svg`,
    reduced: reduced || !field,
  });
  teardown.push(() => hero.destroy());

  const points = createPoints({
    field,
    director,
    findings: FINDINGS,
    reduced: reduced || !field,
  });
  teardown.push(() => points.destroy());

  const nav = createBeatNav({ director, findings: FINDINGS });
  teardown.push(() => nav.destroy());

  const stage = document.getElementById('stage');

  /* — ONE reader, on the ONE loop, resolving the whole page from the state. — */
  const unsub = director.subscribe((state) => {
    applyCameraPan(stage, cameraPanAt(state));
    nav.setBeat(state.index);
    hero.syncDom?.(state);

    const list = points.layersAt(state);
    if (field) {
      // the hero draws first, so every point composites above it
      field.draw([...(hero.layersAt?.(state) ?? []), ...list]);
    }
  });
  teardown.push(unsub);

  /* The dev handle. The §6 props are tuned through here and the QA pass reads
     it to assert the beat state at a given scroll position. */
  window.__report = {
    director,
    field,
    get state() { return director.state; },
    set(prop, value) {
      if (prop in director.options) director.setOption(prop, value);
      else field?.setConfig({ [prop]: value });
    },
  };
  teardown.push(() => { delete window.__report; });

  document.body.classList.add('is-ready');
}

function bootSafely() {
  boot().catch((err) => {
    console.error('[boot] failed; the page stays crisp and scrollable:', err);
    app?.destroy();
    app = null;
    document.documentElement.dataset.render = 'none';
    document.body.classList.add('is-ready');
  });
}

/* the render path changes with the user's own setting, so follow it */
mqReduced.addEventListener('change', () => {
  app?.destroy();
  app = null;
  destroyFrameLoop();
  location.reload();
});

bootSafely();

export { app };
