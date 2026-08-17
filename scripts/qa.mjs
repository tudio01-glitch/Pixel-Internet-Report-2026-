/**
 * QA pass over the acceptance gates (brief §8).
 *
 * Retargeted from source B's Playwright shot script — same idea, new gates:
 * it asserts the merge's structural claims rather than just taking pictures.
 *
 *   node scripts/qa.mjs [baseUrl]
 *
 * Gates checked here:
 *   · exactly one scroll listener and one rAF loop in the running page
 *   · reverse scroll returns every element to a fully crisp state
 *   · the dissolve runs top-right → bottom-left at every breakpoint
 *   · reduced-motion, saveData/ladder and no-WebGL paths all render
 *   · frame budget under a scripted scroll
 *
 * Screenshots land in qa/.
 */

import { chromium } from 'playwright';
import { mkdir, writeFile } from 'node:fs/promises';

const BASE = process.argv[2] || 'http://127.0.0.1:8123/index.html';
const OUT = 'qa';

const BREAKPOINTS = [
  { name: 'mobile', width: 390, height: 844 },
  { name: 'tablet', width: 820, height: 1180 },
  { name: 'laptop', width: 1100, height: 800 },
  { name: 'desktop', width: 1440, height: 900 },
];

/** Count scroll listeners and rAF calls from before the page's own modules run. */
const INSTRUMENT = () => {
  window.__qa = { scrollListeners: [], rafCalls: 0, frames: 0 };
  for (const target of [window, document]) {
    const original = target.addEventListener.bind(target);
    target.addEventListener = function (type, fn, opts) {
      if (type === 'scroll') {
        window.__qa.scrollListeners.push(new Error().stack?.split('\n')[2]?.trim() || '?');
      }
      return original(type, fn, opts);
    };
  }
  const raf = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = (fn) => {
    window.__qa.rafCalls++;
    return raf(fn);
  };
};

/**
 * Scroll somewhere and WAIT FOR THE DAMPING TO CONVERGE, rather than for a
 * fixed timeout. Smooth scroll is a lerp toward the raw position, so a fixed
 * wait samples a different point on the curve depending on how fast frames are
 * coming — on this CPU rasteriser that is ~2.4s, on real hardware ~0.5s. The
 * reversibility gate is about the state being a pure function of progress, so
 * it has to compare two SETTLED states or it measures the wait instead.
 */
const settle = (page, frac, timeout = 8000) => page.evaluate(async ([f, ms]) => {
  window.scrollTo(0, (document.documentElement.scrollHeight - innerHeight) * f);
  const t0 = performance.now();
  for (;;) {
    await new Promise((r) => setTimeout(r, 100));
    const s = window.__report?.state;
    if (!s || s.raw === s.damped) break;
    if (performance.now() - t0 > ms) break;
  }
  // one more frame so the settled state is what was painted
  await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 120)));
}, [frac, timeout]);

/** Mean absolute difference between two PNG buffers, 0..255. */
async function diff(page, a, b) {
  return page.evaluate(async ([x, y]) => {
    const load = (src) => new Promise((res, rej) => {
      const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src;
    });
    const [ia, ib] = await Promise.all([load(x), load(y)]);
    const c = document.createElement('canvas');
    c.width = ia.width; c.height = ia.height;
    const g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(ia, 0, 0);
    const da = g.getImageData(0, 0, c.width, c.height).data;
    g.clearRect(0, 0, c.width, c.height);
    g.drawImage(ib, 0, 0);
    const db = g.getImageData(0, 0, c.width, c.height).data;
    let sum = 0;
    let max = 0;
    for (let i = 0; i < da.length; i += 4) {
      const d = Math.abs(da[i] - db[i]) + Math.abs(da[i + 1] - db[i + 1]) + Math.abs(da[i + 2] - db[i + 2]);
      sum += d / 3;
      if (d / 3 > max) max = d / 3;
    }
    return { mean: +(sum / (da.length / 4)).toFixed(3), max: +max.toFixed(1) };
  }, [`data:image/png;base64,${a.toString('base64')}`, `data:image/png;base64,${b.toString('base64')}`]);
}

const results = [];
const record = (gate, pass, detail) => {
  results.push({ gate, pass, detail });
  console.log(`${pass ? 'PASS' : 'FAIL'}  ${gate}${detail ? ` — ${detail}` : ''}`);
};

await mkdir(OUT, { recursive: true });
const browser = await chromium.launch({
  args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'],
});

const consoleErrors = [];
async function openPage(context, url, viewport) {
  const page = await context.newPage();
  await page.setViewportSize(viewport);
  await page.addInitScript(INSTRUMENT);
  page.on('console', (m) => {
    if (m.type() === 'error') consoleErrors.push(`${url} ${m.text()}`);
  });
  page.on('pageerror', (e) => consoleErrors.push(`${url} ${e.message}`));
  await page.goto(url, { waitUntil: 'networkidle' });
  await page.waitForTimeout(1200);
  return page;
}

/* ————— 1 · one scroll listener, one rAF loop ————— */
{
  const ctx = await browser.newContext();
  const page = await openPage(ctx, `${BASE}?render=gl`, { width: 1440, height: 900 });

  const counts = await page.evaluate(async () => {
    const start = window.__qa.rafCalls;
    let frames = 0;
    const t0 = performance.now();
    await new Promise((done) => {
      const tick = () => {
        frames++;
        if (performance.now() - t0 < 1500) requestAnimationFrame(tick);
        else done();
      };
      requestAnimationFrame(tick);
    });
    // our own probe loop calls rAF once per frame; subtract it
    const calls = window.__qa.rafCalls - start - frames;
    return { scrollListeners: window.__qa.scrollListeners.length, calls, frames };
  });

  record('one scroll listener', counts.scrollListeners === 1,
    `${counts.scrollListeners} registered`);
  const perFrame = counts.calls / Math.max(1, counts.frames);
  record('one rAF loop', perFrame < 1.35,
    `${perFrame.toFixed(2)} rAF calls per frame`);

  /* ————— 2 · reverse scroll returns to crisp ————— */
  const crisp0 = await page.screenshot();
  for (const stop of [0.05, 0.10, 0.14, 0.30]) {
    await settle(page, stop);
    const down = await page.screenshot();
    await settle(page, 0.62);       // go well past it
    await settle(page, stop);       // and come back to the same place
    const up = await page.screenshot();
    const d = await diff(page, down, up);
    record(`reverse is identical at ${Math.round(stop * 100)}%`, d.mean < 1.2,
      `mean Δ ${d.mean}, max Δ ${d.max}`);
  }
  await settle(page, 0.55);
  await settle(page, 0);
  const back = await page.screenshot();
  const dz = await diff(page, crisp0, back);
  record('scrolling back to the top is fully crisp', dz.mean < 1.2,
    `mean Δ ${dz.mean}, max Δ ${dz.max}`);

  await ctx.close();
}

/* ————— 5 · the frame budget —————
   The brief's 60fps desktop / ≥45fps mid-tier mobile gate needs real hardware;
   this box rasterises WebGL on the CPU through SwiftShader, where a fullscreen
   fragment pass costs orders of magnitude more than on any GPU. So the gate
   here is on the part that must be fast EVERYWHERE — the scroll engine, the
   single rAF loop and the DOM work — measured with the field switched off. The
   shader and ladder numbers are reported beside it as a cost ratio, which is
   what actually tells you whether the field got more expensive. */
{
  const measure = async (url) => {
    const ctx = await browser.newContext();
    const page = await openPage(ctx, url, { width: 1440, height: 900 });
    const fps = await page.evaluate(async () => {
      const max = (document.documentElement.scrollHeight - innerHeight);
      let frames = 0;
      const t0 = performance.now();
      await new Promise((done) => {
        const tick = () => {
          frames++;
          const k = (performance.now() - t0) / 4000;
          window.scrollTo(0, max * Math.min(1, k * 0.5));
          if (k < 1) requestAnimationFrame(tick); else done();
        };
        requestAnimationFrame(tick);
      });
      return Math.round(frames / ((performance.now() - t0) / 1000));
    });
    await ctx.close();
    return fps;
  };

  const baseline = await measure(`${BASE}?render=none`);
  const ladder = await measure(`${BASE}?render=ladder`);
  const shader = await measure(`${BASE}?render=gl`);

  record('scroll engine + loop + DOM hold the frame', baseline >= 45,
    `${baseline}fps with the field off`);
  record('the shader path renders without collapsing',
    shader >= 5,
    `shader ${shader}fps · ladder ${ladder}fps · baseline ${baseline}fps `
    + '(CPU rasteriser — the 60/45fps gate needs real hardware)');
}

/* ————— 3 · the dissolve direction, at every breakpoint ————— */
for (const bp of BREAKPOINTS) {
  const ctx = await browser.newContext();
  const page = await openPage(ctx, `${BASE}?render=gl`, bp);
  await settle(page, 0.115);
  const shot = await page.screenshot({ path: `${OUT}/dissolve-${bp.name}.png` });

  /* The front starts at the top-right corner, so mid-dissolve the top-right
     quadrant must carry MORE pixelation than the bottom-left. Measure it as
     local contrast: a mosaic has hard cell edges, crisp art does not. */
  const dir = await page.evaluate(async ([png, w, h]) => {
    const img = await new Promise((res) => { const i = new Image(); i.onload = () => res(i); i.src = png; });
    const c = document.createElement('canvas');
    c.width = img.width; c.height = img.height;
    const g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(img, 0, 0);
    const edge = (x0, y0, x1, y1) => {
      const d = g.getImageData(x0, y0, x1 - x0, y1 - y0);
      let steps = 0;
      let lit = 0;
      for (let y = 0; y < d.height; y++) {
        for (let x = 1; x < d.width; x++) {
          const i = (y * d.width + x) * 4;
          const p = i - 4;
          if (d.data[i + 3] > 12 || d.data[p + 3] > 12) lit++;
          if (Math.abs(d.data[i] - d.data[p]) + Math.abs(d.data[i + 1] - d.data[p + 1])
            + Math.abs(d.data[i + 2] - d.data[p + 2]) > 40) steps++;
        }
      }
      return lit > 200 ? steps / lit : 0;
    };
    const halfW = Math.floor(img.width / 2);
    const halfH = Math.floor(img.height / 2);
    return {
      topRight: edge(halfW, 0, img.width, halfH),
      bottomLeft: edge(0, halfH, halfW, img.height),
    };
  }, [`data:image/png;base64,${shot.toString('base64')}`, bp.width, bp.height]);

  record(`dissolve runs top-right first · ${bp.name}`,
    dir.topRight > dir.bottomLeft,
    `edge density TR ${dir.topRight.toFixed(3)} vs BL ${dir.bottomLeft.toFixed(3)}`);

  // and the reading order stays RTL regardless of which way the visuals travel
  const rtl = await page.evaluate(() => {
    const dots = [...document.querySelectorAll('.beat-nav-dot')];
    if (dots.length < 2) return null;
    const a = dots[0].getBoundingClientRect().left;
    const b = dots[1].getBoundingClientRect().left;
    return { firstIsRightmost: a > b, dir: getComputedStyle(document.body).direction };
  });
  record(`RTL order · ${bp.name}`, !!rtl?.firstIsRightmost && rtl.dir === 'rtl',
    `dir=${rtl?.dir}, first dot rightmost=${rtl?.firstIsRightmost}`);

  await ctx.close();
}

/* ————— 4 · the fallback paths ————— */
for (const [label, url, opts] of [
  ['reduced motion', BASE, { reducedMotion: 'reduce' }],
  ['ladder (saveData / low-end)', `${BASE}?render=ladder`, {}],
  ['no field at all', `${BASE}?render=none`, {}],
]) {
  const ctx = await browser.newContext(opts);
  const page = await openPage(ctx, url, { width: 1280, height: 800 });

  /* Never a blank area (brief §4). Counting elements is not enough — an element
     can be present and invisible. This measures INK: the share of the viewport
     that differs from the page ground, sampled right across the runway,
     including the handover from the hero to the first point where a
     naively-timed crossfade leaves a hole. */
  const inkAt = async (frac) => {
    await settle(page, frac);
    const shot = await page.screenshot();
    return page.evaluate(async (png) => {
      const img = await new Promise((r) => { const i = new Image(); i.onload = () => r(i); i.src = png; });
      const c = document.createElement('canvas');
      c.width = img.width; c.height = img.height;
      const g = c.getContext('2d', { willReadFrequently: true });
      g.drawImage(img, 0, 0);
      const d = g.getImageData(0, 0, c.width, c.height).data;
      // the ground is --bp-navy #010636
      let ink = 0;
      for (let i = 0; i < d.length; i += 16) {
        if (Math.abs(d[i] - 1) + Math.abs(d[i + 1] - 6) + Math.abs(d[i + 2] - 54) > 24) ink++;
      }
      return +(ink / (d.length / 16)).toFixed(4);
    }, `data:image/png;base64,${shot.toString('base64')}`);
  };

  const samples = [];
  for (const frac of [0, 0.06, 0.10, 0.13, 0.17, 0.24, 0.40, 0.70]) {
    samples.push([frac, await inkAt(frac)]);
  }
  await settle(page, 0.13);
  await page.screenshot({ path: `${OUT}/path-${label.split(' ')[0]}.png` });

  const render = await page.evaluate(() => document.documentElement.dataset.render);
  const worst = samples.reduce((a, b) => (b[1] < a[1] ? b : a));
  record(`never blank · ${label}`, worst[1] >= 0.02,
    `render=${render}, least ink ${(worst[1] * 100).toFixed(1)}% at ${Math.round(worst[0] * 100)}%`);
  await ctx.close();
}

record('no console errors', consoleErrors.length === 0,
  consoleErrors.length ? `${consoleErrors.length}: ${consoleErrors[0]}` : 'clean');

await browser.close();

const failed = results.filter((r) => !r.pass);
await writeFile(`${OUT}/report.json`, JSON.stringify({ results }, null, 2));
console.log(`\n${results.length - failed.length}/${results.length} gates passed`);
process.exit(failed.length ? 1 : 0);
