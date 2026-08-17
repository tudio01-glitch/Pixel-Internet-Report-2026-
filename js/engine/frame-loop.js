/**
 * THE rAF loop (merge plan §2.2).
 *
 * Seven loops were deleted to get here — the gradient background, the swoosh
 * tube, its fallback, its scroll binder, the pixel field's own tick, source A's
 * ticker, and GSAP's ticker driving the 3D scene. Every animated system now
 * subscribes to this one.
 *
 * The loop sleeps when nothing is subscribed and pauses when the document is
 * hidden — a decorative field that burns a core at rest is a bug, not a look
 * (source A′ invariant 6).
 */

const subscribers = new Set();
let raf = 0;
let running = false;
let lastTime = 0;

function frame(now) {
  raf = 0;
  if (!running) return;
  const dt = lastTime ? Math.min(now - lastTime, 100) : 16.7;
  lastTime = now;
  // iterate a copy: a subscriber may unsubscribe itself from inside its callback
  for (const fn of [...subscribers]) {
    try {
      fn(now, dt);
    } catch (err) {
      console.warn('[frame-loop] subscriber failed, dropping it:', err);
      subscribers.delete(fn);
    }
  }
  if (subscribers.size) raf = requestAnimationFrame(frame);
  else running = false;
}

function start() {
  if (running || !subscribers.size || document.hidden) return;
  running = true;
  lastTime = 0;
  raf = requestAnimationFrame(frame);
}

function stop() {
  running = false;
  if (raf) cancelAnimationFrame(raf);
  raf = 0;
}

const onVisibility = () => (document.hidden ? stop() : start());
document.addEventListener('visibilitychange', onVisibility);

/**
 * Subscribe a per-frame callback.
 * @param {(now:number, dt:number) => void} fn
 * @returns {() => void} its cleanup — every subscriber owns exactly one
 */
export function subscribe(fn) {
  subscribers.add(fn);
  start();
  return () => {
    subscribers.delete(fn);
    if (!subscribers.size) stop();
  };
}

/** Full teardown. Used by boot.js when it unwinds a mode. */
export function destroyFrameLoop() {
  stop();
  subscribers.clear();
  document.removeEventListener('visibilitychange', onVisibility);
}

export const frameLoopStats = () => ({ subscribers: subscribers.size, running });
