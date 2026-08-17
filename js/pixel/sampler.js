/**
 * The sampler — art into a layer buffer, once per size.
 *
 * Source A′'s loader, kept for the reason it was written: SVG MARKUP is routed
 * through a `data:` URI rather than a `blob:` URL, because sandboxed hosts under
 * a strict CSP block blob images, and it rasterises at the buffer's own size so
 * the mosaic stays sharp at any scale.
 *
 * The lattice itself is no longer built here — the shader quantises, so what
 * this file produces is the SOURCE the front is applied to. That is also why the
 * text is drawn as text into the same buffer as the swoosh (brief §4): one
 * texture, one front, no seam between the glyph and the type.
 */

const cache = new Map();

/**
 * Load SVG markup, a URL or an already-decoded image.
 *
 * The supplied swoosh library carries a dead `<rect>` in 15 of its 50 files —
 * its pattern's `<image>` lost its payload in export, so it paints nothing.
 * Stripping it here keeps the raster free of an empty element and drops the
 * unresolvable `<defs>` with it (merge plan §1.4).
 */
export async function loadArt(source) {
  if (!source) return null;
  if (typeof source !== 'string') return source.naturalWidth ? source : null;
  if (cache.has(source)) return cache.get(source);

  const job = (async () => {
    /* The standalone build inlines every asset and publishes the map under this
       key, so a page with no network still resolves the same paths the
       multi-file site fetches. Keyed by the path the caller asked for. */
    let src = globalThis.__ASSETS?.[source] ?? source;
    const isMarkup = src.trim().startsWith('<');

    if (isMarkup) {
      src = toDataUri(stripDeadPattern(src));
    } else if (/^assets\/.*\.svg($|\?)/i.test(src)) {
      const text = await fetch(src).then((r) => (r.ok ? r.text() : null)).catch(() => null);
      if (text && text.trim().startsWith('<')) src = toDataUri(stripDeadPattern(text));
    }

    const img = new Image();
    img.decoding = 'async';
    await new Promise((res) => {
      img.onload = res;
      img.onerror = res;
      img.src = src;
    });
    return img.naturalWidth ? img : null;
  })();

  cache.set(source, job);
  return job;
}

const toDataUri = (markup) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(markup)}`;

/**
 * Resolve an asset path for markup that sets `src` directly rather than going
 * through `loadArt` — the reduced-motion icon row, the still hero swoosh. Same
 * map, so the standalone build has no path left that reaches the network.
 */
export const assetUrl = (path) => globalThis.__ASSETS?.[path] ?? path;

function stripDeadPattern(markup) {
  if (!markup.includes('<pattern')) return markup;
  return markup
    .replace(/<rect[^>]*fill="url\(#pattern[^"]*"[^>]*\/?>(?:<\/rect>)?/g, '')
    .replace(/<defs>[\s\S]*?<\/defs>/g, '');
}

/**
 * An offscreen buffer that the field samples from.
 *
 * Capped at 2× DPR per the performance budget — beyond that the extra texels
 * are invisible under an 8px lattice and cost real fill rate on mobile.
 */
/**
 * How far a cell can travel beyond its source art before it is drawn. Gravity
 * and the beat's direction together move a cell about 35px at full ramp, and
 * scatter adds a few more; 96 covers it with room for a raised
 * displacementStrength.
 */
const BOUNDS_PAD = 96;

export function createLayer(name) {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d', { willReadFrequently: false });
  let width = 0;
  let height = 0;
  let dpr = 1;
  let bounds = { x: 0, y: 0, w: 0, h: 0 };

  return {
    name,
    canvas,
    get width() { return width; },
    get height() { return height; },
    get dpr() { return dpr; },

    resize(cssW, cssH) {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = Math.max(1, Math.round(cssW));
      height = Math.max(1, Math.round(cssH));
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      bounds = { x: 0, y: 0, w: width, h: height };
      return this;
    },

    /**
     * Repaint the whole buffer. `draw` gets a context in CSS pixels and may
     * return the rect it actually covered — the field then draws only that
     * region instead of a fullscreen pass per layer, which is most of the fill
     * rate on a page that carries four layers at once.
     *
     * Returning nothing means "assume the whole stage", so a painter that does
     * not bother is correct, only slower.
     */
    paint(draw) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);
      const box = draw(ctx, width, height);
      bounds = box && box.w > 0 && box.h > 0
        ? {
          x: Math.max(0, box.x - BOUNDS_PAD),
          y: Math.max(0, box.y - BOUNDS_PAD),
          w: Math.min(width, box.x + box.w + BOUNDS_PAD) - Math.max(0, box.x - BOUNDS_PAD),
          h: Math.min(height, box.y + box.h + BOUNDS_PAD) - Math.max(0, box.y - BOUNDS_PAD),
        }
        : { x: 0, y: 0, w: width, h: height };
      return this;
    },

    /** The region this layer's art occupies, padded for displacement travel. */
    get bounds() { return bounds; },

    clear() {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);
      return this;
    },
  };
}

/**
 * Draw art into a box, fitted and centred, never cropped — source A′'s fit,
 * because the silhouette has to stay the art's own.
 */
export function drawFitted(ctx, img, box) {
  if (!img) return null;
  const s = Math.min(box.w / img.naturalWidth, box.h / img.naturalHeight);
  return place(ctx, img, box, s);
}

/** Draw art filling a box on its larger axis, centred — used for the hero glyph. */
export function drawCovering(ctx, img, box) {
  if (!img) return null;
  const s = Math.max(box.w / img.naturalWidth, box.h / img.naturalHeight);
  return place(ctx, img, box, s);
}

/** Both fits return the rect they drew, so a layer can report its bounds. */
function place(ctx, img, box, s) {
  const w = img.naturalWidth * s;
  const h = img.naturalHeight * s;
  const x = box.x + (box.w - w) / 2;
  const y = box.y + (box.h - h) / 2;
  ctx.drawImage(img, x, y, w, h);
  return { x, y, w, h };
}

/** Union of drawn rects, skipping the ones that drew nothing. */
export function union(...rects) {
  const live = rects.filter(Boolean);
  if (!live.length) return null;
  const x = Math.min(...live.map((r) => r.x));
  const y = Math.min(...live.map((r) => r.y));
  return {
    x,
    y,
    w: Math.max(...live.map((r) => r.x + r.w)) - x,
    h: Math.max(...live.map((r) => r.y + r.h)) - y,
  };
}

/**
 * Draw Hebrew display type into the buffer.
 *
 * `direction = 'rtl'` is set on the context rather than relying on the string,
 * so mixed Hebrew/Latin runs (the year in the headline) order correctly.
 */
export function drawLines(ctx, lines, { x, y, size, weight = 900, lineHeight = 0.92,
  colour = null, align = 'center', track = 0 }) {
  ctx.save();
  ctx.direction = 'rtl';
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = colour || token('--fg');
  ctx.font = `${weight} ${size}px 'SimplerPro', Arial, sans-serif`;
  if (track && 'letterSpacing' in ctx) ctx.letterSpacing = `${track}px`;
  lines.forEach((line, i) => ctx.fillText(line, x, y + i * size * lineHeight));
  ctx.restore();
}

/** Measure a display line at a given size, for fitting the block to the viewport. */
export function measureLine(ctx, text, size, weight = 900) {
  ctx.save();
  ctx.font = `${weight} ${size}px 'SimplerPro', Arial, sans-serif`;
  const w = ctx.measureText(text).width;
  ctx.restore();
  return w;
}

/**
 * Break a run of copy to a width. The DOM wraps for free; the buffer does not,
 * and an unwrapped subtitle runs straight off a narrow viewport.
 */
export function wrapLines(ctx, text, { size, weight = 400, maxWidth }) {
  ctx.save();
  ctx.font = `${weight} ${size}px 'SimplerPro', Arial, sans-serif`;
  const words = text.split(' ');
  const lines = [];
  let line = '';
  for (const word of words) {
    const next = line ? `${line} ${word}` : word;
    if (line && ctx.measureText(next).width > maxWidth) {
      lines.push(line);
      line = word;
    } else {
      line = next;
    }
  }
  if (line) lines.push(line);
  ctx.restore();
  return lines;
}

/**
 * Read a design token. Canvas has no var(), so anything the field paints has to
 * fetch its colour from the same custom property the DOM uses — otherwise the
 * buffer and the stylesheet drift and the page carries two palettes.
 */
const tokenCache = new Map();
export function token(name, fallback = '#FFFFFF') {
  if (tokenCache.has(name)) return tokenCache.get(name);
  const value = getComputedStyle(document.documentElement)
    .getPropertyValue(name).trim() || fallback;
  tokenCache.set(name, value);
  return value;
}

/** Tokens are re-read after a theme or breakpoint change. */
export const clearTokenCache = () => tokenCache.clear();

/** The fonts have to be resident before any text is rasterised, or the buffer bakes a fallback face. */
export async function fontsReady() {
  if (!document.fonts) return;
  try {
    await Promise.all([
      document.fonts.load('900 100px SimplerPro'),
      document.fonts.load('700 40px SimplerPro'),
      document.fonts.load('400 20px SimplerPro'),
    ]);
    await document.fonts.ready;
  } catch { /* a missing face falls back to Arial — still legible */ }
}
