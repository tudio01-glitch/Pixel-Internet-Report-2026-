/**
 * Beats 2..N — the content points.
 *
 * Each point owns a swoosh and two or three icons, painted into the field, plus
 * a real DOM card that holds the copy in the upper zone of the viewport. On a
 * transition the outgoing point pixelates OUT and the incoming pixelates IN
 * through the same function of the same beat coordinate, so it reads as one
 * gesture rather than two effects (brief §3).
 *
 * Icons are their own layer, declared after the swoosh, so they composite ABOVE
 * it — they pixelate, and no cell of the swoosh ever covers them.
 *
 * Two layer slots per role, alternating by parity: a transition never has more
 * than two points on stage, so two buffers is the whole cost.
 */

import {
  loadArt, drawFitted, drawCovering, union, assetUrl,
  drawLines, measureLine, token,
} from '../pixel/sampler.js';
import { pointWaveFront, pointIsNear } from '../engine/scroll-director.js';
import { compositionFor, moveInto, moveOutOf } from '../engine/beats.js';
import { clamp01, range, easeOut, lerp } from '../engine/easing.js';

/** The beat a content point holds. Beat 0 is the load, beat 1 the dissolve. */
export const beatOfPoint = (i) => i + 2;

/** Icon entrance / exit windows. ← source B ARRIVE_AT / OUT_START */
const ARRIVE_AT = 0.45;
const ENTER = 0.10;   // ← source B ENTER
const LEAVE = 0.08;   // ← source B LEAVE

export function createPoints({ field, director, findings, reduced, iconsPerPoint = 3 }) {
  const host = document.getElementById('points');
  const cleanups = [];
  const art = new Map();     // url → decoded image
  const cards = [];

  const perPoint = () => (window.innerWidth < 768 ? 2 : iconsPerPoint);

  /* — the DOM cards. Real text, real reading order, independent of which
       direction the visuals travel (brief §7). — */
  findings.forEach((f, i) => {
    const card = document.createElement('article');
    card.className = 'point-card';
    card.dataset.point = f.id;
    card.style.setProperty('--point-accent', `var(--bp-${f.color})`);
    card.inert = true;
    /* The icon row is markup on every path but only SHOWN where no field is
       painted — reduced motion then still gets the point's icons, crisp and
       motionless, instead of bare type. Decorative: the copy carries the point. */
    const icons = f.icons.slice(0, 3)
      .map((n) => `<img src="${assetUrl(`assets/icons/${n}.webp`)}" alt="" loading="lazy" width="128" height="128">`)
      .join('');
    card.innerHTML = `
      <p class="point-card__category">${f.category}</p>
      <p class="point-card__stat"><bdi dir="auto">${f.stat}</bdi> <span class="point-card__unit">${f.unit}</span></p>
      <h2 class="point-card__title">${f.title}</h2>
      <p class="point-card__desc">${f.desc}</p>
      <div class="point-card__icons" aria-hidden="true">${icons}</div>`;
    host?.appendChild(card);
    cards.push(card);
  });

  /* — preload the art each point needs, two points ahead of where we are.
       `artVersion` rides in every layer key, so a slot painted before its art
       decoded repaints the moment it arrives. Without it a point reached early
       would render empty ONCE and stay empty in that buffer, which shows up as
       the same scroll position rendering differently on the way back. — */
  let artVersion = 0;
  async function ensureArt(i) {
    const f = findings[i];
    if (!f) return;
    const urls = [`assets/swoosh/${f.swoosh}.svg`,
      ...f.icons.slice(0, 3).map((n) => `assets/icons/${n}.webp`)];
    await Promise.all(urls.map(async (url) => {
      if (art.has(url)) return;
      art.set(url, null);
      art.set(url, await loadArt(url));
      artVersion++;
    }));
  }
  ensureArt(0);
  ensureArt(1);

  /* — painters. Bound to a point index, so a slot repaints only when the point
       it holds actually changes. — */
  /* The card owns the upper band at every beat, so the swoosh is anchored BELOW
     it — the composition moves the stroke around the lower two thirds of the
     frame and never up into the type. */
  const paintSwooshFor = (i) => (ctx, w, h) => {
    const f = findings[i];
    const img = art.get(`assets/swoosh/${f.swoosh}.svg`);
    if (!img) return null;
    const comp = compositionFor(i);
    // twice the area of the first pass, anchored low so the card's band above
    // it stays clear — the stroke may bleed off the edges, which is the point
    return drawCovering(ctx, img, {
      x: w * (0.5 + comp.icons[0] * 0.6) - w * 0.56,
      y: h * (0.72 + comp.icons[1] * 0.34) - h * 0.28,
      w: w * 1.12,
      h: h * 0.56,
    });
  };

  const paintIconsFor = (i) => (ctx, w, h) => {
    const f = findings[i];
    const comp = compositionFor(i);
    const count = perPoint();
    const size = Math.min(w, h) * 0.19 * comp.iconScale;
    const cx = w * (0.5 + comp.icons[0]);
    const cy = h * (0.63 + comp.icons[1] * 0.8);
    const drawn = [];
    for (let k = 0; k < count; k++) {
      const img = art.get(`assets/icons/${f.icons[k]}.webp`);
      if (!img) continue;
      // a shallow arc rather than a row: the cluster reads as a group, and the
      // outer two sit clear of the card's band above them
      const t = count === 1 ? 0 : (k / (count - 1)) * 2 - 1;
      const scale = 1 - Math.abs(t) * 0.18;
      drawn.push(drawFitted(ctx, img, {
        x: cx + t * w * comp.spread - (size * scale) / 2,
        y: cy + Math.abs(t) * h * 0.045 - (size * scale) / 2,
        w: size * scale,
        h: size * scale,
      }));
    }
    return union(...drawn);
  };

  /**
   * The type layer.
   *
   * The point's display copy is rasterised into the field for the same reason
   * the hero's is: the brief takes the swoosh, the icons AND the words apart on
   * one front, and type that stayed in the DOM would be the one crisp thing on
   * a mosaic stage. The DOM card keeps the real text for reading order and
   * assistive tech; the stylesheet hides its display rows wherever the field is
   * actually painting.
   *
   * The description stays DOM-only. At its size a 4px lattice leaves about four
   * cells per x-height, which is mush rather than mosaic — it fades out early in
   * the transition instead, so the plateau shows display type coming apart with
   * nothing crisp left beside it.
   */
  const paintTextFor = (i) => (ctx, w, h) => {
    const f = findings[i];
    const cx = w / 2;
    const top = h * (window.innerWidth < 768 ? 0.115 : 0.15);

    /* Only DISPLAY type is pixel material. The category and the description
       are small enough that a 4px lattice leaves about three cells per
       x-height — noise rather than mosaic — so they stay in the DOM and are
       only on screen close to the lock, where everything is crisp anyway. */
    const catSize = Math.max(11, Math.min(14, w * 0.011));

    // stat and unit share a baseline, so they are drawn as one run
    let statSize = Math.min(h * 0.115, w * 0.1);
    const statLine = `${f.stat} ${f.unit}`;
    const measured = measureLine(ctx, statLine, statSize, 900);
    if (measured > w * 0.86) statSize *= (w * 0.86) / measured;
    const statY = top + catSize * 2.6 + statSize * 0.82;
    drawLines(ctx, [statLine], {
      x: cx, y: statY, size: statSize, weight: 900,
      colour: token(`--bp-${f.color}`), track: statSize * -0.02,
    });

    let titleSize = Math.min(h * 0.042, w * 0.032);
    const tm = measureLine(ctx, f.title, titleSize, 700);
    if (tm > w * 0.86) titleSize *= (w * 0.86) / tm;
    const titleY = statY + titleSize * 1.9;
    drawLines(ctx, [f.title], {
      x: cx, y: titleY, size: titleSize, weight: 700,
      colour: token('--fg'), track: titleSize * -0.01,
    });

    return { x: w * 0.05, y: top - catSize, w: w * 0.9, h: (titleY + titleSize * 0.4) - (top - catSize) };
  };

  /* — which point holds which slot. Parity keeps a transition's two points in
       different buffers without a pool or a lookup: a transition never has more
       than two points on stage, and neighbours always differ in parity. — */
  const slotKeys = { 0: null, 1: null };

  function assign(i) {
    const slot = i % 2;
    const key = `p${i}:${window.innerWidth}:${perPoint()}:${artVersion}`;
    if (slotKeys[slot] === key) return slot;
    slotKeys[slot] = key;
    field.setLayer(`point-swoosh-${slot}`, paintSwooshFor(i), `sw-${key}`);
    field.setLayer(`point-icons-${slot}`, paintIconsFor(i), `ic-${key}`);
    field.setLayer(`point-text-${slot}`, paintTextFor(i), `tx-${key}`);
    return slot;
  }

  // declare the slots up front so their draw order is fixed: swooshes, then
  // icons above them
  if (!reduced) {
    field.layer('point-swoosh-0');
    field.layer('point-swoosh-1');
    field.layer('point-icons-0');
    field.layer('point-icons-1');
    // type last, so it composites above both — legibility wins the stacking
    field.layer('point-text-0');
    field.layer('point-text-1');
  }

  const onResize = () => {
    slotKeys[0] = null;
    slotKeys[1] = null;
  };
  window.addEventListener('resize', onResize, { passive: true });
  cleanups.push(() => window.removeEventListener('resize', onResize));

  return {
    /**
     * The layers on stage this frame, and the DOM cards synced to match.
     * At most two points are ever near enough to draw.
     */
    layersAt(state) {
      const out = [];
      const swooshes = [];
      const icons = [];
      const texts = [];

      findings.forEach((f, i) => {
        const delta = state.beatPosition - beatOfPoint(i);
        const near = pointIsNear(delta);

        /* — the DOM card — */
        const card = cards[i];
        /* The card's remaining visible row is the description — everything
           above it is painted into the field now. It clears the stage by the
           time the front completes, so the fully-mosaic plateau has no crisp
           body text sitting on top of it. */
        const vis = near ? Math.min(
          easeOut(range(delta, -0.17, -0.02)),   // arriving
          1 - range(delta, 0.02, 0.17),          // leaving
        ) : 0;
        const live = vis > 0.15;
        if (card.dataset.on !== (live ? '1' : '0')) {
          card.dataset.on = live ? '1' : '0';
          card.inert = !live;
        }
        if (near || card.style.opacity !== '0') {
          const mIn = moveInto(beatOfPoint(i));
          const mOut = moveOutOf(beatOfPoint(i));
          const kIn = clamp01(-delta);
          const kOut = clamp01(delta);
          const dx = (mIn.x * ENTER * kIn - mOut.x * LEAVE * kOut) * window.innerWidth;
          const dy = (-mIn.y * ENTER * kIn + mOut.y * LEAVE * kOut) * window.innerHeight;
          card.style.opacity = vis.toFixed(3);
          card.style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0)`;
        }

        if (!near || reduced) return;

        /* — the field layers — */
        ensureArt(i + 2);
        const slot = assign(i);
        const front = pointWaveFront(delta, state.band);
        const move = delta < 0 ? moveInto(beatOfPoint(i)) : moveOutOf(beatOfPoint(i));
        // the point leaves along the gesture that will carry the next one in,
        // and arrives along the one that brought it — the same vector the card
        // borrows, so type and field travel together
        const direction = { x: move.x * Math.sign(delta || 1), y: move.y };
        /* A point is on stage only for its own transition. Holding it wider
           would put the first point behind the hero while the hero is still
           dissolving, and beat 1 belongs to the hero alone. */
        /* The front finishes well before the fade begins, so there is a real
           stretch of scroll where the point is fully mosaic AND fully opaque.
           When the two overlapped, a point was already going transparent while
           it was still coming apart and the pixelation was never actually
           watched — it existed only as a flash. */
        const alpha = clamp01(1 - range(Math.abs(delta), 0.60, 0.94));
        const displacement = lerp(0.55, 1.15, clamp01(Math.abs(delta)));

        swooshes.push({ name: `point-swoosh-${slot}`, front, direction, displacement, alpha });
        icons.push({
          name: `point-icons-${slot}`,
          // the icons come apart a little later than the swoosh under them, for
          // the same reason the headline does: they are what the point is about
          front: Math.max(0, front - state.band * 0.5),
          direction,
          displacement: displacement * 0.8,
          alpha,
        });
        texts.push({
          name: `point-text-${slot}`,
          // the words go last, as they do in the hero: the reader keeps them a
          // moment longer than the picture around them
          front: Math.max(0, front - state.band * 0.9),
          direction,
          displacement: displacement * 0.62,
          /* Type gets a TIGHTER window than the picture. Both points share one
             anchor for their headline, so a wide cross-fade would stack two
             sets of glyphs on the same lines. Leaving by 0.50 and arriving from
             −0.50 means the outgoing headline is gone exactly as the incoming
             one appears — the swoosh and the icons still cross-dissolve, which
             is what carries the transition. */
          alpha: clamp01(1 - range(Math.abs(delta), 0.32, 0.50)),
        });
      });

      // swooshes, then icons, then type: draw order IS stacking order
      out.push(...swooshes, ...icons, ...texts);
      return out;
    },

    destroy() {
      while (cleanups.length) cleanups.pop()();
      host?.replaceChildren();
      cards.length = 0;
    },
  };
}
